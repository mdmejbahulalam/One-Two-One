# Sitemap

`[ws]` is the workspace slug. The server resolves it to a workspace and checks
membership (agency) or portal access (portal) on every request; it is never trusted on
its own. "Phase" says when the route is built. A route is not linked anywhere until it
exists, so there are no dead links.

## Public (no session)

| Route            | Purpose                          | Phase              |
| ---------------- | -------------------------------- | ------------------ |
| `/`              | Marketing home                   | 0 (placeholder), 7 |
| `/pricing`       | Plans from `src/config/plans.ts` | 7                  |
| `/legal/terms`   | Terms of service                 | 7                  |
| `/legal/privacy` | Privacy policy                   | 7                  |

## Auth

| Route                    | Purpose                                                         | Phase |
| ------------------------ | --------------------------------------------------------------- | ----- |
| `/login`                 | Email + password sign-in, rate limited                          | 2     |
| `/signup`                | Create an account, then create or join a workspace              | 2     |
| `/verify`                | "Check your email" after sign-up                                | 2     |
| `/auth/callback`         | PKCE return URL for email links (confirmation, password reset)  | 2     |
| `/reset-password`        | Request a reset link                                            | 2     |
| `/reset-password/update` | Choose a new password after the emailed link                    | 2     |
| `/mfa`                   | TOTP enrol / challenge (required when `workspaces.require_mfa`) | 2     |
| `/invite/[token]`        | Accept an invitation (token hash checked server-side)           | 2     |
| `/onboarding/workspace`  | Create a workspace (name, address, time zone, currency)         | 2     |
| `/app`                   | Sends a signed-in user to their first workspace or onboarding   | 2     |

## Agency app — `/app/[ws]` (owner, admin, member)

