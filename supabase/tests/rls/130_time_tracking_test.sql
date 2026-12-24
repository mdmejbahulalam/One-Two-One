-- Phase 8: time entries, timers, member rates and the project time summary.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Seed: mia (Acme 0001, Lumen 0002) 210 min on Acme; owner 30 non-billable on Acme;
-- leo (Harbor 0003) 60 min; sam (Bluepeak, Quarry) 45 min. Rates: mia 4000, leo 3500.

-- ---- visibility ----
reset role; select tests.authenticate_as('owner@northwind.test');
select is(tests.count('select * from public.time_entries')::int, 4, 'owner sees all Northwind time');
select is(tests.count('select * from public.member_rates')::int, 2, 'owner sees cost rates');
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count('select * from public.time_entries')::int, 3, 'mia sees time on her clients only');
select is(tests.count('select * from public.member_rates')::int, 0, 'members never see cost rates');
reset role; select tests.authenticate_as('leo@northwind.test');
select is(tests.count('select * from public.time_entries')::int, 1, 'leo sees Harbor time only');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count('select * from public.time_entries')::int, 1, 'Bluepeak sees only its own time');
select is(tests.count('select * from public.member_rates')::int, 0, 'Bluepeak sees no Northwind rates');
select ok(tests.blocked($$ update public.time_entries set minutes = 1 where project_id = '55555555-0000-4000-8000-000000000001' $$),
  'another workspace cannot edit Northwind time');
select throws_ok($$ insert into public.time_entries (project_id, user_id, minutes) values
  ('55555555-0000-4000-8000-000000000001', auth.uid(), 10) $$, null, null, 'another workspace cannot log on Northwind projects');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count('select * from public.time_entries')::int, 0, 'portal users see no time');

-- ---- writes ----
reset role; select tests.authenticate_as('leo@northwind.test');
select throws_ok($$ insert into public.time_entries (project_id, minutes) values ('55555555-0000-4000-8000-000000000001', 10) $$,
  '42501', null, 'members cannot log on clients they are not assigned to');
select throws_ok($$ insert into public.time_entries (project_id, user_id, minutes) values
  ('55555555-0000-4000-8000-000000000003', tests.user_id('mia@northwind.test'), 10) $$,
  '42501', null, 'members cannot log time as someone else');
select lives_ok($$ insert into public.time_entries (project_id, task_id, minutes) values
  ('55555555-0000-4000-8000-000000000003', '66666666-0000-4000-8000-000000000006', 15) $$, 'members log their own time');
select is((select client_id::text from public.time_entries where minutes = 15),
  '33333333-0000-4000-8000-000000000003', 'client is derived from the task');
select throws_ok($$ insert into public.time_entries (project_id, minutes) values ('55555555-0000-4000-8000-000000000003', 2000) $$,
  '23514', null, 'more than 24 hours in one entry is rejected');
reset role; select tests.authenticate_as('mia@northwind.test');
select ok(tests.blocked($$ update public.time_entries set note = 'x' where user_id = tests.user_id('owner@northwind.test') $$),
  'members cannot edit others'' entries');
select ok(tests.blocked($$ delete from public.time_entries where user_id = tests.user_id('owner@northwind.test') $$),
  'members cannot delete others'' entries');
select throws_ok($$ update public.time_entries set user_id = tests.user_id('owner@northwind.test') where user_id = auth.uid() $$,
  '42501', null, 'entries keep their author');
select throws_ok($$ insert into public.member_rates (workspace_id, user_id, cost_rate_minor) values
  ('22222222-0000-4000-8000-000000000001', auth.uid(), 1) $$, '42501', null, 'members cannot set rates');
reset role; select tests.authenticate_as('admin@northwind.test');
select lives_ok($$ update public.time_entries set note = 'Edited by admin' where user_id = tests.user_id('mia@northwind.test') $$,
  'admins can edit any entry');
select throws_ok($$ insert into public.member_rates (workspace_id, user_id, cost_rate_minor) values
  ('22222222-0000-4000-8000-000000000001', tests.user_id('owner@bluepeak.test'), 1) $$, '42501', null, 'rates only for members');

-- ---- timers ----
reset role; select tests.authenticate_as('mia@northwind.test');
select isnt(public.start_timer('66666666-0000-4000-8000-000000000001'), null, 'start a timer');
select is(tests.count('select * from public.time_entries where ended_at is null and minutes is null')::int, 1, 'one running timer');
select isnt(public.start_timer('66666666-0000-4000-8000-000000000005'), null, 'start another task');
select is(tests.count('select * from public.time_entries where ended_at is null and minutes is null')::int, 1, 'starting stops the previous timer');
select is((select minutes from public.time_entries where task_id = '66666666-0000-4000-8000-000000000001' and started_at is not null), 1,
  'a stopped timer logs at least one minute');
select isnt(public.stop_timer(), null, 'stop the timer');
select is(public.stop_timer(), null, 'nothing left to stop');
select throws_ok($$ select public.start_timer('66666666-0000-4000-8000-000000000006') $$, 'P0002', null, 'no timer on unassigned tasks');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.start_timer('66666666-0000-4000-8000-000000000001') $$, 'P0002', null, 'no timer on another workspace''s task');

-- ---- summary ----
reset role; select tests.authenticate_as('owner@northwind.test');
select is((select sum(logged_minutes)::int from public.project_time_summary('55555555-0000-4000-8000-000000000001')), 241,
  'summary totals the project (seed 240 incl. project-level + the timer minute)');
select is((select cost_minor::int from public.project_time_summary('55555555-0000-4000-8000-000000000001')
  where task_id = '66666666-0000-4000-8000-000000000002'), 8000, 'owners see cost (120 min at 40.00)');
select is((select logged_minutes::int from public.project_time_summary('55555555-0000-4000-8000-000000000001') where task_id is null),
  30, 'time without a task is its own row');
reset role; select tests.authenticate_as('mia@northwind.test');
select ok((select bool_and(cost_minor is null) from public.project_time_summary('55555555-0000-4000-8000-000000000001')),
  'members never see cost');
reset role; select tests.authenticate_as('leo@northwind.test');
select throws_ok($$ select * from public.project_time_summary('55555555-0000-4000-8000-000000000001') $$, 'P0002', null,
  'no summary for unassigned clients');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select * from public.project_time_summary('55555555-0000-4000-8000-000000000001') $$, 'P0002', null,
  'no summary across workspaces');

select * from finish();
rollback;
