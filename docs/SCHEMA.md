# Database schema

50 tables in `public`, created by `supabase/migrations/0001…0016` (functions and triggers added in 0017–0018). Generated TypeScript
types live in `src/lib/supabase/types.ts` (`pnpm db:types`). Policies are in
[RLS.md](RLS.md).

## Conventions (§5.1)

- `id uuid default gen_random_uuid()` primary keys.
- Every tenant table has `workspace_id uuid not null references workspaces on delete cascade`,
  `created_at`, `updated_at` (trigger `app.set_updated_at`) and `created_by` where useful.
- Client-scoped tables also carry `client_id`. Both ids are **copied from the parent row**
  by the `app.inherit_scope` trigger, so callers cannot put a row in another tenant.
- Every `workspace_id` and every foreign key has a leading index (CI check
  `supabase/checks/rls_coverage.sql`); status-filtered tables have `(workspace_id, status)`.
- Money is `bigint *_minor` + `currency char(3)`. Due dates are `date`; instants are
  `timestamptz` (UTC) shown in `workspaces.timezone`.
- Soft delete (`deleted_at`) on clients, contacts, projects and files.
- Append-only: audit_logs, approvals, signatures, change_request_events, payments.
- Human-readable numbers per workspace (PRO-0001, CON-0001, CR-0001, INV-0001) via
  `workspace_counters` locked `for update` in `app.next_number`.
- Full-text: generated `search_vector tsvector` + GIN on clients, contacts, projects,
  tasks; trigram indexes on client, contact and project names.

## Overview

Every table except `plans` and `profiles` hangs off `workspaces` (omitted below for
readability). Lines show the main foreign keys.

```mermaid
erDiagram
  workspaces ||--o{ memberships : has
  workspaces ||--o{ invitations : has
  workspaces ||--o{ clients : has
  workspaces ||--|| subscriptions : "billed by"
  workspaces ||--|| usage_counters : meters
  plans ||--o{ subscriptions : "priced by"
  profiles ||--o{ memberships : "is"
  clients ||--o{ client_assignments : "assigned to members"
  clients ||--o{ contacts : has
  contacts ||--o| portal_access : "may sign in"
  clients ||--o{ client_tags : tagged
  tags ||--o{ client_tags : ""
  clients ||--o{ activities : timeline
  clients ||--o{ files : has
  clients ||--o{ messages : thread
  clients ||--o{ internal_notes : "team only"
  clients ||--o{ form_responses : onboarding
  clients ||--o{ checklists : onboarding
  clients ||--o{ file_requests : onboarding
  clients ||--o{ proposals : sales
  clients ||--o{ projects : delivery
  clients ||--o{ change_requests : scope
  clients ||--o{ invoices : money
```

### Onboarding

```mermaid
erDiagram
  intake_forms ||--o{ intake_form_fields : "versioned fields"
  intake_forms ||--o{ form_responses : answered
  contacts ||--o{ form_responses : "answered by"
  checklist_templates ||--o{ checklists : instantiates
  checklists ||--o{ checklist_items : has
  file_requests }o--o| files : "fulfilled by"
```

### Sales and delivery

```mermaid
erDiagram
  proposal_templates ||--o{ proposals : seeds
  proposals ||--o{ proposal_items : lines
  proposals ||--o{ contracts : "becomes"
  contracts ||--o{ signatures : "signed by"
  contacts ||--o{ signatures : signer
  proposals ||--o{ projects : "kicks off"
  project_templates ||--o{ projects : seeds
  projects ||--o{ milestones : has
  projects ||--o{ tasks : has
  milestones ||--o{ tasks : groups
  tasks ||--o{ task_comments : has
  projects ||--o{ deliverables : produces
  tasks ||--o{ deliverables : "from"
  files ||--o{ deliverables : "attached"
  deliverables ||--o{ deliverable_reviews : "QC"
  projects ||--o{ files : contains
  projects ||--o{ messages : "scoped"
  messages ||--o{ messages : replies
```

### Scope and money

