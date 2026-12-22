-- 0008 · Sales: proposal templates, proposals, line items, contracts, signatures.

create table public.proposal_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  body jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.proposal_templates is 'Sections (summary, scope, exclusions, fees, timeline, terms) with {{variables}}.';
create index proposal_templates_workspace_id_idx on public.proposal_templates (workspace_id);
create index proposal_templates_created_by_idx on public.proposal_templates (created_by);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  number text not null,
  title text not null check (char_length(title) between 1 and 300),
  status public.proposal_status not null default 'draft',
  summary_md text not null default '',
  scope_md text not null default '',
  exclusions_md text not null default '',
  revision_limit int not null default 2 check (revision_limit >= 0),
  timeline_md text not null default '',
  terms_md text not null default '',
  valid_until date,
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  version int not null default 1 check (version >= 1),
  template_id uuid references public.proposal_templates (id) on delete set null,
  sent_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  declined_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, number)
);
comment on table public.proposals is 'Proposal (PRO-0001). Members may only create/edit drafts; owner/admin send.';
create index proposals_workspace_status_idx on public.proposals (workspace_id, status);
create index proposals_client_id_idx on public.proposals (client_id);
create index proposals_template_id_idx on public.proposals (template_id);
create index proposals_created_by_idx on public.proposals (created_by);

create table public.proposal_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  position numeric not null default 0,
  kind public.proposal_item_kind not null default 'one_time',
  interval public.recurring_interval,
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(12, 3) not null default 1 check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  amount_minor bigint not null check (amount_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'recurring') = (interval is not null))
);
comment on table public.proposal_items is 'Fee line items (quantity × unit price, minor units).';
create index proposal_items_workspace_id_idx on public.proposal_items (workspace_id);
create index proposal_items_client_id_idx on public.proposal_items (client_id);
create index proposal_items_proposal_id_idx on public.proposal_items (proposal_id, position);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  proposal_id uuid references public.proposals (id) on delete set null,
  number text not null,
  status public.contract_status not null default 'draft',
  body_snapshot jsonb not null check (jsonb_typeof(body_snapshot) = 'object'),
  body_sha256 text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  signed_pdf_path text,
  sent_at timestamptz,
  locked_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, number)
);
comment on table public.contracts is 'Frozen snapshot of an accepted proposal. Body is immutable once locked_at is set.';
create index contracts_workspace_status_idx on public.contracts (workspace_id, status);
create index contracts_client_id_idx on public.contracts (client_id);
create index contracts_proposal_id_idx on public.contracts (proposal_id);
create index contracts_created_by_idx on public.contracts (created_by);

create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  contract_id uuid not null references public.contracts (id) on delete cascade,
  signer_kind public.signer_kind not null,
  signer_name text not null check (char_length(signer_name) between 1 and 200),
  signer_email extensions.citext not null,
  signer_contact_id uuid references public.contacts (id) on delete set null,
  signer_user_id uuid references auth.users (id),
  signed_at timestamptz not null default now(),
  ip inet,
  user_agent text check (user_agent is null or char_length(user_agent) <= 1000),
  consent_text text not null check (char_length(consent_text) between 1 and 2000),
  body_sha256 text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.signatures is 'E-signature evidence. Append-only (0013). Inserted only by the signing RPC.';
create index signatures_workspace_id_idx on public.signatures (workspace_id);
create index signatures_client_id_idx on public.signatures (client_id);
create index signatures_contract_id_idx on public.signatures (contract_id);
create index signatures_signer_contact_id_idx on public.signatures (signer_contact_id);
create index signatures_signer_user_id_idx on public.signatures (signer_user_id);

create trigger proposal_templates_updated_at before update on public.proposal_templates
  for each row execute function app.set_updated_at();
create trigger proposals_updated_at before update on public.proposals
  for each row execute function app.set_updated_at();
create trigger proposal_items_updated_at before update on public.proposal_items
  for each row execute function app.set_updated_at();
