-- Phase 4: proposals → contracts → signatures, project templates, tasks and deliverables.
--
-- The tables exist since 0008/0009. This migration adds:
--   * proposal totals computed by the database (amount = quantity × unit price, rounded),
--     workspace currency, and content frozen once a proposal leaves draft;
--   * the proposal → contract → signature flow as narrow RPCs: the contract body is a
--     snapshot built from database rows (never from input) and hashed with SHA-256;
--   * consent text owned by the database, so what is shown is exactly what is stored;
--   * project creation from a template (relative due dates), task checklists and
--     task attachments (files.task_id);
--   * a QC review RPC that records the review and moves the deliverable atomically.

-- ------------------------------------------------------------------ columns ----

alter table public.tasks
  add column checklist jsonb not null default '[]'::jsonb
    check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 100);
comment on column public.tasks.checklist is 'Sub-items: [{"id": uuid, "title": text, "done": bool}] (≤ 100).';

alter table public.files
  add column task_id uuid references public.tasks (id) on delete set null;
create index files_task_id_idx on public.files (task_id);
comment on column public.files.task_id is 'Optional: the task this file is attached to (same client).';

alter table public.proposals
  add column project_template_id uuid references public.project_templates (id) on delete set null,
  add column client_status_on_accept public.client_status
    check (client_status_on_accept is null or client_status_on_accept in ('onboarding', 'active'));
create index proposals_project_template_id_idx on public.proposals (project_template_id);
comment on column public.proposals.project_template_id is 'If set, accepting creates a project from this template.';
comment on column public.proposals.client_status_on_accept is 'If set, accepting moves the client to this status.';

alter table public.contracts
  add column signed_pdf_file_id uuid references public.files (id) on delete set null;
create index contracts_signed_pdf_file_id_idx on public.contracts (signed_pdf_file_id);

-- -------------------------------------------------------- task attachments ----

create or replace function app.validate_file_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.task_id is not null and not exists (
    select 1 from public.tasks t where t.id = new.task_id and t.client_id = new.client_id
  ) then
    raise exception 'VALIDATION: That task belongs to another client.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger files_validate_task before insert or update of task_id, client_id on public.files
  for each row execute function app.validate_file_task();

-- ------------------------------------------------------------- proposals ----

/* Line amount is always quantity × unit price, rounded half up to a whole minor unit. */
create or replace function app.proposal_item_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.amount_minor := round(new.quantity * new.unit_price_minor)::bigint;
  return new;
end;
$$;
create trigger proposal_items_amount before insert or update on public.proposal_items
  for each row execute function app.proposal_item_amount();

/* Subtotal = sum of all line amounts (one-time and recurring), kept by the database. */
create or replace function app.proposal_recalc_subtotal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid := coalesce(new.proposal_id, old.proposal_id);
begin
  update public.proposals p
     set subtotal_minor = coalesce((select sum(i.amount_minor) from public.proposal_items i where i.proposal_id = pid), 0)
   where p.id = pid;
  return null;
end;
$$;
create trigger proposal_items_zz_subtotal after insert or update or delete on public.proposal_items
  for each row execute function app.proposal_recalc_subtotal();

/*
 * Proposal rules:
 *   - currency is the workspace currency, set on insert;
 *   - content is frozen once the proposal leaves draft (recall to draft to edit);
 *   - status moves: draft → sent; sent → viewed | draft; sent/viewed → declined | expired | draft;
 *     accepted only through accept_proposal (which sets app.via_rpc).
 */
