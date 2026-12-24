-- 0026 · Phase 9: bill tracked time on invoices. Entries link to the invoice that billed
-- them and are locked while that invoice stands; voiding it or deleting the draft releases
-- the time.

alter table public.time_entries
  add column invoice_id uuid references public.invoices (id) on delete set null;
comment on column public.time_entries.invoice_id is 'Invoice that billed this entry; set only by bill_time, cleared by release/void/delete.';
create index time_entries_invoice_idx on public.time_entries (invoice_id);
create index time_entries_unbilled_idx on public.time_entries (project_id, entry_date)
  where invoice_id is null and billable and minutes is not null;

/*
 * Billing lock. Linking and unlinking happen only inside the billing functions (flag), or
 * when the invoice itself is gone (the foreign key's set null). A billed entry cannot be
 * edited or deleted; a task deleted under it only clears the task link.
 */
create or replace function app.time_entry_billing_lock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  billing boolean := coalesce(current_setting('app.time_billing', true), '') = 'on';
begin
  if billing or auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.invoice_id is not null then
      raise exception 'FORBIDDEN: time is billed from the invoice' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.invoice_id is not null then
      raise exception 'FORBIDDEN: this time is on an invoice; void the invoice or release the time first' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.invoice_id is distinct from old.invoice_id
     and not (new.invoice_id is null and not exists (select 1 from public.invoices i where i.id = old.invoice_id)) then
    raise exception 'FORBIDDEN: time is billed from the invoice' using errcode = '42501';
  end if;
  if old.invoice_id is not null and (
       new.minutes, new.billable, new.entry_date, new.project_id, new.note, new.started_at, new.ended_at
     ) is distinct from (
       old.minutes, old.billable, old.entry_date, old.project_id, old.note, old.started_at, old.ended_at
     ) then
    raise exception 'FORBIDDEN: this time is on an invoice; void the invoice or release the time first' using errcode = '42501';
  end if;
  if old.invoice_id is not null and new.task_id is distinct from old.task_id
     and not (new.task_id is null and not exists (select 1 from public.tasks t where t.id = old.task_id)) then
    raise exception 'FORBIDDEN: this time is on an invoice; void the invoice or release the time first' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger time_entries_billing_lock before insert or update or delete on public.time_entries
  for each row execute function app.time_entry_billing_lock();

/* Voiding an invoice releases its time so it can be billed again. */
create or replace function app.release_time_on_void()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('app.time_billing', 'on', true);
  update public.time_entries set invoice_id = null where invoice_id = new.id;
  perform set_config('app.time_billing', 'off', true);
  return null;
end $$;
create trigger invoices_release_time after update of status on public.invoices
  for each row when (new.status = 'void' and old.status is distinct from 'void')
  execute function app.release_time_on_void();

/*
 * Bill a project's unbilled billable time (up to and including p_through) on a draft
 * invoice: one line per task (p_per_task) or one line, at the project's hourly rate,
 * quantity in hours rounded to 2 decimals. Returns the number of lines added.
 */
create or replace function public.bill_time(p_invoice uuid, p_project uuid, p_through date, p_per_task boolean default true)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invoices;
  pr public.projects;
  pos numeric;
  lines int := 0;
  g record;
begin
  select * into inv from public.invoices where id = p_invoice;
  if inv.id is null or not app.has_role(inv.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: invoice' using errcode = 'P0002';
  end if;
  if inv.status <> 'draft' then
    raise exception 'VALIDATION: time can only be added to a draft invoice' using errcode = '23514';
  end if;
  select * into pr from public.projects where id = p_project and deleted_at is null;
  if pr.id is null or pr.workspace_id <> inv.workspace_id or pr.client_id <> inv.client_id then
    raise exception 'NOT_FOUND: project' using errcode = 'P0002';
  end if;
  if pr.currency <> inv.currency then
    raise exception 'VALIDATION: the project is billed in % but the invoice is in %', pr.currency, inv.currency using errcode = '23514';
  end if;
  if pr.hourly_rate_minor is null then
    raise exception 'VALIDATION: set an hourly rate on the project first' using errcode = '23514';
  end if;
  select coalesce(max(position), 0) into pos from public.invoice_items where invoice_id = inv.id;

  for g in
    select case when p_per_task then e.task_id end as task_id,
           case when p_per_task then coalesce(t.title, 'Other time') else pr.name end as label,
           sum(e.minutes) as minutes, min(e.entry_date) as first_day, max(e.entry_date) as last_day
    from public.time_entries e
    left join public.tasks t on t.id = e.task_id
    where e.project_id = pr.id and e.invoice_id is null and e.billable and e.minutes is not null
      and e.entry_date <= p_through
    group by 1, 2
    order by 2
  loop
    pos := pos + 1;
    lines := lines + 1;
    insert into public.invoice_items (workspace_id, client_id, invoice_id, position, description, quantity, unit_price_minor, amount_minor)
    values (inv.workspace_id, inv.client_id, inv.id, pos,
            left(format('%s — %s h (%s to %s)', g.label, to_char(round(g.minutes / 60.0, 2), 'FM999990.00'),
                        g.first_day, g.last_day), 500),
            greatest(round(g.minutes / 60.0, 2), 0.01), pr.hourly_rate_minor, 0);
  end loop;
  if lines = 0 then
    raise exception 'VALIDATION: there is no unbilled time on this project up to that date' using errcode = '23514';
  end if;

  perform set_config('app.time_billing', 'on', true);
  update public.time_entries e set invoice_id = inv.id
  where e.project_id = pr.id and e.invoice_id is null and e.billable and e.minutes is not null
    and e.entry_date <= p_through;
  perform set_config('app.time_billing', 'off', true);

  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (inv.workspace_id, auth.uid(), 'member', 'invoice.time_billed', 'invoice', inv.id,
          jsonb_build_object('project_id', pr.id, 'through', p_through, 'lines', lines));
  return lines;
end;
$$;

/* Unlink a draft invoice's time (its lines stay; edit or delete them in the editor). */
create or replace function public.release_time(p_invoice uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invoices;
  n int;
begin
  select * into inv from public.invoices where id = p_invoice;
  if inv.id is null or not app.has_role(inv.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: invoice' using errcode = 'P0002';
  end if;
  if inv.status <> 'draft' then
    raise exception 'VALIDATION: void a sent invoice to release its time' using errcode = '23514';
  end if;
  perform set_config('app.time_billing', 'on', true);
  update public.time_entries set invoice_id = null where invoice_id = inv.id;
  get diagnostics n = row_count;
  perform set_config('app.time_billing', 'off', true);
  if n > 0 then
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
    values (inv.workspace_id, auth.uid(), 'member', 'invoice.time_released', 'invoice', inv.id,
            jsonb_build_object('entries', n));
  end if;
  return n;
end;
$$;
revoke all on function public.bill_time(uuid, uuid, date, boolean), public.release_time(uuid) from public, anon;
grant execute on function public.bill_time(uuid, uuid, date, boolean), public.release_time(uuid) to authenticated;
