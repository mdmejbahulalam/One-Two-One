-- =============================================================================
-- One Two One · local seed. FICTIONAL DATA ONLY. Password for every user:
-- Password123!  (local development only — never use outside a local stack).
--
-- Workspace A: Northwind Search Co. (owner, admin, 2 members, 8 clients, 3 portal users)
-- Workspace B: Bluepeak Digital      (owner, 1 member, 3 clients, 1 portal user)
-- Every tenant table has rows in Northwind so isolation tests are meaningful.
--
-- ID scheme (readable, valid v4-shaped UUIDs):
--   users 11111111-…  workspaces 22222222-…  clients 33333333-…  contacts 44444444-…
--   projects 55555555-…  milestones 56565656-…  tasks 66666666-…  files 77777777-…
--   messages 88888888-…  proposals 99999999-…  invoices aaaaaaaa-…  deliverables dddddddd-…
--   change requests cccccccc-…  misc eeeeeeee-…
-- =============================================================================

-- ------------------------------------------------------------------ users ---
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name), now(), now(), '', '', '', ''
from (values
  ('11111111-0000-4000-8000-000000000001', 'owner@northwind.test', 'Nora Whitfield'),
  ('11111111-0000-4000-8000-000000000002', 'admin@northwind.test', 'Arjun Mehta'),
  ('11111111-0000-4000-8000-000000000003', 'mia@northwind.test', 'Mia Laurent'),
  ('11111111-0000-4000-8000-000000000004', 'leo@northwind.test', 'Leo Okafor'),
  ('11111111-0000-4000-8000-000000000011', 'portal@acmebakery.test', 'Ava Brooks'),
  ('11111111-0000-4000-8000-000000000012', 'portal@lumendental.test', 'Lena Ortiz'),
  ('11111111-0000-4000-8000-000000000013', 'portal@harborbikes.test', 'Hugo Lind'),
  ('11111111-0000-4000-8000-000000000021', 'owner@bluepeak.test', 'Bea Lindqvist'),
  ('11111111-0000-4000-8000-000000000022', 'sam@bluepeak.test', 'Sam Rivera'),
  ('11111111-0000-4000-8000-000000000031', 'portal@quarrycoffee.test', 'Quinn Harper'),
  -- Platform staff (Phase 13): runs the SaaS, belongs to no workspace.
  ('11111111-0000-4000-8000-000000000091', 'staff@onetwoone.test', 'Pat Staff')
) as u (id, email, full_name);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email like '%.test';

-- ------------------------------------------------------------- workspaces ---
insert into public.workspaces (id, name, slug, brand_color, timezone, currency, owner_id, created_by) values
  ('22222222-0000-4000-8000-000000000001', 'Northwind Search Co.', 'northwind', '#6E56CF', 'America/New_York', 'USD',
   '11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001'),
  ('22222222-0000-4000-8000-000000000002', 'Bluepeak Digital', 'bluepeak', '#0090FF', 'Europe/London', 'GBP',
   '11111111-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000021');

-- Both workspaces start on Free (trigger); move them to Pro before adding seats.
update public.subscriptions set plan_id = 'pro', status = 'active', current_period_end = now() + interval '30 days'
where workspace_id in ('22222222-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002');

insert into public.memberships (workspace_id, user_id, role) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'owner'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'admin'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'member'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 'member'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000021', 'owner'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000022', 'member');

-- sha256('seed-invite-token-northwind') — the raw token is never stored.
insert into public.invitations (id, workspace_id, email, role, token_hash, invited_by) values
  ('eeeeeeee-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'new.hire@northwind.test', 'member',
   encode(extensions.digest('seed-invite-token-northwind', 'sha256'), 'hex'), '11111111-0000-4000-8000-000000000001'),
  ('eeeeeeee-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000002', 'new.hire@bluepeak.test', 'member',
   encode(extensions.digest('seed-invite-token-bluepeak', 'sha256'), 'hex'), '11111111-0000-4000-8000-000000000021');

