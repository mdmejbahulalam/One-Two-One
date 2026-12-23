-- Phase 7: workspace export requests, workspace deletion with grace period and purge,
-- subscription updates and plan limits after a downgrade.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Northwind 22222222-…0001 (owner@, admin@, mia@ member), Bluepeak …0002 (owner@bluepeak).

-- ---- exports ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.request_workspace_export('22222222-0000-4000-8000-000000000001') $$,
  'P0002', null, 'members cannot export');
reset role; select tests.authenticate_as('admin@northwind.test');
select lives_ok($$ select public.request_workspace_export('22222222-0000-4000-8000-000000000001') $$,
  'admins can request an export');
select is((select public.request_workspace_export('22222222-0000-4000-8000-000000000001')),
  (select id from public.data_exports where workspace_id = '22222222-0000-4000-8000-000000000001' and status = 'queued'),
  'a second request reuses the open one');
select is(tests.count('select * from public.data_exports')::int, 1, 'admins see their workspace''s export');
select ok(tests.blocked($$ update public.data_exports set status = 'ready' $$), 'users cannot change exports');
select throws_ok($$ insert into public.data_exports (workspace_id) values ('22222222-0000-4000-8000-000000000001') $$,
  '42501', null, 'users cannot insert exports directly');
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count('select * from public.data_exports')::int, 0, 'members see no exports');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count('select * from public.data_exports')::int, 0, 'another workspace sees no exports');
select throws_ok($$ select public.request_workspace_export('22222222-0000-4000-8000-000000000001') $$,
  'P0002', null, 'another workspace cannot export Northwind');
select ok(not exists (select 1 from public.audit_logs where action = 'workspace.export_requested'),
  'other workspaces cannot read the export audit entry');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'workspace.export_requested'), 1, 'export request audited');

-- jobs claim exports (service role only)
select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ select * from public.job_claim_exports(5) $$, '42501', null, 'users cannot claim exports');
reset role; set local role service_role;
select is((select count(*)::int from public.job_claim_exports(5)), 1, 'the job claims the queued export');
select is((select count(*)::int from public.job_claim_exports(5)), 0, 'a running export is not claimed twice');
reset role;

-- ---- workspace deletion ----
select tests.authenticate_as('admin@northwind.test');
select throws_ok($$ select public.request_workspace_deletion('22222222-0000-4000-8000-000000000001', 'Northwind Search Co.') $$,
  'P0002', null, 'admins cannot delete the workspace');
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ update public.workspaces set deletion_requested_at = now() where id = '22222222-0000-4000-8000-000000000001' $$,
  '42501', null, 'deletion fields cannot be set directly');
select throws_ok($$ select public.request_workspace_deletion('22222222-0000-4000-8000-000000000001', 'northwind') $$,
  '23514', null, 'the name must be typed exactly');
select lives_ok($$ select public.request_workspace_deletion('22222222-0000-4000-8000-000000000001', (select name from public.workspaces where id = '22222222-0000-4000-8000-000000000001')) $$,
  'the owner requests deletion');
select isnt((select deletion_requested_at from public.workspaces where id = '22222222-0000-4000-8000-000000000001'), null,
  'deletion is scheduled');
select lives_ok($$ select public.cancel_workspace_deletion('22222222-0000-4000-8000-000000000001') $$, 'the owner cancels');
select is((select deletion_requested_at from public.workspaces where id = '22222222-0000-4000-8000-000000000001'), null,
  'cancelling clears the schedule');
reset role;
select is((select count(*)::int from public.audit_logs where action in ('workspace.deletion_requested', 'workspace.deletion_cancelled')),
  2, 'deletion request and cancel audited');

-- MFA enrolled owner needs AAL2
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), tests.user_id('owner@bluepeak.test'), 'phone', 'totp', 'verified', now(), now());
select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.request_workspace_deletion('22222222-0000-4000-8000-000000000002', 'Bluepeak Digital') $$,
  '42501', null, 'AAL2 is required when MFA is enrolled');
select set_config('request.jwt.claims',
  json_build_object('sub', tests.user_id('owner@bluepeak.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok($$ select public.request_workspace_deletion('22222222-0000-4000-8000-000000000002', 'Bluepeak Digital') $$,
  'with AAL2 the owner can request deletion');

-- purge honours the 7-day grace period
reset role;
select set_config('request.jwt.claims', '', true);
update public.workspaces set deletion_requested_at = now() - interval '6 days' where id = '22222222-0000-4000-8000-000000000002';
set local role service_role;
select lives_ok($$ select * from public.job_purge_deleted(100) $$, 'purge runs');
reset role;
select ok(exists (select 1 from public.workspaces where id = '22222222-0000-4000-8000-000000000002'), 'kept during the grace period');
select set_config('request.jwt.claims', '', true);
update public.workspaces set deletion_requested_at = now() - interval '8 days' where id = '22222222-0000-4000-8000-000000000002';
set local role service_role;
select ok((select count(*) from public.job_purge_deleted(100)) >= 0, 'purge runs after the grace period');
reset role;
select ok(not exists (select 1 from public.workspaces where id = '22222222-0000-4000-8000-000000000002'), 'workspace hard-deleted');
select is((select count(*)::int from public.clients where workspace_id = '22222222-0000-4000-8000-000000000002'), 0, 'its clients are gone');
select is((select count(*)::int from public.invoices where workspace_id = '22222222-0000-4000-8000-000000000002'), 0, 'its invoices are gone');
select ok(exists (select 1 from public.workspaces where id = '22222222-0000-4000-8000-000000000001'), 'other workspaces untouched');

-- ---- billing ----
select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ select public.job_apply_subscription('22222222-0000-4000-8000-000000000001', 'agency', 'active', null, 'cus_1', 'sub_1') $$,
  '42501', null, 'users cannot change their plan');
select ok(tests.blocked($$ update public.subscriptions set plan_id = 'agency' $$), 'subscriptions cannot be edited by the owner');
reset role; select tests.authenticate_as('admin@northwind.test');
select is(tests.count('select * from public.subscriptions')::int, 0, 'admins do not see billing');
reset role; set local role service_role;
select lives_ok($$ select public.job_apply_subscription('22222222-0000-4000-8000-000000000001', 'free', 'active', null, 'cus_1', 'sub_1') $$,
  'billing downgrades to Free');
reset role;
select is((select plan_id from public.subscriptions where workspace_id = '22222222-0000-4000-8000-000000000001'), 'free', 'plan updated');
select ok(exists (select 1 from public.audit_logs where action = 'billing.plan_changed'
  and workspace_id = '22222222-0000-4000-8000-000000000001'), 'plan change audited');
select ok((select count(*) from public.clients where workspace_id = '22222222-0000-4000-8000-000000000001' and deleted_at is null) > 3,
  'a downgrade deletes no data');
select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000001', 'Over the limit') $$,
  'P0001', null, 'but new clients are blocked over the limit');

select * from finish();
rollback;