```mermaid
erDiagram
  projects ||--o{ change_requests : "scope of"
  milestones ||--o{ change_requests : "affects"
  change_requests ||--o{ change_request_events : history
  change_requests ||--o{ approvals : decided
  deliverables ||--o{ approvals : decided
  invoice_schedules ||--o{ invoices : generates
  proposals ||--o{ invoices : "billed from"
  invoices ||--o{ invoice_items : lines
  change_requests ||--o{ invoice_items : "billed CR"
  invoices ||--o{ payments : "paid by"
```

## Tables

### Tenancy — `0003_tenancy.sql`

| Table                | Purpose                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `profiles`           | One row per auth user (email, display name, avatar); created by the `on_auth_user_created` trigger. |
| `workspaces`         | The agency tenant: slug, branding, timezone, currency, owner, MFA requirement, deletion request.    |
| `memberships`        | User ↔ workspace with role `owner`/`admin`/`member`; exactly one owner per workspace.               |
| `invitations`        | Pending invites by email with a SHA-256 token hash (never the raw token), role ≠ owner, expiry.     |
| `workspace_counters` | Per-workspace sequence per prefix (PRO, CON, CR, INV) for human-readable numbers.                   |

### CRM — `0005_crm.sql`

| Table                  | Purpose                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `clients`              | An agency's client: status (lead → ended), MRR, website, decision maker, soft delete.                   |
| `client_assignments`   | Which members work on which clients; drives member visibility.                                          |
| `contacts`             | People at a client (email, phone, role); soft delete.                                                   |
| `portal_access`        | Links a contact to an auth user so they can sign in to the client portal; revocable.                    |
| `tags` / `client_tags` | Workspace tag vocabulary and its assignment to clients.                                                 |
| `activities`           | Client timeline entries (note, call, email, meeting, status change, system) with source and visibility. |

### Content — `0006_content.sql`

| Table            | Purpose                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `files`          | Metadata for objects in the private `files` bucket (path, MIME, size, visibility, uploader). |
| `messages`       | Client thread messages, optionally per project, internal or client-visible, with replies.    |
| `internal_notes` | Team-only notes on a client; there is no portal policy.                                      |

### Onboarding — `0007_onboarding.sql`

| Table                                                    | Purpose                                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `intake_forms`                                           | Intake form definitions with a current version.                                |
| `intake_form_fields`                                     | Versioned fields of a form (no `secret` type — passwords are never collected). |
| `form_responses`                                         | A client's answers to a form version; draft → submitted.                       |
| `checklist_templates` / `checklists` / `checklist_items` | Reusable onboarding checklists and their per-client instances.                 |
| `file_requests`                                          | "Please upload X" requests to the client, fulfilled by a file.                 |

### Sales — `0008_sales.sql`

| Table                | Purpose                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `proposal_templates` | Reusable proposal content.                                                                                    |
| `proposals`          | Numbered proposals (PRO-0001) with status draft → sent → viewed → accepted/declined/expired.                  |
| `proposal_items`     | Line items (one-time or recurring) in minor units.                                                            |
| `contracts`          | Numbered contracts (CON-0001) from proposals; locked once signed.                                             |
| `signatures`         | Append-only signature records (signer, typed name, consent text, IP, user agent, SHA-256 of the signed body). |

### Delivery — `0009_delivery.sql`

| Table                 | Purpose                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `project_templates`   | Reusable milestone/task structures.                                                                          |
| `projects`            | Client projects with status, dates, budget; soft delete.                                                     |
| `milestones`          | Project phases, optionally client-visible.                                                                   |
| `tasks`               | Work items with status, priority, assignee, due date, visibility.                                            |
| `task_comments`       | Discussion on tasks, internal or client-visible.                                                             |
| `deliverables`        | Work to show the client; state machine draft → qc_pending → qc_passed → shared → approved/changes_requested. |
| `deliverable_reviews` | QC reviews; reviewer must differ from the author.                                                            |

### Scope and money — `0010_scope_money.sql`