create trigger contracts_updated_at before update on public.contracts
  for each row execute function app.set_updated_at();

create trigger proposals_scope before insert or update on public.proposals
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger proposal_items_scope before insert or update on public.proposal_items
  for each row execute function app.inherit_scope('proposals', 'proposal_id', 'with_client');
create trigger contracts_scope before insert or update on public.contracts
  for each row execute function app.inherit_scope('clients', 'client_id');
create trigger signatures_scope before insert on public.signatures
  for each row execute function app.inherit_scope('contracts', 'contract_id', 'with_client');

create trigger proposals_zz_number before insert on public.proposals
  for each row execute function app.assign_number('proposal', 'PRO');
create trigger contracts_zz_number before insert on public.contracts
  for each row execute function app.assign_number('contract', 'CON');

/* Once a contract is locked its body, hash, client and proposal can never change. */
create or replace function app.protect_locked_contract()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.locked_at is not null and (
    new.body_snapshot is distinct from old.body_snapshot
    or new.body_sha256 is distinct from old.body_sha256
    or new.client_id is distinct from old.client_id
    or new.proposal_id is distinct from old.proposal_id
    or new.locked_at is distinct from old.locked_at
  ) then
    raise exception 'FORBIDDEN: contract is locked' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger contracts_protect_locked before update on public.contracts
  for each row execute function app.protect_locked_contract();

alter table public.proposal_templates enable row level security;
alter table public.proposal_templates force row level security;
alter table public.proposals enable row level security;
alter table public.proposals force row level security;
alter table public.proposal_items enable row level security;
alter table public.proposal_items force row level security;
alter table public.contracts enable row level security;
alter table public.contracts force row level security;
alter table public.signatures enable row level security;
alter table public.signatures force row level security;

create policy proposal_templates_select on public.proposal_templates for select to authenticated
  using (app.is_member(workspace_id));
create policy proposal_templates_write_admin on public.proposal_templates for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

-- proposals: owner/admin full; assigned members drafts only (cannot send); portal sees sent ones.
create policy proposals_select_team on public.proposals for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy proposals_select_portal on public.proposals for select to authenticated
  using (app.is_portal_user_for(client_id) and status <> 'draft');
create policy proposals_write_admin on public.proposals for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id))
  with check (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id));
create policy proposals_insert_member on public.proposals for insert to authenticated
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and status = 'draft');
create policy proposals_update_member on public.proposals for update to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and status = 'draft')
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and status = 'draft');
create policy proposals_delete_member on public.proposals for delete to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and status = 'draft');

/* Items of a proposal are editable only while the proposal is a draft (any team role). */
create or replace function app.proposal_is_draft(p uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.proposals where id = p and status = 'draft') $$;
revoke all on function app.proposal_is_draft(uuid) from public;
grant execute on function app.proposal_is_draft(uuid) to authenticated, service_role;

create policy proposal_items_select_team on public.proposal_items for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy proposal_items_select_portal on public.proposal_items for select to authenticated
  using (app.is_portal_user_for(client_id) and not app.proposal_is_draft(proposal_id));
create policy proposal_items_write_team on public.proposal_items for all to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id) and app.proposal_is_draft(proposal_id))
  with check (app.is_member(workspace_id) and app.can_access_client(client_id) and app.proposal_is_draft(proposal_id));

-- contracts: team reads; owner/admin write; portal reads non-drafts.
create policy contracts_select_team on public.contracts for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy contracts_select_portal on public.contracts for select to authenticated
  using (app.is_portal_user_for(client_id) and status <> 'draft');
create policy contracts_write_admin on public.contracts for all to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id))
  with check (app.has_role(workspace_id, '{owner,admin}') and app.can_access_client(client_id));

-- signatures: read-only for team and the client; inserted by the signing RPC only.
create policy signatures_select_team on public.signatures for select to authenticated
  using (app.is_member(workspace_id) and app.can_access_client(client_id));
create policy signatures_select_portal on public.signatures for select to authenticated
  using (app.is_portal_user_for(client_id));