-- ---------------------------------------------------------------- clients ---
insert into public.clients (id, workspace_id, name, website, industry, status, renewal_date, monthly_value_minor, currency, created_by) values
  ('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'Acme Bakery', 'https://acmebakery.example', 'Food & beverage', 'active', current_date + 21, 250000, 'USD', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', 'Lumen Dental', 'https://lumendental.example', 'Healthcare', 'active', current_date + 75, 180000, 'USD', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', 'Harbor Bikes', 'https://harborbikes.example', 'Retail', 'active', current_date + 10, 120000, 'USD', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001', 'Cedar Legal', 'https://cedarlegal.example', 'Legal services', 'lead', null, 0, 'USD', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000001', 'Pine Street Cafe', 'https://pinestreetcafe.example', 'Food & beverage', 'onboarding', current_date + 365, 90000, 'USD', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000006', '22222222-0000-4000-8000-000000000001', 'Orbit Fitness', 'https://orbitfitness.example', 'Fitness', 'paused', current_date + 120, 60000, 'USD', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000007', '22222222-0000-4000-8000-000000000001', 'Maple Home Goods', 'https://maplehome.example', 'E-commerce', 'ended', null, 0, 'USD', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000008', '22222222-0000-4000-8000-000000000001', 'Willow Vet Clinic', 'https://willowvet.example', 'Veterinary', 'onboarding', current_date + 300, 140000, 'USD', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000021', '22222222-0000-4000-8000-000000000002', 'Quarry Coffee', 'https://quarrycoffee.example', 'Food & beverage', 'active', current_date + 40, 150000, 'GBP', '11111111-0000-4000-8000-000000000021'),
  ('33333333-0000-4000-8000-000000000022', '22222222-0000-4000-8000-000000000002', 'Summit Dental Lab', 'https://summitdental.example', 'Healthcare', 'onboarding', null, 80000, 'GBP', '11111111-0000-4000-8000-000000000021'),
  ('33333333-0000-4000-8000-000000000023', '22222222-0000-4000-8000-000000000002', 'Tidewater Kayaks', 'https://tidewaterkayaks.example', 'Outdoor retail', 'lead', null, 0, 'GBP', '11111111-0000-4000-8000-000000000021');

-- Members see only assigned clients: Mia → Acme, Lumen, Willow; Leo → Harbor, Pine Street; Sam → Quarry.
insert into public.client_assignments (client_id, user_id, created_by) values
  ('33333333-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000008', '11111111-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000005', '11111111-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000002'),
  ('33333333-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000022', '11111111-0000-4000-8000-000000000021');

insert into public.contacts (id, client_id, full_name, email, phone, title) values
  ('44444444-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Ava Brooks', 'portal@acmebakery.test', '+1 555 0101', 'Owner'),
  ('44444444-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001', 'Ben Carter', 'ben@acmebakery.test', '+1 555 0102', 'Marketing lead'),
  ('44444444-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000002', 'Dr. Lena Ortiz', 'portal@lumendental.test', '+1 555 0201', 'Practice owner'),
  ('44444444-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000003', 'Hugo Lind', 'portal@harborbikes.test', '+1 555 0301', 'General manager'),
  ('44444444-0000-4000-8000-000000000005', '33333333-0000-4000-8000-000000000004', 'Clara Reyes', 'clara@cedarlegal.test', null, 'Managing partner'),
  ('44444444-0000-4000-8000-000000000006', '33333333-0000-4000-8000-000000000005', 'Paul Kim', 'paul@pinestreetcafe.test', null, 'Owner'),
  ('44444444-0000-4000-8000-000000000007', '33333333-0000-4000-8000-000000000006', 'Olivia Grant', 'olivia@orbitfitness.test', null, 'Head of growth'),
  ('44444444-0000-4000-8000-000000000008', '33333333-0000-4000-8000-000000000007', 'Max Fischer', 'max@maplehome.test', null, 'Founder'),
  ('44444444-0000-4000-8000-000000000009', '33333333-0000-4000-8000-000000000008', 'Wendy Shaw', 'wendy@willowvet.test', null, 'Clinic manager'),
  ('44444444-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', 'Quinn Harper', 'portal@quarrycoffee.test', null, 'Co-founder'),
  ('44444444-0000-4000-8000-000000000022', '33333333-0000-4000-8000-000000000022', 'Sofia Novak', 'sofia@summitdental.test', null, 'Director'),
  ('44444444-0000-4000-8000-000000000023', '33333333-0000-4000-8000-000000000023', 'Tom Ellis', 'tom@tidewater.test', null, 'Owner');

update public.clients c set decision_maker_contact_id = d.contact_id::uuid
from (values
  ('33333333-0000-4000-8000-000000000001', '44444444-0000-4000-8000-000000000001'),
  ('33333333-0000-4000-8000-000000000002', '44444444-0000-4000-8000-000000000003'),
  ('33333333-0000-4000-8000-000000000003', '44444444-0000-4000-8000-000000000004'),
  ('33333333-0000-4000-8000-000000000004', '44444444-0000-4000-8000-000000000005'),
  ('33333333-0000-4000-8000-000000000005', '44444444-0000-4000-8000-000000000006'),
  ('33333333-0000-4000-8000-000000000008', '44444444-0000-4000-8000-000000000009'),
  ('33333333-0000-4000-8000-000000000021', '44444444-0000-4000-8000-000000000021')
) as d (client_id, contact_id)
where c.id = d.client_id::uuid;

-- One portal user per active client.
insert into public.portal_access (contact_id, user_id, created_by) values
  ('44444444-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011', '11111111-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000012', '11111111-0000-4000-8000-000000000002'),
  ('44444444-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000013', '11111111-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000031', '11111111-0000-4000-8000-000000000021');

insert into public.tags (id, workspace_id, name, color) values
  ('eeeeeeee-0000-4000-8000-000000000101', '22222222-0000-4000-8000-000000000001', 'Local SEO', '#1FD8A4'),
  ('eeeeeeee-0000-4000-8000-000000000102', '22222222-0000-4000-8000-000000000001', 'Retainer', '#BAA7FF'),
  ('eeeeeeee-0000-4000-8000-000000000103', '22222222-0000-4000-8000-000000000002', 'Priority', '#FFCA16');

insert into public.client_tags (client_id, tag_id) values
  ('33333333-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000102'),
  ('33333333-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000101'),
  ('33333333-0000-4000-8000-000000000003', 'eeeeeeee-0000-4000-8000-000000000102'),
  ('33333333-0000-4000-8000-000000000021', 'eeeeeeee-0000-4000-8000-000000000103');

insert into public.activities (client_id, kind, visibility, subject, body, actor_id, actor_kind, created_by, occurred_at) values
  ('33333333-0000-4000-8000-000000000001', 'call', 'internal', 'Kick-off call', 'Agreed on Q1 content calendar.', '11111111-0000-4000-8000-000000000003', 'member', '11111111-0000-4000-8000-000000000003', now() - interval '20 days'),
  ('33333333-0000-4000-8000-000000000001', 'status_change', 'client', 'Status changed to Active', null, '11111111-0000-4000-8000-000000000001', 'member', '11111111-0000-4000-8000-000000000001', now() - interval '18 days'),
  ('33333333-0000-4000-8000-000000000002', 'meeting', 'internal', 'GBP audit review', 'Found 3 duplicate listings.', '11111111-0000-4000-8000-000000000003', 'member', '11111111-0000-4000-8000-000000000003', now() - interval '5 days'),
  ('33333333-0000-4000-8000-000000000003', 'note', 'internal', 'Migration risk', 'Old URLs need 301 map.', '11111111-0000-4000-8000-000000000004', 'member', '11111111-0000-4000-8000-000000000004', now() - interval '2 days'),
  ('33333333-0000-4000-8000-000000000021', 'call', 'internal', 'Intro call', 'Wants more café footfall.', '11111111-0000-4000-8000-000000000022', 'member', '11111111-0000-4000-8000-000000000022', now() - interval '3 days');

-- ---------------------------------------------------------- content -------
insert into public.files (id, client_id, storage_path, name, mime_type, size_bytes, visibility, uploaded_by, uploaded_by_kind) values
  ('77777777-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001',
   '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/77777777-0000-4000-8000-000000000001-brand-guide.pdf',
   'brand-guide.pdf', 'application/pdf', 482133, 'client', '11111111-0000-4000-8000-000000000011', 'client'),
  ('77777777-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001',
   '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/77777777-0000-4000-8000-000000000002-internal-audit.xlsx',
   'internal-audit.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 120044, 'internal', '11111111-0000-4000-8000-000000000003', 'member'),
  ('77777777-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000001',
   '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000001/77777777-0000-4000-8000-000000000003-january-report.pdf',
   'january-report.pdf', 'application/pdf', 230991, 'client', '11111111-0000-4000-8000-000000000003', 'member'),
  ('77777777-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000002',
   '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000002/77777777-0000-4000-8000-000000000004-gbp-audit.pdf',
   'gbp-audit.pdf', 'application/pdf', 99121, 'client', '11111111-0000-4000-8000-000000000003', 'member'),
  ('77777777-0000-4000-8000-000000000005', '33333333-0000-4000-8000-000000000003',
   '22222222-0000-4000-8000-000000000001/33333333-0000-4000-8000-000000000003/77777777-0000-4000-8000-000000000005-redirect-map.csv',
   'redirect-map.csv', 'text/csv', 18822, 'internal', '11111111-0000-4000-8000-000000000004', 'member'),
  ('77777777-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021',
   '22222222-0000-4000-8000-000000000002/33333333-0000-4000-8000-000000000021/77777777-0000-4000-8000-000000000021-menu.pdf',
   'menu.pdf', 'application/pdf', 55410, 'client', '11111111-0000-4000-8000-000000000022', 'member');

insert into storage.objects (bucket_id, name, owner, metadata)
select 'files', f.storage_path, f.uploaded_by, jsonb_build_object('mimetype', f.mime_type, 'size', f.size_bytes)
from public.files f;

insert into public.messages (id, client_id, parent_id, author_id, author_kind, body, visibility, created_at) values
  ('88888888-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', null, '11111111-0000-4000-8000-000000000003', 'member', 'January report is ready for review.', 'client', now() - interval '3 days'),
  ('88888888-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001', '88888888-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011', 'client', 'Thanks! Looks great.', 'client', now() - interval '2 days'),
  ('88888888-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000001', null, '11111111-0000-4000-8000-000000000001', 'member', 'Internal: upsell blog package next quarter.', 'internal', now() - interval '1 day'),
  ('88888888-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000002', null, '11111111-0000-4000-8000-000000000003', 'member', 'Your GBP audit is attached.', 'client', now() - interval '4 days'),
  ('88888888-0000-4000-8000-000000000005', '33333333-0000-4000-8000-000000000003', null, '11111111-0000-4000-8000-000000000004', 'member', 'Internal: migration window is tight.', 'internal', now() - interval '1 day'),
  ('88888888-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', null, '11111111-0000-4000-8000-000000000022', 'member', 'Welcome aboard, Quinn!', 'client', now() - interval '2 days');

insert into public.internal_notes (client_id, author_id, body, pinned) values
  ('33333333-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'Decision maker prefers email over calls.', true),
  ('33333333-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003', 'Sensitive: considering a competitor.', false),
  ('33333333-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000004', 'Payment usually late by a week.', false),
  ('33333333-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000021', 'Budget tight until spring.', false);

-- -------------------------------------------------------- onboarding ------
insert into public.intake_forms (id, workspace_id, name, description, version, created_by) values
  ('eeeeeeee-0000-4000-8000-000000000201', '22222222-0000-4000-8000-000000000001', 'SEO onboarding intake', 'Tell us about your business and goals.', 1, '11111111-0000-4000-8000-000000000001'),
  ('eeeeeeee-0000-4000-8000-000000000202', '22222222-0000-4000-8000-000000000002', 'Bluepeak intake', null, 1, '11111111-0000-4000-8000-000000000021');

-- Answers are keyed by field id (see app.save_form_response).
insert into public.intake_form_fields (id, form_id, version, position, type, label, help_text, required, options) values
  ('eeeeeeee-0000-4000-8000-0000000002a1', 'eeeeeeee-0000-4000-8000-000000000201', 1, 1, 'section_header', 'Your business', null, false, '[]'),
  ('eeeeeeee-0000-4000-8000-0000000002a2', 'eeeeeeee-0000-4000-8000-000000000201', 1, 2, 'text', 'Main services', 'What should we rank you for?', true, '[]'),
  ('eeeeeeee-0000-4000-8000-0000000002a3', 'eeeeeeee-0000-4000-8000-000000000201', 1, 3, 'url', 'Top competitor website', null, false, '[]'),
  ('eeeeeeee-0000-4000-8000-0000000002a4', 'eeeeeeee-0000-4000-8000-000000000201', 1, 4, 'multi_select', 'Goals', null, true, '["More calls", "More bookings", "Brand awareness"]'),
  ('eeeeeeee-0000-4000-8000-0000000002a5', 'eeeeeeee-0000-4000-8000-000000000201', 1, 5, 'checkbox', 'I have added you as a user in Google Search Console',
   'Share access via the platform''s own user invite. Never send passwords.', true, '[]'),
  ('eeeeeeee-0000-4000-8000-0000000002b1', 'eeeeeeee-0000-4000-8000-000000000202', 1, 1, 'text', 'Business name', null, true, '[]');

insert into public.form_responses (id, client_id, form_id, form_version, contact_id, status, answers, submitted_at, submitted_by, created_by) values
  ('eeeeeeee-0000-4000-8000-000000000211', '33333333-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000201', 1, '44444444-0000-4000-8000-000000000001',
   'submitted', '{"eeeeeeee-0000-4000-8000-0000000002a2": "Artisan bread, wedding cakes", "eeeeeeee-0000-4000-8000-0000000002a4": ["More bookings"], "eeeeeeee-0000-4000-8000-0000000002a5": true}', now() - interval '25 days', '11111111-0000-4000-8000-000000000011', '11111111-0000-4000-8000-000000000001'),
  ('eeeeeeee-0000-4000-8000-000000000212', '33333333-0000-4000-8000-000000000008', 'eeeeeeee-0000-4000-8000-000000000201', 1, '44444444-0000-4000-8000-000000000009',
   'draft', '{}', null, null, '11111111-0000-4000-8000-000000000003'),
  ('eeeeeeee-0000-4000-8000-000000000213', '33333333-0000-4000-8000-000000000021', 'eeeeeeee-0000-4000-8000-000000000202', 1, '44444444-0000-4000-8000-000000000021',
   'draft', '{}', null, null, '11111111-0000-4000-8000-000000000022');

insert into public.checklist_templates (id, workspace_id, name, items) values
  ('eeeeeeee-0000-4000-8000-000000000301', '22222222-0000-4000-8000-000000000001', 'Standard SEO onboarding',
   '[{"title": "GSC access granted", "required": true, "offset_days": 3}, {"title": "GA4 access granted", "required": true, "offset_days": 3}, {"title": "Kick-off call booked", "required": false, "offset_days": 7}]');

insert into public.checklists (id, client_id, template_id, name) values
  ('eeeeeeee-0000-4000-8000-000000000311', '33333333-0000-4000-8000-000000000008', 'eeeeeeee-0000-4000-8000-000000000301', 'Standard SEO onboarding'),
  ('eeeeeeee-0000-4000-8000-000000000312', '33333333-0000-4000-8000-000000000022', null, 'Lab onboarding');

insert into public.checklist_items (checklist_id, title, required, owner_id, due_date, position, done_at, done_by) values
  ('eeeeeeee-0000-4000-8000-000000000311', 'GSC access granted', true, '11111111-0000-4000-8000-000000000003', current_date + 3, 1, now(), '11111111-0000-4000-8000-000000000003'),
  ('eeeeeeee-0000-4000-8000-000000000311', 'GA4 access granted', true, '11111111-0000-4000-8000-000000000003', current_date + 3, 2, null, null),
  ('eeeeeeee-0000-4000-8000-000000000311', 'Kick-off call booked', false, '11111111-0000-4000-8000-000000000002', current_date + 7, 3, null, null),
  ('eeeeeeee-0000-4000-8000-000000000312', 'Collect logo files', true, '11111111-0000-4000-8000-000000000022', current_date + 5, 1, null, null);

insert into public.file_requests (client_id, title, description, status, due_date, requested_by, fulfilled_file_id, fulfilled_at) values
  ('33333333-0000-4000-8000-000000000001', 'Brand guidelines', 'PDF of your brand book.', 'fulfilled', current_date - 20, '11111111-0000-4000-8000-000000000003', '77777777-0000-4000-8000-000000000001', now() - interval '21 days'),
  ('33333333-0000-4000-8000-000000000008', 'Clinic photos', 'Exterior and reception photos.', 'open', current_date + 7, '11111111-0000-4000-8000-000000000003', null, null),
  ('33333333-0000-4000-8000-000000000021', 'Latest menu', null, 'open', current_date + 4, '11111111-0000-4000-8000-000000000022', null, null);

-- ------------------------------------------------------------- sales ------
insert into public.proposal_templates (id, workspace_id, name, body) values
  ('eeeeeeee-0000-4000-8000-000000000401', '22222222-0000-4000-8000-000000000001', 'Local SEO retainer',
   '{"summary": "SEO retainer for {{client.name}} by {{workspace.name}}.", "exclusions": "Paid ads", "revision_limit": 2}'),
  ('eeeeeeee-0000-4000-8000-000000000402', '22222222-0000-4000-8000-000000000002', 'Starter SEO', '{"summary": "Starter package."}');

insert into public.proposals (id, client_id, title, status, summary_md, scope_md, exclusions_md, revision_limit, timeline_md, valid_until, subtotal_minor, currency, template_id, sent_at, viewed_at, accepted_at, declined_at, created_by) values
  ('99999999-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'Acme Bakery SEO retainer', 'accepted', 'Grow local bookings.', 'Monthly content, GBP, technical fixes.', 'Paid ads', 2, '12 months', current_date + 30, 300000, 'USD', 'eeeeeeee-0000-4000-8000-000000000401', now() - interval '40 days', now() - interval '39 days', now() - interval '38 days', null, '11111111-0000-4000-8000-000000000001'),
  ('99999999-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000002', 'Lumen Dental local SEO', 'sent', 'Rank for dentist near me.', 'GBP + citations.', 'Website rebuild', 2, '6 months', current_date + 14, 180000, 'USD', 'eeeeeeee-0000-4000-8000-000000000401', now() - interval '2 days', null, null, null, '11111111-0000-4000-8000-000000000002'),
  ('99999999-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000004', 'Cedar Legal SEO audit', 'draft', 'Technical audit.', 'Audit + roadmap.', '', 1, '4 weeks', current_date + 30, 150000, 'USD', null, null, null, null, null, '11111111-0000-4000-8000-000000000002'),
  ('99999999-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000003', 'Harbor Bikes migration', 'declined', 'Safe migration.', 'Redirect mapping.', '', 1, '8 weeks', current_date - 5, 200000, 'USD', null, now() - interval '30 days', now() - interval '29 days', null, now() - interval '28 days', '11111111-0000-4000-8000-000000000001'),
  ('99999999-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', 'Quarry Coffee starter', 'sent', 'Starter SEO.', 'GBP + 2 posts/month.', '', 1, '3 months', current_date + 10, 90000, 'GBP', 'eeeeeeee-0000-4000-8000-000000000402', now() - interval '1 day', null, null, null, '11111111-0000-4000-8000-000000000021');

insert into public.proposal_items (proposal_id, position, kind, interval, description, quantity, unit_price_minor, amount_minor) values
  ('99999999-0000-4000-8000-000000000001', 1, 'one_time', null, 'Technical SEO setup', 1, 50000, 50000),
  ('99999999-0000-4000-8000-000000000001', 2, 'recurring', 'monthly', 'Monthly retainer', 1, 250000, 250000),
  ('99999999-0000-4000-8000-000000000002', 1, 'recurring', 'monthly', 'Local SEO retainer', 1, 180000, 180000),
  ('99999999-0000-4000-8000-000000000003', 1, 'one_time', null, 'Technical audit', 1, 150000, 150000),
  ('99999999-0000-4000-8000-000000000004', 1, 'one_time', null, 'Migration support', 1, 200000, 200000),
  ('99999999-0000-4000-8000-000000000021', 1, 'recurring', 'monthly', 'Starter SEO', 1, 90000, 90000);

insert into public.contracts (id, client_id, proposal_id, status, body_snapshot, body_sha256, sent_at, locked_at, created_by) values
  ('eeeeeeee-0000-4000-8000-000000000501', '33333333-0000-4000-8000-000000000001', '99999999-0000-4000-8000-000000000001', 'signed',
   '{"title": "Acme Bakery SEO retainer", "scope": "Monthly content, GBP, technical fixes.", "revision_limit": 2}',
   encode(extensions.digest('{"title": "Acme Bakery SEO retainer", "scope": "Monthly content, GBP, technical fixes.", "revision_limit": 2}', 'sha256'), 'hex'),
   now() - interval '38 days', now() - interval '37 days', '11111111-0000-4000-8000-000000000001'),
  ('eeeeeeee-0000-4000-8000-000000000502', '33333333-0000-4000-8000-000000000021', '99999999-0000-4000-8000-000000000021', 'draft',
   '{"title": "Quarry Coffee starter"}', encode(extensions.digest('{"title": "Quarry Coffee starter"}', 'sha256'), 'hex'),
   null, null, '11111111-0000-4000-8000-000000000021');

insert into public.signatures (contract_id, signer_kind, signer_name, signer_email, signer_contact_id, signer_user_id, signed_at, ip, user_agent, consent_text, body_sha256)
select c.id, 'client', 'Ava Brooks', 'portal@acmebakery.test', '44444444-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011',
  now() - interval '37 days', '203.0.113.10', 'Mozilla/5.0 (seed)',
  'I agree that typing my name is my electronic signature and that I am authorised to sign for Acme Bakery.', c.body_sha256
from public.contracts c where c.id = 'eeeeeeee-0000-4000-8000-000000000501';

-- ---------------------------------------------------------- delivery ------
insert into public.project_templates (id, workspace_id, name, body) values
  ('eeeeeeee-0000-4000-8000-000000000601', '22222222-0000-4000-8000-000000000001', 'Local SEO launch',
   '{"milestones": [{"title": "Audit", "offset_days": 14, "tasks": [{"title": "Crawl site", "offset_days": 3}]}]}'),
  ('eeeeeeee-0000-4000-8000-000000000602', '22222222-0000-4000-8000-000000000002', 'Starter sprint', '{"milestones": []}');

insert into public.projects (id, client_id, name, description, status, start_date, end_date, budget_minor, currency, template_id, proposal_id, created_by) values
  ('55555555-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'SEO retainer 2026', 'Ongoing monthly SEO.', 'active', current_date - 35, current_date + 330, 3000000, 'USD', 'eeeeeeee-0000-4000-8000-000000000601', '99999999-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001'),
  ('55555555-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000002', 'Local SEO launch', 'GBP + citations.', 'active', current_date - 10, current_date + 80, 1080000, 'USD', 'eeeeeeee-0000-4000-8000-000000000601', null, '11111111-0000-4000-8000-000000000002'),
  ('55555555-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000003', 'Site migration', 'Shopify → new platform.', 'active', current_date - 20, current_date + 40, 200000, 'USD', null, null, '11111111-0000-4000-8000-000000000001'),
  ('55555555-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000008', 'Onboarding setup', null, 'planned', current_date + 2, current_date + 30, null, 'USD', null, null, '11111111-0000-4000-8000-000000000002'),
  ('55555555-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', 'Coffee SEO sprint', null, 'active', current_date - 5, current_date + 60, 270000, 'GBP', 'eeeeeeee-0000-4000-8000-000000000602', null, '11111111-0000-4000-8000-000000000021');

insert into public.milestones (id, project_id, title, due_date, position, visibility, completed_at) values
  ('56565656-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'Month 1: foundations', current_date - 5, 1, 'client', now() - interval '6 days'),
  ('56565656-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001', 'Month 2: content', current_date + 25, 2, 'client', null),
  ('56565656-0000-4000-8000-000000000003', '55555555-0000-4000-8000-000000000001', 'Internal QA sweep', current_date + 10, 3, 'internal', null),
  ('56565656-0000-4000-8000-000000000004', '55555555-0000-4000-8000-000000000002', 'GBP optimisation', current_date + 20, 1, 'client', null),
  ('56565656-0000-4000-8000-000000000005', '55555555-0000-4000-8000-000000000003', 'Redirect map', current_date + 5, 1, 'client', null),
  ('56565656-0000-4000-8000-000000000021', '55555555-0000-4000-8000-000000000021', 'Sprint 1', current_date + 14, 1, 'client', null);

insert into public.tasks (id, project_id, milestone_id, title, status, priority, assignee_id, due_date, position, visibility, estimate_minutes, created_by) values
  ('66666666-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '56565656-0000-4000-8000-000000000001', 'Fix crawl errors', 'done', 'high', '11111111-0000-4000-8000-000000000003', current_date - 8, 1, 'client', 120, '11111111-0000-4000-8000-000000000001'),
  ('66666666-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001', '56565656-0000-4000-8000-000000000002', 'Write 4 blog posts', 'in_progress', 'medium', '11111111-0000-4000-8000-000000000003', current_date + 10, 2, 'client', 480, '11111111-0000-4000-8000-000000000001'),
  ('66666666-0000-4000-8000-000000000003', '55555555-0000-4000-8000-000000000001', '56565656-0000-4000-8000-000000000003', 'Check margin on retainer', 'todo', 'low', '11111111-0000-4000-8000-000000000002', current_date + 3, 3, 'internal', null, '11111111-0000-4000-8000-000000000001'),
  ('66666666-0000-4000-8000-000000000004', '55555555-0000-4000-8000-000000000001', null, 'Outreach list', 'blocked', 'urgent', '11111111-0000-4000-8000-000000000003', current_date - 1, 4, 'internal', 90, '11111111-0000-4000-8000-000000000003'),
  ('66666666-0000-4000-8000-000000000005', '55555555-0000-4000-8000-000000000002', '56565656-0000-4000-8000-000000000004', 'Claim duplicate listings', 'in_review', 'high', '11111111-0000-4000-8000-000000000003', current_date, 1, 'client', 60, '11111111-0000-4000-8000-000000000002'),
  ('66666666-0000-4000-8000-000000000006', '55555555-0000-4000-8000-000000000003', '56565656-0000-4000-8000-000000000005', 'Build 301 redirect map', 'todo', 'urgent', '11111111-0000-4000-8000-000000000004', current_date - 2, 1, 'internal', 240, '11111111-0000-4000-8000-000000000001'),
  ('66666666-0000-4000-8000-000000000007', '55555555-0000-4000-8000-000000000004', null, 'Set up tracking', 'todo', 'medium', '11111111-0000-4000-8000-000000000003', current_date + 5, 1, 'internal', null, '11111111-0000-4000-8000-000000000002'),
  ('66666666-0000-4000-8000-000000000021', '55555555-0000-4000-8000-000000000021', '56565656-0000-4000-8000-000000000021', 'Optimise GBP', 'in_progress', 'high', '11111111-0000-4000-8000-000000000022', current_date + 6, 1, 'client', 120, '11111111-0000-4000-8000-000000000021');

insert into public.task_comments (task_id, author_id, body, visibility) values
  ('66666666-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003', 'First two drafts done.', 'client'),
  ('66666666-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', 'Internal: keep word count under 1,200.', 'internal'),
  ('66666666-0000-4000-8000-000000000006', '11111111-0000-4000-8000-000000000004', 'Need the old sitemap.', 'internal'),
  ('66666666-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000022', 'Photos uploaded.', 'client');

-- Deliverables in every state (seed bypasses the end-user insert rule; transitions are still checked).
insert into public.deliverables (id, project_id, task_id, title, file_id, url, status, revisions_used, qc_by, qc_at, shared_at, shared_by, created_by) values
  ('dddddddd-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '66666666-0000-4000-8000-000000000001', 'January SEO report', '77777777-0000-4000-8000-000000000003', null, 'approved', 0, '11111111-0000-4000-8000-000000000002', now() - interval '5 days', now() - interval '4 days', '11111111-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001', '66666666-0000-4000-8000-000000000002', 'Blog post: sourdough guide', null, 'https://docs.example/sourdough', 'shared', 0, '11111111-0000-4000-8000-000000000002', now() - interval '2 days', now() - interval '1 day', '11111111-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000003', '55555555-0000-4000-8000-000000000001', '66666666-0000-4000-8000-000000000002', 'Blog post: wedding cakes', null, 'https://docs.example/cakes', 'qc_pending', 0, null, null, null, null, '11111111-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000004', '55555555-0000-4000-8000-000000000001', null, 'Internal keyword sheet', null, null, 'draft', 0, null, null, null, null, '11111111-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000005', '55555555-0000-4000-8000-000000000002', '66666666-0000-4000-8000-000000000005', 'GBP audit', '77777777-0000-4000-8000-000000000004', null, 'changes_requested', 1, '11111111-0000-4000-8000-000000000001', now() - interval '6 days', now() - interval '5 days', '11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000006', '55555555-0000-4000-8000-000000000003', '66666666-0000-4000-8000-000000000006', 'Redirect map v1', '77777777-0000-4000-8000-000000000005', null, 'qc_passed', 0, '11111111-0000-4000-8000-000000000002', now() - interval '1 day', null, null, '11111111-0000-4000-8000-000000000004'),
  ('dddddddd-0000-4000-8000-000000000021', '55555555-0000-4000-8000-000000000021', '66666666-0000-4000-8000-000000000021', 'GBP refresh', null, 'https://docs.example/quarry-gbp', 'shared', 0, '11111111-0000-4000-8000-000000000021', now() - interval '1 day', now(), '11111111-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000022');

insert into public.deliverable_reviews (deliverable_id, reviewer_id, decision, notes) values
  ('dddddddd-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'pass', 'Clear and on brand.'),
  ('dddddddd-0000-4000-8000-000000000006', '11111111-0000-4000-8000-000000000002', 'pass', 'All 412 URLs mapped.'),
  ('dddddddd-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000021', 'pass', null);

-- ------------------------------------------------------------- scope ------
insert into public.change_requests (id, client_id, project_id, title, description, fee_delta_minor, date_delta_days, currency, status, requested_by_kind, requested_by) values
  ('cccccccc-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', 'Add Spanish landing page', 'New page for Spanish-speaking customers.', 45000, 7, 'USD', 'open', 'client', '11111111-0000-4000-8000-000000000011'),
  ('cccccccc-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000002', 'Second location listing', 'Add the new clinic to GBP.', 30000, 5, 'USD', 'open', 'team', '11111111-0000-4000-8000-000000000003'),
  ('cccccccc-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000003', '55555555-0000-4000-8000-000000000003', 'Migrate blog too', 'Include 300 blog posts.', 80000, 14, 'USD', 'open', 'team', '11111111-0000-4000-8000-000000000004'),
  ('cccccccc-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', '55555555-0000-4000-8000-000000000021', 'Add Instagram audit', 'Review the Instagram profile.', 20000, 3, 'GBP', 'open', 'client', '11111111-0000-4000-8000-000000000031');

-- Decisions (each writes an append-only change_request_events row via trigger).
update public.change_requests set status = 'approved', decided_by = '11111111-0000-4000-8000-000000000002', decision_reason = 'Approved by email on behalf of Dr. Ortiz.'
where id = 'cccccccc-0000-4000-8000-000000000002';
update public.change_requests set status = 'rejected', decided_by = '11111111-0000-4000-8000-000000000013', decision_reason = 'Not this quarter.'
where id = 'cccccccc-0000-4000-8000-000000000003';

insert into public.approvals (client_id, subject_type, deliverable_id, change_request_id, decision, comment, decided_by, decided_by_kind, on_behalf_reason) values
  ('33333333-0000-4000-8000-000000000001', 'deliverable', 'dddddddd-0000-4000-8000-000000000001', null, 'approved', 'Great work!', '11111111-0000-4000-8000-000000000011', 'client', null),
  ('33333333-0000-4000-8000-000000000002', 'deliverable', 'dddddddd-0000-4000-8000-000000000005', null, 'changes_requested', 'Please include the old address too.', '11111111-0000-4000-8000-000000000012', 'client', null),
  ('33333333-0000-4000-8000-000000000002', 'change_request', null, 'cccccccc-0000-4000-8000-000000000002', 'approved', null, '11111111-0000-4000-8000-000000000002', 'member', 'Approved by email on 2026-12-01.'),
  ('33333333-0000-4000-8000-000000000003', 'change_request', null, 'cccccccc-0000-4000-8000-000000000003', 'rejected', 'Not this quarter.', '11111111-0000-4000-8000-000000000013', 'client', null);

-- ------------------------------------------------------------- money ------
insert into public.invoice_schedules (id, client_id, interval, next_run_date, end_date, auto_send, net_days, items, currency) values
  ('eeeeeeee-0000-4000-8000-000000000701', '33333333-0000-4000-8000-000000000001', 'monthly', current_date + 9, null, false, 14,
   '[{"description": "Monthly SEO retainer", "quantity": 1, "unit_price_minor": 250000}]', 'USD'),
  ('eeeeeeee-0000-4000-8000-000000000702', '33333333-0000-4000-8000-000000000021', 'monthly', current_date + 20, null, true, 14,
   '[{"description": "Starter SEO", "quantity": 1, "unit_price_minor": 90000}]', 'GBP');

-- Northwind: one invoice in every status. Partial/paid are derived from payments below.
insert into public.invoices (id, client_id, status, issue_date, due_date, subtotal_minor, tax_minor, total_minor, currency, notes, schedule_id, sent_at, created_by) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', 'draft', current_date, current_date + 14, 250000, 0, 250000, 'USD', 'February retainer', 'eeeeeeee-0000-4000-8000-000000000701', null, '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001', 'sent', current_date - 3, current_date + 11, 250000, 0, 250000, 'USD', 'January retainer', 'eeeeeeee-0000-4000-8000-000000000701', now() - interval '3 days', '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000002', 'sent', current_date - 20, current_date + 5, 180000, 18000, 198000, 'USD', null, null, now() - interval '20 days', '11111111-0000-4000-8000-000000000002'),
  ('aaaaaaaa-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000003', 'sent', current_date - 30, current_date - 16, 120000, 0, 120000, 'USD', null, null, now() - interval '30 days', '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000005', '33333333-0000-4000-8000-000000000001', 'overdue', current_date - 45, current_date - 31, 50000, 0, 50000, 'USD', 'Technical SEO setup', null, now() - interval '45 days', '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000006', '33333333-0000-4000-8000-000000000002', 'void', current_date - 60, current_date - 46, 99000, 0, 99000, 'USD', 'Issued in error', null, now() - interval '60 days', '11111111-0000-4000-8000-000000000002'),
  ('aaaaaaaa-0000-4000-8000-000000000021', '33333333-0000-4000-8000-000000000021', 'sent', current_date - 10, current_date + 4, 90000, 18000, 108000, 'GBP', null, 'eeeeeeee-0000-4000-8000-000000000702', now() - interval '10 days', '11111111-0000-4000-8000-000000000021');

update public.invoices set voided_at = now() - interval '59 days' where id = 'aaaaaaaa-0000-4000-8000-000000000006';

insert into public.invoice_items (invoice_id, position, description, quantity, unit_price_minor, amount_minor, change_request_id) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 1, 'Monthly SEO retainer (February)', 1, 250000, 250000, null),
  ('aaaaaaaa-0000-4000-8000-000000000002', 1, 'Monthly SEO retainer (January)', 1, 250000, 250000, null),
  ('aaaaaaaa-0000-4000-8000-000000000003', 1, 'Local SEO retainer', 1, 150000, 150000, null),
  ('aaaaaaaa-0000-4000-8000-000000000003', 2, 'Second location listing (CR)', 1, 30000, 30000, 'cccccccc-0000-4000-8000-000000000002'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 1, 'Migration support', 1, 120000, 120000, null),
  ('aaaaaaaa-0000-4000-8000-000000000005', 1, 'Technical SEO setup', 1, 50000, 50000, null),
  ('aaaaaaaa-0000-4000-8000-000000000006', 1, 'Duplicate charge', 1, 99000, 99000, null),
  ('aaaaaaaa-0000-4000-8000-000000000021', 1, 'Starter SEO', 1, 90000, 90000, null);

insert into public.payments (invoice_id, amount_minor, currency, method, paid_at, reference, recorded_by) values
  ('aaaaaaaa-0000-4000-8000-000000000003', 100000, 'USD', 'bank', now() - interval '6 days', 'BACS 88412', '11111111-0000-4000-8000-000000000002'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 60000, 'USD', 'manual', now() - interval '20 days', 'Cheque 1042', '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 60000, 'USD', 'bank', now() - interval '15 days', 'BACS 88501', '11111111-0000-4000-8000-000000000001'),
  ('aaaaaaaa-0000-4000-8000-000000000021', 50000, 'GBP', 'bank', now() - interval '2 days', 'FPS 1932', '11111111-0000-4000-8000-000000000021');

-- -------------------------------------------------------------- comms -----
insert into public.notifications (workspace_id, user_id, kind, title, body, link_path, entity_type, entity_id, read_at) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'invoice.paid', 'Harbor Bikes paid INV-0004', null, '/app/northwind/invoices/aaaaaaaa-0000-4000-8000-000000000004', 'invoice', 'aaaaaaaa-0000-4000-8000-000000000004', null),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'task.assigned', 'You were assigned "Write 4 blog posts"', null, '/app/northwind/tasks', 'task', '66666666-0000-4000-8000-000000000002', now()),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011', 'deliverable.shared', 'New deliverable to review', null, '/portal/northwind/deliverables/dddddddd-0000-4000-8000-000000000002', 'deliverable', 'dddddddd-0000-4000-8000-000000000002', null),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000021', 'change_request.opened', 'Quarry Coffee requested a change', null, '/app/bluepeak/changes', 'change_request', 'cccccccc-0000-4000-8000-000000000021', null);

insert into public.notification_preferences (workspace_id, user_id, event, channel) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'invoice.paid', 'email'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'task.assigned', 'in_app'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011', 'deliverable.shared', 'email'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000021', 'change_request.opened', 'email');

insert into public.email_outbox (workspace_id, to_email, subject, html, text, tag, idempotency_key, status) values
  ('22222222-0000-4000-8000-000000000001', 'portal@acmebakery.test', 'New deliverable to review', '<p>Review it in your portal.</p>', 'Review it in your portal.', 'deliverable.shared', 'seed-nw-1', 'queued'),
  ('22222222-0000-4000-8000-000000000002', 'owner@bluepeak.test', 'Change request opened', '<p>Quarry Coffee requested a change.</p>', 'Quarry Coffee requested a change.', 'change_request.opened', 'seed-bp-1', 'sent');

-- ---------------------------------------------------------------- ops -----
insert into public.audit_logs (workspace_id, actor_id, actor_kind, action, entity_type, entity_id, ip, after) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'member', 'invitation.created', 'invitation', 'eeeeeeee-0000-4000-8000-000000000001', '198.51.100.7', '{"email": "new.hire@northwind.test", "role": "member"}'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000011', 'client', 'contract.signed', 'contract', 'eeeeeeee-0000-4000-8000-000000000501', '203.0.113.10', null),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'member', 'payment.recorded', 'invoice', 'aaaaaaaa-0000-4000-8000-000000000003', '198.51.100.8', '{"amount_minor": 100000}'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000021', 'member', 'auth.sign_in', null, null, '192.0.2.44', null),
  (null, null, 'system', 'auth.sign_in_failed', null, null, '192.0.2.99', '{"email": "unknown@example.test"}');

insert into public.jobs_runs (job, status, started_at, finished_at, processed) values
  ('invoices-overdue', 'succeeded', now() - interval '1 hour', now() - interval '1 hour' + interval '2 seconds', 1);

insert into public.rate_limit_hits (key, hit_at) values ('sign-in:ip:192.0.2.99', now() - interval '10 seconds');

-- Phase 8: rates and some logged time (fictional).
update public.projects set hourly_rate_minor = 12000 where id in ('55555555-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000002');
insert into public.member_rates (workspace_id, user_id, cost_rate_minor, currency) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 4000, 'USD'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 3500, 'USD');
insert into public.time_entries (project_id, task_id, user_id, entry_date, minutes, note, billable) values
  ('55555555-0000-4000-8000-000000000001', '66666666-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', current_date - 2, 90, 'Keyword clustering', true),
  ('55555555-0000-4000-8000-000000000001', '66666666-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000003', current_date - 1, 120, 'Drafts', true),
  ('55555555-0000-4000-8000-000000000001', null, '11111111-0000-4000-8000-000000000001', current_date - 1, 30, 'Account call', false),
  ('55555555-0000-4000-8000-000000000003', '66666666-0000-4000-8000-000000000006', '11111111-0000-4000-8000-000000000004', current_date, 60, 'Redirect map', true),
  ('55555555-0000-4000-8000-000000000021', '66666666-0000-4000-8000-000000000021', '11111111-0000-4000-8000-000000000022', current_date, 45, 'Photo shoot prep', true);

-- ------------------------------------------------------- platform admins ---
insert into public.platform_admins (user_id) values ('11111111-0000-4000-8000-000000000091');