| Route                                               | Purpose                                                                                                                                                    | Roles                                    | Phase |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----- |
| `/app/[ws]/dashboard`                               | Home: getting-started links (2); KPIs, overdue work, approvals, MRR (6)                                                                                    | all                                      | 2, 6  |
| `/app/[ws]/clients`                                 | Client list (members: assigned only)                                                                                                                       | all                                      | 3     |
| `/app/[ws]/clients/new`                             | Create client                                                                                                                                              | owner, admin                             | 3     |
| `/app/[ws]/clients/import`                          | CSV import: upload, mapping, preview, summary                                                                                                              | owner, admin                             | 3     |
| `GET /app/[ws]/clients/export`                      | CSV of the list with the same filters (RLS)                                                                                                                | all (assigned)                           | 3     |
| `/app/[ws]/clients/[id]`                            | Client hub; tabs below                                                                                                                                     | all (assigned)                           | 3–6   |
| ↳ `/overview` (index)                               | Status, MRR, decision maker, health                                                                                                                        |                                          | 3     |
| ↳ `/contacts`                                       | Contacts and portal access                                                                                                                                 |                                          | 3     |
| ↳ `/onboarding`                                     | Forms, checklists, file requests                                                                                                                           |                                          | 3     |
| ↳ `/proposals`                                      | Proposals and contracts                                                                                                                                    |                                          | 4     |
| ↳ `/projects`                                       | Projects                                                                                                                                                   |                                          | 4     |
| ↳ `/files`                                          | Files (internal + client-visible)                                                                                                                          |                                          | 3     |
| ↳ `/messages`                                       | Client thread + internal notes                                                                                                                             |                                          | 3     |
| ↳ `/changes`                                        | Change requests                                                                                                                                            |                                          | 5     |
| ↳ `/invoices`                                       | Invoices (owner/admin only)                                                                                                                                | owner, admin                             | 6     |
| ↳ `/activity`                                       | Timeline                                                                                                                                                   |                                          | 3     |
| `/app/[ws]/onboarding/forms`                        | Intake forms                                                                                                                                               | owner, admin                             | 3     |
| `/app/[ws]/onboarding/forms/[id]/builder`           | Form builder (versioned)                                                                                                                                   | owner, admin                             | 3     |
| `/app/[ws]/onboarding/checklists`                   | Checklist templates                                                                                                                                        | owner, admin                             | 3     |
| `/app/[ws]/proposals`                               | Proposal list                                                                                                                                              | all (assigned)                           | 4     |
| `/app/[ws]/proposals/[id]`                          | Proposal editor (members: drafts only)                                                                                                                     | all (assigned)                           | 4     |
| `/app/[ws]/proposals/templates`                     | Proposal templates                                                                                                                                         | owner, admin                             | 4     |
| `/app/[ws]/contracts/[id]`                          | Contract, signatures and evidence, signed PDF, countersign                                                                                                 | all (assigned); owner, admin countersign | 4     |
| `/app/[ws]/projects`                                | Project list                                                                                                                                               | all (assigned)                           | 4     |
| `/app/[ws]/projects/[id]`                           | Project, `?view=list\|board\|deliverables`                                                                                                                 | all (assigned)                           | 4     |
| `/app/[ws]/approvals`                               | Waiting for clients (deliverables, change requests), requests to price, over-revision-limit prompts; owners/admins record decisions on the client's behalf | all (assigned); owner, admin decide      | 5     |
| `/app/[ws]/projects/[id]/tasks/[taskId]`            | Task: fields, checklist, comments, attachments                                                                                                             | all (assigned)                           | 4     |
| `/app/[ws]/projects/templates`                      | Project templates                                                                                                                                          | owner, admin                             | 4     |
| `/app/[ws]/tasks`                                   | My tasks                                                                                                                                                   | all                                      | 4     |
| `/app/[ws]/time`                                    | Timesheet: week by day, running timer, member picker (owner/admin)                                                                                         | all                                      | 8     |
| `/app/[ws]/time/export`                             | Timesheet week as CSV                                                                                                                                      | all (own); owner, admin (any member)     | 8     |
| `/app/[ws]/settings/rates`                          | Member cost rates                                                                                                                                          | owner, admin                             | 8     |
| `/app/[ws]/settings/warnings`                       | Warning thresholds                                                                                                                                         | owner, admin                             | 10    |
| `/app/[ws]/warnings`                                | Open warnings across clients, snooze                                                                                                                       | all members                              | 10    |
| `/app/[ws]/renewals`                                | Renewals in the next 90 days and overdue, record renewed / did not renew, recent decisions                                                                 | all (record: owner, admin)               | 12    |
| `/app/[ws]/feedback`                                | NPS for the last 12 months, ask a client, open requests, answers                                                                                           | all (withdraw: owner, admin)             | 12    |
| `/app/[ws]/referrals`                               | Referrals from clients, status, convert to lead                                                                                                            | all (assigned; edit: owner, admin)       | 12    |
| `/app/[ws]/clients/[id]/reports`                    | Client reports: list, create (month or dates), monthly drafts switch                                                                                       | all (create: owner, admin)               | 11    |
| `/app/[ws]/clients/[id]/reports/[reportId]`         | Report: edit summary, refresh, send, delete draft                                                                                                          | all (edit: owner, admin)                 | 11    |
| `GET /app/[ws]/clients/[id]/reports/[reportId]/pdf` | Report PDF (read-only)                                                                                                                                     | all (assigned)                           | 11    |
| `/app/[ws]/projects/[id]?view=time`                 | Project time: estimate vs logged, budget, value; cost and margin for owner/admin                                                                           | all (assigned)                           | 8     |
| `/app/[ws]/changes`                                 | Change requests across clients                                                                                                                             | all (assigned)                           | 5     |
| `/app/[ws]/invoices`                                | Invoice list                                                                                                                                               | owner, admin                             | 6     |
| `/app/[ws]/invoices/[id]/pdf`                       | Live invoice PDF (GET, read-only)                                                                                                                          | owner, admin                             | 6     |
| `/app/[ws]/invoices/recurring`                      | Recurring schedules: create, pause, delete, next dates                                                                                                     | owner, admin                             | 6     |
| `/app/[ws]/invoices/reminders`                      | Workspace payment-reminder days                                                                                                                            | owner, admin                             | 6     |
| `/app/[ws]/clients/[id]/invoices`                   | Client hub Invoices tab; new invoice for the client                                                                                                        | owner, admin                             | 6     |
| `/app/[ws]/invoices/[id]`                           | Invoice, payments, PDF                                                                                                                                     | owner, admin                             | 6     |
| `/app/[ws]/notifications`                           | Notification centre                                                                                                                                        | all                                      | 6     |
| `/app/[ws]/settings/general`                        | Name, slug, timezone, currency                                                                                                                             | owner, admin                             | 2     |
| `/app/[ws]/settings/branding`                       | Logo, brand colour                                                                                                                                         | owner, admin                             | 2     |
| `/app/[ws]/settings/team`                           | Members, invitations, roles                                                                                                                                | owner, admin                             | 2     |
| `/app/[ws]/settings/notifications`                  | Own notification preferences                                                                                                                               | all                                      | 6     |
| `/app/[ws]/settings/security`                       | Own MFA status; Require 2FA (owner)                                                                                                                        | owner, admin                             | 2     |
| `/app/[ws]/_dev/ui`                                 | Component gallery (development only, 404 in production)                                                                                                    | all                                      | 2     |
| `/app/[ws]/settings/billing`                        | SaaS plan and usage                                                                                                                                        | owner                                    | 7     |
| `/app/[ws]/settings/data`                           | Export, workspace deletion                                                                                                                                 | owner (delete), admin (export)           | 7     |
| `/app/[ws]/settings/data/exports/[id]`              | Export download (redirects to a 60-second signed URL)                                                                                                      | owner, admin                             | 7     |
| `/app/[ws]/settings/audit-log`                      | Audit log                                                                                                                                                  | owner, admin                             | 6     |
| `/app/[ws]/settings/trash`                          | Restore soft-deleted items                                                                                                                                 | owner, admin                             | 3     |