| Table                   | Purpose                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `change_requests`       | Numbered scope changes (CR-0001) from team or client with price/time impact.              |
| `change_request_events` | Append-only history of every change-request transition.                                   |
| `approvals`             | Append-only approval decisions on deliverables and change requests (client or on-behalf). |
| `invoice_schedules`     | Recurring invoice rules (interval, next run).                                             |
| `invoices`              | Numbered invoices (INV-0001); status derived from payments (partial/paid) and due date.   |
| `invoice_items`         | Invoice lines, editable only while the invoice is a draft.                                |
| `payments`              | Append-only payments (manual or Stripe); drive invoice status.                            |

### Comms and ops — `0011_comms_ops.sql`

| Table                      | Purpose                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| `notifications`            | In-app notifications per user; users may only set `read_at`.               |
| `notification_preferences` | Per user, per workspace channel preferences.                               |
| `email_outbox`             | Queued outbound email with idempotency key; drained by a job. Server-only. |
| `audit_logs`               | Append-only security/audit trail (actor, action, target, IP).              |
| `rate_limit_hits`          | Storage for the Postgres rate limiter. Server-only.                        |
| `jobs_runs`                | Cron job run log for idempotency and monitoring. Server-only.              |

### SaaS — `0012_saas.sql`

| Table            | Purpose                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `plans`          | Plan catalogue (free / pro / agency) and limits; mirrors `src/config/plans.ts`.             |
| `subscriptions`  | A workspace's plan and billing state; created on workspace insert.                          |
| `usage_counters` | Clients / members / storage used; refreshed by triggers and checked by plan-limit triggers. |

## Triggers worth knowing

| Trigger / function                           | Effect                                                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `app.inherit_scope`                          | Copies `workspace_id`/`client_id` from the parent; raises `42501` if the parent is missing or not the caller's.                |
| `*_zz_number` → `app.assign_number`          | Assigns PRO/CON/CR/INV numbers. Named `zz` so it runs after scope triggers (Postgres fires same-event triggers in name order). |
| `*_zz_plan_limit` → `app.enforce_plan_limit` | Raises `PLAN_LIMIT:` when a plan's client/member/storage limit would be exceeded.                                              |
| `app.prevent_mutation`                       | Blocks UPDATE/DELETE/TRUNCATE on append-only tables (purge only via service role + `app.allow_purge`).                         |
| `app.deliverable_transition`                 | Enforces the deliverable state machine (QC before sharing).                                                                    |
| `app.derive_invoice_status`                  | Recomputes invoice status after a payment.                                                                                     |
| `app.protect_locked_contract`                | Signed contracts cannot change.                                                                                                |
| `app.init_workspace`                         | Creates the free subscription and usage row for a new workspace.                                                               |

## Team and auth functions — `0017_phase2_team.sql`

Browser-callable RPCs are thin `public` wrappers around `app.*` functions.

| Function                                 | Who                 | Does                                                                                                                                                      |
| ---------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_workspace(name, slug, tz, cur)`  | verified user       | Creates the workspace and owner membership in one transaction (`app.init_workspace` adds the free subscription). Max 10 owned workspaces.                 |
| `invitation_preview(token)`              | anyone (`anon` too) | Workspace name, role, invited email and status (`pending`/`accepted`/`expired`/`revoked`) for a token, looked up by its SHA-256. Nothing else is exposed. |
| `accept_invitation(token)`               | verified user       | Locks the invitation, checks expiry, single use and that the caller's email matches; marks it accepted and adds the membership. Returns the workspace id. |
| `remove_member(ws, user, reassign_to?)`  | owner/admin, AAL2\* | Hands the member's client assignments and tasks to `reassign_to` (required if they have any), then removes them. The owner cannot be removed.             |
| `transfer_ownership(ws, new_owner)`      | owner, AAL2\*       | New owner must already be a member; the old owner becomes admin and `workspaces.owner_id` moves.                                                          |
| `app.token_hash(text)`                   | internal            | SHA-256 hex, identical to `lib/invitations/token.ts#hashInviteToken`.                                                                                     |
| `app.aal_ok()`, `app.has_verified_mfa()` | internal            | \*AAL2 is required only when the caller has a verified MFA factor.                                                                                        |

