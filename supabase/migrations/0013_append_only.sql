-- 0013 · Append-only tables: no UPDATE/DELETE policies exist, and this trigger
-- rejects UPDATE/DELETE for every role (owners included).
-- The only exception is the hard-delete purge (workspace deletion / 30-day
-- trash purge), which runs as a privileged role and sets `app.allow_purge`.

create or replace function app.prevent_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and coalesce(current_setting('app.allow_purge', true), '') = 'on'
     and current_user not in ('authenticated', 'anon') then
    return old;
  end if;
  raise exception 'FORBIDDEN: % is append-only', tg_table_name using errcode = '42501';
end;
$$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function app.prevent_mutation();
create trigger approvals_append_only before update or delete on public.approvals
  for each row execute function app.prevent_mutation();
create trigger signatures_append_only before update or delete on public.signatures
  for each row execute function app.prevent_mutation();
create trigger change_request_events_append_only before update or delete on public.change_request_events
  for each row execute function app.prevent_mutation();
create trigger payments_append_only before update or delete on public.payments
  for each row execute function app.prevent_mutation();

-- TRUNCATE bypasses row triggers; block it too.
create or replace function app.prevent_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'FORBIDDEN: % is append-only', tg_table_name using errcode = '42501';
end;
$$;
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function app.prevent_truncate();
create trigger approvals_no_truncate before truncate on public.approvals
  for each statement execute function app.prevent_truncate();
create trigger signatures_no_truncate before truncate on public.signatures
  for each statement execute function app.prevent_truncate();
create trigger change_request_events_no_truncate before truncate on public.change_request_events
  for each statement execute function app.prevent_truncate();
create trigger payments_no_truncate before truncate on public.payments
  for each statement execute function app.prevent_truncate();