## Client portal — `/portal/[ws]` (client role)

| Route                             | Purpose                                                                                                                                                                     | Phase |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `/portal/[ws]`                    | Home: onboarding and project progress, "Needs your attention" (deliverables, change requests, proposals, contracts, unpaid invoices, file requests, forms), recent activity | 3–5   |
| `/portal/[ws]/forms/[responseId]` | Fill in an intake form (autosave, submit)                                                                                                                                   | 3     |
| `/portal/[ws]/deliverables`       | Shared deliverables                                                                                                                                                         | 5     |
| `/portal/[ws]/deliverables/[id]`  | View, approve, request changes, comment                                                                                                                                     | 5     |
| `/portal/[ws]/files`              | Client-visible files, uploads, file requests                                                                                                                                | 5     |
| `/portal/[ws]/messages`           | Thread with the agency (client-visible only)                                                                                                                                | 5     |
| `/portal/[ws]/changes`            | Decide, raise and withdraw change requests                                                                                                                                  | 5     |
| `/portal/[ws]/proposals/[id]`     | Review and accept a proposal (Phase 4 slice)                                                                                                                                | 4     |
| `/portal/[ws]/contracts/[id]`     | Sign a contract, download the signed PDF (Phase 4 slice)                                                                                                                    | 4     |
| `/portal/[ws]/invoices`           | Invoices                                                                                                                                                                    | 6     |
| `/portal/[ws]/invoices/[id]`      | Invoice and pay                                                                                                                                                             | 6     |
| `/portal/[ws]/invoices/[id]/pdf`  | Live invoice PDF (GET, read-only)                                                                                                                                           | 6     |
| `/portal/[ws]/reports`            | Sent reports                                                                                                                                                                | 11    |
| `/portal/[ws]/reports/[id]`       | Report                                                                                                                                                                      | 11    |
| `/portal/[ws]/reports/[id]/pdf`   | Report PDF (GET, read-only)                                                                                                                                                 | 11    |
| `/portal/[ws]/feedback`           | Answer a feedback request, past answers                                                                                                                                     | 12    |
| `/portal/[ws]/refer`              | Refer a business, your referrals and their status                                                                                                                           | 12    |
| `/portal/[ws]/settings`           | Profile and notification preferences                                                                                                                                        | 5     |

## API routes

## Platform admin (`/admin`) and suspension

Platform admins only (404 for everyone else), always with two-factor.

| Route                    | Purpose                                                          | Phase |
| ------------------------ | ---------------------------------------------------------------- | ----- |
| `/admin`                 | Totals, plans, last run of each job, email queue                 | 13    |
| `/admin/workspaces`      | Search workspaces: owner, plan, members, clients, storage        | 13    |
| `/admin/workspaces/[id]` | Plan, usage, team, recent actions; change plan, suspend, lift    | 13    |
| `/admin/users`           | Search users: sign-in, two-factor, workspaces, portals           | 13    |
| `/admin/log`             | What platform admins did                                         | 13    |
| `/suspended/[ws]`        | Shown to a suspended workspace's team and clients, with a reason | 13    |

| Route                       | Purpose                                                | Auth                 | Phase |
| --------------------------- | ------------------------------------------------------ | -------------------- | ----- |
| `GET /api/files/[id]`       | Return a 5-minute signed URL after an RLS-checked read | user session         | 3     |
| `GET /api/cron/[job]`       | Vercel Cron targets (see ARCHITECTURE "Jobs")          | `CRON_SECRET` bearer | 6     |
| `POST /api/webhooks/stripe` | Stripe events (signature verified)                     | Stripe signature     | 6–7   |
