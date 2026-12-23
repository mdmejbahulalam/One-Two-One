-- Database-enforced business rules: deliverable QC, locked contracts, derived
-- invoice status, numbering, change-request history, plan limits.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- ---- Deliverable QC (dddd…03 is qc_pending, authored by Mia) ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ update public.deliverables set status = 'shared' where id = 'dddddddd-0000-4000-8000-000000000003' $$,
  '42501', null, 'a deliverable cannot be shared before passing QC');
select throws_ok($$ update public.deliverables set status = 'qc_passed' where id = 'dddddddd-0000-4000-8000-000000000003' $$,
  '42501', null, 'the author cannot pass their own QC');
select throws_ok($$ insert into public.deliverables (project_id, title, url, status)
                    values ('55555555-0000-4000-8000-000000000001', 'Sneaky', 'https://x.example', 'shared') $$,
  '42501', null, 'new deliverables cannot start as shared');
select throws_ok($$ insert into public.deliverable_reviews (deliverable_id, reviewer_id, decision)
                    values ('dddddddd-0000-4000-8000-000000000003', tests.user_id('mia@northwind.test'), 'pass') $$,
  '42501', null, 'the author cannot record a QC review of their own deliverable');

reset role; select tests.authenticate_as('admin@northwind.test');
select is(tests.affected($$ update public.deliverables set status = 'qc_passed' where id = 'dddddddd-0000-4000-8000-000000000003' $$),
  1, 'a different team member can pass QC');
select is((select qc_by from public.deliverables where id = 'dddddddd-0000-4000-8000-000000000003'),
  tests.user_id('admin@northwind.test'), 'QC reviewer is recorded from the session, not the client');
select is(tests.affected($$ update public.deliverables set status = 'shared' where id = 'dddddddd-0000-4000-8000-000000000003' $$),
  1, 'a QC-passed deliverable can be shared');
select throws_ok($$ update public.deliverables set status = 'draft' where id = 'dddddddd-0000-4000-8000-000000000001' $$,
  '42501', null, 'an approved deliverable is final');

-- ---- Locked contract ----
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ update public.contracts set body_snapshot = '{"title": "changed"}' where id = 'eeeeeeee-0000-4000-8000-000000000501' $$,
  '42501', null, 'a locked contract''s body cannot change');
select throws_ok($$ update public.contracts set locked_at = null where id = 'eeeeeeee-0000-4000-8000-000000000501' $$,
  '42501', null, 'a contract cannot be unlocked');
select is(tests.affected($$ update public.contracts set signed_pdf_path = 'x/y/signed.pdf' where id = 'eeeeeeee-0000-4000-8000-000000000501' $$),
  1, 'non-body fields of a locked contract (signed PDF path) can be set');

-- ---- Invoices: status derived from payments ----
select throws_ok($$ update public.invoices set status = 'paid' where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  '42501', null, 'paid status cannot be set by hand');
select throws_ok($$ update public.invoices set amount_paid_minor = 1 where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  '42501', null, 'amount paid cannot be set by hand');
select throws_ok($$ insert into public.payments (invoice_id, amount_minor, currency) values ('aaaaaaaa-0000-4000-8000-000000000001', 100, 'USD') $$,
  '23514', null, 'payments cannot be recorded on a draft invoice');
select throws_ok($$ insert into public.payments (invoice_id, amount_minor, currency) values ('aaaaaaaa-0000-4000-8000-000000000002', 100, 'EUR') $$,
  '23514', null, 'payment currency must match the invoice');
select lives_ok($$ insert into public.payments (invoice_id, amount_minor, currency, method) values ('aaaaaaaa-0000-4000-8000-000000000002', 100000, 'USD', 'bank') $$,
  'owner records a partial payment');
select is((select status::text from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000002'), 'partial', 'status becomes partial');
select lives_ok($$ insert into public.payments (invoice_id, amount_minor, currency) values ('aaaaaaaa-0000-4000-8000-000000000002', 150000, 'USD') $$,
  'owner records the rest');
select is((select status::text || '/' || amount_paid_minor from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'paid/250000', 'status becomes paid and amount paid is the sum');
select throws_ok($$ update public.invoices set status = 'void' where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  '42501', null, 'a paid invoice cannot be voided');
select throws_ok($$ update public.invoices set notes = 'x' where id = 'aaaaaaaa-0000-4000-8000-000000000006' $$,
  '42501', null, 'a void invoice is final');
select throws_ok($$ insert into public.payments (invoice_id, amount_minor, currency, method) values ('aaaaaaaa-0000-4000-8000-000000000005', 100, 'USD', 'stripe') $$,
  '42501', null, 'stripe payments can only come from the webhook');
select ok(tests.blocked($$ delete from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$),
  'a sent invoice cannot be deleted (void instead)');

-- ---- Numbering ----
select lives_ok($$ insert into public.invoices (client_id, due_date) values ('33333333-0000-4000-8000-000000000001', current_date + 14) $$,
  'owner creates a draft invoice');
select is((select max(number) from public.invoices where workspace_id = '22222222-0000-4000-8000-000000000001'),
  'INV-0007', 'invoice numbers continue per workspace');

-- ---- Change request history ----
select throws_ok($$ update public.change_requests set status = 'approved'
                    where id = 'cccccccc-0000-4000-8000-000000000001' $$,
  '42501', null, 'a direct status update cannot approve (no approval record)');
select lives_ok($$ select public.decide_change_request('cccccccc-0000-4000-8000-000000000001', 'approved', null, 'Client approved on call') $$,
  'owner approves a change request on the client''s behalf');
select is((select event || ':' || from_status || '>' || to_status || ':' || actor_kind
           from public.change_request_events where change_request_id = 'cccccccc-0000-4000-8000-000000000001'
           order by created_at desc, event limit 1),
  'approved:open>approved:member', 'the transition is recorded as an append-only event');
select throws_ok($$ update public.change_requests set status = 'rejected' where id = 'cccccccc-0000-4000-8000-000000000001' $$,
  '42501', null, 'a decided change request cannot be decided again');

-- ---- Scope integrity ----
select throws_ok($$ insert into public.tasks (project_id, milestone_id, title)
                    values ('55555555-0000-4000-8000-000000000001', '56565656-0000-4000-8000-000000000004', 'x') $$,
  '23514', null, 'a task''s milestone must belong to the same project');
select throws_ok($$ update public.clients set workspace_id = '22222222-0000-4000-8000-000000000002' where id = '33333333-0000-4000-8000-000000000001' $$,
  '42501', null, 'a client cannot be moved to another workspace');

-- ---- Plan limits (Bluepeak downgraded to Free: 3 clients, 1 seat) ----
reset role;
update public.subscriptions set plan_id = 'free' where workspace_id = '22222222-0000-4000-8000-000000000002';
select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000002', 'Fourth client') $$,
  'P0001', null, 'creating a client beyond the plan limit raises PLAN_LIMIT');
select is(tests.count('select 1 from public.clients'), 3::bigint, 'downgrading never deletes data');
select is(tests.affected($$ update public.clients set deleted_at = now() where name = 'Tidewater Kayaks' $$), 1,
  'owner can move a client to Trash');
select lives_ok($$ insert into public.clients (workspace_id, name) values ('22222222-0000-4000-8000-000000000002', 'Replacement') $$,
  'trashed clients do not count toward the limit');
select throws_ok($$ update public.clients set deleted_at = null where name = 'Tidewater Kayaks' $$,
  'P0001', null, 'restoring from Trash is also limited');

select * from finish();
rollback;
