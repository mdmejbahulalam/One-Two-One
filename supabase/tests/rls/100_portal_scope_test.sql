-- Phase 5: client decisions on deliverables and change requests, append-only
-- approvals and events, internal messages, portal notification preferences.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Seed: Acme Bakery (portal@acmebakery.test) has deliverable dddd…0002 shared on project
-- 5555…0001 (accepted proposal 9999…0001) and open change request cccc…0001 (+$450, +7 days).
-- Lumen Dental (portal@lumendental.test) is another Northwind client.

-- ---- deliverable decisions ----
reset role; select tests.authenticate_as('portal@lumendental.test');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'approved', null) $$,
  'P0002', null, 'a portal user cannot decide another client''s deliverable (not found)');

reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'approved', null, 'by phone') $$,
  'P0002', null, 'a member cannot decide on the client''s behalf');
select throws_ok($$ update public.deliverables set status = 'approved' where id = 'dddddddd-0000-4000-8000-000000000002' $$,
  '42501', null, 'a member cannot set a deliverable to approved directly');

reset role; select tests.authenticate_as('admin@northwind.test');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'approved', null) $$,
  '23514', null, 'an admin deciding for the client must give a reason');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000021', 'approved', null) $$,
  'P0002', null, 'a portal user cannot decide another workspace''s deliverable');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'changes_requested', '  ') $$,
  '23514', null, 'requesting changes needs a comment');
select is(public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'changes_requested', 'Add a recipe card.')
            ->> 'revisions_used', '1', 'requesting changes uses a revision');
select is((select status::text from public.deliverables where id = 'dddddddd-0000-4000-8000-000000000002'),
  'changes_requested', 'the deliverable moves to changes requested');
select is((select decided_by_kind::text || ':' || comment from public.approvals
            where deliverable_id = 'dddddddd-0000-4000-8000-000000000002' order by created_at desc limit 1),
  'client:Add a recipe card.', 'the client''s decision is recorded');
select throws_ok($$ select public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'approved', null) $$,
  '23514', null, 'a deliverable is decided once per share');

-- the revision limit comes from the accepted proposal behind the project
reset role;
set local session_replication_role = replica; -- fixture only: the accepted proposal is frozen
update public.proposals set revision_limit = 0 where id = '99999999-0000-4000-8000-000000000001';
set local session_replication_role = origin;
update public.deliverables set status = 'qc_pending' where id = 'dddddddd-0000-4000-8000-000000000002';
select tests.authenticate_as('admin@northwind.test');
update public.deliverables set status = 'qc_passed' where id = 'dddddddd-0000-4000-8000-000000000002';
update public.deliverables set status = 'shared' where id = 'dddddddd-0000-4000-8000-000000000002';
select is(public.decide_deliverable('dddddddd-0000-4000-8000-000000000002', 'changes_requested', 'Shorter intro.',
                                    'Client asked by phone on 3 March') ->> 'over_limit',
  'true', 'past the contracted revisions the result says so (prompts a change request)');
select is((select decided_by_kind::text || ':' || on_behalf_reason from public.approvals
            where deliverable_id = 'dddddddd-0000-4000-8000-000000000002' and decided_by_kind = 'member'),
  'member:Client asked by phone on 3 March', 'an on-behalf decision keeps the reason');
select ok(exists (select 1 from public.audit_logs where action = 'deliverable.changes_requested'
                   and entity_id = 'dddddddd-0000-4000-8000-000000000002'), 'deliverable decisions are audited');

-- ---- approvals are append-only and cannot be written directly ----
reset role; select tests.authenticate_as('owner@northwind.test');
select ok(tests.blocked($$ insert into public.approvals (client_id, subject_type, deliverable_id, decision, decided_by_kind)
                           values ('33333333-0000-4000-8000-000000000001', 'deliverable',
                                   'dddddddd-0000-4000-8000-000000000001', 'approved', 'client') $$),
  'nobody inserts approvals directly');
select ok(tests.blocked($$ update public.approvals set comment = 'edited' where deliverable_id = 'dddddddd-0000-4000-8000-000000000001' $$),
  'approvals cannot be edited');
select ok(tests.blocked($$ delete from public.approvals where deliverable_id = 'dddddddd-0000-4000-8000-000000000001' $$),
  'approvals cannot be deleted');
reset role;
select throws_ok($$ update public.approvals set comment = 'edited' where deliverable_id = 'dddddddd-0000-4000-8000-000000000001' $$,
  '42501', null, 'not even by the database owner (append-only trigger)');

-- ---- change requests ----
reset role; select tests.authenticate_as('portal@lumendental.test');
select throws_ok($$ select public.decide_change_request('cccccccc-0000-4000-8000-000000000001', 'approved', null) $$,
  'P0002', null, 'a portal user cannot decide another client''s change request');
select throws_ok($$ select public.withdraw_change_request('cccccccc-0000-4000-8000-000000000001') $$,
  'P0002', null, 'or withdraw it');

