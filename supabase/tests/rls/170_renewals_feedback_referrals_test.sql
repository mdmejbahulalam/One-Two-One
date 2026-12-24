-- Phase 12: renewals, feedback and referrals — isolation, RPCs and guards.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Northwind 2222…0001: Acme 3333…0001 (mia, portal@acmebakery.test, renews in 21 days),
-- Harbor …0003 (leo, portal@harborbikes.test, renews in 10 days). Bluepeak is the other workspace.

-- ================================================================ renewals ====
select tests.authenticate_as('owner@northwind.test');
select lives_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000001', 'renewed', current_date + 386, 300000, 'Signed for another year') $$,
  'owner records a renewal');
select is((select renewal_date from public.clients where id = '33333333-0000-4000-8000-000000000001'), current_date + 386,
  'the renewal date moves forward');
select is((select monthly_value_minor from public.clients where id = '33333333-0000-4000-8000-000000000001'), 300000::bigint,
  'the monthly value is updated');
select is((select previous_date from public.client_renewals where client_id = '33333333-0000-4000-8000-000000000001'), current_date + 21,
  'history keeps the previous date');
select throws_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000001', 'renewed', current_date + 100, null, '') $$,
  '23514', null, 'the new date must be after the current one');
select throws_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000003', 'renewed', app.ws_today('22222222-0000-4000-8000-000000000001'), null, '') $$,
  '23514', null, 'the new date must be after today');
select lives_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000006', 'ended', null, null, 'Budget cut') $$,
  'owner records that a client did not renew');
select is((select status::text from public.clients where id = '33333333-0000-4000-8000-000000000006'), 'ended', 'the client is ended');
select is((select renewal_date from public.clients where id = '33333333-0000-4000-8000-000000000006'), null::date, 'its renewal date is cleared');
select ok(tests.blocked($$ insert into public.client_renewals (workspace_id, client_id, outcome) values
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'ended') $$),
  'history is written only by record_renewal');
select is(tests.count($$select * from public.audit_logs where action = 'renewal.recorded'$$)::int, 2, 'renewals are audited');

reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$select * from public.client_renewals$$)::int, 1, 'members read renewals of their clients only');
select throws_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000001', 'ended', null, null, '') $$,
  'P0002', null, 'members cannot record renewals');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$select * from public.client_renewals$$)::int, 0, 'portal users do not see renewals');

reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.client_renewals$$)::int, 0, 'another workspace sees no renewals');
select throws_ok($$ select public.record_renewal('33333333-0000-4000-8000-000000000003', 'ended', null, null, '') $$,
  'P0002', null, 'another workspace cannot record a renewal');

-- reminders: Harbor renews in 10 days (Acme was moved a year out).
reset role;
select ok(app.renewal_reminders() >= 1, 'the reminder job runs');
select is(tests.count($$select * from public.notifications where kind = 'renewal.due' and entity_id = '33333333-0000-4000-8000-000000000003'
  and user_id = tests.user_id('leo@northwind.test')$$)::int, 1, 'the assigned member is reminded');
select app.renewal_reminders();
select is(tests.count($$select * from public.notifications where kind = 'renewal.due' and entity_id = '33333333-0000-4000-8000-000000000003'
  and user_id = tests.user_id('leo@northwind.test')$$)::int, 1, 'reminders are sent once per step');
select is(tests.count($$select * from public.notifications where kind = 'renewal.due' and entity_id = '33333333-0000-4000-8000-000000000001'$$)::int, 0,
  'no reminder for a renewal more than 30 days away');
select ok(has_function_privilege('authenticated', 'public.job_renewal_reminders()', 'execute') = false,
  'signed-in users cannot run the job');

