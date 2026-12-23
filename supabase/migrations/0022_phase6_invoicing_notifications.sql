-- Phase 6: invoicing (totals, lifecycle, recurring, reminders), email outbox templates,
-- notifications for every product event, dashboard widgets and job functions.

-- =========================================================== helpers =====
/* Today's date in the workspace's time zone (due dates and schedules are dates there). */
create or replace function app.ws_today(ws uuid)
returns date
language sql stable security definer set search_path = ''
as $$ select (now() at time zone coalesce((select timezone from public.workspaces where id = ws), 'UTC'))::date $$;
revoke all on function app.ws_today(uuid) from public;
grant execute on function app.ws_today(uuid) to authenticated, service_role;

/* Owners/admins plus members assigned to the client: the team that hears about a client. */
create or replace function app.client_team(client uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select m.user_id as u
    from public.clients c
    join public.memberships m on m.workspace_id = c.workspace_id and m.role in ('owner', 'admin')
    where c.id = client
    union
    select ca.user_id from public.client_assignments ca where ca.client_id = client
  ) t
$$;

/* Owners and admins of a workspace (money events). */
create or replace function app.workspace_admins(ws uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(user_id), '{}') from public.memberships
  where workspace_id = ws and role in ('owner', 'admin')
$$;

/* Active portal users of a client. */
create or replace function app.client_portal_users(client uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct pa.user_id), '{}')
  from public.portal_access pa
  join public.contacts ct on ct.id = pa.contact_id and ct.deleted_at is null
  where pa.client_id = client and pa.revoked_at is null
$$;
revoke all on function app.client_team(uuid), app.workspace_admins(uuid), app.client_portal_users(uuid) from public;

-- ===================================================== email outbox ======
-- Rows may carry a template and data instead of rendered HTML: the email-outbox job
-- renders them (and signs file links) at send time, so database triggers can queue mail.
alter table public.email_outbox
  alter column html drop not null,
  alter column text drop not null,
  add column template text check (template is null or template ~ '^[a-z_.]+$'),
  add column data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  add constraint email_outbox_body_or_template check (template is not null or (html is not null and text is not null));
comment on column public.email_outbox.template is 'Rendered by the email-outbox job (src/features/notifications/templates.ts).';

