-- Phase 9: billing tracked time on invoices, the billing lock, release and void.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- Acme project 0001 (USD, 120.00/h): mia 90 min (task 0001) + 120 min (task 0002) billable,
-- owner 30 min non-billable. Draft Acme invoice aaaaaaaa-…0001; sent Acme invoice …0002.

-- ---- who may bill ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date) $$,
  'P0002', null, 'members cannot bill time');
reset role; select tests.authenticate_as('owner@bluepeak.test');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date) $$,
  'P0002', null, 'another workspace cannot bill time');
reset role; select tests.authenticate_as('owner@northwind.test');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001', current_date) $$,
  '23514', null, 'only draft invoices take time');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000003', current_date) $$,
  'P0002', null, 'the project must belong to the invoice''s client');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date - 30) $$,
  '23514', null, 'nothing to bill before the first entry');

-- ---- billing ----
select is(public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date), 2,
  'one line per task');
select is((select sum(amount_minor)::int from public.invoice_items
  where invoice_id = 'aaaaaaaa-0000-4000-8000-000000000001' and description like '%h (%'), 42000,
  '3.5 billable hours at 120.00');
select is(tests.count($$select * from public.time_entries where invoice_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$)::int, 2,
  'billable entries are linked');
select is(tests.count($$select * from public.time_entries where invoice_id is null and project_id = '55555555-0000-4000-8000-000000000001'$$)::int, 1,
  'non-billable time is not billed');
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date) $$,
  '23514', null, 'time is billed only once');
select ok(exists (select 1 from public.audit_logs where action = 'invoice.time_billed'), 'billing is audited');

-- ---- the lock ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ update public.time_entries set minutes = 5 where note = 'Keyword clustering' $$,
  '42501', null, 'billed time cannot be edited');
select throws_ok($$ delete from public.time_entries where note = 'Keyword clustering' $$,
  '42501', null, 'billed time cannot be deleted');
select throws_ok($$ update public.time_entries set invoice_id = null where note = 'Keyword clustering' $$,
  '42501', null, 'billed time cannot be unlinked by hand');
select throws_ok($$ insert into public.time_entries (project_id, minutes, invoice_id) values
  ('55555555-0000-4000-8000-000000000001', 10, 'aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null, 'new time cannot claim to be billed');
reset role; select tests.authenticate_as('admin@northwind.test');
select throws_ok($$ update public.time_entries set billable = false where note = 'Drafts' $$,
  '42501', null, 'admins cannot edit billed time either');
select throws_ok($$ update public.time_entries set invoice_id = 'aaaaaaaa-0000-4000-8000-000000000001' where invoice_id is null $$,
  '42501', null, 'admins cannot link time by hand');

-- ---- release ----
reset role; select tests.authenticate_as('mia@northwind.test');
select throws_ok($$ select public.release_time('aaaaaaaa-0000-4000-8000-000000000001') $$, 'P0002', null, 'members cannot release time');
reset role; select tests.authenticate_as('owner@northwind.test');
select is(public.release_time('aaaaaaaa-0000-4000-8000-000000000001'), 2, 'release unlinks the draft''s time');
select is(tests.count($$select * from public.time_entries where invoice_id is not null$$)::int, 0, 'nothing billed after release');

-- ---- send, then void releases ----
select is(public.bill_time('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', current_date, false), 1,
  'one line for the project');
update public.invoices set status = 'sent' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select throws_ok($$ select public.release_time('aaaaaaaa-0000-4000-8000-000000000001') $$, '23514', null, 'sent invoices keep their time');
update public.invoices set status = 'void' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(tests.count($$select * from public.time_entries where invoice_id is not null$$)::int, 0, 'voiding releases the time');

-- ---- deleting a draft releases ----
insert into public.invoices (id, workspace_id, client_id, number, due_date, currency)
values ('aaaaaaaa-0000-4000-8000-0000000000f1', '22222222-0000-4000-8000-000000000001',
        '33333333-0000-4000-8000-000000000001', 'INV-T9', current_date + 14, 'USD');
select is(public.bill_time('aaaaaaaa-0000-4000-8000-0000000000f1', '55555555-0000-4000-8000-000000000001', current_date), 2, 'bill on a new draft');
delete from public.invoices where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
select is(tests.count($$select * from public.time_entries where invoice_id is not null$$)::int, 0, 'deleting the draft releases the time');
select lives_ok($$ update public.time_entries set note = 'Editable again' where note = 'Drafts' $$, 'released time can be edited');

-- ---- currency and rate checks ----
update public.projects set hourly_rate_minor = null where id = '55555555-0000-4000-8000-000000000001';
select throws_ok($$ select public.bill_time('aaaaaaaa-0000-4000-8000-000000000005', '55555555-0000-4000-8000-000000000001', current_date) $$,
  '23514', null, 'a sent/overdue invoice or a project without a rate is refused');

-- ---- portal and other workspaces never see the link ----
reset role; select tests.authenticate_as('portal@acmebakery.test');
select is(tests.count('select * from public.time_entries')::int, 0, 'portal users still see no time');

select * from finish();
rollback;
