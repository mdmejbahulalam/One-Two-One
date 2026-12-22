-- Client portal scope: a portal user sees only their own client, never internal
-- rows, internal notes or other clients in the same workspace.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

reset role; select tests.authenticate_as('portal@acmebakery.test');
select * from tests.assert_only_client('33333333-0000-4000-8000-000000000001', 'Acme portal user');

select ok(tests.count(format('select 1 from public.%I where visibility = %L', t, 'internal')) = 0,
  t || ': portal user sees 0 internal rows')
from unnest(array['messages', 'files', 'tasks', 'milestones', 'activities', 'task_comments']) as t;

select ok(tests.count('select 1 from public.' || t) = 0, t || ': portal user sees no rows')
from unnest(array['internal_notes', 'deliverable_reviews', 'checklists', 'checklist_items', 'memberships',
                  'invitations', 'client_assignments', 'subscriptions', 'usage_counters', 'audit_logs',
                  'invoice_schedules', 'tags', 'client_tags', 'checklist_templates', 'proposal_templates',
                  'project_templates', 'email_outbox', 'workspace_counters']) as t;

select ok(tests.count($$ select 1 from public.deliverables where status not in ('shared', 'approved', 'changes_requested') $$) = 0,
  'portal user sees only shared/approved/changes-requested deliverables');
select is(tests.count('select 1 from public.deliverables'), 2::bigint, 'portal user sees the 2 shared Acme deliverables');
select ok(tests.count($$ select 1 from public.proposals where status = 'draft' $$) = 0, 'portal user sees no draft proposals');
select ok(tests.count($$ select 1 from public.invoices where status = 'draft' $$) = 0, 'portal user sees no draft invoices');
select ok(tests.count($$ select 1 from public.invoice_items i join public.invoices v on v.id = i.invoice_id where v.status = 'draft' $$) = 0,
  'portal user sees no draft invoice items');
select is(tests.count('select 1 from public.workspaces'), 1::bigint, 'portal user can read their agency''s branding');
select ok(tests.count($$ select 1 from public.profiles where email = 'mia@northwind.test' $$) = 1,
  'portal user can see the agency team''s names');
select ok(tests.count($$ select 1 from public.profiles where email = 'portal@lumendental.test' $$) = 0,
  'portal user cannot see other clients'' portal users');
select is(tests.count('select 1 from public.intake_form_fields'), 5::bigint, 'portal user sees the fields of the form sent to them');

-- Writes
select lives_ok($$ insert into public.messages (client_id, author_id, author_kind, body, visibility)
                   values ('33333333-0000-4000-8000-000000000001', tests.user_id('portal@acmebakery.test'), 'client', 'Hello!', 'client') $$,
  'portal user can post a client-visible message for their client');
select throws_ok($$ insert into public.messages (client_id, author_id, author_kind, body, visibility)
                    values ('33333333-0000-4000-8000-000000000001', tests.user_id('portal@acmebakery.test'), 'client', 'x', 'internal') $$,
  '42501', null, 'portal user cannot post an internal message');
select throws_ok($$ insert into public.messages (client_id, author_id, author_kind, body)
                    values ('33333333-0000-4000-8000-000000000002', tests.user_id('portal@acmebakery.test'), 'client', 'x') $$,
  '42501', null, 'portal user cannot post to another client in the same workspace');
select throws_ok($$ insert into public.messages (client_id, author_id, author_kind, body)
                    values ('33333333-0000-4000-8000-000000000001', tests.user_id('mia@northwind.test'), 'member', 'spoof') $$,
  '42501', null, 'portal user cannot impersonate a team member');
select lives_ok($$ insert into public.change_requests (client_id, title, requested_by_kind, requested_by)
                   values ('33333333-0000-4000-8000-000000000001', 'Add a FAQ page', 'client', tests.user_id('portal@acmebakery.test')) $$,
  'portal user can request a change for their client');
select ok(tests.blocked($$ update public.change_requests set status = 'approved' where id = 'cccccccc-0000-4000-8000-000000000001' $$),
  'portal user cannot approve a change request by direct update (approval RPC only)');
select ok(tests.blocked($$ update public.deliverables set status = 'approved' where id = 'dddddddd-0000-4000-8000-000000000002' $$),
  'portal user cannot change deliverable status by direct update');
select ok(tests.blocked($$ update public.invoices set status = 'void' $$), 'portal user cannot edit invoices');
select throws_ok($$ insert into public.payments (invoice_id, amount_minor, currency) values ('aaaaaaaa-0000-4000-8000-000000000002', 250000, 'USD') $$,
  '42501', null, 'portal user cannot record a payment');
select lives_ok($$ insert into public.files (client_id, storage_path, name, mime_type, size_bytes, visibility, uploaded_by, uploaded_by_kind)
                   values ('33333333-0000-4000-8000-000000000001',
                           '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/aa-logo.png',
                           'logo.png', 'image/png', 1000, 'client', tests.user_id('portal@acmebakery.test'), 'client') $$,
  'portal user can register an upload for their client');
select throws_ok($$ insert into public.files (client_id, storage_path, name, mime_type, size_bytes, visibility, uploaded_by, uploaded_by_kind)
                    values ('33333333-0000-4000-8000-000000000001', 'p/q/r', 'r', 'text/plain', 1, 'internal',
                            tests.user_id('portal@acmebakery.test'), 'client') $$,
  '42501', null, 'portal user cannot create internal files');

-- A second client's portal user in the same workspace.
reset role; select tests.authenticate_as('portal@lumendental.test');
select * from tests.assert_only_client('33333333-0000-4000-8000-000000000002', 'Lumen portal user');
select ok(tests.count($$ select 1 from public.messages where body = 'Hello!' $$) = 0,
  'Lumen portal user cannot read Acme''s new message');

-- Revoked access ends visibility immediately.
reset role;
update public.portal_access set revoked_at = now() where user_id = tests.user_id('portal@harborbikes.test');
select tests.authenticate_as('portal@harborbikes.test');
select ok(tests.count('select 1 from public.' || t) = 0, t || ': revoked portal user sees nothing')
from unnest(array['clients', 'projects', 'deliverables', 'messages', 'invoices', 'files']) as t;

select * from finish();
rollback;