create or replace function app.enqueue_email(ws uuid, to_email text, subject text, template text, data jsonb, key text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.email_outbox (workspace_id, to_email, subject, template, data, tag, idempotency_key)
  values (ws, to_email, left(subject, 500), template, data, template, key)
  on conflict (idempotency_key) do nothing
$$;
revoke all on function app.enqueue_email(uuid, text, text, text, jsonb, text) from public;

/*
 * Claim a batch for sending: queued or failed rows that are due (max 5 attempts), plus
 * rows stuck in "sending" for 15 minutes. SKIP LOCKED lets overlapping runs share work.
 */
create or replace function app.claim_emails(p_limit int)
returns setof public.email_outbox
language sql security definer set search_path = ''
as $$
  update public.email_outbox o
  set status = 'sending', attempts = o.attempts + 1, updated_at = now()
  where o.id in (
    select id from public.email_outbox
    where attempts < 5
      and ((status in ('queued', 'failed') and next_attempt_at <= now())
           or (status = 'sending' and updated_at < now() - interval '15 minutes'))
    order by next_attempt_at
    limit greatest(p_limit, 0)
    for update skip locked
  )
  returning o.*
$$;
revoke all on function app.claim_emails(int) from public;
grant execute on function app.claim_emails(int) to service_role;

-- ===================================================== notifications =====
alter table public.notifications
  add column dedupe_key text unique check (dedupe_key is null or char_length(dedupe_key) <= 300);
comment on column public.notifications.dedupe_key is 'Stops a job from notifying twice (e.g. task.due_tomorrow:<task>:<date>).';

/*
 * Notify users of an event, honouring each user's preference for it:
 *   in_app → notification only; email → notification and an email; off → nothing.
 * Default: in_app for team members, email for portal users (they rarely sit in the app).
 * The actor (auth.uid()) is never notified of their own action.
 */
create or replace function app.notify(
  ws uuid, users uuid[], event text, title text, body text, link text,
  entity_type text, entity uuid, dedupe text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid;
  ch public.notification_channel;
  is_team boolean;
  note uuid;
  addr text;
  ws_name text;
begin
  select name into ws_name from public.workspaces where id = ws;
  foreach u in array coalesce(users, '{}') loop
    continue when u is null or u = auth.uid();
    is_team := exists (select 1 from public.memberships where workspace_id = ws and user_id = u);
    select channel into ch from public.notification_preferences
      where workspace_id = ws and user_id = u and notification_preferences.event = notify.event;
    ch := coalesce(ch, case when is_team then 'in_app' else 'email' end::public.notification_channel);
    continue when ch = 'off';
    insert into public.notifications (workspace_id, user_id, kind, title, body, link_path, entity_type, entity_id, dedupe_key)
    values (ws, u, event, left(title, 300), left(body, 2000), link, entity_type, entity,
            case when dedupe is null then null else dedupe || ':' || u end)
    on conflict (dedupe_key) do nothing
    returning id into note;
    continue when note is null;
    if ch = 'email' then
      select email into addr from auth.users where id = u;
      if addr is not null then
        perform app.enqueue_email(ws, addr, title, 'notification',
          jsonb_build_object('title', title, 'body', body, 'link', link, 'workspace', ws_name),
          'notification:' || note);
      end if;
    end if;
  end loop;
end;
$$;
revoke all on function app.notify(uuid, uuid[], text, text, text, text, text, uuid, text) from public;

-- ------------------------------------------------------ event triggers ----
create or replace function app.notify_task_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
    perform app.notify(new.workspace_id, array[new.assignee_id], 'task.assigned',
      'Assigned to you: ' || new.title, null,
      '/app/' || slug || '/projects/' || new.project_id, 'task', new.id);
  end if;
  return null;
end;
$$;
create trigger tasks_notify after insert or update of assignee_id on public.tasks
  for each row execute function app.notify_task_events();

create or replace function app.notify_deliverable_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  if new.status = 'qc_pending' then
    perform app.notify(new.workspace_id, array_remove(app.client_team(new.client_id), new.created_by),
      'deliverable.qc_requested', 'QC requested: ' || new.title, null,
      '/app/' || slug || '/projects/' || new.project_id || '?view=deliverables', 'deliverable', new.id);
  elsif new.status = 'shared' then
    perform app.notify(new.workspace_id, app.client_portal_users(new.client_id),
      'deliverable.shared', 'Ready for your review: ' || new.title, null,
      '/portal/' || slug || '/deliverables/' || new.id, 'deliverable', new.id);
  end if;
  return null;
end;
$$;
create trigger deliverables_notify after update of status on public.deliverables
  for each row execute function app.notify_deliverable_events();

create or replace function app.notify_approval_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
  subject text;
  link text;
  verb text;
begin
  if new.decided_by_kind <> 'client' then return null; end if;
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  verb := case new.decision when 'approved' then 'approved' when 'rejected' then 'rejected'
               else 'requested changes to' end;
  if new.subject_type = 'deliverable' then
    select d.title, '/app/' || slug || '/projects/' || d.project_id || '?view=deliverables'
      into subject, link from public.deliverables d where d.id = new.deliverable_id;
    perform app.notify(new.workspace_id, app.client_team(new.client_id),
      case new.decision when 'approved' then 'deliverable.approved' else 'deliverable.changes_requested' end,
      (select name from public.clients where id = new.client_id) || ' ' || verb || ' ' || subject,
      new.comment, link, 'deliverable', new.deliverable_id);
  end if;
  return null;
end;
$$;
create trigger approvals_notify after insert on public.approvals
  for each row execute function app.notify_approval_events();

create or replace function app.notify_message_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
  cname text;
begin
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  select name into cname from public.clients where id = new.client_id;
  if new.author_kind = 'client' then
    perform app.notify(new.workspace_id, app.client_team(new.client_id), 'message.posted',
      'New message from ' || cname, left(new.body, 280),
      '/app/' || slug || '/clients/' || new.client_id || '/messages', 'message', new.id);
  elsif new.visibility = 'client' then
    perform app.notify(new.workspace_id, app.client_portal_users(new.client_id), 'message.posted',
      'New message from ' || (select name from public.workspaces where id = new.workspace_id),
      left(new.body, 280), '/portal/' || slug || '/messages', 'message', new.id);
  end if;
  return null;
end;
$$;
create trigger messages_notify after insert on public.messages
  for each row execute function app.notify_message_events();

create or replace function app.notify_change_request_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
  label text := new.number || ' ' || new.title;
begin
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  if tg_op = 'INSERT' then
    if new.requested_by_kind = 'team' then
      perform app.notify(new.workspace_id, app.client_portal_users(new.client_id), 'change_request.opened',
        'Proposed change: ' || label, null, '/portal/' || slug || '/changes', 'change_request', new.id);
    else
      perform app.notify(new.workspace_id, app.client_team(new.client_id), 'change_request.opened',
        (select name from public.clients where id = new.client_id) || ' asked for a change: ' || label, null,
        '/app/' || slug || '/clients/' || new.client_id || '/changes', 'change_request', new.id);
    end if;
  elsif new.status in ('approved', 'rejected') and old.status = 'open' then
    perform app.notify(new.workspace_id, app.client_team(new.client_id), 'change_request.decided',
      label || ' was ' || new.status::text, new.decision_reason,
      '/app/' || slug || '/clients/' || new.client_id || '/changes', 'change_request', new.id);
  end if;
  return null;
end;
$$;
create trigger change_requests_notify after insert or update of status on public.change_requests
  for each row execute function app.notify_change_request_events();

create or replace function app.notify_proposal_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.status = 'viewed' and old.status is distinct from 'viewed' then
    select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
    perform app.notify(new.workspace_id, app.client_team(new.client_id), 'proposal.viewed',
      (select name from public.clients where id = new.client_id) || ' opened ' || new.number || ' ' || new.title,
      null, '/app/' || slug || '/proposals/' || new.id, 'proposal', new.id);
  end if;
  return null;
end;
$$;
create trigger proposals_notify after update of status on public.proposals
  for each row execute function app.notify_proposal_events();

create or replace function app.notify_signature_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.signer_kind <> 'client' then return null; end if;
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  perform app.notify(new.workspace_id, app.client_team(new.client_id), 'proposal.signed',
    new.signer_name || ' signed ' || (select number from public.contracts where id = new.contract_id),
    null, '/app/' || slug || '/contracts/' || new.contract_id, 'contract', new.contract_id);
  return null;
end;
$$;
create trigger signatures_notify after insert on public.signatures
  for each row execute function app.notify_signature_events();

create or replace function app.notify_intake_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
    perform app.notify(new.workspace_id, app.client_team(new.client_id), 'intake.submitted',
      (select name from public.clients where id = new.client_id) || ' submitted '
        || (select name from public.intake_forms where id = new.form_id),
      null, '/app/' || slug || '/clients/' || new.client_id || '/onboarding', 'form_response', new.id);
  end if;
  return null;
end;
$$;
create trigger form_responses_notify after update of status on public.form_responses
  for each row execute function app.notify_intake_events();

create or replace function app.notify_file_request_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  perform app.notify(new.workspace_id, app.client_portal_users(new.client_id), 'file_request.created',
    'File requested: ' || new.title, null, '/portal/' || slug, 'file_request', new.id);
  return null;
end;
$$;
create trigger file_requests_notify after insert on public.file_requests
  for each row execute function app.notify_file_request_events();

create or replace function app.notify_invitation_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
begin
  if new.accepted_at is not null and old.accepted_at is null and new.invited_by is not null then
    select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
    perform app.notify(new.workspace_id, array[new.invited_by], 'invitation.accepted',
      new.email || ' joined the workspace', null, '/app/' || slug || '/settings/team', 'invitation', new.id);
  end if;
  return null;
end;
$$;
create trigger invitations_notify after update of accepted_at on public.invitations
  for each row execute function app.notify_invitation_events();

-- ========================================================== invoicing ====
alter table public.contacts add column is_billing boolean not null default false;
comment on column public.contacts.is_billing is 'Receives invoices and payment reminders.';

alter table public.invoices
  add column pdf_file_id uuid references public.files (id) on delete set null;
create index invoices_pdf_file_id_idx on public.invoices (pdf_file_id);
create unique index invoices_schedule_issue_idx on public.invoices (schedule_id, issue_date) where schedule_id is not null;
create index invoices_open_due_idx on public.invoices (workspace_id, due_date) where status in ('sent', 'partial', 'overdue');

alter table public.workspaces
  add column invoice_reminder_days int[] not null default '{-3,0,7}'
    check (cardinality(invoice_reminder_days) <= 6 and -30 <= all (invoice_reminder_days) and 60 >= all (invoice_reminder_days));
comment on column public.workspaces.invoice_reminder_days is 'Days relative to the due date when unpaid invoices get a reminder (-3 = three days before).';

/* Line amount = quantity × unit price, rounded to the minor unit. */
create or replace function app.invoice_item_amount()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.amount_minor := round(new.quantity * new.unit_price_minor)::bigint;
  return new;
end;
$$;
create trigger invoice_items_amount before insert or update on public.invoice_items
  for each row execute function app.invoice_item_amount();

/* Subtotal, tax and total follow the items and the tax rate. */
create or replace function app.recompute_invoice(inv uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  sub bigint;
begin
  select coalesce(sum(amount_minor), 0) into sub from public.invoice_items where invoice_id = inv;
  if sub < 0 then
    raise exception 'VALIDATION: the invoice total cannot be negative' using errcode = '23514';
  end if;
  update public.invoices
  set subtotal_minor = sub,
      tax_minor = round(sub * tax_rate_bps / 10000.0)::bigint,
      total_minor = sub + round(sub * tax_rate_bps / 10000.0)::bigint
  where id = inv
    and (subtotal_minor, tax_minor, total_minor)
        is distinct from (sub, round(sub * tax_rate_bps / 10000.0)::bigint, sub + round(sub * tax_rate_bps / 10000.0)::bigint);
end;
$$;
revoke all on function app.recompute_invoice(uuid) from public;

create or replace function app.invoice_items_totals()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.recompute_invoice(coalesce(new.invoice_id, old.invoice_id));
  return null;
end;
$$;
create trigger invoice_items_totals after insert or update or delete on public.invoice_items
  for each row execute function app.invoice_items_totals();

create or replace function app.invoice_tax_totals()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.tax_minor := round(new.subtotal_minor * new.tax_rate_bps / 10000.0)::bigint;
  new.total_minor := new.subtotal_minor + new.tax_minor;
  return new;
end;
$$;
create trigger invoices_tax_totals before update of tax_rate_bps, subtotal_minor on public.invoices
  for each row execute function app.invoice_tax_totals();

/*
 * Invoice guard (replaces 0010): derived fields stay derived; only drafts can change their
 * content; sending needs at least one line and a positive total; void is final.
 */
create or replace function app.guard_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  deriving boolean := coalesce(current_setting('app.invoice_derive', true), '') = 'on';
begin
  if new.status = 'sent' and old.status = 'draft' then
    if new.total_minor <= 0 or not exists (select 1 from public.invoice_items where invoice_id = new.id) then
      raise exception 'VALIDATION: add at least one line with a positive total before sending' using errcode = '23514';
    end if;
    new.sent_at := coalesce(new.sent_at, now());
  end if;
  if deriving or auth.uid() is null then
    return new;
  end if;
  if old.status = 'void' and new is distinct from old then
    raise exception 'FORBIDDEN: invoice is void' using errcode = '42501';
  end if;
  if new.amount_paid_minor is distinct from old.amount_paid_minor then
    raise exception 'FORBIDDEN: amount paid is derived from payments' using errcode = '42501';
  end if;
  if old.status <> 'draft' and (
       new.client_id, new.currency, new.tax_rate_bps, new.subtotal_minor, new.issue_date,
       new.due_date, new.notes, new.number
     ) is distinct from (
       old.client_id, old.currency, old.tax_rate_bps, old.subtotal_minor, old.issue_date,
       old.due_date, old.notes, old.number
     ) then
    raise exception 'FORBIDDEN: a sent invoice cannot be edited; void it and issue a new one' using errcode = '42501';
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
    if new.status = 'void' and old.status = 'draft' then
      raise exception 'VALIDATION: delete a draft instead of voiding it' using errcode = '23514';
    end if;
    if new.status = 'void' then new.voided_at := now(); end if;
  end if;
  return new;
end;
$$;

/* Payments: amounts must not exceed what is still owed (stripe webhooks excepted). */
create or replace function app.validate_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv record;
begin
  select status, currency, total_minor, amount_paid_minor into inv
  from public.invoices where id = new.invoice_id for update;
  if inv.status not in ('sent', 'partial', 'overdue') then
    raise exception 'VALIDATION: payments can only be recorded on sent, partial or overdue invoices' using errcode = '23514';
  end if;
  if new.currency <> inv.currency then
    raise exception 'VALIDATION: payment currency must match the invoice' using errcode = '23514';
  end if;
  if new.method <> 'stripe' and new.amount_minor > inv.total_minor - inv.amount_paid_minor then
    raise exception 'VALIDATION: the payment is more than the amount still due' using errcode = '23514';
  end if;
  new.recorded_by := coalesce(new.recorded_by, auth.uid());
  return new;
end;
$$;

/* Who gets invoices: billing contacts, else contacts with portal access. */
create or replace function app.invoice_recipients(client uuid)
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select array_agg(distinct email::text) from public.contacts
      where client_id = client and is_billing and deleted_at is null and email is not null),
    (select array_agg(distinct ct.email::text) from public.contacts ct
      join public.portal_access pa on pa.contact_id = ct.id and pa.revoked_at is null
      where ct.client_id = client and ct.deleted_at is null and ct.email is not null),
    '{}')
$$;
revoke all on function app.invoice_recipients(uuid) from public;

create or replace function app.invoice_email_data(inv public.invoices)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'invoice_id', inv.id, 'number', inv.number, 'total_minor', inv.total_minor,
    'due_minor', inv.total_minor - inv.amount_paid_minor, 'currency', inv.currency,
    'due_date', inv.due_date, 'workspace', w.name, 'client', c.name,
    'pdf_file_id', inv.pdf_file_id,
    'link', '/portal/' || w.slug || '/invoices/' || inv.id)
  from public.workspaces w, public.clients c
  where w.id = inv.workspace_id and c.id = inv.client_id
