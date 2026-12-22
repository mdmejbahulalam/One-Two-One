-- 0003 · Tenancy: workspaces, profiles, memberships, invitations, counters.
-- Shared triggers used by every later migration live here too.

-- ---------------------------------------------------------------- triggers --
create or replace function app.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

/*
 * app.inherit_scope(parent_table, fk_column [, 'with_client'])
 * BEFORE INSERT/UPDATE trigger. Copies workspace_id (and client_id when
 * 'with_client') from the parent row so a client can never attach a row to a
 * different tenant than its parent. Raises if supplied values disagree.
 * SECURITY DEFINER: it must see the parent even when RLS would hide it; it only
 * reveals "mismatch"/"not found", and RLS WITH CHECK still runs on the result.
 */
create or replace function app.inherit_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_table text := tg_argv[0];
  fk_column text := tg_argv[1];
  with_client boolean := coalesce(tg_argv[2], '') = 'with_client';
  parent_id uuid := (to_jsonb(new) ->> fk_column)::uuid;
  row_json jsonb := to_jsonb(new);
  p_ws uuid;
  p_client uuid;
begin
  if parent_id is null then
    return new;
  end if;

  if with_client then
    execute format('select workspace_id, client_id from public.%I where id = $1', parent_table)
      into p_ws, p_client using parent_id;
  else
    execute format('select workspace_id from public.%I where id = $1', parent_table)
      into p_ws using parent_id;
  end if;

  -- "Does not exist" and "belongs to a tenant you are not in" raise the same
  -- error, so callers cannot probe for the existence of other tenants' rows.
  -- (Service-role/system callers have no auth.uid() and skip the tenancy check.)
  if p_ws is null
     or (auth.uid() is not null
         and not app.is_member(p_ws)
         and not app.is_portal_user_in_workspace(p_ws)) then
    raise exception 'FORBIDDEN: not allowed' using errcode = '42501';
  end if;
  if (row_json ->> 'workspace_id') is not null and (row_json ->> 'workspace_id')::uuid <> p_ws then
    raise exception 'FORBIDDEN: workspace does not match %', parent_table using errcode = '42501';
  end if;
  if with_client and (row_json ->> 'client_id') is not null and (row_json ->> 'client_id')::uuid <> p_client then
    raise exception 'FORBIDDEN: client does not match %', parent_table using errcode = '42501';
  end if;

  if with_client then
    new := jsonb_populate_record(new, jsonb_build_object('workspace_id', p_ws, 'client_id', p_client));
  else
    new := jsonb_populate_record(new, jsonb_build_object('workspace_id', p_ws));
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- tables ---
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext,
  full_name text not null default '' check (char_length(full_name) <= 200),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is '1:1 with auth.users: display name and avatar.';

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug extensions.citext not null unique
    check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  logo_path text,
  brand_color text check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  timezone text not null default 'UTC',
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  owner_id uuid not null references auth.users (id),
  require_mfa boolean not null default false,
  custom_domain text, -- reserved for white-labelling (docs/LATER.md); unused in V1
  deletion_requested_at timestamptz,
  deleted_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.workspaces is 'The tenant: one agency.';
create index workspaces_owner_id_idx on public.workspaces (owner_id);
create index workspaces_created_by_idx on public.workspaces (created_by);

-- An IANA timezone cannot be validated in a CHECK (not immutable); validate in a trigger.
create or replace function app.validate_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform now() at time zone new.timezone;
  return new;
exception when invalid_parameter_value then
  raise exception 'VALIDATION: invalid timezone %', new.timezone using errcode = '22023';
end;
$$;

create trigger workspaces_validate before insert or update of timezone on public.workspaces
  for each row execute function app.validate_workspace();

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
comment on table public.memberships is 'Agency team members and their role in a workspace.';
create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_workspace_id_idx on public.memberships (workspace_id);
create index memberships_created_by_idx on public.memberships (created_by);
create unique index memberships_one_owner_idx on public.memberships (workspace_id) where role = 'owner';

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email extensions.citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.member_role not null default 'member' check (role <> 'owner'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'), -- sha256 of 32 random bytes
  invited_by uuid references auth.users (id),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.invitations is 'Pending team invitations. Only the sha256 of the token is stored.';
create index invitations_workspace_id_idx on public.invitations (workspace_id);
create index invitations_invited_by_idx on public.invitations (invited_by);
create index invitations_accepted_by_idx on public.invitations (accepted_by);
create unique index invitations_one_pending_idx on public.invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;

create table public.workspace_counters (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z_]+$'),
  value bigint not null default 0 check (value >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, key)
);
comment on table public.workspace_counters is 'Per-workspace human-readable sequences (INV-0001, PRO-0001).';

-- ---------------------------------------------------------- numbering -----
/* Next number for a workspace sequence; row lock serialises concurrent callers. */
create or replace function app.next_number(p_workspace_id uuid, p_key text, p_prefix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v bigint;
begin
  insert into public.workspace_counters (workspace_id, key, value)
  values (p_workspace_id, p_key, 0)
  on conflict (workspace_id, key) do nothing;

  select value + 1 into v
  from public.workspace_counters
  where workspace_id = p_workspace_id and key = p_key
  for update;

  update public.workspace_counters set value = v
  where workspace_id = p_workspace_id and key = p_key;

  return p_prefix || '-' || lpad(v::text, 4, '0');
end;
$$;

/* BEFORE INSERT trigger: fill NEW.number from app.next_number(tg_argv[0] key, tg_argv[1] prefix). */
create or replace function app.assign_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (to_jsonb(new) ->> 'number') is null then
    new := jsonb_populate_record(new, jsonb_build_object(
      'number', app.next_number(new.workspace_id, tg_argv[0], tg_argv[1])));
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------- new auth users ---
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 200), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- ------------------------------------------------------- updated_at -------
create trigger profiles_updated_at before update on public.profiles
  for each row execute function app.set_updated_at();
create trigger workspaces_updated_at before update on public.workspaces
  for each row execute function app.set_updated_at();
create trigger memberships_updated_at before update on public.memberships
  for each row execute function app.set_updated_at();
create trigger invitations_updated_at before update on public.invitations
  for each row execute function app.set_updated_at();
create trigger workspace_counters_updated_at before update on public.workspace_counters
  for each row execute function app.set_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.workspaces enable row level security;
alter table public.workspaces force row level security;
alter table public.memberships enable row level security;
alter table public.memberships force row level security;
alter table public.invitations enable row level security;
alter table public.invitations force row level security;
alter table public.workspace_counters enable row level security;
alter table public.workspace_counters force row level security;
-- Policies for these tables are created in 0004 once the helper functions exist.

-- NOTE on trigger order: Postgres fires same-event triggers in name order.
-- `*_scope` (inherit workspace/client) must run before triggers that read
-- workspace_id, so those are named `*_zz_*` (numbering, plan limits).
