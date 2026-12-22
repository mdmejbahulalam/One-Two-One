-- 0010 · Scope (change requests, events, approvals) and Money (invoices, items,
-- recurring schedules, payments). Financial tables have NO member-role policy.

-- =============================================================== scope ====
create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  milestone_id uuid references public.milestones (id) on delete set null,
  number text not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 20000),
  fee_delta_minor bigint not null default 0,
  date_delta_days int not null default 0,
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  status public.change_request_status not null default 'open',
  requested_by_kind public.requester_kind not null,
  requested_by uuid references auth.users (id),
  decided_at timestamptz,
  decided_by uuid references auth.users (id),
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, number)
);
comment on table public.change_requests is 'Scope changes with fee/date impact needing approval (CR-0001).';
create index change_requests_workspace_status_idx on public.change_requests (workspace_id, status);
create index change_requests_client_id_idx on public.change_requests (client_id);
create index change_requests_project_id_idx on public.change_requests (project_id);
create index change_requests_milestone_id_idx on public.change_requests (milestone_id);
create index change_requests_requested_by_idx on public.change_requests (requested_by);
create index change_requests_decided_by_idx on public.change_requests (decided_by);

create table public.change_request_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  change_request_id uuid not null references public.change_requests (id) on delete cascade,
  actor_id uuid references auth.users (id),
  actor_kind public.actor_kind not null,
  event text not null check (event in ('created', 'updated', 'approved', 'rejected', 'withdrawn', 'reopened')),
  from_status public.change_request_status,
  to_status public.change_request_status not null,
  before jsonb,
  after jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.change_request_events is 'Append-only history of every change request transition (written by trigger).';
create index change_request_events_workspace_id_idx on public.change_request_events (workspace_id);
create index change_request_events_client_id_idx on public.change_request_events (client_id);
create index change_request_events_cr_idx on public.change_request_events (change_request_id, created_at);
create index change_request_events_actor_id_idx on public.change_request_events (actor_id);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  subject_type public.approval_subject not null,
  deliverable_id uuid references public.deliverables (id) on delete cascade,
  change_request_id uuid references public.change_requests (id) on delete cascade,
  decision public.approval_decision not null,
  comment text check (comment is null or char_length(comment) <= 5000),
  decided_by uuid references auth.users (id),
  decided_by_kind public.actor_kind not null,
  on_behalf_reason text check (on_behalf_reason is null or char_length(on_behalf_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (subject_type = 'deliverable' and deliverable_id is not null and change_request_id is null)
    or (subject_type = 'change_request' and change_request_id is not null and deliverable_id is null)
  ),
  check (decision <> 'changes_requested' or nullif(btrim(comment), '') is not null),
  check (decided_by_kind <> 'member' or nullif(btrim(on_behalf_reason), '') is not null)
);
comment on table public.approvals is 'Append-only client decisions (or owner/admin on the client''s behalf, with a reason).';
create index approvals_workspace_id_idx on public.approvals (workspace_id);
create index approvals_client_id_idx on public.approvals (client_id);
create index approvals_deliverable_id_idx on public.approvals (deliverable_id);
create index approvals_change_request_id_idx on public.approvals (change_request_id);
create index approvals_decided_by_idx on public.approvals (decided_by);

-- =============================================================== money ====
create table public.invoice_schedules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  interval public.recurring_interval not null,
  next_run_date date not null,
  end_date date,
  auto_send boolean not null default false,
  net_days int not null default 14 check (net_days between 0 and 365),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  active boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.invoice_schedules is 'Recurring invoice definitions processed by the invoices-recurring job.';