$$;
revoke all on function app.invoice_email_data(public.invoices) from public;

/* Status side effects: email the client on send, notify owners/admins on paid/overdue. */
create or replace function app.notify_invoice_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
  cname text;
  addr text;
begin
  if new.status is not distinct from old.status then return null; end if;
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  select name into cname from public.clients where id = new.client_id;
  if new.status = 'sent' and old.status = 'draft' then
    foreach addr in array app.invoice_recipients(new.client_id) loop
      perform app.enqueue_email(new.workspace_id, addr, 'Invoice ' || new.number || ' from '
          || (select name from public.workspaces where id = new.workspace_id),
        'invoice.sent', app.invoice_email_data(new), 'invoice-sent:' || new.id || ':' || addr);
    end loop;
    perform app.notify(new.workspace_id, app.client_portal_users(new.client_id), 'invoice.sent',
      'New invoice ' || new.number, null, '/portal/' || slug || '/invoices/' || new.id, 'invoice', new.id);
    perform app.notify(new.workspace_id, app.workspace_admins(new.workspace_id), 'invoice.sent',
      new.number || ' sent to ' || cname, null, '/app/' || slug || '/invoices/' || new.id, 'invoice', new.id);
  elsif new.status = 'paid' then
    perform app.notify(new.workspace_id, app.workspace_admins(new.workspace_id), 'invoice.paid',
      cname || ' paid ' || new.number, null, '/app/' || slug || '/invoices/' || new.id, 'invoice', new.id);
  elsif new.status = 'overdue' and old.status <> 'overdue' then
    perform app.notify(new.workspace_id, app.workspace_admins(new.workspace_id), 'invoice.overdue',
      new.number || ' for ' || cname || ' is overdue', null,
      '/app/' || slug || '/invoices/' || new.id, 'invoice', new.id, 'invoice.overdue:' || new.id || ':' || new.due_date);
  end if;
  return null;
