-- Append-only tables reject UPDATE/DELETE for everyone, owners included.
begin;
create extension if not exists pgtap with schema extensions;
\ir ../helpers.psql
select no_plan();

-- As the workspace owner (through RLS): nothing can be changed or removed.
reset role; select tests.authenticate_as('owner@northwind.test');
select ok(tests.count('select 1 from public.' || t) > 0, t || ': owner can read rows')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;
select ok(tests.blocked(format('update public.%I set created_at = created_at', t)), t || ': owner cannot update')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;
select ok(tests.blocked(format('delete from public.%I', t)), t || ': owner cannot delete')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;

-- Even a privileged role that bypasses RLS is stopped by the trigger.
reset role;
select throws_ok(format('update public.%I set created_at = created_at', t), '42501', null,
  t || ': UPDATE rejected by trigger even without RLS')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;
select throws_ok(format('delete from public.%I', t), '42501', null,
  t || ': DELETE rejected by trigger even without RLS')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;
select throws_ok(format('truncate public.%I cascade', t), '42501', null, t || ': TRUNCATE rejected')
from unnest(array['audit_logs', 'approvals', 'signatures', 'change_request_events', 'payments']) as t;

-- The purge path (workspace deletion job) may hard-delete, and only with the flag.
select lives_ok($$
  select set_config('app.allow_purge', 'on', true);
  delete from public.workspaces where id = '22222222-0000-4000-8000-000000000002';
  select set_config('app.allow_purge', 'off', true);
$$, 'purge job can hard-delete a workspace (cascades through append-only tables)');
select is(tests.count($$ select 1 from public.payments where workspace_id = '22222222-0000-4000-8000-000000000002' $$),
  0::bigint, 'purged workspace leaves no payments behind');

-- The purge flag does nothing for end users.
select tests.authenticate_as('owner@northwind.test');
select set_config('app.allow_purge', 'on', true);
select ok(tests.blocked('delete from public.payments'), 'purge flag does not let an end user delete payments');

select * from finish();
rollback;
