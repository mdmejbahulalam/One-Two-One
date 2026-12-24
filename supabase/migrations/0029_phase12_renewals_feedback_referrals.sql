-- 0029 · Phase 12: renewals, client feedback and referrals.

-- ============================================================== renewals ======
create type public.renewal_outcome as enum ('renewed', 'ended');

create table public.client_renewals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  previous_date date,
  outcome public.renewal_outcome not null,
  new_date date,
  monthly_value_minor bigint check (monthly_value_minor is null or monthly_value_minor >= 0),
  note text not null default '' check (char_length(note) <= 2000),
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((outcome = 'renewed') = (new_date is not null))
);
comment on table public.client_renewals is 'Renewal decisions per client (history). Written only by record_renewal.';
create index client_renewals_client_idx on public.client_renewals (client_id, created_at desc);
create index client_renewals_workspace_idx on public.client_renewals (workspace_id);
create index client_renewals_decided_by_idx on public.client_renewals (decided_by);
create trigger client_renewals_updated_at before update on public.client_renewals
  for each row execute function app.set_updated_at();

alter table public.client_renewals enable row level security;
alter table public.client_renewals force row level security;
create policy client_renewals_select on public.client_renewals for select to authenticated
  using (app.can_access_client(client_id));
-- No insert/update/delete policies: record_renewal is the only writer; history is append-only.

/*
 * Record the outcome of a renewal. Renewed: the client's renewal date (and optionally its
 * monthly value) move forward. Ended: the client is ended and its renewal date cleared.
 * Owner/admin only (money); AAL2 when MFA is enrolled.
 */