end;
$$;
create trigger invoices_notify after update of status on public.invoices
  for each row execute function app.notify_invoice_events();

/* Audit: sending, voiding and every payment (who, when, how much). */
create or replace function app.audit_invoice_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  kind public.actor_kind := case when auth.uid() is null then 'system' else 'member' end;
begin
  if tg_table_name = 'payments' then
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
    values (new.workspace_id, auth.uid(), kind, 'payment.recorded', 'invoice', new.invoice_id,
            jsonb_build_object('payment_id', new.id, 'amount_minor', new.amount_minor, 'currency', new.currency,
                               'method', new.method, 'reference', new.reference, 'external_id', new.external_id));
  elsif new.status is distinct from old.status and new.status in ('sent', 'void') then
    insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, before, after)
    values (new.workspace_id, auth.uid(), kind,
            case new.status when 'sent' then 'invoice.sent' else 'invoice.voided' end, 'invoice', new.id,
            jsonb_build_object('status', old.status),
            jsonb_build_object('status', new.status, 'number', new.number, 'total_minor', new.total_minor));
  end if;
  return null;
end;
$$;
create trigger invoices_audit after update of status on public.invoices
  for each row execute function app.audit_invoice_events();
create trigger payments_audit after insert on public.payments
  for each row execute function app.audit_invoice_events();