create or replace function app.proposal_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  via text := coalesce(current_setting('app.via_rpc', true), '');
begin
  if tg_op = 'INSERT' then
    select w.currency into new.currency from public.workspaces w where w.id = new.workspace_id;
    if new.status <> 'draft' and via = '' and auth.uid() is not null then
      raise exception 'FORBIDDEN: new proposals start as draft' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.currency is distinct from old.currency then
    raise exception 'FORBIDDEN: proposal currency cannot change' using errcode = '42501';
  end if;

  if old.status <> 'draft' and new.status <> 'draft' and (
    new.title is distinct from old.title or new.summary_md is distinct from old.summary_md
    or new.scope_md is distinct from old.scope_md or new.exclusions_md is distinct from old.exclusions_md
    or new.revision_limit is distinct from old.revision_limit or new.timeline_md is distinct from old.timeline_md
    or new.terms_md is distinct from old.terms_md or new.valid_until is distinct from old.valid_until
    or new.client_id is distinct from old.client_id
    or new.project_template_id is distinct from old.project_template_id
    or new.client_status_on_accept is distinct from old.client_status_on_accept
  ) then
    raise exception 'VALIDATION: A sent proposal cannot be edited. Move it back to draft first.' using errcode = '23514';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status = 'sent')
      or (old.status = 'sent' and new.status = 'viewed' and (via = 'mark_proposal_viewed' or auth.uid() is null))
      or (old.status in ('sent', 'viewed') and new.status in ('draft', 'declined', 'expired'))
      or (old.status in ('sent', 'viewed') and new.status = 'accepted' and via = 'accept_proposal')
      or (old.status in ('declined', 'expired') and new.status = 'draft')
    ) then
      raise exception 'FORBIDDEN: proposal cannot move from % to %', old.status, new.status using errcode = '42501';
    end if;
    if new.status in ('sent', 'declined', 'expired') or old.status <> 'draft' then
      if auth.uid() is not null and not app.has_role(new.workspace_id, '{owner,admin}') and via = '' then
        raise exception 'FORBIDDEN: only owners and admins change a proposal''s status' using errcode = '42501';
      end if;
    end if;
    if new.status = 'sent' then
      if not exists (select 1 from public.proposal_items i where i.proposal_id = new.id) then
        raise exception 'VALIDATION: Add at least one fee line before sending.' using errcode = '23514';
      end if;
      new.sent_at := now();
      new.viewed_at := null;
    elsif new.status = 'viewed' then
      new.viewed_at := coalesce(new.viewed_at, now());
    elsif new.status = 'accepted' then
      new.accepted_at := now();
    elsif new.status = 'declined' then
      new.declined_at := now();
    elsif new.status = 'draft' then
      new.sent_at := null;
      new.viewed_at := null;
      new.declined_at := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger proposals_z_guard before insert or update on public.proposals
  for each row execute function app.proposal_guard();

