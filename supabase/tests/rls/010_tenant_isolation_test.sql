-- Workspace isolation: users of workspace A see/modify 0 rows of workspace B, for
-- every tenant table, in both directions, for every role (owner, member, portal).
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Northwind = 22222222-…-01, Bluepeak = 22222222-…-02
reset role; select tests.authenticate_as('owner@bluepeak.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000001', 'Bluepeak owner');

reset role; select tests.authenticate_as('sam@bluepeak.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000001', 'Bluepeak member');

reset role; select tests.authenticate_as('portal@quarrycoffee.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000001', 'Bluepeak portal user');

reset role; select tests.authenticate_as('owner@northwind.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000002', 'Northwind owner');

reset role; select tests.authenticate_as('mia@northwind.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000002', 'Northwind member');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select * from tests.assert_workspace_invisible('22222222-0000-4000-8000-000000000002', 'Northwind portal user');

-- Cross-tenant INSERTs: the Bluepeak owner tries to write into Northwind.
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000001', 'Intruder') $$,
  '42501', null, 'insert client into another workspace is refused');
select throws_ok($$ insert into public.contacts (client_id, full_name) values ('33333333-0000-4000-8000-000000000001', 'Intruder') $$,
  '42501', null, 'insert contact on another workspace''s client is refused');
select throws_ok($$ insert into public.contacts (workspace_id, client_id, full_name)
                    values ('22222222-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001', 'Spoof') $$,
  '42501', null, 'spoofed workspace_id on a foreign client is refused');
select throws_ok($$ insert into public.projects (client_id, name) values ('33333333-0000-4000-8000-000000000001', 'x') $$,
  '42501', null, 'insert project for another workspace is refused');
select throws_ok($$ insert into public.tasks (project_id, title) values ('55555555-0000-4000-8000-000000000001', 'x') $$,
  '42501', null, 'insert task into another workspace''s project is refused');
select throws_ok($$ insert into public.invoices (client_id, due_date) values ('33333333-0000-4000-8000-000000000001', current_date) $$,
  '42501', null, 'insert invoice for another workspace is refused');
select throws_ok($$ insert into public.payments (invoice_id, amount_minor, currency) values ('aaaaaaaa-0000-4000-8000-000000000002', 1, 'USD') $$,
  '42501', null, 'insert payment on another workspace''s invoice is refused');
select throws_ok($$ insert into public.messages (client_id, author_id, body)
                    values ('33333333-0000-4000-8000-000000000001', tests.user_id('owner@bluepeak.test'), 'hi') $$,
  '42501', null, 'insert message to another workspace''s client is refused');
select throws_ok($$ insert into public.internal_notes (client_id, body) values ('33333333-0000-4000-8000-000000000001', 'x') $$,
  '42501', null, 'insert internal note on another workspace''s client is refused');
select throws_ok($$ insert into public.files (client_id, storage_path, name, mime_type, size_bytes)
                    values ('33333333-0000-4000-8000-000000000001', 'x/y/z', 'z', 'text/plain', 1) $$,
  '42501', null, 'insert file row for another workspace is refused');
select throws_ok($$ insert into public.memberships (workspace_id, user_id, role)
                    values ('22222222-0000-4000-8000-000000000001', tests.user_id('sam@bluepeak.test'), 'admin') $$,
  '42501', null, 'adding yourself to another workspace is refused');
select throws_ok($$ insert into public.invitations (workspace_id, email, token_hash)
                    values ('22222222-0000-4000-8000-000000000001', 'x@x.test', repeat('a', 64)) $$,
  '42501', null, 'inviting into another workspace is refused');
select throws_ok($$ insert into public.change_requests (client_id, title, requested_by_kind) values ('33333333-0000-4000-8000-000000000001', 'x', 'team') $$,
  '42501', null, 'change request on another workspace''s client is refused');
select throws_ok($$ insert into public.portal_access (contact_id, user_id) values ('44444444-0000-4000-8000-000000000002', tests.user_id('owner@bluepeak.test')) $$,
  '42501', null, 'granting yourself portal access to another workspace''s client is refused');
select throws_ok($$ insert into public.notifications (workspace_id, user_id, kind, title)
                    values ('22222222-0000-4000-8000-000000000001', tests.user_id('owner@northwind.test'), 'x', 'phish') $$,
  '42501', null, 'creating notifications for another workspace''s users is refused');
select throws_ok($$ insert into public.client_assignments (client_id, user_id) values ('33333333-0000-4000-8000-000000000001', tests.user_id('owner@bluepeak.test')) $$,
  '42501', null, 'assigning yourself to another workspace''s client is refused');

-- Profiles: no cross-workspace profile leaks.
select ok(tests.count($$ select 1 from public.profiles where email like '%northwind.test' or email like '%acmebakery.test' $$) = 0,
  'profiles: Bluepeak owner sees no Northwind profiles');

select * from finish();
rollback;
