-- Role scope inside a workspace: members see only assigned clients and no
-- financial data; admins cannot touch the owner; members cannot send or approve.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Mia is assigned to Acme (…01), Lumen (…02) and Willow (…08).
reset role; select tests.authenticate_as('mia@northwind.test');

select set_eq($$ select name from public.clients $$,
  $$ values ('Acme Bakery'), ('Lumen Dental'), ('Willow Vet Clinic') $$,
  'member sees exactly the assigned clients');

-- Every client-scoped table: only rows of assigned clients.
select ok(
  tests.count(format('select 1 from public.%I where client_id not in (%L, %L, %L)', t,
    '33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000008')) = 0,
  format('%s: member sees only assigned clients'' rows', t))
from tests.client_tables() as t;

select ok(tests.count('select 1 from public.' || t) = 0, t || ': member sees no rows (financial / billing)')
from unnest(array['invoices', 'invoice_items', 'invoice_schedules', 'payments', 'subscriptions', 'usage_counters', 'audit_logs']) as t;

select throws_ok($$ insert into public.invoices (client_id, due_date) values ('33333333-0000-4000-8000-000000000001', current_date + 7) $$,
  '42501', null, 'member cannot create an invoice even for an assigned client');
select throws_ok($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000001', 'New Co') $$,
  '42501', null, 'member cannot create clients');
select ok(tests.blocked($$ update public.clients set name = 'Hacked' where id = '33333333-0000-4000-8000-000000000003' $$),
  'member cannot edit an unassigned client');
select is(tests.affected($$ update public.clients set industry = 'Bakery & cafe' where id = '33333333-0000-4000-8000-000000000001' $$),
  1, 'member can edit an assigned client');
select throws_ok($$ update public.clients set deleted_at = now() where id = '33333333-0000-4000-8000-000000000001' $$,
  '42501', null, 'member cannot move a client to Trash');

-- Proposals: members create/edit drafts only.
select lives_ok($$ insert into public.proposals (client_id, title) values ('33333333-0000-4000-8000-000000000001', 'Member draft') $$,
  'member can create a draft proposal for an assigned client');
select throws_ok($$ update public.proposals set status = 'sent' where title = 'Member draft' $$,
  '42501', null, 'member cannot send a proposal');
select ok(tests.blocked($$ update public.proposals set title = 'x' where id = '99999999-0000-4000-8000-000000000002' $$),
  'member cannot edit a sent proposal');

-- Change requests: members cannot approve; they may withdraw open ones.
select throws_ok($$ update public.change_requests set status = 'approved' where id = 'cccccccc-0000-4000-8000-000000000001' $$,
  '42501', null, 'member cannot approve a change request');
select is(tests.affected($$ update public.change_requests set status = 'withdrawn' where id = 'cccccccc-0000-4000-8000-000000000001' $$),
  1, 'member can withdraw an open change request');

-- Team-only workspace config.
select ok(tests.blocked($$ update public.workspaces set name = 'Renamed' where slug = 'northwind' $$),
  'member cannot change workspace settings');
select ok(tests.count('select 1 from public.invitations') = 0, 'member cannot see invitations');
select throws_ok($$ insert into public.memberships (workspace_id, user_id, role)
                    values ('22222222-0000-4000-8000-000000000001', tests.user_id('portal@acmebakery.test'), 'member') $$,
  '42501', null, 'member cannot add members');
select is(tests.count('select 1 from public.memberships'), 4::bigint, 'member can see the four teammates');

-- Leo: different assignments.
reset role; select tests.authenticate_as('leo@northwind.test');
select set_eq($$ select name from public.clients $$, $$ values ('Harbor Bikes'), ('Pine Street Cafe') $$,
  'second member sees only their own assigned clients');
select ok(tests.count($$ select 1 from public.internal_notes where client_id = '33333333-0000-4000-8000-000000000002' $$) = 0,
  'member cannot read internal notes of an unassigned client');

-- Admin: everything in the workspace except billing, and never the owner row.
reset role; select tests.authenticate_as('admin@northwind.test');
select is(tests.count('select 1 from public.clients'), 8::bigint, 'admin sees all clients');
select ok(tests.count('select 1 from public.invoices') > 0, 'admin sees invoices');
select ok(tests.count('select 1 from public.subscriptions') = 0, 'admin cannot see billing (owner only)');
select ok(tests.count('select 1 from public.usage_counters') = 1, 'admin can see usage counters');
select ok(tests.blocked($$ update public.memberships set role = 'member' where role = 'owner' $$),
  'admin cannot demote the owner');
select ok(tests.blocked($$ delete from public.memberships where role = 'owner' $$), 'admin cannot remove the owner');
select throws_ok($$ update public.memberships set role = 'owner' where user_id = tests.user_id('mia@northwind.test') $$,
  '42501', null, 'admin cannot make someone owner directly');
select is(tests.affected($$ update public.memberships set role = 'admin' where user_id = tests.user_id('leo@northwind.test') $$),
  1, 'admin can change a member''s role');

-- Owner: billing visible.
reset role; select tests.authenticate_as('owner@northwind.test');
select is(tests.count('select 1 from public.subscriptions'), 1::bigint, 'owner sees the subscription');
select ok(tests.count('select 1 from public.audit_logs') >= 3, 'owner sees the workspace audit log');
select ok(tests.count('select 1 from public.audit_logs where workspace_id is null') = 0,
  'account-level audit rows (no workspace) are not exposed');

select * from finish();
rollback;