create or replace function public.record_renewal(
  p_client uuid, p_outcome public.renewal_outcome, p_new_date date default null,
  p_new_value bigint default null, p_note text default ''
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  cl public.clients;
  rid uuid;
begin
  select * into cl from public.clients where id = p_client and deleted_at is null;
  if cl.id is null or not app.has_role(cl.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: client' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'FORBIDDEN: verify your second factor first' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'VALIDATION: the note is too long' using errcode = '23514';
  end if;
  if p_outcome = 'renewed' then
    if p_new_date is null or p_new_date <= app.ws_today(cl.workspace_id)
       or (cl.renewal_date is not null and p_new_date <= cl.renewal_date) then
      raise exception 'VALIDATION: the next renewal date must be after today and after the current one' using errcode = '23514';
    end if;
    if p_new_value is not null and p_new_value < 0 then
      raise exception 'VALIDATION: the monthly value cannot be negative' using errcode = '23514';
    end if;
    update public.clients
      set renewal_date = p_new_date, monthly_value_minor = coalesce(p_new_value, monthly_value_minor)
      where id = cl.id;
  else
    update public.clients set status = 'ended', renewal_date = null where id = cl.id;
  end if;
  insert into public.client_renewals (workspace_id, client_id, previous_date, outcome, new_date, monthly_value_minor, note, decided_by)
  values (cl.workspace_id, cl.id, cl.renewal_date, p_outcome,
          case when p_outcome = 'renewed' then p_new_date end,
          case when p_outcome = 'renewed' then coalesce(p_new_value, cl.monthly_value_minor) end,
          coalesce(p_note, ''), auth.uid())
  returning id into rid;
  insert into public.activities (workspace_id, client_id, kind, subject, body, actor_id, created_by, metadata)
  values (cl.workspace_id, cl.id, 'status_change',
          case when p_outcome = 'renewed' then 'Renewed until ' || to_char(p_new_date, 'FMDD Mon YYYY') else 'Did not renew' end,
          nullif(coalesce(p_note, ''), ''), auth.uid(), auth.uid(),
          jsonb_build_object('renewal_id', rid, 'outcome', p_outcome));
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (cl.workspace_id, auth.uid(), 'member', 'renewal.recorded', 'client', cl.id,
          jsonb_build_object('outcome', p_outcome, 'previous_date', cl.renewal_date, 'new_date', p_new_date,
                             'monthly_value_minor', p_new_value));
  return rid;
end;
$$;
revoke all on function public.record_renewal(uuid, public.renewal_outcome, date, bigint, text) from public, anon;
grant execute on function public.record_renewal(uuid, public.renewal_outcome, date, bigint, text) to authenticated;

/* Daily: remind the client's team 30 and 7 days before a renewal date (once per date and step). */
create or replace function app.renewal_reminders()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  cl record;
  days int;
  slug text;
  n int := 0;
begin
  for cl in
    select c.id, c.workspace_id, c.name, c.renewal_date from public.clients c
    where c.deleted_at is null and c.status in ('onboarding', 'active', 'paused') and c.renewal_date is not null
  loop
    days := cl.renewal_date - app.ws_today(cl.workspace_id);
    continue when days not between 0 and 30;
    select w.slug into slug from public.workspaces w where w.id = cl.workspace_id;
    perform app.notify(cl.workspace_id, app.client_team(cl.id), 'renewal.due',
      cl.name || ' renews ' || case when days = 0 then 'today' when days = 1 then 'tomorrow' else 'in ' || days || ' days' end,
      null, '/app/' || slug || '/renewals', 'client', cl.id,
      'renewal.due:' || cl.id || ':' || cl.renewal_date || ':' || case when days <= 7 then '7' else '30' end);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function app.renewal_reminders() from public;

create or replace function public.job_renewal_reminders()
returns int
language sql set search_path = ''
as $$ select app.renewal_reminders() $$;
revoke all on function public.job_renewal_reminders() from public, anon, authenticated;
grant execute on function public.job_renewal_reminders() to service_role;
grant execute on function app.renewal_reminders() to service_role;

-- ============================================================== feedback ======
create table public.feedback_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  question text not null default 'How likely are you to recommend us to a friend or colleague?'
    check (char_length(question) between 1 and 300),
  requested_by uuid references auth.users (id) on delete set null,
  score smallint check (score between 0 and 10),
  comment text check (comment is null or char_length(comment) <= 5000),
  responded_by uuid references auth.users (id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((score is null) = (responded_at is null))
);
comment on table public.feedback_requests is 'Client satisfaction (0–10) asked by the team, answered once in the portal.';
create unique index feedback_requests_one_open on public.feedback_requests (client_id) where responded_at is null;
create index feedback_requests_workspace_idx on public.feedback_requests (workspace_id, responded_at desc);
create index feedback_requests_requested_by_idx on public.feedback_requests (requested_by);
create index feedback_requests_responded_by_idx on public.feedback_requests (responded_by);
create trigger feedback_requests_updated_at before update on public.feedback_requests
  for each row execute function app.set_updated_at();

alter table public.feedback_requests enable row level security;
alter table public.feedback_requests force row level security;
create policy feedback_requests_select on public.feedback_requests for select to authenticated
  using (app.can_access_client(client_id) or app.is_portal_user_for(client_id));
create policy feedback_requests_insert on public.feedback_requests for insert to authenticated
  with check (app.can_access_client(client_id) and workspace_id = app.client_workspace(client_id)
              and requested_by = auth.uid() and score is null and comment is null
              and responded_by is null and responded_at is null);
create policy feedback_requests_delete on public.feedback_requests for delete to authenticated
  using (app.has_role(workspace_id, '{owner,admin}') and responded_at is null);
-- No update policy: answers go through answer_feedback.

create or replace function app.notify_feedback_requested()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare slug text;
begin
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  perform app.notify(new.workspace_id, app.client_portal_users(new.client_id), 'feedback.requested',
    'We would love your feedback', new.question, '/portal/' || slug || '/feedback', 'feedback_request', new.id);
  return new;
end;
$$;
create trigger feedback_requests_notify after insert on public.feedback_requests
  for each row execute function app.notify_feedback_requested();

/* A portal user of the client answers an open request, once. */
create or replace function public.answer_feedback(p_request uuid, p_score int, p_comment text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  f public.feedback_requests;
  slug text;
  cname text;
begin
  select * into f from public.feedback_requests where id = p_request;
  if f.id is null or not app.is_portal_user_for(f.client_id) then
    raise exception 'NOT_FOUND: feedback request' using errcode = 'P0002';
  end if;
  if f.responded_at is not null then
    raise exception 'VALIDATION: this has already been answered' using errcode = '23514';
  end if;
  if p_score is null or p_score not between 0 and 10 then
    raise exception 'VALIDATION: pick a score from 0 to 10' using errcode = '23514';
  end if;
  if char_length(coalesce(p_comment, '')) > 5000 then
    raise exception 'VALIDATION: the comment is too long' using errcode = '23514';
  end if;
  update public.feedback_requests
    set score = p_score, comment = nullif(btrim(coalesce(p_comment, '')), ''), responded_by = auth.uid(), responded_at = now()
    where id = f.id;
  select w.slug into slug from public.workspaces w where w.id = f.workspace_id;
  select c.name into cname from public.clients c where c.id = f.client_id;
  perform app.notify(f.workspace_id, app.client_team(f.client_id), 'feedback.received',
    cname || ' gave ' || p_score || '/10', left(nullif(btrim(coalesce(p_comment, '')), ''), 500),
    '/app/' || slug || '/feedback', 'feedback_request', f.id);
  insert into public.activities (workspace_id, client_id, kind, subject, body, actor_id, actor_kind, metadata)
  values (f.workspace_id, f.client_id, 'system', 'Feedback: ' || p_score || '/10',
          nullif(btrim(coalesce(p_comment, '')), ''), auth.uid(), 'client', jsonb_build_object('feedback_request_id', f.id));
end;
$$;
revoke all on function public.answer_feedback(uuid, int, text) from public, anon;
grant execute on function public.answer_feedback(uuid, int, text) to authenticated;

-- ============================================================= referrals ======
create type public.referral_status as enum ('new', 'contacted', 'won', 'lost');

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade, -- the referring client
  referred_name text not null check (char_length(btrim(referred_name)) between 1 and 200),
  referred_email text check (referred_email is null or (char_length(referred_email) <= 320 and referred_email like '%_@_%')),
  referred_company text check (referred_company is null or char_length(referred_company) <= 200),
  note text not null default '' check (char_length(note) <= 2000),
  status public.referral_status not null default 'new',
  submitted_by uuid references auth.users (id) on delete set null,
  lead_client_id uuid references public.clients (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.referrals is 'Businesses a client refers to the agency from the portal.';
create index referrals_workspace_idx on public.referrals (workspace_id, created_at desc);
create index referrals_client_idx on public.referrals (client_id);
create index referrals_submitted_by_idx on public.referrals (submitted_by);
create index referrals_lead_client_idx on public.referrals (lead_client_id);
create trigger referrals_updated_at before update on public.referrals
  for each row execute function app.set_updated_at();

alter table public.referrals enable row level security;
alter table public.referrals force row level security;
create policy referrals_select on public.referrals for select to authenticated
  using (app.can_access_client(client_id) or app.is_portal_user_for(client_id));
create policy referrals_insert on public.referrals for insert to authenticated
  with check (app.is_portal_user_for(client_id) and workspace_id = app.client_workspace(client_id)
              and submitted_by = auth.uid() and status = 'new' and lead_client_id is null);
create policy referrals_update on public.referrals for update to authenticated
  using (app.has_role(workspace_id, '{owner,admin}'))
  with check (app.has_role(workspace_id, '{owner,admin}'));

/* Direct updates may change only the status; the lead link is set by convert_referral. */
create or replace function app.guard_referral()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if coalesce(current_setting('app.referral_write', true), 'off') = 'on' then
    return new;
  end if;
  if new.workspace_id is distinct from old.workspace_id or new.client_id is distinct from old.client_id
     or new.referred_name is distinct from old.referred_name or new.referred_email is distinct from old.referred_email
     or new.referred_company is distinct from old.referred_company or new.note is distinct from old.note
     or new.submitted_by is distinct from old.submitted_by or new.lead_client_id is distinct from old.lead_client_id
     or new.created_at is distinct from old.created_at then
    raise exception 'VALIDATION: only the status of a referral can be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger referrals_guard before update on public.referrals
  for each row execute function app.guard_referral();

create or replace function app.notify_referral_received()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  slug text;
  cname text;
begin
  select w.slug into slug from public.workspaces w where w.id = new.workspace_id;
  select c.name into cname from public.clients c where c.id = new.client_id;
  perform app.notify(new.workspace_id, app.workspace_admins(new.workspace_id), 'referral.received',
    cname || ' referred ' || coalesce(nullif(new.referred_company, ''), new.referred_name), nullif(new.note, ''),
    '/app/' || slug || '/referrals', 'referral', new.id);
  insert into public.activities (workspace_id, client_id, kind, subject, actor_id, actor_kind, metadata)
  values (new.workspace_id, new.client_id, 'system',
          'Referred ' || coalesce(nullif(new.referred_company, ''), new.referred_name),
          new.submitted_by, 'client', jsonb_build_object('referral_id', new.id));
  return new;
end;
$$;
create trigger referrals_notify after insert on public.referrals
  for each row execute function app.notify_referral_received();

/* Turn a referral into a lead client (owner/admin). Idempotent: returns the existing lead. */
create or replace function public.convert_referral(p_referral uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r public.referrals;
  lead uuid;
  rname text;
begin
  select * into r from public.referrals where id = p_referral;
  if r.id is null or not app.has_role(r.workspace_id, '{owner,admin}') then
    raise exception 'NOT_FOUND: referral' using errcode = 'P0002';
  end if;
  if not app.aal_ok() then
    raise exception 'FORBIDDEN: verify your second factor first' using errcode = '42501';
  end if;
  if r.lead_client_id is not null and exists (select 1 from public.clients where id = r.lead_client_id) then
    return r.lead_client_id;
  end if;
  select c.name into rname from public.clients c where c.id = r.client_id;
  insert into public.clients (workspace_id, name, status, created_by)
  values (r.workspace_id, left(coalesce(nullif(btrim(r.referred_company), ''), btrim(r.referred_name)), 200), 'lead', auth.uid())
  returning id into lead;
  insert into public.activities (workspace_id, client_id, kind, subject, body, actor_id, created_by, metadata)
  values (r.workspace_id, lead, 'note', 'Referred by ' || rname,
          concat_ws(E'\n', 'Contact: ' || r.referred_name, 'Email: ' || r.referred_email, nullif(r.note, '')),
          auth.uid(), auth.uid(), jsonb_build_object('referral_id', r.id, 'referred_by_client_id', r.client_id));
  perform set_config('app.referral_write', 'on', true);
  update public.referrals set lead_client_id = lead, status = case when status = 'new' then 'contacted' else status end
    where id = r.id;
  perform set_config('app.referral_write', 'off', true);
  insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, after)
  values (r.workspace_id, auth.uid(), 'member', 'referral.converted', 'referral', r.id,
          jsonb_build_object('lead_client_id', lead));
  return lead;
end;
$$;
revoke all on function public.convert_referral(uuid) from public, anon;
grant execute on function public.convert_referral(uuid) to authenticated;