create index invoice_schedules_workspace_id_idx on public.invoice_schedules (workspace_id);
create index invoice_schedules_client_id_idx on public.invoice_schedules (client_id);
create index invoice_schedules_due_idx on public.invoice_schedules (next_run_date) where active;
create index invoice_schedules_created_by_idx on public.invoice_schedules (created_by);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  number text not null,
  status public.invoice_status not null default 'draft',
  issue_date date not null default current_date,
  due_date date not null,
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  tax_rate_bps int not null default 0 check (tax_rate_bps between 0 and 10000),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0),
  amount_paid_minor bigint not null default 0 check (amount_paid_minor >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  notes text check (notes is null or char_length(notes) <= 5000),
  schedule_id uuid references public.invoice_schedules (id) on delete set null,
  proposal_id uuid references public.proposals (id) on delete set null,
  sent_at timestamptz,
  voided_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, number),
  check (total_minor = subtotal_minor + tax_minor),
  check (due_date >= issue_date)
);
comment on table public.invoices is 'Invoices (INV-0001). Status partial/paid is derived from payments by trigger.';
create index invoices_workspace_status_idx on public.invoices (workspace_id, status);
create index invoices_client_id_idx on public.invoices (client_id);
create index invoices_due_idx on public.invoices (workspace_id, due_date) where status in ('sent', 'partial');
create index invoices_schedule_id_idx on public.invoices (schedule_id);
create index invoices_proposal_id_idx on public.invoices (proposal_id);
create index invoices_created_by_idx on public.invoices (created_by);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  position numeric not null default 0,
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(12, 3) not null default 1 check (quantity > 0),
  unit_price_minor bigint not null,
  amount_minor bigint not null,
  change_request_id uuid references public.change_requests (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.invoice_items is 'Invoice line items (minor units). May reference an approved change request.';
create index invoice_items_workspace_id_idx on public.invoice_items (workspace_id);
create index invoice_items_client_id_idx on public.invoice_items (client_id);
create index invoice_items_invoice_id_idx on public.invoice_items (invoice_id, position);
create index invoice_items_change_request_id_idx on public.invoice_items (change_request_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  method public.payment_method not null default 'manual',
  paid_at timestamptz not null default now(),
  reference text check (reference is null or char_length(reference) <= 200),
  external_id text unique, -- Stripe event id: webhook idempotency
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.payments is 'Append-only payments. Each insert re-derives the invoice status.';
create index payments_workspace_id_idx on public.payments (workspace_id);
create index payments_client_id_idx on public.payments (client_id);
create index payments_invoice_id_idx on public.payments (invoice_id);
create index payments_recorded_by_idx on public.payments (recorded_by);

-- ============================================================ triggers ====
create trigger change_requests_updated_at before update on public.change_requests
  for each row execute function app.set_updated_at();
create trigger invoice_schedules_updated_at before update on public.invoice_schedules
  for each row execute function app.set_updated_at();
create trigger invoices_updated_at before update on public.invoices
  for each row execute function app.set_updated_at();
create trigger invoice_items_updated_at before update on public.invoice_items
  for each row execute function app.set_updated_at();

create trigger change_requests_scope before insert or update on public.change_requests
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger approvals_scope before insert on public.approvals
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger invoice_schedules_scope before insert or update on public.invoice_schedules
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger invoices_scope before insert or update on public.invoices
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger invoice_items_scope before insert or update on public.invoice_items
  for each row execute function app.inherit_scope('invoices', 'invoice_id', 'with_client');
create trigger payments_scope before insert on public.payments
  for each row execute function app.inherit_scope('invoices', 'invoice_id', 'with_client');

create trigger change_requests_zz_number before insert on public.change_requests
  for each row execute function app.assign_number('change_request', 'CR');
create trigger invoices_zz_number before insert on public.invoices
  for each row execute function app.assign_number('invoice', 'INV');

/* Approvals: the subject must belong to the same client. */
create or replace function app.validate_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deliverable_id is not null and not exists (
    select 1 from public.deliverables d where d.id = new.deliverable_id and d.client_id = new.client_id) then
    raise exception 'VALIDATION: deliverable belongs to another client' using errcode = '23514';
  end if;
  if new.change_request_id is not null and not exists (
    select 1 from public.change_requests c where c.id = new.change_request_id and c.client_id = new.client_id) then
    raise exception 'VALIDATION: change request belongs to another client' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger approvals_validate before insert on public.approvals
  for each row execute function app.validate_approval();

/* Change requests: stamp the decision, then append an event for every insert/transition. */
create or replace function app.change_request_decide()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status <> 'open' then
      raise exception 'FORBIDDEN: change request is already %', old.status using errcode = '42501';
    end if;
    new.decided_at := now();
    new.decided_by := coalesce(auth.uid(), new.decided_by);
  end if;
  return new;
end;
$$;
create trigger change_requests_decide before update on public.change_requests
  for each row execute function app.change_request_decide();

create or replace function app.log_change_request_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  kind public.actor_kind;
  ev text;
begin
  kind := case
    when uid is null then 'system'
    when app.is_member(new.workspace_id) then 'member'
    else 'client'
  end;
  ev := case
    when tg_op = 'INSERT' then 'created'
    when new.status = old.status then 'updated'
    else new.status::text
  end;
  insert into public.change_request_events
    (workspace_id, client_id, change_request_id, actor_id, actor_kind, event, from_status, to_status, before, after)
  values (
    new.workspace_id, new.client_id, new.id, uid, kind, ev,
    case when tg_op = 'UPDATE' then old.status end, new.status,
    case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new)
  );
  return null;
end;
$$;
create trigger change_requests_log after insert or update on public.change_requests
  for each row execute function app.log_change_request_event();

/*
 * Invoice status guard: users cannot set partial/paid/overdue or amount_paid
 * directly (derived by payments and the overdue job), and a void invoice is final.
 */
create or replace function app.guard_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  deriving boolean := coalesce(current_setting('app.invoice_derive', true), '') = 'on';
begin
  if deriving or auth.uid() is null then
    return new;
  end if;
  if old.status = 'void' and new is distinct from old then
    raise exception 'FORBIDDEN: invoice is void' using errcode = '42501';
  end if;
  if new.amount_paid_minor is distinct from old.amount_paid_minor then
    raise exception 'FORBIDDEN: amount paid is derived from payments' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if new.status in ('partial', 'paid', 'overdue') then
      raise exception 'FORBIDDEN: invoice status % is derived', new.status using errcode = '42501';
    end if;
    if new.status = 'draft' then
      raise exception 'FORBIDDEN: a sent invoice cannot return to draft' using errcode = '42501';
    end if;
    if new.status = 'void' and old.status = 'paid' then
      raise exception 'FORBIDDEN: a paid invoice cannot be voided' using errcode = '42501';
    end if;
    if new.status = 'sent' then new.sent_at := coalesce(new.sent_at, now()); end if;
    if new.status = 'void' then new.voided_at := now(); end if;
  end if;
  return new;
end;
$$;
create trigger invoices_guard before update on public.invoices
  for each row execute function app.guard_invoice();

create or replace function app.validate_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv record;
begin
  select status, currency into inv from public.invoices where id = new.invoice_id for update;
  if inv.status not in ('sent', 'partial', 'overdue') then
    raise exception 'VALIDATION: payments can only be recorded on sent, partial or overdue invoices' using errcode = '23514';
  end if;
  if new.currency <> inv.currency then
    raise exception 'VALIDATION: payment currency must match the invoice' using errcode = '23514';
  end if;
  new.recorded_by := coalesce(new.recorded_by, auth.uid());
  return new;
end;
$$;
create trigger payments_validate before insert on public.payments
  for each row execute function app.validate_payment();

/* After a payment: paid if paid ≥ total, partial if 0 < paid < total (spec §7). */
create or replace function app.derive_invoice_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  paid bigint;
begin
  select coalesce(sum(amount_minor), 0) into paid from public.payments where invoice_id = new.invoice_id;
  perform set_config('app.invoice_derive', 'on', true);
  update public.invoices i
  set amount_paid_minor = paid,
      status = case
        when paid >= i.total_minor then 'paid'::public.invoice_status
        when paid > 0 then 'partial'::public.invoice_status
        else i.status
      end
  where i.id = new.invoice_id;
  perform set_config('app.invoice_derive', 'off', true);
  return null;
end;
$$;
create trigger payments_derive_invoice after insert on public.payments
  for each row execute function app.derive_invoice_status();

/* Invoice items are editable only while the invoice is a draft. */
create or replace function app.invoice_is_draft(inv uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.invoices where id = inv and status = 'draft') $$;
revoke all on function app.invoice_is_draft(uuid) from public;
grant execute on function app.invoice_is_draft(uuid) to authenticated, service_role;

-- ================================================================ RLS =====
alter table public.change_requests enable row level security;
alter table public.change_requests force row level security;
alter table public.change_request_events enable row level security;
alter table public.change_request_events force row level security;
alter table public.approvals enable row level security;
alter table public.approvals force row level security;
alter table public.invoice_schedules enable row level security;
alter table public.invoice_schedules force row level security;
alter table public.invoices enable row level security;
alter table public.invoices force row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_items force row level security;
alter table public.payments enable row level security;
alter table public.payments force row level security;

-- change requests: team creates (assigned members too); only owner/admin decide;
-- members may withdraw open ones; portal users raise requests for their client.
create policy change_requests_select_team on public.change_requests for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy change_requests_select_portal on public.change_requests for select to authenticated
  using (app.is_portal_user_for(client_id));
create policy change_requests_insert_team on public.change_requests for insert to authenticated
  with check (
    app.is_member(workspace_id) and app.can_access_client(client_id)
    and requested_by_kind = 'team' and status = 'open'
  );
create policy change_requests_insert_portal on public.change_requests for insert to authenticated
  with check (
    app.is_portal_user_for(client_id) and requested_by_kind = 'client'
    and requested_by = (select auth.uid()) and status = 'open'
  );
create policy change_requests_update_admin on public.change_requests for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id))
  with check (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id));