-- ---------------------------------------------------- recurring invoices --
alter table public.invoice_schedules
  add column anchor_day smallint check (anchor_day between 1 and 31);
update public.invoice_schedules set anchor_day = extract(day from next_run_date)::smallint;
alter table public.invoice_schedules alter column anchor_day set not null;
comment on column public.invoice_schedules.anchor_day is 'Day of month to bill on; months without it use their last day (31 → 28/29/30).';

create or replace function app.schedule_anchor()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- A date chosen by a person sets the billing day; the job's own advance keeps it.
  if tg_op = 'INSERT' or coalesce(current_setting('app.schedule_advance', true), '') <> 'on' then
    new.anchor_day := extract(day from new.next_run_date)::smallint;
  end if;
  return new;
end;
$$;
create trigger invoice_schedules_anchor before insert or update of next_run_date on public.invoice_schedules
  for each row execute function app.schedule_anchor();

/* Next billing date: add 1/3/12 months, then clamp the anchor day to the month's length. */
create or replace function app.next_run_date(d date, every public.recurring_interval, anchor int)
returns date
language sql immutable set search_path = ''
as $$
  with m as (
    select (date_trunc('month', d) + make_interval(months => case every
              when 'monthly' then 1 when 'quarterly' then 3 else 12 end))::date as first
  )
  select (first + (least(anchor, extract(day from (first + interval '1 month - 1 day'))::int) - 1))::date from m