| Trigger                                  | Effect                                                                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invitations_zz_check`                   | Before insert: caller must be owner/admin (checked first, so outsiders learn nothing), invitee not already a member, seats (members + pending) within plan. |
| `invitations_guard`                      | After creation only revocation is allowed (acceptance runs inside `accept_invitation`).                                                                     |
| `workspaces_guard`                       | `require_mfa` is owner-only; `owner_id` changes only inside `transfer_ownership`; deletion and custom-domain columns are not user-editable.                 |
| `memberships_audit`, `invitations_audit` | Write `member.added/role_changed/removed` and `invitation.sent/revoked/accepted` audit rows.                                                                |

Storage: private `branding` bucket (1 MB; png, webp, svg) for logos at
`{workspace_id}/logo-{uuid}.{ext}`; `workspaces.logo_path` must point inside the
workspace's own folder (`workspaces_logo_path_check`).

## CRM and onboarding functions — `0018_phase3_crm_onboarding.sql`

| Function / trigger                                    | Kind        | What it does                                                                                                                                                                                                                                                   |
| ----------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clients_zz_history` → `app.log_client_change()`      | trigger     | Writes timeline entries for client creation, status changes (`metadata {from,to}`), Trash and restore; Trash/restore also write `client.deleted` / `client.restored` audit rows.                                                                               |
| `app.normalize_website(text)`                         | immutable   | Lowercase host without scheme, `www.` or trailing slash; indexed per workspace for duplicate checks.                                                                                                                                                           |
| `import_clients(p_workspace, p_rows)`                 | invoker RPC | Owner/admin; ≤ 2,000 rows in one transaction; skips rows whose normalised website or contact email already exists (in the workspace or earlier in the file) and returns `{created, skipped:[{row, reason}]}`.                                                  |
| `publish_form_version(p_form, p_fields)`              | invoker RPC | Owner/admin; 1–100 fields. If the current version has responses a new version is created, otherwise the current one is replaced. Section headers are never required.                                                                                           |
| `save_form_response(p_response, p_answers, p_submit)` | definer RPC | Team with access or the client's portal user. Keys must be field ids of the answered version; file answers must be the client's files; ≤ 200 KB; required fields on submit; frozen for the portal after submit; logs "Intake form submitted" (client-visible). |
| `fulfil_file_request(p_request, p_file)`              | definer RPC | Team or portal; the request must be open and the file the same client's (portal: a client-visible file they uploaded). Logs "File received".                                                                                                                   |
| `apply_checklist_template(p_client, p_template)`      | invoker RPC | Copies template items into a new checklist; `due_date = today + offset_days`.                                                                                                                                                                                  |
| `checklist_items_done`                                | trigger     | Sets/clears `done_by` with `done_at`.                                                                                                                                                                                                                          |

Answers in `form_responses.answers` are keyed by **field id** (not label), so renaming a
question never breaks old answers and each response keeps its `form_version`.

## Sales and delivery functions — `0019_phase4_sales_delivery.sql`

New columns: `tasks.checklist` (jsonb array of `{id, title, done}`, ≤ 100), `files.task_id`
(task attachments; same client, trigger `files_validate_task`), `proposals.project_template_id`
and `proposals.client_status_on_accept` (`onboarding` | `active`), `contracts.signed_pdf_file_id`.