-- ================================================================ feedback ====
select tests.authenticate_as('mia@northwind.test');
select lives_ok($$ insert into public.feedback_requests (workspace_id, client_id, requested_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', tests.user_id('mia@northwind.test')) $$,
  'a member asks their client for feedback');
select throws_ok($$ insert into public.feedback_requests (workspace_id, client_id, requested_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', tests.user_id('mia@northwind.test')) $$,
  '23505', null, 'one open request per client');
select ok(tests.blocked($$ insert into public.feedback_requests (workspace_id, client_id, requested_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003', tests.user_id('mia@northwind.test')) $$),
  'members cannot ask clients they are not assigned to');
select ok(tests.blocked($$ insert into public.feedback_requests (workspace_id, client_id, requested_by, score, responded_at)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002', tests.user_id('mia@northwind.test'), 10, now()) $$),
  'the team cannot answer for the client');

reset role;
select is(tests.count($$select * from public.notifications where kind = 'feedback.requested'
  and user_id = tests.user_id('portal@acmebakery.test')$$)::int, 1, 'the client''s portal users are asked');

select tests.authenticate_as('portal@harborbikes.test');
select is(tests.count($$select * from public.feedback_requests$$)::int, 0, 'other clients'' portal users see nothing');
select throws_ok($$ select public.answer_feedback((select id from public.feedback_requests limit 1), 5, null) $$,
  'P0002', null, 'other clients cannot answer');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$select * from public.feedback_requests$$)::int, 1, 'the client sees its request');
select ok(tests.blocked($$ update public.feedback_requests set score = 10, responded_at = now() $$),
  'answers go only through answer_feedback');
select throws_ok($$ select public.answer_feedback((select id from public.feedback_requests limit 1), 11, null) $$,
  '23514', null, 'the score is 0 to 10');
select lives_ok($$ select public.answer_feedback((select id from public.feedback_requests limit 1), 9, 'Great results') $$,
  'the client answers');
select throws_ok($$ select public.answer_feedback((select id from public.feedback_requests limit 1), 3, null) $$,
  '23514', null, 'a request is answered once');

reset role;
select is((select score from public.feedback_requests where client_id = '33333333-0000-4000-8000-000000000001'), 9::smallint, 'the score is stored');
select is(tests.count($$select * from public.notifications where kind = 'feedback.received'
  and user_id = tests.user_id('mia@northwind.test')$$)::int, 1, 'the client''s team is told');

select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.feedback_requests$$)::int, 0, 'another workspace sees no feedback');

reset role; select tests.authenticate_as('owner@northwind.test');
select is(tests.affected($$delete from public.feedback_requests$$), 0, 'answered feedback cannot be deleted');

-- =============================================================== referrals ====
reset role; select tests.authenticate_as('portal@acmebakery.test');
select lives_ok($$ insert into public.referrals (workspace_id, client_id, referred_name, referred_email, referred_company, note, submitted_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Dana Fox', 'dana@foxflowers.example',
          'Fox Flowers', 'Needs local SEO', tests.user_id('portal@acmebakery.test')) $$,
  'a client refers a business');
select ok(tests.blocked($$ insert into public.referrals (workspace_id, client_id, referred_name, submitted_by)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003', 'X', tests.user_id('portal@acmebakery.test')) $$),
  'a portal user cannot refer for another client');
select ok(tests.blocked($$ insert into public.referrals (workspace_id, client_id, referred_name, submitted_by, status)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'X', tests.user_id('portal@acmebakery.test'), 'won') $$),
  'new referrals start as new');
select is(tests.affected($$update public.referrals set status = 'won'$$), 0, 'portal users cannot change the status');

reset role;
select is(tests.count($$select * from public.notifications where kind = 'referral.received'
  and user_id = tests.user_id('owner@northwind.test')$$)::int, 1, 'owners/admins are told');

select tests.authenticate_as('portal@harborbikes.test');
select is(tests.count($$select * from public.referrals$$)::int, 0, 'other clients do not see the referral');

reset role; select tests.authenticate_as('leo@northwind.test');
select is(tests.count($$select * from public.referrals$$)::int, 0, 'members not assigned to the referring client do not see it');
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count($$select * from public.referrals$$)::int, 1, 'members assigned to the referring client see it');
select is(tests.affected($$update public.referrals set status = 'lost'$$), 0, 'members cannot change the status');
select throws_ok($$ select public.convert_referral((select id from public.referrals limit 1)) $$,
  'P0002', null, 'members cannot convert');

reset role; select tests.authenticate_as('owner@bluepeak.test');
select is(tests.count($$select * from public.referrals$$)::int, 0, 'another workspace sees no referrals');

reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ update public.referrals set referred_name = 'Someone else' $$,
  '23514', null, 'only the status can be edited');
create temp table lead (id uuid) on commit drop;
grant all on lead to authenticated;
select lives_ok($$ insert into lead select public.convert_referral((select id from public.referrals limit 1)) $$,
  'owner converts the referral');
select is((select status::text from public.clients where id = (select id from lead)), 'lead', 'a lead client is created');
select is((select name from public.clients where id = (select id from lead)), 'Fox Flowers', 'named after the company');
select is((select status::text from public.referrals limit 1), 'contacted', 'the referral moves to contacted');
select is(public.convert_referral((select id from public.referrals limit 1)), (select id from lead), 'converting again returns the same lead');
select is(tests.affected($$update public.referrals set status = 'won'$$), 1, 'owner changes the status');

select * from finish();
rollback;