/* The portal marks a sent proposal as viewed when its contact opens it. */
create or replace function public.mark_proposal_viewed(p_proposal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pr public.proposals;
begin
  select * into pr from public.proposals where id = p_proposal;
  if pr.id is null or not app.is_portal_user_for(pr.client_id) then
    raise exception 'NOT_FOUND: proposal' using errcode = 'P0002';
  end if;
  if pr.status = 'sent' then
    perform set_config('app.via_rpc', 'mark_proposal_viewed', true);
    update public.proposals set status = 'viewed' where id = pr.id;
    perform set_config('app.via_rpc', '', true);
  end if;
end;
$$;
revoke all on function public.mark_proposal_viewed(uuid) from public, anon;
grant execute on function public.mark_proposal_viewed(uuid) to authenticated;

-- ------------------------------------------------------ project templates ----

/*
 * Creates a project with milestones and tasks from a template. Dates are relative to
 * p_start: milestone.due = start + offset_days, task.due = start + offset_days.
 * Internal (not granted): callers check access first.
 */
create or replace function app.instantiate_project(
  p_client uuid, p_template uuid, p_name text, p_start date, p_proposal uuid, p_actor uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cl public.clients;
  tpl public.project_templates;
  ws public.workspaces;
  pid uuid;
  mid uuid;
  m jsonb;
  t jsonb;
  mpos int := 0;
  tpos int := 0;
  last_due date := p_start;
  due date;
begin
  select * into cl from public.clients where id = p_client and deleted_at is null;
  select * into tpl from public.project_templates where id = p_template;
  if cl.id is null or tpl.id is null or tpl.workspace_id <> cl.workspace_id then
    raise exception 'NOT_FOUND: template' using errcode = 'P0002';
  end if;
  select * into ws from public.workspaces where id = cl.workspace_id;
  if jsonb_array_length(coalesce(tpl.body->'milestones', '[]'::jsonb)) > 50 then
    raise exception 'VALIDATION: A template can have at most 50 milestones.' using errcode = '23514';
  end if;

  insert into public.projects (workspace_id, client_id, name, status, start_date, currency, template_id, proposal_id, created_by)
  values (cl.workspace_id, cl.id, left(coalesce(nullif(btrim(p_name), ''), tpl.name), 200), 'active', p_start,
          ws.currency, tpl.id, p_proposal, p_actor)
  returning id into pid;

  for m in select * from jsonb_array_elements(coalesce(tpl.body->'milestones', '[]'::jsonb)) loop
    mpos := mpos + 1;
    due := p_start + greatest(coalesce((m->>'offset_days')::int, 0), 0);
    last_due := greatest(last_due, due);
    insert into public.milestones (workspace_id, client_id, project_id, title, due_date, position, visibility)
    values (cl.workspace_id, cl.id, pid, left(coalesce(nullif(btrim(m->>'title'), ''), 'Milestone ' || mpos), 300), due, mpos,
            coalesce((m->>'visibility')::public.visibility, 'client'))
    returning id into mid;
    for t in select * from jsonb_array_elements(coalesce(m->'tasks', '[]'::jsonb)) loop
      tpos := tpos + 1;
      if tpos > 500 then
        raise exception 'VALIDATION: A template can have at most 500 tasks.' using errcode = '23514';
      end if;
      due := p_start + greatest(coalesce((t->>'offset_days')::int, 0), 0);
      last_due := greatest(last_due, due);
      insert into public.tasks (workspace_id, client_id, project_id, milestone_id, title, priority, due_date, position, visibility, created_by)
      values (cl.workspace_id, cl.id, pid, mid, left(coalesce(nullif(btrim(t->>'title'), ''), 'Task ' || tpos), 300),
              coalesce((t->>'priority')::public.task_priority, 'medium'), due, tpos,
              coalesce((t->>'visibility')::public.visibility, 'internal'), p_actor);
    end loop;
  end loop;

  update public.projects set end_date = last_due where id = pid;
  insert into public.activities (workspace_id, client_id, kind, source, subject, actor_id, actor_kind, created_by)
  values (cl.workspace_id, cl.id, 'system', 'system', 'Project created: ' || left(coalesce(nullif(btrim(p_name), ''), tpl.name), 200),
          p_actor, case when p_actor is null then 'system' else 'member' end::public.actor_kind, p_actor);
  return pid;
end;
$$;
revoke all on function app.instantiate_project(uuid, uuid, text, date, uuid, uuid) from public;

create or replace function public.create_project_from_template(
  p_client uuid, p_template uuid, p_name text, p_start date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws uuid;
begin
  select workspace_id into ws from public.clients where id = p_client and deleted_at is null;
  if ws is null or not app.is_member(ws) or not app.can_access_client(p_client) then
    raise exception 'NOT_FOUND: client' using errcode = 'P0002';
  end if;
  if p_start is null then
    raise exception 'VALIDATION: Choose a start date.' using errcode = '23514';
  end if;
  return app.instantiate_project(p_client, p_template, p_name, p_start, null, auth.uid());
end;
$$;
revoke all on function public.create_project_from_template(uuid, uuid, text, date) from public, anon;
grant execute on function public.create_project_from_template(uuid, uuid, text, date) to authenticated;

-- ------------------------------------------------- accept → contract snapshot ----

/* The body the client signs: built only from database rows. */
create or replace function app.proposal_snapshot(p_proposal uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'proposal_id', p.id,
    'proposal_number', p.number,
    'title', p.title,
    'client', jsonb_build_object('id', c.id, 'name', c.name),
    'workspace', jsonb_build_object('id', w.id, 'name', w.name),
    'currency', p.currency,
    'summary_md', p.summary_md,
    'scope_md', p.scope_md,
    'exclusions_md', p.exclusions_md,
    'revision_limit', p.revision_limit,
    'timeline_md', p.timeline_md,
    'terms_md', p.terms_md,
    'valid_until', p.valid_until,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', i.kind, 'interval', i.interval, 'description', i.description,
               'quantity', i.quantity, 'unit_price_minor', i.unit_price_minor, 'amount_minor', i.amount_minor)
             order by i.position, i.created_at, i.id)
      from public.proposal_items i where i.proposal_id = p.id), '[]'::jsonb),
    'subtotal_minor', p.subtotal_minor
  )
  from public.proposals p
  join public.clients c on c.id = p.client_id
  join public.workspaces w on w.id = p.workspace_id
  where p.id = p_proposal
