-- Phase 6: invoice totals and lifecycle, payments, recurring date math, jobs, reminders,
-- notifications and preferences, dashboard widgets, purge.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Seed: Northwind invoices aaaa…0001 (Acme draft), …0002 (Acme sent), …0003 (Lumen partial),
-- …0004 (Harbor paid), …0005 (Acme overdue), …0006 (void); Bluepeak …0021 (partial).

-- ---- members see no money ----
reset role; select tests.authenticate_as('mia@northwind.test');
select is(tests.count('select * from public.invoices'), 0::bigint, 'a member sees no invoices');
select is(tests.count('select * from public.invoice_items'), 0::bigint, 'a member sees no invoice lines');
select is(tests.count('select * from public.payments'), 0::bigint, 'a member sees no payments');
select is(tests.count('select * from public.invoice_schedules'), 0::bigint, 'a member sees no schedules');
select is(public.dashboard_tiles('22222222-0000-4000-8000-000000000001') ->> 'unpaid_minor', null,
  'a member gets no unpaid total on the dashboard');
select is(public.dashboard_tiles('22222222-0000-4000-8000-000000000001') ->> 'mrr_minor', null,
  'a member gets no MRR on the dashboard');
select is(tests.count($$ select * from public.dashboard_invoices_due('22222222-0000-4000-8000-000000000001') $$), 0::bigint,
  'a member gets no invoices due');

-- ---- portal users see only their own sent invoices ----
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count('select * from public.invoices'), 2::bigint, 'the Acme portal user sees its two sent invoices');
select is(tests.count($$ select * from public.invoices where status = 'draft' $$), 0::bigint, 'drafts stay hidden');
select is(tests.count($$ select * from public.invoices where client_id <> '33333333-0000-4000-8000-000000000001' $$), 0::bigint,
  'no other client''s invoice is visible');
select is(tests.count($$ select * from public.payments where client_id <> '33333333-0000-4000-8000-000000000001' $$), 0::bigint,
  'no other client''s payment is visible');

-- ---- totals follow lines and tax ----
reset role; select tests.authenticate_as('admin@northwind.test');
insert into public.invoices (id, workspace_id, client_id, number, due_date, currency, tax_rate_bps)
values ('aaaaaaaa-0000-4000-8000-000000000101', '22222222-0000-4000-8000-000000000001',
        '33333333-0000-4000-8000-000000000001', null, current_date + 7, 'USD', 2000);
select throws_ok($$ update public.invoices set status = 'sent' where id = 'aaaaaaaa-0000-4000-8000-000000000101' $$,
  '23514', null, 'an invoice without lines cannot be sent');
insert into public.invoice_items (workspace_id, client_id, invoice_id, position, description, quantity, unit_price_minor, amount_minor)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001',
        'aaaaaaaa-0000-4000-8000-000000000101', 1, 'Audit', 2, 1050, 1);