$$;
grant execute on function app.next_run_date(date, public.recurring_interval, int) to authenticated, service_role;

/*
 * Generate invoices for schedules due today (workspace time zone), as drafts or sent per
 * auto_send. Idempotent: one invoice per schedule and issue date (unique index).
 */
create or replace function app.generate_due_invoices(p_limit int default 200)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  inv uuid;
  n int := 0;
  item jsonb;
  pos int;
begin
  for s in
    select sch.* from public.invoice_schedules sch
    join public.clients c on c.id = sch.client_id and c.deleted_at is null
    join public.workspaces w on w.id = sch.workspace_id and w.deleted_at is null
    where sch.active and sch.next_run_date <= app.ws_today(sch.workspace_id)
    order by sch.next_run_date
    limit p_limit
    for update of sch skip locked
  loop
    if s.end_date is not null and s.next_run_date > s.end_date then
      update public.invoice_schedules set active = false where id = s.id;
      continue;
    end if;
    insert into public.invoices (workspace_id, client_id, number, status, issue_date, due_date, currency, schedule_id, created_by)
    values (s.workspace_id, s.client_id, null, 'draft', s.next_run_date, s.next_run_date + s.net_days, s.currency, s.id, s.created_by)
    on conflict (schedule_id, issue_date) where schedule_id is not null do nothing
    returning id into inv;
    if inv is not null then
      pos := 0;
      for item in select * from jsonb_array_elements(s.items) loop
        pos := pos + 1;
        insert into public.invoice_items (workspace_id, client_id, invoice_id, position, description, quantity, unit_price_minor, amount_minor)
        values (s.workspace_id, s.client_id, inv, pos, item ->> 'description',
                coalesce((item ->> 'quantity')::numeric, 1), (item ->> 'unit_price_minor')::bigint, 0);
      end loop;
      if s.auto_send and exists (select 1 from public.invoices where id = inv and total_minor > 0) then
        update public.invoices set status = 'sent' where id = inv;
      end if;
      n := n + 1;
    end if;
    perform set_config('app.schedule_advance', 'on', true);
    update public.invoice_schedules
    set next_run_date = app.next_run_date(s.next_run_date, s.interval, s.anchor_day),
        active = s.end_date is null or app.next_run_date(s.next_run_date, s.interval, s.anchor_day) <= s.end_date
    where id = s.id;
    perform set_config('app.schedule_advance', 'off', true);
  end loop;
  return n;
end;
$$;
revoke all on function app.generate_due_invoices(int) from public;
grant execute on function app.generate_due_invoices(int) to service_role;

/* Sent/partial invoices past their due date (workspace time zone) become overdue. */
create or replace function app.mark_overdue_invoices()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  perform set_config('app.invoice_derive', 'on', true);
  update public.invoices i set status = 'overdue'
  where i.status in ('sent', 'partial') and i.due_date < app.ws_today(i.workspace_id);
  get diagnostics n = row_count;
  perform set_config('app.invoice_derive', 'off', true);
  return n;
end;
$$;
revoke all on function app.mark_overdue_invoices() from public;
grant execute on function app.mark_overdue_invoices() to service_role;

/*
 * Reminders: unpaid invoices whose due date + offset is today get one email per offset
 * (idempotency key), tasks due tomorrow notify their assignee once, and users who chose
 * the daily digest get one email per day after 08:00 local time.
 */
create or replace function app.queue_reminders()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  n int := 0;
  addr text;
  slug text;