$$;
revoke all on function app.proposal_snapshot(uuid) from public;

/* SHA-256 of the snapshot's canonical jsonb text (Postgres orders jsonb keys deterministically). */
create or replace function app.snapshot_sha256(p_body jsonb)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(extensions.digest(p_body::text, 'sha256'), 'hex') $$;
grant execute on function app.snapshot_sha256(jsonb) to authenticated, service_role;

/*
 * The client's portal user accepts a sent proposal. Creates the contract from a frozen
 * snapshot (status sent, ready to sign), and optionally a project and a client status change.
 * Returns the contract id.
 */
create or replace function public.accept_proposal(p_proposal uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  pr public.proposals;
  body jsonb;
  cid uuid;
  cur public.client_status;
begin
  select * into pr from public.proposals where id = p_proposal for update;
  if pr.id is null or not app.is_portal_user_for(pr.client_id) then
    raise exception 'NOT_FOUND: proposal' using errcode = 'P0002';
  end if;
  if pr.status not in ('sent', 'viewed') then
    raise exception 'VALIDATION: This proposal can no longer be accepted.' using errcode = '23514';
  end if;
  if pr.valid_until is not null and pr.valid_until < current_date then
    raise exception 'VALIDATION: This proposal has expired. Ask the agency for a new one.' using errcode = '23514';
  end if;

  body := app.proposal_snapshot(pr.id);
  perform set_config('app.via_rpc', 'accept_proposal', true);
  update public.proposals set status = 'accepted' where id = pr.id;
  perform set_config('app.via_rpc', '', true);

  insert into public.contracts (workspace_id, client_id, proposal_id, status, body_snapshot, body_sha256, sent_at, created_by)
  values (pr.workspace_id, pr.client_id, pr.id, 'sent', body, app.snapshot_sha256(body), now(), auth.uid())
  returning id into cid;

  insert into public.activities (workspace_id, client_id, kind, source, subject, visibility, actor_id, actor_kind, created_by)
  values (pr.workspace_id, pr.client_id, 'system', 'system', 'Proposal accepted: ' || pr.title, 'client', auth.uid(), 'client', auth.uid());

  if pr.project_template_id is not null then
    perform app.instantiate_project(pr.client_id, pr.project_template_id, pr.title, current_date, pr.id, pr.created_by);
  end if;
  if pr.client_status_on_accept is not null then
    select status into cur from public.clients where id = pr.client_id;
    if cur in ('lead', 'onboarding') and cur <> pr.client_status_on_accept then
      update public.clients set status = pr.client_status_on_accept where id = pr.client_id;
    end if;
  end if;
  return cid;
end;
$$;
revoke all on function public.accept_proposal(uuid) from public, anon;
grant execute on function public.accept_proposal(uuid) to authenticated;

-- ------------------------------------------------------------- signatures ----

/* The exact consent text for a signer. Shown in the UI and stored with the signature. */
create or replace function app.consent_text(p_kind public.signer_kind, p_party text)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'I agree that typing my name below is my electronic signature, that I have read this contract, '
      || 'and that I am authorised to sign it for ' || p_party || '.'
$$;

/* Which party the caller would sign for on this contract, or null if they cannot sign it. */
create or replace function app.signer_role(c public.contracts)
returns public.signer_kind
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when app.is_portal_user_for(c.client_id) then 'client'::public.signer_kind
    when app.has_role(c.workspace_id, '{owner,admin}') and app.can_access_client(c.client_id) then 'agency'::public.signer_kind
  end
$$;

create or replace function public.signing_consent_text(p_contract uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.contracts;
  kind public.signer_kind;
begin
  select * into c from public.contracts where id = p_contract;
  kind := case when c.id is null then null else app.signer_role(c) end;
  if kind is null then
    raise exception 'NOT_FOUND: contract' using errcode = 'P0002';
  end if;
  return app.consent_text(kind, case kind when 'client' then c.body_snapshot#>>'{client,name}'
                                         else c.body_snapshot#>>'{workspace,name}' end);
end;
$$;
revoke all on function public.signing_consent_text(uuid) from public, anon;
grant execute on function public.signing_consent_text(uuid) to authenticated;

/*
 * Records an e-signature. The client signs a sent contract (→ signed, locked); an owner or
 * admin may then countersign. signed_at is server time; the body hash is copied from the
 * contract. p_ip / p_user_agent come from the server action's request headers.
 */
create or replace function public.sign_contract(
  p_contract uuid, p_name text, p_consent text, p_ip text, p_user_agent text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.contracts;
  kind public.signer_kind;
  party text;
  signer_email text;
  contact uuid;
  addr inet;
  sid uuid;
  nm text := btrim(coalesce(p_name, ''));
begin
  select * into c from public.contracts where id = p_contract for update;
  kind := case when c.id is null then null else app.signer_role(c) end;
  if kind is null then
    raise exception 'NOT_FOUND: contract' using errcode = 'P0002';
  end if;
  if char_length(nm) < 2 or char_length(nm) > 200 then
    raise exception 'VALIDATION: Type your full name to sign.' using errcode = '23514';
  end if;
  party := case kind when 'client' then c.body_snapshot#>>'{client,name}' else c.body_snapshot#>>'{workspace,name}' end;
  if p_consent is distinct from app.consent_text(kind, party) then
    raise exception 'VALIDATION: Please tick the consent box to sign.' using errcode = '23514';
  end if;

  if kind = 'client' then
    if c.status <> 'sent' then
      raise exception 'VALIDATION: This contract is not waiting for your signature.' using errcode = '23514';
    end if;
    select pa.contact_id into contact from public.portal_access pa
     where pa.user_id = auth.uid() and pa.client_id = c.client_id and pa.revoked_at is null
     order by pa.created_at limit 1;
  else
    if c.status <> 'signed' then
      raise exception 'VALIDATION: The client signs first; you can countersign afterwards.' using errcode = '23514';
    end if;
    if exists (select 1 from public.signatures s where s.contract_id = c.id and s.signer_kind = 'agency') then
      raise exception 'VALIDATION: This contract is already countersigned.' using errcode = '23514';
    end if;
    if not app.aal_ok() then
      raise exception 'FORBIDDEN: two-factor verification required' using errcode = '42501';
    end if;
  end if;

  select u.email into signer_email from auth.users u where u.id = auth.uid();
  begin
    addr := nullif(btrim(p_ip), '')::inet;
  exception when others then
    addr := null;
  end;

  insert into public.signatures (workspace_id, client_id, contract_id, signer_kind, signer_name, signer_email,
                                 signer_contact_id, signer_user_id, signed_at, ip, user_agent, consent_text, body_sha256)
  values (c.workspace_id, c.client_id, c.id, kind, nm, signer_email, contact, auth.uid(), now(), addr,
          left(p_user_agent, 1000), p_consent, c.body_sha256)
  returning id into sid;

  if kind = 'client' then
    update public.contracts set status = 'signed', locked_at = now() where id = c.id;
  end if;

  insert into public.activities (workspace_id, client_id, kind, source, subject, visibility, actor_id, actor_kind, created_by)
  values (c.workspace_id, c.client_id, 'system', 'system',
          case kind when 'client' then 'Contract signed by ' else 'Contract countersigned by ' end || nm,
          'client', auth.uid(), case kind when 'client' then 'client' else 'member' end::public.actor_kind, auth.uid());
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, ip, user_agent, after)
  values (c.workspace_id, auth.uid(), case kind when 'client' then 'client' else 'member' end::public.actor_kind,
          case kind when 'client' then 'contract.signed' else 'contract.countersigned' end, 'contract', c.id,
          addr, left(p_user_agent, 1000), jsonb_build_object('body_sha256', c.body_sha256, 'signature_id', sid));
  return sid;
end;
$$;
revoke all on function public.sign_contract(uuid, text, text, text, text) from public, anon;
grant execute on function public.sign_contract(uuid, text, text, text, text) to authenticated;

/*
 * Attaches the rendered signed PDF (a files row the caller just uploaded) to a signed
 * contract. Allowed for the person who signed in the last 15 minutes, or an owner/admin.
 */
create or replace function public.attach_contract_pdf(p_contract uuid, p_file uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.contracts;
  f public.files;
begin
  select * into c from public.contracts where id = p_contract for update;
  if c.id is null or app.signer_role(c) is null then
    raise exception 'NOT_FOUND: contract' using errcode = 'P0002';
  end if;
  if c.status <> 'signed' then
    raise exception 'VALIDATION: Only signed contracts have a signed PDF.' using errcode = '23514';
  end if;
  if not (
    app.has_role(c.workspace_id, '{owner,admin}')
    or exists (select 1 from public.signatures s where s.contract_id = c.id and s.signer_user_id = auth.uid()
               and s.signed_at > now() - interval '15 minutes')
  ) then
    raise exception 'FORBIDDEN: cannot attach a PDF to this contract' using errcode = '42501';
  end if;
  select * into f from public.files where id = p_file and deleted_at is null;
  if f.id is null or f.client_id <> c.client_id or f.uploaded_by is distinct from auth.uid()
     or f.mime_type <> 'application/pdf' or f.visibility <> 'client' then
    raise exception 'VALIDATION: That file cannot be used as the signed PDF.' using errcode = '23514';
  end if;
  update public.contracts set signed_pdf_file_id = f.id, signed_pdf_path = f.storage_path where id = c.id;
end;
$$;
revoke all on function public.attach_contract_pdf(uuid, uuid) from public, anon;
grant execute on function public.attach_contract_pdf(uuid, uuid) to authenticated;

-- ------------------------------------------------------------ deliverables ----

/* Records a QC review and moves the deliverable in one step (pass → qc_passed, fail → draft). */
create or replace function public.review_deliverable(p_deliverable uuid, p_decision public.qc_decision, p_notes text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d public.deliverables;
begin
  select * into d from public.deliverables where id = p_deliverable;
  if d.id is null then
    raise exception 'NOT_FOUND: deliverable' using errcode = 'P0002';
  end if;
  if d.status <> 'qc_pending' then
    raise exception 'VALIDATION: This deliverable is not waiting for QC.' using errcode = '23514';
  end if;
  if p_decision = 'fail' and char_length(btrim(coalesce(p_notes, ''))) = 0 then
    raise exception 'VALIDATION: Add a note saying what needs to change.' using errcode = '23514';
  end if;
  insert into public.deliverable_reviews (workspace_id, client_id, deliverable_id, reviewer_id, decision, notes)
  values (d.workspace_id, d.client_id, d.id, auth.uid(), p_decision, nullif(btrim(p_notes), ''));
  update public.deliverables
     set status = case p_decision when 'pass' then 'qc_passed' else 'draft' end::public.deliverable_status
   where id = d.id;
end;
$$;
revoke all on function public.review_deliverable(uuid, public.qc_decision, text) from public, anon;
grant execute on function public.review_deliverable(uuid, public.qc_decision, text) to authenticated;
