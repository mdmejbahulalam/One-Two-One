-- Phase 11: client reports — snapshot, owner/admin writes, frozen after send, portal sees sent only.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Northwind 2222…0001. Acme 3333…0001 (mia, portal@acmebakery.test), Harbor …0003 (leo).
reset role;
update public.tasks set status = 'done', completed_at = now() - interval '3 days', visibility = 'client'
  where id = '66666666-0000-4000-8000-000000000001';
update public.tasks set status = 'done', completed_at = now() - interval '2 days', visibility = 'internal'
  where id = '66666666-0000-4000-8000-000000000004';
update public.tasks set status = 'todo', visibility = 'client', due_date = current_date + 10
  where id = '66666666-0000-4000-8000-000000000002';

-- ---- owner generates ----
select tests.authenticate_as('owner@northwind.test');
create temp table r (id uuid) on commit drop;
grant all on r to authenticated;
select lives_ok($$ insert into r select public.generate_report('33333333-0000-4000-8000-000000000001', current_date - 30, current_date) $$,
  'owner generates a report');
select is((select status::text from public.client_reports where id = (select id from r)), 'draft', 'a new report is a draft');
select is((select (data -> 'tasks_done' ->> 'count')::int from public.client_reports where id = (select id from r)), 2,
  'every completed task is counted');
select is((select jsonb_array_length(data -> 'tasks_done' -> 'items') from public.client_reports where id = (select id from r)), 1,
  'only client-visible tasks are listed');
select is((select data -> 'tasks_done' -> 'items' -> 0 ->> 'title' from public.client_reports where id = (select id from r)), 'Fix crawl errors',
  'the listed task is the client-visible one');
select is((select (data -> 'time' ->> 'minutes')::int from public.client_reports where id = (select id from r)), 240,
  'tracked minutes for the period');
select ok((select data -> 'upcoming' @> '[{"title": "Write 4 blog posts"}]' from public.client_reports where id = (select id from r)),
  'open client-visible tasks due after the period are upcoming');
select is((select title from public.client_reports where id = (select id from r)) like 'Report for %', true, 'default title');
select lives_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date - 30, current_date) $$,
  'generating again refreshes the draft');
select is(tests.count($$select * from public.client_reports where client_id = '33333333-0000-4000-8000-000000000001'$$)::int, 1,
  'one report per client and period');
select throws_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date, current_date - 1) $$,
  '23514', null, 'the end must not be before the start');
select throws_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date + 1, current_date + 2) $$,
  '23514', null, 'the period cannot start in the future');
select is(tests.affected($$update public.client_reports set summary = 'A good month.', title = 'March' where id = (select id from r)$$), 1,
  'owner edits title and summary of a draft');
select throws_ok($$ update public.client_reports set data = '{}' where id = (select id from r) $$,
  '23514', null, 'the snapshot cannot be edited directly');
select ok(tests.blocked($$ insert into public.client_reports (workspace_id, client_id, period_start, period_end, title)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', current_date - 5, current_date, 'x') $$),
  'reports are created only through generate_report');

-- ---- portal cannot see drafts ----
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$select * from public.client_reports$$)::int, 0, 'portal users do not see drafts');

-- ---- member: reads assigned clients, writes nothing ----
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$select * from public.client_reports where client_id = '33333333-0000-4000-8000-000000000001'$$)::int, 1,
  'members read reports of their clients');
select throws_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date - 7, current_date) $$,
  'P0002', null, 'members cannot generate');
select is(tests.affected($$update public.client_reports set summary = 'x'$$), 0, 'members cannot edit');
select throws_ok($$ select public.send_report((select id from r)) $$, 'P0002', null, 'members cannot send');
select throws_ok($$ update public.clients set monthly_reports = true where id = '33333333-0000-4000-8000-000000000001' $$,
  '42501', null, 'members cannot switch monthly reports on');
reset role; select tests.authenticate_as('leo@northwind.test');
select is(tests.count($$select * from public.client_reports$$)::int, 0, 'members do not see unassigned clients'' reports');

-- ---- send ----
reset role; select tests.authenticate_as('owner@northwind.test');
select lives_ok($$ select public.send_report((select id from r)) $$, 'owner sends');
select is((select status::text from public.client_reports where id = (select id from r)), 'sent', 'the report is sent');
select is(tests.affected($$update public.client_reports set summary = 'changed' where id = (select id from r)$$), 0,
  'a sent report cannot be edited');
select is(tests.affected($$delete from public.client_reports where id = (select id from r)$$), 0, 'a sent report cannot be deleted');
select throws_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date - 30, current_date) $$,
  '23514', null, 'a sent report cannot be refreshed');
select throws_ok($$ select public.send_report((select id from r)) $$, '23514', null, 'a report is sent once');
select is(tests.count($$select * from public.audit_logs where entity_id = (select id from r) and action in ('report.generated', 'report.sent')$$)::int, 3,
  'generating and sending are audited');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$select * from public.client_reports$$)::int, 1, 'portal users see their client''s sent report');
select is(tests.count($$select * from public.notifications where kind = 'report.sent'$$)::int, 1, 'portal users are notified');
reset role; select tests.authenticate_as('portal@harborbikes.test');
select is(tests.count($$select * from public.client_reports$$)::int, 0, 'other clients'' portal users see nothing');

-- ---- other workspace ----
reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.client_reports$$)::int, 0, 'another workspace sees no reports');
select throws_ok($$ select public.generate_report('33333333-0000-4000-8000-000000000001', current_date - 7, current_date) $$,
  'P0002', null, 'another workspace cannot generate for this client');

-- ---- monthly job ----
reset role;
update public.clients set monthly_reports = true where id = '33333333-0000-4000-8000-000000000003';
select is(app.draft_monthly_reports(), 1, 'the job drafts last month for opted-in clients');
select is(app.draft_monthly_reports(), 0, 'the job is idempotent');
select is((select period_end from public.client_reports where client_id = '33333333-0000-4000-8000-000000000003'),
  (date_trunc('month', app.ws_today('22222222-0000-4000-8000-000000000001'))::date - 1), 'the draft covers last month');
select is(tests.count($$select * from public.notifications where kind = 'report.drafted'$$)::int > 0, true, 'owners/admins are told');
select ok(has_function_privilege('authenticated', 'public.job_draft_monthly_reports()', 'execute') = false,
  'signed-in users cannot run the job');

select * from finish();
rollback;