begin
  for r in
    select i.*, d as offset_days from public.invoices i
    join public.workspaces w on w.id = i.workspace_id and w.deleted_at is null
    cross join lateral unnest(w.invoice_reminder_days) d
    where i.status in ('sent', 'partial', 'overdue')
      and i.due_date + d = app.ws_today(i.workspace_id)
  loop
    foreach addr in array app.invoice_recipients(r.client_id) loop
      perform app.enqueue_email(r.workspace_id, addr,
        case when r.offset_days < 0 then 'Reminder: invoice ' || r.number || ' is due soon'
             when r.offset_days = 0 then 'Invoice ' || r.number || ' is due today'
             else 'Invoice ' || r.number || ' is overdue' end,
        'invoice.reminder',
        app.invoice_email_data((select x from public.invoices x where x.id = r.id)) || jsonb_build_object('offset_days', r.offset_days),
        'invoice-reminder:' || r.id || ':' || r.offset_days || ':' || addr);
      n := n + 1;
    end loop;
  end loop;

  for r in
    select t.*, w.slug as ws_slug from public.tasks t
    join public.workspaces w on w.id = t.workspace_id and w.deleted_at is null
    where t.status <> 'done' and t.assignee_id is not null
      and t.due_date = app.ws_today(t.workspace_id) + 1
  loop
    perform app.notify(r.workspace_id, array[r.assignee_id], 'task.due_tomorrow',
      'Due tomorrow: ' || r.title, null, '/app/' || r.ws_slug || '/projects/' || r.project_id,
      'task', r.id, 'task.due_tomorrow:' || r.id || ':' || r.due_date);
    n := n + 1;
  end loop;

  for r in
    select p.workspace_id, p.user_id, u.email, w.name as ws_name, app.ws_today(p.workspace_id) as today
    from public.notification_preferences p
    join public.workspaces w on w.id = p.workspace_id and w.deleted_at is null
    join auth.users u on u.id = p.user_id
    where p.event = 'digest.daily' and p.channel = 'email'
      and extract(hour from now() at time zone w.timezone) >= 8
      and exists (select 1 from public.notifications nt where nt.user_id = p.user_id
                  and nt.workspace_id = p.workspace_id and nt.read_at is null
                  and nt.created_at > now() - interval '1 day')
  loop
    perform app.enqueue_email(r.workspace_id, r.email, 'Your daily summary from ' || r.ws_name,
      'digest.daily', jsonb_build_object('user_id', r.user_id, 'workspace_id', r.workspace_id, 'workspace', r.ws_name),
      'digest:' || r.user_id || ':' || r.workspace_id || ':' || r.today);
  end loop;
  return n;
end;
$$;
revoke all on function app.queue_reminders() from public;
grant execute on function app.queue_reminders() to service_role;

-- ============================================================== purge ====
/*
 * Hard-delete clients in Trash for 30+ days and workspaces deleted 7+ days ago, plus old
 * sent emails (they hold personal data) and job history. Returns the storage paths of
 * deleted files so the job can remove the objects.
 */
create or replace function app.purge_deleted(p_limit int default 100)
returns table (storage_path text)
language plpgsql security definer set search_path = ''
as $$
declare
  gone_clients uuid[];
  gone_workspaces uuid[];
begin
  select coalesce(array_agg(id), '{}') into gone_clients from (
    select id from public.clients where deleted_at < now() - interval '30 days' limit p_limit) c;
  select coalesce(array_agg(id), '{}') into gone_workspaces from (
    select id from public.workspaces where deleted_at < now() - interval '7 days' limit p_limit) w;
  return query
    select f.storage_path from public.files f
    where f.client_id = any (gone_clients) or f.workspace_id = any (gone_workspaces);
  -- Append-only rows block cascades; the purge is their one sanctioned exception (0013).
  perform set_config('app.allow_purge', 'on', true);
  delete from public.clients where id = any (gone_clients);
  delete from public.workspaces where id = any (gone_workspaces);
  perform set_config('app.allow_purge', 'off', true);
  delete from public.email_outbox where status = 'sent' and sent_at < now() - interval '30 days';
  delete from public.jobs_runs where started_at < now() - interval '90 days';
end;
$$;
revoke all on function app.purge_deleted(int) from public;
grant execute on function app.purge_deleted(int) to service_role;