select is((select amount_minor from public.invoice_items where invoice_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  2100::bigint, 'the line amount is quantity × unit price, whatever the client sent');
select is((select array[subtotal_minor, tax_minor, total_minor] from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  array[2100, 420, 2520]::bigint[], 'subtotal, 20% tax and total follow the lines');
update public.invoices set tax_rate_bps = 1000 where id = 'aaaaaaaa-0000-4000-8000-000000000101';
select is((select array[tax_minor, total_minor] from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  array[210, 2310]::bigint[], 'changing the tax rate recomputes tax and total');
select throws_ok($$ update public.invoices set status = 'void' where id = 'aaaaaaaa-0000-4000-8000-000000000101' $$,
  '23514', null, 'a draft is deleted, not voided');

-- ---- sending ----
update public.invoices set status = 'sent' where id = 'aaaaaaaa-0000-4000-8000-000000000101';
select isnt((select sent_at from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'), null, 'sending stamps sent_at');
reset role;
select is((select count(*) from public.email_outbox where idempotency_key like 'invoice-sent:aaaaaaaa-0000-4000-8000-000000000101:%'
            and template = 'invoice.sent'), 1::bigint, 'sending queues the invoice email to the client contact');
select ok(exists (select 1 from public.notifications where user_id = tests.user_id('portal@acmebakery.test')
                   and kind = 'invoice.sent' and entity_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  'the client''s portal user is notified');
select ok(not exists (select 1 from public.notifications where user_id = tests.user_id('admin@northwind.test')
                       and kind = 'invoice.sent' and entity_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  'the admin who sent it is not notified of their own action');
select tests.authenticate_as('admin@northwind.test');
select throws_ok($$ update public.invoices set due_date = current_date + 30 where id = 'aaaaaaaa-0000-4000-8000-000000000101' $$,
  '42501', null, 'a sent invoice cannot be edited');
select ok(tests.blocked($$ insert into public.invoice_items (workspace_id, client_id, invoice_id, description, unit_price_minor, amount_minor)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000101', 'Extra', 100, 100) $$),
  'lines cannot be added to a sent invoice');

-- ---- payments ----
select throws_ok($$ insert into public.payments (workspace_id, client_id, invoice_id, amount_minor, currency)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000101', 5000, 'USD') $$,
  '23514', null, 'a payment cannot exceed the amount due');
insert into public.payments (workspace_id, client_id, invoice_id, amount_minor, currency, reference)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000101', 1000, 'USD', 'BACS 1');
select is((select status::text || ':' || amount_paid_minor from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  'partial:1000', 'a part payment makes the invoice partial');
insert into public.payments (workspace_id, client_id, invoice_id, amount_minor, currency, reference)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000101', 1310, 'USD', 'BACS 2');
select is((select status::text from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'), 'paid', 'the rest makes it paid');
select ok(tests.blocked($$ update public.payments set amount_minor = 1 where invoice_id = 'aaaaaaaa-0000-4000-8000-000000000101' $$),
  'payments cannot be changed');
select throws_ok($$ update public.invoices set status = 'void' where id = 'aaaaaaaa-0000-4000-8000-000000000101' $$,
  '42501', null, 'a paid invoice cannot be voided');
reset role;
select ok(exists (select 1 from public.notifications where user_id = tests.user_id('owner@northwind.test')
                   and kind = 'invoice.paid' and entity_id = 'aaaaaaaa-0000-4000-8000-000000000101'),
  'the owner is notified when an invoice is paid');
select is((select count(*) from public.audit_logs where entity_id = 'aaaaaaaa-0000-4000-8000-000000000101'
            and action in ('invoice.sent', 'payment.recorded') and actor_id = tests.user_id('admin@northwind.test')),
  3::bigint, 'sending and both payments are audited with the actor');
select tests.authenticate_as('portal@acmebakery.test');
select is((select status::text from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000101'), 'paid',
  'the client sees the invoice as paid');
select ok(tests.blocked($$ insert into public.payments (workspace_id, client_id, invoice_id, amount_minor, currency)
  values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 100, 'USD') $$),
  'a portal user cannot record a payment');

-- ---- recurring date math ----
reset role;
select is(app.next_run_date('2027-01-31', 'monthly', 31), '2027-02-28'::date, 'Jan 31 → Feb 28');
select is(app.next_run_date('2027-02-28', 'monthly', 31), '2027-03-31'::date, 'the anchor day comes back after February');
select is(app.next_run_date('2028-01-31', 'monthly', 31), '2028-02-29'::date, 'leap years use Feb 29');
select is(app.next_run_date('2027-11-30', 'quarterly', 30), '2028-02-29'::date, 'quarterly clamps to the month end');
select is(app.next_run_date('2028-02-29', 'yearly', 29), '2029-02-28'::date, 'yearly from Feb 29 → Feb 28');
select is(app.next_run_date('2027-12-15', 'monthly', 15), '2028-01-15'::date, 'monthly crosses the year');

-- ---- jobs (service role only) ----
select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ select app.generate_due_invoices() $$, '42501', null, 'users cannot run the recurring job');
select throws_ok($$ select public.job_generate_due_invoices(10) $$, '42501', null, 'users cannot run job entry points');
select throws_ok($$ select * from public.job_claim_emails(10) $$, '42501', null, 'users cannot claim emails through the API');
select throws_ok($$ select * from app.claim_emails(10) $$, '42501', null, 'users cannot claim outbox emails');
select throws_ok($$ select * from app.purge_deleted() $$, '42501', null, 'users cannot run the purge');
reset role;
update public.invoice_schedules set next_run_date = app.ws_today(workspace_id) - 1 where id = 'eeeeeeee-0000-4000-8000-000000000701';
set local role service_role;
select is(app.generate_due_invoices(), 1, 'a due schedule generates one invoice');
select is(app.generate_due_invoices(), 0, 'running again generates nothing');
reset role;
select is((select status::text || ':' || total_minor from public.invoices
            where schedule_id = 'eeeeeeee-0000-4000-8000-000000000701' and issue_date = app.ws_today(workspace_id) - 1),
  'draft:250000', 'the generated invoice is a draft with the schedule''s lines (auto-send off)');
select is((select next_run_date from public.invoice_schedules where id = 'eeeeeeee-0000-4000-8000-000000000701'),
  app.next_run_date(app.ws_today('22222222-0000-4000-8000-000000000001') - 1, 'monthly',
    extract(day from app.ws_today('22222222-0000-4000-8000-000000000001') - 1)::int),
  'the schedule moves to its next billing date');
update public.invoice_schedules set next_run_date = app.ws_today(workspace_id) - 1 where id = 'eeeeeeee-0000-4000-8000-000000000701';
set local role service_role;
select is(app.generate_due_invoices(), 0, 'the same issue date is never invoiced twice');
reset role;

-- overdue
select tests.authenticate_as('admin@northwind.test');
insert into public.invoices (id, workspace_id, client_id, number, issue_date, due_date, currency)
values ('aaaaaaaa-0000-4000-8000-000000000102', '22222222-0000-4000-8000-000000000001',
        '33333333-0000-4000-8000-000000000002', null, current_date - 20, current_date - 2, 'USD');
insert into public.invoice_items (workspace_id, client_id, invoice_id, description, unit_price_minor, amount_minor)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000102', 'Content', 40000, 0);
update public.invoices set status = 'sent' where id = 'aaaaaaaa-0000-4000-8000-000000000102';
reset role; set local role service_role;
select ok(app.mark_overdue_invoices() >= 1, 'the overdue job marks past-due invoices');
reset role;
select is((select status::text from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000102'), 'overdue', 'the invoice is overdue');
select is((select status::text from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000002'), 'sent', 'an invoice not yet due stays sent');
select ok(exists (select 1 from public.notifications where kind = 'invoice.overdue' and entity_id = 'aaaaaaaa-0000-4000-8000-000000000102'),
  'owners/admins hear about overdue invoices');

-- reminders: invoice …0002 is due in 11 days
-- The offset comes from the workspace's own today: the seed's due date uses the server's UTC
-- date, which differs from the workspace date for part of the day.
update public.workspaces
  set invoice_reminder_days = array[app.ws_today(id) - (select due_date from public.invoices where id = 'aaaaaaaa-0000-4000-8000-000000000002')]
  where id = '22222222-0000-4000-8000-000000000001';
set local role service_role;
select ok(app.queue_reminders() >= 1, 'the reminders job queues work');
select app.queue_reminders();
reset role;
select is((select count(*) from public.email_outbox where idempotency_key like
  'invoice-reminder:aaaaaaaa-0000-4000-8000-000000000002:' || (select invoice_reminder_days[1] from public.workspaces
    where id = '22222222-0000-4000-8000-000000000001') || ':%'),
  1::bigint, 'one reminder per invoice and offset, even when the job runs twice');
select is((select count(*) from public.email_outbox where idempotency_key like 'invoice-reminder:aaaaaaaa-0000-4000-8000-000000000101:%'),
  0::bigint, 'paid invoices get no reminders');
update public.tasks set due_date = app.ws_today(workspace_id) + 1 where id = '66666666-0000-4000-8000-000000000002';
set local role service_role;
select app.queue_reminders();
select app.queue_reminders();
reset role;
select is((select count(*) from public.notifications where kind = 'task.due_tomorrow'
            and entity_id = '66666666-0000-4000-8000-000000000002'), 1::bigint,
  'the assignee is reminded once about a task due tomorrow');

-- ---- notification preferences ----
insert into public.notification_preferences (workspace_id, user_id, event, channel)
values ('22222222-0000-4000-8000-000000000001', tests.user_id('leo@northwind.test'), 'task.assigned', 'off');
select tests.authenticate_as('owner@northwind.test');
update public.tasks set assignee_id = tests.user_id('leo@northwind.test') where id = '66666666-0000-4000-8000-000000000003';
reset role;
select is((select count(*) from public.notifications where kind = 'task.assigned' and user_id = tests.user_id('leo@northwind.test')
            and entity_id = '66666666-0000-4000-8000-000000000003'),
  0::bigint, '"off" means no notification');
update public.notification_preferences set channel = 'email'
where user_id = tests.user_id('leo@northwind.test') and event = 'task.assigned';
select tests.authenticate_as('owner@northwind.test');
update public.tasks set assignee_id = tests.user_id('leo@northwind.test') where id = '66666666-0000-4000-8000-000000000004';
reset role;
select is((select count(*) from public.notifications where kind = 'task.assigned' and user_id = tests.user_id('leo@northwind.test')
            and entity_id = '66666666-0000-4000-8000-000000000004'),
  1::bigint, '"email" still shows the notification in the app');
select is((select count(*) from public.email_outbox o join public.notifications n on o.idempotency_key = 'notification:' || n.id
            where n.kind = 'task.assigned' and n.user_id = tests.user_id('leo@northwind.test')),
  1::bigint, '"email" also queues an email');
select tests.authenticate_as('leo@northwind.test');
select is(tests.count($$ select * from public.notifications where user_id <> auth.uid() $$), 0::bigint,
  'users see only their own notifications');

-- internal messages never notify the portal
select tests.authenticate_as('owner@northwind.test');
insert into public.messages (workspace_id, client_id, body, visibility, author_kind, author_id)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Margin is thin here', 'internal', 'member', auth.uid());
insert into public.messages (workspace_id, client_id, body, visibility, author_kind, author_id)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Your report is ready', 'client', 'member', auth.uid());
reset role;
select is((select count(*) from public.notifications where kind = 'message.posted'
            and user_id = tests.user_id('portal@acmebakery.test') and body like 'Margin%'), 0::bigint,
  'an internal note does not notify the client');
select is((select count(*) from public.notifications where kind = 'message.posted'
            and user_id = tests.user_id('portal@acmebakery.test') and body like 'Your report%'), 1::bigint,
  'a client-visible message notifies the client');

-- ---- dashboard widgets read through RLS ----
select tests.authenticate_as('owner@northwind.test');
select is((public.dashboard_tiles('22222222-0000-4000-8000-000000000001') ->> 'active_clients')::bigint,
  (select count(*) from public.clients where workspace_id = '22222222-0000-4000-8000-000000000001' and status = 'active' and deleted_at is null),
  'active clients tile');
select is((public.dashboard_tiles('22222222-0000-4000-8000-000000000001') ->> 'unpaid_minor')::bigint,
  (select sum(total_minor - amount_paid_minor) from public.invoices
    where workspace_id = '22222222-0000-4000-8000-000000000001' and status in ('sent', 'partial', 'overdue'))::bigint,
  'unpaid total tile for the owner');
select is(public.dashboard_tiles('22222222-0000-4000-8000-000000000002'), null, 'another workspace''s tiles are empty');
select is(tests.count($$ select * from public.dashboard_awaiting_client('22222222-0000-4000-8000-000000000002') $$), 0::bigint,
  'another workspace''s lists are empty');

-- ---- purge ----
reset role;
insert into public.clients (id, workspace_id, name, deleted_at) values
  ('33333333-0000-4000-8000-000000000901', '22222222-0000-4000-8000-000000000001', 'Old trash', now() - interval '31 days'),
  ('33333333-0000-4000-8000-000000000902', '22222222-0000-4000-8000-000000000001', 'Recent trash', now() - interval '10 days');
insert into public.files (workspace_id, client_id, storage_path, name, mime_type, size_bytes, visibility)
values ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000901',
        '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000901/old.pdf', 'old.pdf', 'application/pdf', 10, 'internal');
set local role service_role;
select is((select array_agg(storage_path) from app.purge_deleted()),
  array['22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000901/old.pdf'],
  'the purge returns the storage paths to remove');
reset role;
select ok(not exists (select 1 from public.clients where id = '33333333-0000-4000-8000-000000000901'), 'clients in Trash 30+ days are deleted');
select ok(exists (select 1 from public.clients where id = '33333333-0000-4000-8000-000000000902'), 'recently trashed clients stay restorable');

select * from finish();
rollback;
