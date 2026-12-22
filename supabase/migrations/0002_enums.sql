-- 0002 · Enums for fixed state machines and vocabularies.
create type public.member_role as enum ('owner', 'admin', 'member');
create type public.client_status as enum ('lead', 'onboarding', 'active', 'paused', 'ended');
create type public.visibility as enum ('internal', 'client');
create type public.actor_kind as enum ('member', 'client', 'system');

create type public.activity_kind as enum ('note', 'call', 'email', 'meeting', 'status_change', 'system');
create type public.activity_source as enum ('app', 'email', 'calendar', 'whatsapp', 'system');

create type public.intake_field_type as enum (
  'text', 'long_text', 'email', 'url', 'number', 'date',
  'single_select', 'multi_select', 'checkbox', 'file_upload', 'section_header'
);
create type public.form_response_status as enum ('draft', 'submitted');
create type public.file_request_status as enum ('open', 'fulfilled', 'cancelled');

create type public.proposal_status as enum ('draft', 'sent', 'viewed', 'accepted', 'declined', 'expired');
create type public.proposal_item_kind as enum ('one_time', 'recurring');
create type public.recurring_interval as enum ('monthly', 'quarterly', 'yearly');
create type public.contract_status as enum ('draft', 'sent', 'signed', 'void');
create type public.signer_kind as enum ('client', 'agency');

create type public.project_status as enum ('planned', 'active', 'on_hold', 'completed', 'cancelled');
create type public.task_status as enum ('todo', 'in_progress', 'in_review', 'done', 'blocked');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.deliverable_status as enum (
  'draft', 'qc_pending', 'qc_passed', 'shared', 'approved', 'changes_requested'
);
create type public.qc_decision as enum ('pass', 'fail');

create type public.change_request_status as enum ('open', 'approved', 'rejected', 'withdrawn');
create type public.requester_kind as enum ('team', 'client');
create type public.approval_subject as enum ('deliverable', 'change_request');
create type public.approval_decision as enum ('approved', 'rejected', 'changes_requested');

create type public.invoice_status as enum ('draft', 'sent', 'partial', 'paid', 'overdue', 'void');
create type public.payment_method as enum ('manual', 'stripe', 'bank', 'other');

create type public.notification_channel as enum ('in_app', 'email', 'off');
create type public.email_status as enum ('queued', 'sending', 'sent', 'failed');
create type public.job_status as enum ('running', 'succeeded', 'failed');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled');