-- ========================================================== dashboard ====
-- Security invoker: every widget reads through the caller's RLS. Money is null for members.
create or replace function public.dashboard_tiles(p_ws uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with today as (select app.ws_today(p_ws) as d),
  admin as (select app.has_role(p_ws, '{owner,admin}') as yes)
  select jsonb_build_object(
    'active_clients', (select count(*) from public.clients where workspace_id = p_ws and status = 'active' and deleted_at is null),
    'overdue_tasks', (select count(*) from public.tasks t, today where t.workspace_id = p_ws and t.status <> 'done' and t.due_date < today.d),
    'pending_approvals', (select count(*) from public.deliverables where workspace_id = p_ws and status = 'shared')
                       + (select count(*) from public.change_requests where workspace_id = p_ws and status = 'open' and requested_by_kind = 'team'),
    'renewals_30', (select count(*) from public.clients c, today where c.workspace_id = p_ws and c.deleted_at is null
                      and c.renewal_date between today.d and today.d + 30),
    'unpaid_minor', case when (select yes from admin) then
        (select coalesce(sum(total_minor - amount_paid_minor), 0) from public.invoices
          where workspace_id = p_ws and status in ('sent', 'partial', 'overdue')) end,
    'mrr_minor', case when (select yes from admin) then
        (select coalesce(sum(monthly_value_minor), 0) from public.clients
          where workspace_id = p_ws and status = 'active' and deleted_at is null) end
  )
  where app.is_member(p_ws)
$$;

create or replace function public.dashboard_overdue_tasks(p_ws uuid, p_mine boolean default false)
returns table (id uuid, title text, due_date date, project_id uuid, project_name text, client_name text, assignee_id uuid)
language sql stable security invoker set search_path = ''
as $$
  select t.id, t.title, t.due_date, p.id, p.name, c.name, t.assignee_id
  from public.tasks t
  join public.projects p on p.id = t.project_id
  join public.clients c on c.id = t.client_id
  where t.workspace_id = p_ws and t.status <> 'done' and t.due_date < app.ws_today(p_ws)
    and (not p_mine or t.assignee_id = auth.uid())
  order by t.due_date, t.title
  limit 10
$$;

create or replace function public.dashboard_awaiting_client(p_ws uuid)
returns table (kind text, id uuid, title text, client_id uuid, client_name text, since timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select 'deliverable', d.id, d.title, c.id, c.name, d.shared_at
    from public.deliverables d join public.clients c on c.id = d.client_id
    where d.workspace_id = p_ws and d.status = 'shared'
    union all
    select 'change_request', r.id, r.number || ' ' || r.title, c.id, c.name, r.created_at
    from public.change_requests r join public.clients c on c.id = r.client_id
    where r.workspace_id = p_ws and r.status = 'open' and r.requested_by_kind = 'team'
    union all
    select 'proposal', p.id, p.number || ' ' || p.title, c.id, c.name, p.sent_at
    from public.proposals p join public.clients c on c.id = p.client_id
    where p.workspace_id = p_ws and p.status in ('sent', 'viewed')
  ) x
  order by 6 nulls last
  limit 10
$$;

create or replace function public.dashboard_invoices_due(p_ws uuid)
returns table (id uuid, number text, client_name text, due_date date, due_minor bigint, currency text, status public.invoice_status)
language sql stable security invoker set search_path = ''
as $$
  select i.id, i.number, c.name, i.due_date, i.total_minor - i.amount_paid_minor, i.currency::text, i.status
  from public.invoices i join public.clients c on c.id = i.client_id
  where i.workspace_id = p_ws and i.status in ('sent', 'partial', 'overdue')
    and i.due_date <= app.ws_today(p_ws) + 7
  order by i.due_date
  limit 10
$$;

create or replace function public.dashboard_renewals(p_ws uuid)
returns table (id uuid, name text, renewal_date date, monthly_value_minor bigint)
language sql stable security invoker set search_path = ''
as $$
  select c.id, c.name, c.renewal_date,
         case when app.has_role(p_ws, '{owner,admin}') then c.monthly_value_minor end
  from public.clients c
  where c.workspace_id = p_ws and c.deleted_at is null
    and c.renewal_date between app.ws_today(p_ws) and app.ws_today(p_ws) + 30
  order by c.renewal_date
  limit 10
$$;

revoke all on function public.dashboard_tiles(uuid), public.dashboard_overdue_tasks(uuid, boolean),
  public.dashboard_awaiting_client(uuid), public.dashboard_invoices_due(uuid), public.dashboard_renewals(uuid)
  from public, anon;
grant execute on function public.dashboard_tiles(uuid), public.dashboard_overdue_tasks(uuid, boolean),
  public.dashboard_awaiting_client(uuid), public.dashboard_invoices_due(uuid), public.dashboard_renewals(uuid)
  to authenticated;

-- Realtime: the bell subscribes to the user's own notification inserts (RLS applies).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Job entry points for /api/cron/[job]. The app schema is not exposed over the API, so
-- these thin public wrappers are; only the service role may execute them.
-- ---------------------------------------------------------------------------
create or replace function public.job_claim_emails(p_limit int)
returns setof public.email_outbox
language sql set search_path = ''
as $$ select * from app.claim_emails(p_limit) $$;

create or replace function public.job_generate_due_invoices(p_limit int)
returns int
language sql set search_path = ''
as $$ select app.generate_due_invoices(p_limit) $$;

create or replace function public.job_mark_overdue_invoices()
returns int
language sql set search_path = ''
as $$ select app.mark_overdue_invoices() $$;

create or replace function public.job_queue_reminders()
returns int
language sql set search_path = ''
as $$ select app.queue_reminders() $$;

create or replace function public.job_purge_deleted(p_limit int)
returns table (storage_path text)
language sql set search_path = ''
as $$ select * from app.purge_deleted(p_limit) $$;

revoke all on function public.job_claim_emails(int), public.job_generate_due_invoices(int),
  public.job_mark_overdue_invoices(), public.job_queue_reminders(), public.job_purge_deleted(int)
  from public, anon, authenticated;
grant execute on function public.job_claim_emails(int), public.job_generate_due_invoices(int),
  public.job_mark_overdue_invoices(), public.job_queue_reminders(), public.job_purge_deleted(int)
  to service_role;