create policy change_requests_update_member on public.change_requests for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and status = 'open')
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and status in ('open', 'withdrawn'));

create policy change_request_events_select_team on public.change_request_events for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy change_request_events_select_portal on public.change_request_events for select to authenticated
  using (app.is_portal_user_for(client_id));

-- approvals: read by team and the client; written by the approval RPCs (Phase 5).
create policy approvals_select_team on public.approvals for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy approvals_select_portal on public.approvals for select to authenticated
  using (app.is_portal_user_for(client_id));

-- money: owner/admin only; members have no policy at all.
create policy invoice_schedules_admin on public.invoice_schedules for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

create policy invoices_select_admin on public.invoices for select to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));
create policy invoices_insert_admin on public.invoices for insert to authenticated
  with check (app.has_role(workspace_id, '{owner,admin}') and status = 'draft');
create policy invoices_update_admin on public.invoices for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));
create policy invoices_delete_draft on public.invoices for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and status = 'draft');
create policy invoices_select_portal on public.invoices for select to authenticated
  using (app.is_portal_user_for(client_id) and status <> 'draft');

create policy invoice_items_select_admin on public.invoice_items for select to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));
create policy invoice_items_write_admin on public.invoice_items for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and app.invoice_is_draft(invoice_id))
  with check (app.has_role(workspace_id, '{owner,admin}') and app.invoice_is_draft(invoice_id));
create policy invoice_items_select_portal on public.invoice_items for select to authenticated
  using (app.is_portal_user_for(client_id) and not app.invoice_is_draft(invoice_id));

create policy payments_select_admin on public.payments for select to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));
create policy payments_insert_admin on public.payments for insert to authenticated
  with check (app.has_role(workspace_id, '{owner,admin}') and method <> 'stripe');
create policy payments_select_portal on public.payments for select to authenticated
  using (app.is_portal_user_for(client_id));