reset role; select tests.authenticate_as('portal@acmebakery.test');
select ok(tests.blocked($$ update public.change_requests set status = 'approved' where id = 'cccccccc-0000-4000-8000-000000000001' $$),
  'a direct update cannot approve');
select isnt(public.decide_change_request('cccccccc-0000-4000-8000-000000000001', 'approved', 'Go ahead'), null,
  'the client approves the change request; a draft invoice is returned');
select is((select status::text from public.change_requests where id = 'cccccccc-0000-4000-8000-000000000001'),
  'approved', 'the change request is approved');
select is((select event || ':' || actor_kind from public.change_request_events
            where change_request_id = 'cccccccc-0000-4000-8000-000000000001' order by created_at desc, event limit 1),
  'approved:client', 'the transition is logged with the client as actor');
select throws_ok($$ select public.decide_change_request('cccccccc-0000-4000-8000-000000000001', 'rejected', null) $$,
  '23514', null, 'a decided change request cannot be decided again');

reset role;
select is((select end_date - current_date from public.projects where id = '55555555-0000-4000-8000-000000000001'),
  337, 'the project end date moves out by the date delta (330 + 7 days)');
select is((select i.status::text || ':' || it.amount_minor || ':' || i.total_minor
             from public.invoice_items it join public.invoices i on i.id = it.invoice_id
            where it.change_request_id = 'cccccccc-0000-4000-8000-000000000001'),
  'draft:45000:' || (select total_minor from public.invoices i join public.invoice_items it on it.invoice_id = i.id
                      where it.change_request_id = 'cccccccc-0000-4000-8000-000000000001'),
  'the fee delta lands on a draft invoice');
select ok(exists (select 1 from public.activities where subject like '%end date moved out 7 days by CR-%'),
  'the date shift is on the client timeline');

select tests.authenticate_as('portal@acmebakery.test');
select ok(tests.blocked($$ update public.change_request_events set event = 'rejected'
                           where change_request_id = 'cccccccc-0000-4000-8000-000000000001' $$),
  'change request events cannot be edited');

-- client raises and withdraws their own request; cannot withdraw a team request
insert into public.change_requests (client_id, title, fee_delta_minor, requested_by_kind, requested_by)
values ('33333333-0000-4000-8000-000000000001', 'Portal ask', 10000, 'client', tests.user_id('portal@acmebakery.test'));
select lives_ok($$ select public.withdraw_change_request((select id from public.change_requests where title = 'Portal ask')) $$,
  'the client withdraws their own open request');
reset role; select tests.authenticate_as('owner@northwind.test');
insert into public.change_requests (client_id, title, requested_by_kind, requested_by)
values ('33333333-0000-4000-8000-000000000001', 'Team ask', 'team', tests.user_id('owner@northwind.test'));
select throws_ok($$ select public.decide_change_request((select id from public.change_requests where title = 'Team ask'), 'approved', null) $$,
  '23514', null, 'an owner approving for the client must give a reason');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select throws_ok($$ select public.withdraw_change_request((select id from public.change_requests where title = 'Team ask')) $$,
  '42501', null, 'the client cannot withdraw a request the team raised');
select lives_ok($$ select public.decide_change_request((select id from public.change_requests where title = 'Team ask'), 'rejected', 'Not now') $$,
  'the client rejects it instead');
reset role;
select is((select count(*) from public.invoice_items it join public.change_requests c on c.id = it.change_request_id
            where c.title = 'Team ask'), 0::bigint, 'a rejected request adds nothing to an invoice');

-- ---- internal messages never reach the portal ----
reset role; select tests.authenticate_as('mia@northwind.test');
insert into public.messages (client_id, author_id, author_kind, body, visibility)
values ('33333333-0000-4000-8000-000000000001', tests.user_id('mia@northwind.test'), 'member', 'Internal: margin is thin', 'internal');
select throws_ok($$ update public.messages set visibility = 'client' where body = 'Internal: margin is thin' $$,
  '23514', null, 'an internal message cannot be made client-visible later');
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count($$ select 1 from public.messages where body = 'Internal: margin is thin' $$), 0::bigint,
  'the portal user cannot see internal messages');
select ok(tests.blocked($$ insert into public.messages (client_id, author_id, author_kind, body, visibility)
                           values ('33333333-0000-4000-8000-000000000001', tests.user_id('portal@acmebakery.test'),
                                   'client', 'sneaky', 'internal') $$),
  'the portal user cannot post an internal message');

-- ---- portal users manage only their own notification preferences ----
select lives_ok($$ insert into public.notification_preferences (workspace_id, user_id, event, channel)
                   values ('22222222-0000-4000-8000-000000000001', tests.user_id('portal@acmebakery.test'),
                           'message.posted', 'email') $$,
  'a portal user sets their own preference');
select ok(tests.blocked($$ insert into public.notification_preferences (workspace_id, user_id, event, channel)
                           values ('22222222-0000-4000-8000-000000000001', tests.user_id('mia@northwind.test'),
                                   'deliverable.shared', 'off') $$),
  'but not someone else''s');

select * from finish();
rollback;
