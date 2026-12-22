-- 0012 · SaaS: plans (mirror of src/config/plans.ts), subscriptions, usage
-- counters, and plan-limit enforcement in the database.

create table public.plans (
  id text primary key check (id ~ '^[a-z]+$'),
  name text not null,
  price_monthly_minor bigint, -- null = "Contact us" (placeholder; prices not invented)
  max_clients int,            -- null = unlimited
  max_seats int,
  max_storage_mb int,
  portal boolean not null default true,
  recurring_invoices boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.plans is 'Mirror of src/config/plans.ts (single source of truth). Placeholders, editable.';

insert into public.plans (id, name, price_monthly_minor, max_clients, max_seats, max_storage_mb, portal, recurring_invoices) values
  ('free', 'Free', null, 3, 1, 500, true, false),
  ('pro', 'Pro', null, 25, 5, 10000, true, true),
  ('agency', 'Agency', null, null, 25, 100000, true, true);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  plan_id text not null default 'free' references public.plans (id),
  status public.subscription_status not null default 'active',
  current_period_end timestamptz,
  external_customer_id text,
  external_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.subscriptions is 'The workspace''s SaaS plan. Owner-only (billing). Updated by Stripe webhook / admin script.';
create index subscriptions_plan_id_idx on public.subscriptions (plan_id);

create table public.usage_counters (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  clients int not null default 0,
  seats int not null default 0,
  storage_bytes bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.usage_counters is 'Cached usage vs. plan limits (recomputed by triggers).';

create trigger plans_updated_at before update on public.plans
  for each row execute function app.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function app.set_updated_at();
create trigger usage_counters_updated_at before update on public.usage_counters
  for each row execute function app.set_updated_at();

/* Every workspace starts on Free with a usage row. */
create or replace function app.init_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscriptions (workspace_id, plan_id) values (new.id, 'free') on conflict do nothing;
  insert into public.usage_counters (workspace_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;
create trigger workspaces_init after insert on public.workspaces
  for each row execute function app.init_workspace();

create or replace function app.plan_for(ws uuid)
returns public.plans
language sql stable security definer set search_path = ''
as $$
  select p.* from public.plans p
  where p.id = coalesce(
    (select s.plan_id from public.subscriptions s where s.workspace_id = ws and s.status in ('active', 'trialing')),
    'free')
$$;

create or replace function app.refresh_usage(ws uuid)
returns void
language sql security definer set search_path = ''
as $$
  -- No-op when the workspace itself is being deleted (cascade from the purge job).
  insert into public.usage_counters (workspace_id, clients, seats, storage_bytes)
  select
    ws,
    (select count(*) from public.clients where workspace_id = ws and deleted_at is null),
    (select count(*) from public.memberships where workspace_id = ws),
    (select coalesce(sum(size_bytes), 0) from public.files where workspace_id = ws and deleted_at is null)
  where exists (select 1 from public.workspaces where id = ws)
  on conflict (workspace_id) do update
  set clients = excluded.clients, seats = excluded.seats, storage_bytes = excluded.storage_bytes
$$;

/*
 * BEFORE INSERT (and restore from Trash) limit check. Locks the usage row to
 * serialise concurrent inserts. Raises PLAN_LIMIT (mapped to the PLAN_LIMIT app error).
 * Downgrades never delete data; they only block new creates.
 */
create or replace function app.enforce_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan public.plans := app.plan_for(new.workspace_id);
  used bigint;
  lim bigint;
  adding bigint := 1;
begin
  perform 1 from public.usage_counters where workspace_id = new.workspace_id for update;

  if tg_table_name = 'clients' then
    if tg_op = 'UPDATE' and not (old.deleted_at is not null and new.deleted_at is null) then
      return new; -- only restores count as new clients
    end if;
    if new.deleted_at is not null then return new; end if;
    lim := plan.max_clients;
    select count(*) into used from public.clients where workspace_id = new.workspace_id and deleted_at is null;
  elsif tg_table_name = 'memberships' then
    lim := plan.max_seats;
    select count(*) into used from public.memberships where workspace_id = new.workspace_id;
  elsif tg_table_name = 'files' then
    lim := plan.max_storage_mb::bigint * 1024 * 1024;
    select coalesce(sum(size_bytes), 0) into used from public.files
      where workspace_id = new.workspace_id and deleted_at is null;
    adding := new.size_bytes;
  else
    return new;
  end if;

  if lim is not null and used + adding > lim then
    raise exception 'PLAN_LIMIT: % limit reached for plan %', tg_table_name, plan.id using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger clients_zz_plan_limit before insert or update of deleted_at on public.clients
  for each row execute function app.enforce_plan_limit();
create trigger memberships_zz_plan_limit before insert on public.memberships
  for each row execute function app.enforce_plan_limit();
create trigger files_zz_plan_limit before insert on public.files
  for each row execute function app.enforce_plan_limit();

create or replace function app.usage_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.refresh_usage(coalesce(new.workspace_id, old.workspace_id));
  return null;
end;
$$;
create trigger clients_usage after insert or delete or update of deleted_at on public.clients
  for each row execute function app.usage_changed();
create trigger memberships_usage after insert or delete on public.memberships
  for each row execute function app.usage_changed();
create trigger files_usage after insert or delete or update of deleted_at, size_bytes on public.files
  for each row execute function app.usage_changed();

revoke all on function app.plan_for(uuid), app.refresh_usage(uuid) from public;

alter table public.plans enable row level security;
alter table public.plans force row level security;
alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
alter table public.usage_counters enable row level security;
alter table public.usage_counters force row level security;

create policy plans_select on public.plans for select to authenticated using (true);
-- Billing is owner-only (spec §6). Members/admins/portal users get no rows.
create policy subscriptions_select_owner on public.subscriptions for select to authenticated
  using (app.has_role(workspace_id, '{owner}'));
-- Usage is shown to owner/admin (upgrade prompts in settings).
create policy usage_counters_select_admin on public.usage_counters for select to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'));