| Function / trigger                                                                | Kind        | What it does                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proposal_items_amount`, `proposal_items_zz_subtotal`                             | triggers    | `amount_minor = round(quantity × unit_price_minor)`; `proposals.subtotal_minor` = sum of lines (one-time and recurring).                                                                                                                                                                                                         |
| `proposals_z_guard`                                                               | trigger     | Currency comes from the workspace and never changes; content is frozen unless `draft`; status machine draft → sent (≥ 1 fee line) → viewed → accepted / declined / expired, back to draft from sent, viewed, declined or expired. Only owner/admin change status, except `viewed` and `accepted`, which only the RPCs below set. |
| `mark_proposal_viewed(p_proposal)`                                                | definer RPC | The client's portal user; sent → viewed with `viewed_at`. Called by a POST action after the page renders.                                                                                                                                                                                                                        |
| `create_project_from_template(p_client, p_template, p_name, p_start)`             | definer RPC | Team with access to the client; milestones and tasks get `start + offset_days`; `end_date` = latest due date.                                                                                                                                                                                                                    |
| `accept_proposal(p_proposal) → contract id`                                       | definer RPC | The client's portal user; sent/viewed and not past `valid_until`. Freezes `app.proposal_snapshot()` into a new contract (`body_snapshot`, `body_sha256` = sha256 of the jsonb text, status `sent`), optionally creates the project (starts today) and moves the client from lead/onboarding to the chosen status.                |
| `signing_consent_text(p_contract)`                                                | definer RPC | The exact consent sentence for the caller (client name for the client, workspace name for the agency).                                                                                                                                                                                                                           |
| `sign_contract(p_contract, p_name, p_consent, p_ip, p_user_agent) → signature id` | definer RPC | Client signs a `sent` contract → `signed`, `locked_at`; owner/admin countersign a signed one once (AAL2 when MFA is enrolled). Name 2–200 chars, consent must match exactly; time is the server's; email from `auth.users`; activity + audit row.                                                                                |
| `attach_contract_pdf(p_contract, p_file)`                                         | definer RPC | Links the rendered PDF: the signer within 15 minutes, or owner/admin; the file must be a client-visible PDF of the same client uploaded by the caller.                                                                                                                                                                           |
| `review_deliverable(p_deliverable, p_decision, p_notes)`                          | invoker RPC | QC by a team member who is not the author: pass → `qc_passed`, fail (notes required) → `draft`; writes `deliverable_reviews`. Sharing requires `qc_passed` (`deliverable_transition`).                                                                                                                                           |

## Import performance — `0020_import_clients_set_based.sql`

`app.import_clients` keeps the same rules and result, still in one transaction with the
caller's RLS, but reads existing websites and emails once, decides each row in memory in
file order, then writes clients, contacts and decision makers in three set-based
statements. 2,000 rows take about 2.6 s locally, well within the 8 s statement timeout
(the per-row version needed about 4 s for 444 rows).

## Portal and scope functions — `0021_phase5_portal_scope.sql`

- `change_requests.invoice_on_approval` (boolean, default true): add a positive fee delta to
  the client's draft invoice when approved.
- `public.decide_deliverable(deliverable, decision, comment, reason)` → `{revisions_used,
revision_limit, over_limit}`; `public.decide_change_request(change_request, decision,
comment, reason)` → draft invoice id or null; `public.withdraw_change_request(id)`.
- Helpers `app.decider_kind` (client vs owner/admin on behalf; NOT_FOUND otherwise) and
  `app.revision_limit_for` (accepted proposal behind the project).
- Triggers: `change_requests_guard_status` and `deliverables_guard_decision` refuse
  decisive status changes from API callers; `messages_freeze_visibility` keeps a message's
  visibility fixed and stamps `edited_at`.

## Invoicing, notifications and jobs — `0022_phase6_invoicing_notifications.sql`

- Columns: `contacts.is_billing`, `invoices.pdf_file_id`, `workspaces.invoice_reminder_days int[]`
  (default `{-3,0,7}`), `invoice_schedules.anchor_day`, `notifications.dedupe_key` (unique),
  `email_outbox.template` / `data` (html/text nullable when a template is set).
- Totals: `invoice_items_amount` (qty × unit), `app.recompute_invoice` via
  `invoice_items_totals` and `invoices_tax_totals`; `app.guard_invoice` (send needs lines and a
  positive total, content locked after draft, void rules); `app.validate_payment` (no manual
  overpayment). Status is derived from payments and due date.
- Side effects: `invoices_notify` (invoice email to recipients, portal and admin
  notifications), `invoices_audit` / `payments_audit` (`invoice.sent`, `invoice.voided`,
  `payment.recorded`), and `*_notify` triggers on tasks, deliverables, approvals, messages,
  change requests, proposals, signatures, form responses, file requests and invitations, all
  through `app.notify(ws, users, event, title, body, link, entity_type, entity, dedupe)` and
  `app.enqueue_email(...)` (idempotency key, `on conflict do nothing`).
- Jobs (service role only): `app.claim_emails`, `app.generate_due_invoices`,
  `app.mark_overdue_invoices`, `app.queue_reminders`, `app.purge_deleted`, exposed as
  `public.job_*` wrappers; `app.next_run_date(d, interval, anchor)`.
- Dashboard (security invoker, members get null money): `dashboard_tiles`,
  `dashboard_overdue_tasks(ws, mine)`, `dashboard_awaiting_client`, `dashboard_invoices_due`,
  `dashboard_renewals`. `notifications` is in the `supabase_realtime` publication.

## Billing and data rights — `0023_phase7_billing_data_rights.sql`

| Object                                                                                                                                             | Purpose                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `data_exports` (id, workspace_id, requested_by, status queued/running/ready/failed/expired, storage_path, size_bytes, expires_at, error, attempts) | Export requests and their archive. Select owner/admin; written only by the RPC and the job.                                           |
| `request_workspace_export(ws)`                                                                                                                     | Owner/admin, AAL2 if enrolled; reuses an open request; audits `workspace.export_requested`.                                           |
| `request_workspace_deletion(ws, confirm)` / `cancel_workspace_deletion(ws)`                                                                        | Owner only, AAL2, the typed name must match; set/clear `deletion_requested_at`; audited.                                              |
| `app.guard_workspace_update`                                                                                                                       | Now lets `deletion_requested_at` change only through those RPCs (`app.workspace_deletion` flag).                                      |
| `app.purge_deleted`                                                                                                                                | Also hard-deletes workspaces 7 days after the deletion request and expires export archives (returns their paths for storage removal). |
| `job_claim_exports(limit)`, `job_apply_subscription(ws, plan, status, period_end, customer, subscription)`                                         | Service-role wrappers for the exports job and the Stripe webhook / `plan:set` script.                                                 |
| `subscriptions_audit` trigger                                                                                                                      | Audits plan and status changes as `billing.plan_changed`.                                                                             |

## List indexes — `0024_phase7_list_indexes.sql`

From the Phase 7 review (`supabase/checks/explain_lists.sql`, 5k clients / 20k invoices / 20k
tasks / 20k notifications, run as the signed-in owner so RLS applies):

| Index                                                                          | List                          | Before → after               |
| ------------------------------------------------------------------------------ | ----------------------------- | ---------------------------- |
| `invoices_workspace_issue_idx (workspace_id, issue_date desc, number desc)`    | Invoices page 1 / keyset page | 350 ms → 7 ms / 87 ms → 6 ms |
| `clients_workspace_name_idx (workspace_id, name) where deleted_at is null`     | Clients list (2,000 rows)     | 91 ms → 32 ms                |
| `tasks_workspace_open_due_idx (workspace_id, due_date) where status <> 'done'` | Overdue tasks                 | 181 ms → 2 ms                |

Notifications already used `notifications_user_created_idx` (0.05 ms). Substring client search
stays a sequential scan at this size (~76 ms, dominated by the RLS check per row); the trigram
index takes over on larger workspaces.

## Time tracking — `0025_phase8_time_tracking.sql`

- `time_entries`: workspace, client, project, optional task, user, `entry_date`, `started_at`/`ended_at`, `minutes` (1–1440), note, billable. A running timer has `started_at` and no minutes; a partial unique index allows one per user. Trigger `time_entries_consistency` derives project and client from the task (and workspace from the project), keeps the author fixed and requires the author to be a member.
- `member_rates`: one internal hourly cost per member per workspace (`cost_rate_minor`, currency).
- `projects.hourly_rate_minor`: billable rate per hour in the project currency.
- `start_timer(task)`, `stop_timer()`: invoker rights, so RLS applies. `project_time_summary(project)`: per-task estimate, logged and billable minutes; `cost_minor` only for owner/admin.

## Time to invoice — `0026_phase9_time_to_invoice.sql`

- `time_entries.invoice_id` (`on delete set null`) with partial index `time_entries_unbilled_idx` for unbilled billable time.
- Trigger `time_entries_billing_lock`: billed entries cannot be edited, deleted or re-linked; linking happens only inside `bill_time`, unlinking inside `release_time`, on void (`invoices_release_time`) or when the invoice row is deleted.
- `bill_time(invoice, project, through, per_task)` and `release_time(invoice)`: owner/admin, draft invoices only, audited (`invoice.time_billed`, `invoice.time_released`).

## Warnings — `0027_phase10_warnings.sql`

- `warning_settings`: one row per workspace with thresholds (null = off; no row = defaults 7 / 5 / 2 / 3 / 90%). Members read, owners/admins write.
- `warning_dismissals`: one snoozed warning (`kind`, `subject_id`) until a time, shared by the team.
- `client_warnings(ws, client?)`: security invoker; returns kind, severity, client, subject, title, detail, link and since for the caller's visible rows. Team members only.

## Client reports — `0028_phase11_client_reports.sql`

- `client_reports`: one per client and period (`period_start`, `period_end`, at most 366 days); `title`, team `summary` (markdown), `data` (jsonb snapshot from `app.report_data`), status `draft | sent`, `sent_at`/`sent_by`, `created_by` (null when the monthly job drafted it), `generated_at`. Sent reports are frozen by a trigger; direct edits may change only the title and summary of a draft.
- `clients.monthly_reports`: draft last month's report automatically (owner/admin only can change it).
- `generate_report(client, start, end)` creates or refreshes a draft; `send_report(report)` freezes it and notifies the client's portal users; `job_draft_monthly_reports()` (service role) drafts last month for opted-in clients.

## Renewals, feedback and referrals — `0029_phase12_renewals_feedback_referrals.sql`

- `client_renewals`: append-only history of renewal decisions (`previous_date`, outcome `renewed | ended`, `new_date` and `monthly_value_minor` when renewed, `note`, `decided_by`). `record_renewal(client, outcome, new_date?, new_value?, note?)` moves `clients.renewal_date`/value forward or ends the client. `job_renewal_reminders()` (service role) notifies the client's team 30 and 7 days before.
- `feedback_requests`: one open request per client (partial unique index); `question`, answer `score` (0–10), `comment`, `responded_by`/`responded_at`. Answered with `answer_feedback(request, score, comment)`.
- `referrals`: business referred by a client's portal user (`referred_name`, optional `referred_email`/`referred_company`, `note`), status `new | contacted | won | lost`, `lead_client_id` set by `convert_referral(referral)`.

## Platform admin console — `0030_phase13_platform_admin.sql`

- `platform_admins` (`user_id`, `created_by`, `created_at`): who runs the SaaS. Added by SQL only; RLS on, no policies.
- `platform_audit_logs` (`actor_id`, `action`, `workspace_id`, `details`): append-only (`prevent_mutation`); plain ids without foreign keys so entries outlive deleted users and workspaces.
- `workspaces.suspended_at`, `suspended_reason`: set by `platform_suspend`, cleared by `platform_unsuspend`.
- Functions (security definer, all start with `app.platform_guard()`: platform admin and AAL2): `platform_access()`, `platform_overview()`, `platform_workspaces(search, limit, offset)`, `platform_workspace(id)`, `platform_users(search, limit, offset)`, `platform_audit(limit)`, `platform_set_plan(ws, plan, note)`, `platform_suspend(ws, reason)`, `platform_unsuspend(ws)`. `my_suspension(slug?)` tells a member or portal user why their workspace is closed.
