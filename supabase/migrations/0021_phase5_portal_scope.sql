-- Phase 5: client portal, change requests and approvals.
--
-- Most of the scope tables exist since 0010 (change_requests + append-only events,
-- append-only approvals). This migration adds the decision RPCs, so that every
-- approval row, status change, activity and audit entry is written in one
-- transaction and nobody can insert an approval directly (approvals still has no
-- insert policy).

-- ------------------------------------------------------------- columns -----

alter table public.change_requests
  add column invoice_on_approval boolean not null default true;
comment on column public.change_requests.invoice_on_approval is
  'When approved with a positive fee delta, add a line to the client''s draft invoice.';

-- --------------------------------------------------------- messages --------

/*
 * Visibility is fixed when a message is posted: an internal note can never be edited
 * into a client-visible one (it would surface old internal text in the portal), and
 * vice versa.
 */
create or replace function app.freeze_message_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility is distinct from old.visibility then
    raise exception 'VALIDATION: A message''s visibility cannot change after it is posted.' using errcode = '23514';
  end if;
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
create trigger messages_freeze_visibility before update on public.messages
  for each row execute function app.freeze_message_visibility();

-- --------------------------------------------------------- helpers ---------

/* Contracted revision limit for a deliverable: the accepted proposal behind its project. */
create or replace function app.revision_limit_for(p_deliverable uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select p.revision_limit
    from public.deliverables d
    join public.projects pj on pj.id = d.project_id
    join public.proposals p on p.id = pj.proposal_id
   where d.id = p_deliverable
$$;
revoke all on function app.revision_limit_for(uuid) from public;
grant execute on function app.revision_limit_for(uuid) to authenticated, service_role;

/*
 * Who is deciding: the client's portal user, or an owner/admin on the client's behalf
 * (reason required, AAL2 when MFA is enrolled). Raises NOT_FOUND for everyone else so
 * other tenants cannot probe for ids.
 */
create or replace function app.decider_kind(p_workspace uuid, p_client uuid, p_reason text)
returns public.actor_kind
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app.is_portal_user_for(p_client) then
    return 'client';
  end if;
  if app.has_role(p_workspace, '{owner,admin}') and app.can_access_client(p_client) then
    if nullif(btrim(coalesce(p_reason, '')), '') is null then
      raise exception 'VALIDATION: Say how the client approved (for example "approved by email on 3 March").'
        using errcode = '23514';
    end if;
    if not app.aal_ok() then
      raise exception 'FORBIDDEN: two-factor verification required' using errcode = '42501';
    end if;
    return 'member';
  end if;
  raise exception 'NOT_FOUND: item' using errcode = 'P0002';
end;
$$;
revoke all on function app.decider_kind(uuid, uuid, text) from public;
grant execute on function app.decider_kind(uuid, uuid, text) to authenticated, service_role;

-- ------------------------------------------------- deliverable decision ----

/*
 * Approve a shared deliverable, or request changes (comment required). Returns the
 * revision counts so the UI can prompt for a change request once the limit is passed.
 */
create or replace function public.decide_deliverable(
  p_deliverable uuid, p_decision public.approval_decision, p_comment text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.deliverables;
  kind public.actor_kind;
  used int;
  lim int;
begin
  select * into d from public.deliverables where id = p_deliverable for update;
  if d.id is null then
    raise exception 'NOT_FOUND: item' using errcode = 'P0002';
  end if;
  kind := app.decider_kind(d.workspace_id, d.client_id, p_reason);
  if not app.project_is_live(d.project_id) then
    raise exception 'NOT_FOUND: item' using errcode = 'P0002';
  end if;
  if p_decision not in ('approved', 'changes_requested') then
    raise exception 'VALIDATION: Approve or request changes.' using errcode = '23514';
  end if;
  if d.status <> 'shared' then
    raise exception 'VALIDATION: This deliverable is not waiting for a decision.' using errcode = '23514';
  end if;
  if p_decision = 'changes_requested' and nullif(btrim(coalesce(p_comment, '')), '') is null then
    raise exception 'VALIDATION: Say what should change.' using errcode = '23514';
  end if;

  insert into public.approvals (workspace_id, client_id, subject_type, deliverable_id, decision, comment,
                                decided_by, decided_by_kind, on_behalf_reason)
  values (d.workspace_id, d.client_id, 'deliverable', d.id, p_decision, nullif(btrim(coalesce(p_comment, '')), ''),
          auth.uid(), kind, case when kind = 'member' then btrim(p_reason) end);

  update public.deliverables set status = p_decision::text::public.deliverable_status
   where id = d.id returning revisions_used into used;
  lim := app.revision_limit_for(d.id);

  insert into public.activities (workspace_id, client_id, kind, source, subject, visibility, actor_id, actor_kind, created_by)
  values (d.workspace_id, d.client_id, 'system', 'system',
          case p_decision when 'approved' then 'Deliverable approved: ' else 'Changes requested: ' end || d.title,
          'client', auth.uid(), kind, auth.uid());
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (d.workspace_id, auth.uid(), kind,
          case p_decision when 'approved' then 'deliverable.approved' else 'deliverable.changes_requested' end,
          'deliverable', d.id,
          jsonb_build_object('revisions_used', used, 'revision_limit', lim, 'on_behalf_reason',
                             case when kind = 'member' then btrim(p_reason) end));

  return jsonb_build_object('revisions_used', used, 'revision_limit', lim,
                            'over_limit', lim is not null and used > lim);
end;
$$;
revoke all on function public.decide_deliverable(uuid, public.approval_decision, text, text) from public, anon;
grant execute on function public.decide_deliverable(uuid, public.approval_decision, text, text) to authenticated;

-- ------------------------------------------------ change request decision --

/*
 * Approve or reject an open change request. On approval: shift the project end date
 * by date_delta_days (with an activity), and add the fee delta to the client's draft
 * invoice when invoice_on_approval and the fee is positive. Returns the invoice id
 * (or null).
 */
create or replace function public.decide_change_request(
  p_change_request uuid, p_decision public.approval_decision, p_comment text, p_reason text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cr public.change_requests;
  kind public.actor_kind;
  pj public.projects;
  inv uuid;
  ws_currency text;
begin
  select * into cr from public.change_requests where id = p_change_request for update;
  if cr.id is null then
    raise exception 'NOT_FOUND: item' using errcode = 'P0002';
  end if;
  kind := app.decider_kind(cr.workspace_id, cr.client_id, p_reason);
  if p_decision not in ('approved', 'rejected') then
    raise exception 'VALIDATION: Approve or reject.' using errcode = '23514';
  end if;
  if cr.status <> 'open' then
    raise exception 'VALIDATION: This change request is already %.', cr.status using errcode = '23514';
  end if;

  insert into public.approvals (workspace_id, client_id, subject_type, change_request_id, decision, comment,
                                decided_by, decided_by_kind, on_behalf_reason)
  values (cr.workspace_id, cr.client_id, 'change_request', cr.id, p_decision,
          nullif(btrim(coalesce(p_comment, '')), ''), auth.uid(), kind,
          case when kind = 'member' then btrim(p_reason) end);

  update public.change_requests
     set status = p_decision::text::public.change_request_status,
         decision_reason = coalesce(case when kind = 'member' then btrim(p_reason) end,
                                    nullif(btrim(coalesce(p_comment, '')), ''))
   where id = cr.id;

  if p_decision = 'approved' then
    if cr.project_id is not null and cr.date_delta_days <> 0 then
      select * into pj from public.projects where id = cr.project_id for update;
      if pj.end_date is not null then
        -- Never before the start date.
        update public.projects
           set end_date = greatest(pj.end_date + cr.date_delta_days, coalesce(pj.start_date, pj.end_date + cr.date_delta_days))
         where id = pj.id;
        insert into public.activities (workspace_id, client_id, kind, source, subject, visibility, actor_id, actor_kind, created_by)
        values (cr.workspace_id, cr.client_id, 'system', 'system',
                pj.name || ' end date moved ' || case when cr.date_delta_days > 0 then 'out ' else 'in ' end
                  || abs(cr.date_delta_days) || ' day' || case when abs(cr.date_delta_days) = 1 then '' else 's' end
                  || ' by ' || cr.number,
                'client', auth.uid(), kind, auth.uid());
      end if;
    end if;

    if cr.invoice_on_approval and cr.fee_delta_minor > 0 then
      select i.id into inv from public.invoices i
       where i.client_id = cr.client_id and i.status = 'draft'
       order by i.created_at desc limit 1 for update;
      if inv is null then
        select w.currency into ws_currency from public.workspaces w where w.id = cr.workspace_id;
        insert into public.invoices (workspace_id, client_id, due_date, currency, notes, created_by)
        values (cr.workspace_id, cr.client_id, current_date + 14, ws_currency,
                'Created from approved change request ' || cr.number, auth.uid())
        returning id into inv;
      end if;
      insert into public.invoice_items (invoice_id, position, description, quantity, unit_price_minor, amount_minor, change_request_id)
      values (inv,
              coalesce((select max(position) + 1 from public.invoice_items where invoice_id = inv), 0),
              left(cr.number || ': ' || cr.title, 500), 1, cr.fee_delta_minor, cr.fee_delta_minor, cr.id);
      update public.invoices i
         set subtotal_minor = s.sub,
             tax_minor = round(s.sub * i.tax_rate_bps / 10000.0)::bigint,
             total_minor = s.sub + round(s.sub * i.tax_rate_bps / 10000.0)::bigint
        from (select coalesce(sum(amount_minor), 0) as sub from public.invoice_items where invoice_id = inv) s
       where i.id = inv;
    end if;
  end if;

  insert into public.activities (workspace_id, client_id, kind, source, subject, visibility, actor_id, actor_kind, created_by)
  values (cr.workspace_id, cr.client_id, 'system', 'system',
          'Change request ' || cr.number || ' ' || p_decision::text || ': ' || cr.title,
          'client', auth.uid(), kind, auth.uid());
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (cr.workspace_id, auth.uid(), kind, 'change_request.' || p_decision::text, 'change_request', cr.id,
          jsonb_build_object('fee_delta_minor', cr.fee_delta_minor, 'date_delta_days', cr.date_delta_days,
                             'invoice_id', inv, 'on_behalf_reason', case when kind = 'member' then btrim(p_reason) end));
  return inv;
end;
$$;
revoke all on function public.decide_change_request(uuid, public.approval_decision, text, text) from public, anon;
grant execute on function public.decide_change_request(uuid, public.approval_decision, text, text) to authenticated;

/* The person (or team) who raised an open change request can withdraw it. */
create or replace function public.withdraw_change_request(p_change_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cr public.change_requests;
begin
  select * into cr from public.change_requests where id = p_change_request for update;
  if cr.id is null
     or not (app.is_portal_user_for(cr.client_id) or (app.is_member(cr.workspace_id) and app.can_access_client(cr.client_id))) then
    raise exception 'NOT_FOUND: item' using errcode = 'P0002';
  end if;
  if cr.status <> 'open' then
    raise exception 'VALIDATION: This change request is already %.', cr.status using errcode = '23514';
  end if;
  if app.is_portal_user_for(cr.client_id) and not app.is_member(cr.workspace_id)
     and (cr.requested_by_kind <> 'client' or cr.requested_by is distinct from auth.uid()) then
    raise exception 'FORBIDDEN: Only the person who raised it can withdraw it.' using errcode = '42501';
  end if;
  if app.is_member(cr.workspace_id) and cr.requested_by_kind <> 'team' then
    raise exception 'FORBIDDEN: The client raised this request; approve or reject it instead.' using errcode = '42501';
  end if;
  update public.change_requests set status = 'withdrawn' where id = cr.id;
end;
$$;
revoke all on function public.withdraw_change_request(uuid) from public, anon;
grant execute on function public.withdraw_change_request(uuid) to authenticated;

/*
 * Status changes go through the RPCs above. Direct updates may still edit an open
 * request's wording and impact, but not decide it (the 0010 policies let owners/admins
 * update the row, which would skip the approval record).
 */
create or replace function app.guard_change_request_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The RPCs are definer functions (current_user = their owner); API callers are
  -- 'authenticated'. Service-role/system jobs are neither and are trusted.
  if current_user in ('authenticated', 'anon') then
    if old.status <> 'open' then
      raise exception 'FORBIDDEN: change request is already %', old.status using errcode = '42501';
    end if;
    if new.status is distinct from old.status and new.status <> 'withdrawn' then
      raise exception 'FORBIDDEN: decide change requests through Approve, Reject or Withdraw' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger change_requests_guard_status before update on public.change_requests
  for each row execute function app.guard_change_request_status();

/*
 * A client decision on a deliverable (approved / changes requested) is only recorded
 * through decide_deliverable, which also writes the approval. The team policy on
 * deliverables would otherwise let a member set those statuses directly.
 */
create or replace function app.guard_deliverable_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and new.status in ('approved', 'changes_requested')
     and current_user in ('authenticated', 'anon') then
    raise exception 'FORBIDDEN: only the client (or an admin on their behalf) can approve or request changes'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger deliverables_guard_decision before update on public.deliverables
  for each row execute function app.guard_deliverable_decision();
