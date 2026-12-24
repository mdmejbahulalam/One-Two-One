-- Phase 10: warnings are computed under the caller's RLS; settings and snoozes are tenant-scoped.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Northwind 2222…0001. Acme 3333…0001 (mia), Lumen …0002 (mia), Harbor …0003 (leo).
-- Make the seed old enough to warn, independent of when the seed ran.
reset role;
update public.deliverables set shared_at = now() - interval '12 days' where id = 'dddddddd-0000-4000-8000-000000000002';
insert into public.change_requests (workspace_id, client_id, project_id, number, title, status, requested_by_kind, requested_by, created_at)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000002',
        'CR-9001', 'Extra citations', 'open', 'team', '11111111-0000-4000-8000-000000000003', now() - interval '6 days');
update public.messages set created_at = now() - interval '3 days' where id = '88888888-0000-4000-8000-000000000002';
update public.messages set created_at = now() - interval '5 days'
  where id in ('88888888-0000-4000-8000-000000000001', '88888888-0000-4000-8000-000000000004');

-- ---- owner sees every kind it can ----
select tests.authenticate_as('owner@northwind.test');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'late_payment' and subject_id = 'aaaaaaaa-0000-4000-8000-000000000005'$$)::int,
  1, 'owner: overdue invoice warns');
select is((select severity from public.client_warnings('22222222-0000-4000-8000-000000000001') where subject_id = 'aaaaaaaa-0000-4000-8000-000000000005'),
  'danger', '31 days late on a 7-day threshold is danger');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'client_slow_deliverable' and subject_id = 'dddddddd-0000-4000-8000-000000000002'$$)::int,
  1, 'deliverable shared 12 days ago warns');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'client_slow_change'$$)::int,
  1, 'only the old team change request warns (client-raised and new ones do not)');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'team_slow_reply' and client_id = '33333333-0000-4000-8000-000000000001'$$)::int,
  1, 'unanswered client message warns');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'team_slow_reply' and client_id = '33333333-0000-4000-8000-000000000002'$$)::int,
  0, 'a thread ending with the team does not warn');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001')$$)::int > 0
  and tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001') where client_id <> '33333333-0000-4000-8000-000000000001'$$) = 0,
  true, 'p_client limits to one client');

-- ---- thresholds ----
select lives_ok($$ insert into public.warning_settings (workspace_id, late_payment_days, scope_requests, scope_budget_pct)
  values ('22222222-0000-4000-8000-000000000001', null, 1, 1) $$, 'owner saves thresholds');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'late_payment'$$)::int,
  0, 'a null threshold turns the warning off');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'scope_requests' and subject_id = '55555555-0000-4000-8000-000000000001'$$)::int,
  1, 'scope creep: change requests on a project');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'scope_budget' and subject_id = '55555555-0000-4000-8000-000000000001'$$)::int,
  1, 'scope creep: tracked time against budget');
update public.warning_settings set late_payment_days = 7, scope_requests = 3, scope_budget_pct = 90;

-- ---- member: only assigned clients, never invoices ----
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where kind = 'late_payment'$$)::int,
  0, 'members never see invoice warnings');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where client_id = '33333333-0000-4000-8000-000000000003'$$)::int,
  0, 'members do not see unassigned clients');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where subject_id = 'dddddddd-0000-4000-8000-000000000002'$$)::int,
  1, 'members see their clients'' warnings');
select is(tests.affected($$update public.warning_settings set team_reply_days = 30$$), 0, 'members cannot change thresholds');
select is(tests.count($$select * from public.warning_settings$$)::int, 1, 'members can read thresholds');

-- ---- snooze ----
select lives_ok($$ insert into public.warning_dismissals (workspace_id, client_id, kind, subject_id)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'client_slow_deliverable', 'dddddddd-0000-4000-8000-000000000002') $$,
  'member snoozes a warning on their client');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where subject_id = 'dddddddd-0000-4000-8000-000000000002'$$)::int,
  0, 'snoozed warning is hidden');
select ok(tests.blocked($$ insert into public.warning_dismissals (workspace_id, client_id, kind, subject_id)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003', 'team_slow_reply', gen_random_uuid()) $$),
  'cannot snooze on an unassigned client');
select ok(tests.blocked($$ insert into public.warning_dismissals (workspace_id, client_id, kind, subject_id, dismissed_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'team_slow_reply', gen_random_uuid(), tests.user_id('owner@northwind.test')) $$),
  'cannot snooze in someone else''s name');
select ok(tests.blocked($$ insert into public.warning_dismissals (workspace_id, client_id, kind, subject_id)
  values ('22222222-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001', 'team_slow_reply', gen_random_uuid()) $$),
  'workspace must match the client');
reset role; select tests.authenticate_as('owner@northwind.test');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001') where subject_id = 'dddddddd-0000-4000-8000-000000000002'$$)::int,
  0, 'a snooze applies to the whole team');
select is(tests.affected($$delete from public.warning_dismissals where subject_id = 'dddddddd-0000-4000-8000-000000000002'$$), 1, 'owner can un-snooze');

-- ---- other tenants ----
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001')$$)::int, 0, 'another workspace sees no warnings');
select is(tests.count($$select * from public.warning_settings where workspace_id = '22222222-0000-4000-8000-000000000001'$$)::int, 0, 'another workspace cannot read thresholds');
select ok(tests.blocked($$ insert into public.warning_settings (workspace_id) values ('22222222-0000-4000-8000-000000000001') on conflict do nothing $$) or
  tests.count($$select * from public.warning_settings where workspace_id = '22222222-0000-4000-8000-000000000001'$$) = 0,
  'another workspace cannot write thresholds');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$select * from public.client_warnings('22222222-0000-4000-8000-000000000001')$$)::int, 0, 'portal users see no warnings');
select is(tests.count($$select * from public.warning_dismissals$$)::int, 0, 'portal users see no snoozes');

select * from finish();
rollback;
