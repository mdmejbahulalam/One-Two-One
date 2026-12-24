# Architecture

One Two One is a single Next.js 16 application (App Router) backed by Supabase
(Postgres 17, Auth, Storage). Tenancy and authorisation are enforced **in the database
with Row Level Security**; application code checks roles as well, but it is never the
only line of defence.

## Request flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant P as src/proxy.ts (Next 16 "middleware")
  participant R as RSC page / Server Action
  participant S as Supabase (PostgREST + Auth)
  participant DB as Postgres + RLS
  B->>P: request + sb-* auth cookies
  P->>P: refresh session cookie, set CSP nonce + security headers
  P->>R: forward (redirect to /login if no session on /app or /portal)
  R->>R: Zod-parse input (.strict), resolve [ws] slug → workspace, requireRole, rate limit
  R->>S: query with the USER's JWT (lib/supabase/server.ts)
  S->>DB: set role authenticated, request.jwt.claims = user
  DB->>DB: RLS policies + triggers (scope, numbering, state machines, append-only)
  DB-->>S: only rows the user may see / write
  S-->>R: data or error code
  R->>R: map error → AppError (never SQL text), write audit entry, revalidate
  R-->>B: HTML stream / ActionResult { ok, data | error }
```

Rules that follow from this:

- **The user-scoped client is the default.** `lib/supabase/server.ts` creates a client from
  the request cookies, so every query runs as the signed-in user and RLS applies.
- **`workspace_id` is never taken from the client.** It comes from the `[ws]` route slug and
  is checked against memberships on the server; triggers also copy `workspace_id` and
  `client_id` from parent rows, so a forged id cannot move data between tenants.
- **Errors are mapped, never forwarded.** `lib/errors.ts#toActionError` turns Postgres
  and PostgREST codes into `FORBIDDEN`, `CONFLICT`, `VALIDATION`, `NOT_FOUND`,
  `PLAN_LIMIT` or `INTERNAL`; the raw message is logged server-side only.
- **Fail fast on config.** `src/instrumentation.ts` parses the environment with Zod
  (`lib/env.ts`) at boot; a missing secret stops the server and prints only key names.

## Layers

| Layer    | Where                                                                | Responsibility                                                                |
| -------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Routes   | `src/app/(marketing)`, `(auth)`, `app/[ws]`, `portal/[ws]`, `api/*`  | Pages, layouts, route handlers. No business logic.                            |
| Features | `actions.ts` next to the route; `src/features/<module>/` once shared | Server Actions, reads, Zod schemas (`src/lib/validation`), components, tests. |
| Lib      | `src/lib/`                                                           | Supabase clients, auth helpers, adapters, money/dates/errors/env/audit.       |
| Config   | `src/config/`                                                        | Plans, limits, file rules, navigation — data, not code.                       |
| Database | `supabase/migrations/`                                               | Tables, enums, triggers, RLS policies, storage policies.                      |

## Service role

`lib/supabase/admin.ts` creates a client with `SUPABASE_SERVICE_ROLE_KEY`, which **bypasses
RLS**. It is `server-only`, and ESLint (`no-restricted-imports`) blocks importing it
anywhere except:

| Place                                   | Why it needs the service role                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/api/cron/**`                   | Jobs act across workspaces (recurring invoices, overdue status, email outbox, 30-day purge).                                                  |
| `src/app/api/webhooks/**`               | Stripe calls without a user session; payments by Stripe are inserted only here.                                                               |
| `src/features/workspace/data-rights/**` | Workspace export and deletion must read or purge every row, including append-only tables.                                                     |
| `src/lib/audit.ts`                      | `audit_logs` has no INSERT grant for users (so entries cannot be forged); account events such as sign-in and failed sign-in are written here. |
| `src/lib/adapters/ratelimit/index.ts`   | `rate_limit_hits` is server-only: a user-writable counter would let anyone exhaust a victim's sign-in budget.                                 |
| `src/features/workspace/invitations/**` | Portal invitations: creating the contact's Auth account and a one-time sign-in token are Auth admin calls. No tenant table is touched there.  |

Team invitations do **not** use the service role. Preview and acceptance are `SECURITY DEFINER`
RPCs (`invitation_preview`, `accept_invitation`) that look the invitation up by the
SHA-256 of the token, check expiry, single use and the invitee's verified email, and read
the workspace id from that row, never from input. Portal invitations (send intake) read
the contact and form with the member's own RLS client first and write `portal_access` with
that client too; only the Auth account and the one-time token use the service role.

Every use carries a comment saying why, and re-checks tenancy in code (for example,
the invitation token hash must match and the workspace id is read from that row,
never from input). ESLint also forbids reading
`SUPABASE_SERVICE_ROLE_KEY` outside those files and `lib/env.ts`, and `server-only` keeps
it out of client bundles.

## Adapters

Swappable providers behind small interfaces in `src/lib/adapters/*`, chosen from env
(email and rate limit since Phase 2; payments in Phase 6):

| Adapter    | Interface                                        | Implementations                       | Env                                     |
| ---------- | ------------------------------------------------ | ------------------------------------- | --------------------------------------- |
| Email      | `EmailAdapter.send(msg)`                         | Resend, console                       | `EMAIL_PROVIDER=resend\|console`        |
| Payments   | `PaymentAdapter.createCheckout`, `verifyWebhook` | Stripe, manual                        | `PAYMENTS_PROVIDER=stripe\|manual`      |
| Rate limit | `RateLimiter.limit(key, rule)`                   | Upstash, Postgres (`rate_limit_hits`) | `RATE_LIMIT_PROVIDER=upstash\|postgres` |
| Storage    | signed upload/download URLs                      | Supabase Storage                      | —                                       |

Feature code depends only on the interface, so tests and local development run on
the console/manual/Postgres implementations without accounts.

## Jobs

Vercel Cron calls `GET /api/cron/[job]` with `Authorization: Bearer ${CRON_SECRET}`.
Each run writes a `jobs_runs` row (idempotency + monitoring) and processes in batches:

| Job                  | Schedule (UTC)  | Does                                                                                                                                                                            |
| -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invoices-overdue`   | hourly (:05)    | `app.mark_overdue_invoices()`: unpaid invoices past their due date (workspace time zone) become overdue; admins are notified once.                                              |
| `invoices-recurring` | hourly (:10)    | `app.generate_due_invoices(200)`: one invoice per schedule and issue date (unique index), sent automatically when `auto_send`; advances `next_run_date` by anchor day.          |
| `reminders`          | hourly (:15)    | `app.queue_reminders()`: invoice reminders on the workspace's reminder days, task-due-tomorrow notifications, daily digests after 08:00 local time.                             |
| `email-outbox`       | every 5 minutes | Claims up to 50 rows (`for update skip locked`), renders templates, sends with the row's idempotency key; failures retry after 2^attempts minutes, 5 attempts max.              |
| `purge`              | daily (03:30)   | `app.purge_deleted(100)`: clients trashed 30+ days, workspaces past the 7-day grace period, sent outbox rows after 30 days, `jobs_runs` after 90 days; storage objects removed. |

Database triggers never send email themselves: they queue `email_outbox` rows with a `template` and `data`, and the outbox worker (`src/app/api/cron/_lib/jobs.ts`, where the service role is allowed) renders them (`src/features/notifications/templates.ts`) and signs PDF links. The `app` functions are reached through service-role-only `public.job_*` wrappers. `vercel.json` holds the schedules.

### Notifications

`app.notify()` writes one `notifications` row per recipient (never the actor), honouring `notification_preferences` (in-app, email = in-app plus an outbox email, off; members default to in-app, portal users to email) with an optional dedupe key. The top-bar bell subscribes to Realtime changes on the user's own rows (CSP allows the Supabase websocket origin) and re-reads the unread count.

### Payments

Manual payments are recorded by owners/admins (AAL2 when MFA is enrolled). With `PAYMENTS_PROVIDER=stripe` the portal's Pay button creates a Stripe Checkout Session over `fetch` (no SDK) for what is still due; `POST /api/webhooks/stripe` verifies the `Stripe-Signature` HMAC (5-minute tolerance, constant-time), re-checks the invoice belongs to the workspace in the session metadata and inserts a `stripe` payment with `external_id` = event id (unique, so retries are no-ops). Payment rows are append-only; triggers derive the invoice status.

## File flow

1. The file is posted to a Server Action (`lib/files/upload.ts`), which checks the session,
   client access and size, detects the type from **magic bytes** (`lib/file-type.ts`;
   the name only separates zip/Office and csv/txt; SVG is refused), strips JPEG/PNG/WebP
   metadata (EXIF, GPS, XMP) and records a SHA-256. Uploads are rate limited (60/hour).
   Server Action and proxy body limits are 26 MB for the 25 MB file limit.
2. The file is uploaded straight to the **private** `files` bucket at
   `{workspace_id}/{client_id}/{file_id}`. The storage INSERT policy
   (`app.can_upload_object`) re-checks that the caller may write to that path.
3. A `public.files` row records metadata and visibility; the `files_zz_plan_limit` trigger
   enforces storage limits.
4. Downloads go through `GET /api/files/[id]`, which reads the `files` row **as the user**
   (RLS decides) and returns a **5-minute signed URL**. The storage SELECT policy also
   requires a visible `files` row, so guessing a path does not help.

## Proposals, contracts and signatures

- A proposal is edited as a draft (sections in Markdown, fee lines as quantity × unit price
  in minor units, currency from the workspace). Template variables `{{client.name}}`,
  `{{workspace.name}}`, `{{today}}` are replaced when the proposal is created
  (`lib/proposals/render.ts`, values HTML-escaped). Markdown is rendered by our own small
  parser (`lib/markdown.ts`) into React elements — never `dangerouslySetInnerHTML`.
- Sending emails the contact a one-time portal link (`features/portal/invite.ts`). The
  portal page records "viewed" with a POST action from an effect, never on GET.
- Accepting (`accept_proposal`) freezes a snapshot of the proposal into a contract and
  stores `sha256(body_snapshot::text)`; the hash is computed in SQL so the stored text and
  the hash cannot disagree. A trigger blocks changes to locked contracts.
- Signing (`sign_contract`) stores the typed name, the exact consent text, server time,
  the first `x-forwarded-for` hop and the user agent in append-only `signatures`.
- The signed PDF (`features/contracts/pdf.tsx`, `@react-pdf/renderer`) is rendered on the
  server right after signing, with a certificate page (signer, email, time in UTC and the
  workspace time zone, IP, hash), uploaded as a client-visible file and linked with
  `attach_contract_pdf`. Owners and admins can re-create it.

## Client portal, change requests and approvals

- The portal (`/portal/[ws]`) resolves the client from the slug plus the user's own
  `portal_access` row; every page then reads with the user's RLS client, and any id that
  is not this client's returns 404 (never 403), so other clients' ids cannot be probed.
- Decisions are made only through definer RPCs: `decide_deliverable`,
  `decide_change_request` and `withdraw_change_request`. Each checks who is deciding
  (that client's portal user, or an owner/admin on their behalf with a reason and AAL2),
  then writes the append-only approval, the status change, a client-visible activity and
  an audit entry (`deliverable.approved`, `deliverable.changes_requested`,
  `change_request.approved`, `change_request.rejected`) in one transaction. Triggers
  refuse decisive status changes made any other way.
- An approved change request moves the project end date by its date delta (with an
  activity) and, when asked, adds its positive fee to the client's draft invoice.
- "Request changes" uses a revision; the Approvals page lists deliverables past the
  accepted proposal's revision limit so the team raises a change request.
- Messages: one thread per client. Internal messages have no portal policy, and their
  visibility is frozen once posted.

## Security headers

Static headers (HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`,
`Permissions-Policy`) are set in `next.config.ts`. `src/proxy.ts` adds a per-request
Content-Security-Policy (`src/lib/csp.ts`):

| Directive         | Value                                                               | Why                                                                                         |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `script-src`      | `'self' 'nonce-…' 'strict-dynamic'` (+ `'unsafe-eval'` in dev only) | Only scripts carrying this response's nonce run; Next applies it to its own scripts.        |
| `style-src`       | `'self' 'unsafe-inline'`                                            | Radix and React set inline `style` attributes (popover position), which nonces can't cover. |
| `img-src`         | `'self' blob: data: <supabase>`                                     | Logos via signed URLs; QR codes for MFA are data: SVGs.                                     |
| `connect-src`     | `'self' <supabase>`                                                 | Browser talks only to the app and Supabase.                                                 |
| `frame-ancestors` | `'none'`                                                            | Nobody may frame the app (clickjacking).                                                    |
| `frame-src`       | Supabase origin                                                     | Only the 5-minute signed URL of a PDF deliverable preview (Phase 5).                        |
| `object-src`      | `'none'`; `base-uri`/`form-action` `'self'`                         | Close legacy injection paths.                                                               |

Every page is rendered per request (the root layout reads headers), which nonces require.

## Auth

- Email + password with email confirmation. `signUp` sends a PKCE link back to
  `/auth/callback`, which exchanges the one-time code for the session cookie.
- `src/proxy.ts` refreshes the session (`getClaims`) on every request and redirects
  signed-out users from `/app`, `/onboarding`, `/mfa`, `/portal` to `/login?next=…` (validated by
  `lib/redirect.ts#safeNextPath`, so no open redirects). Pages check again on the server.
- `lib/auth/session.ts#requireWorkspace(slug)` resolves the slug to a membership (404 for
  non-members), enforces the workspace's _Require 2FA_ setting, and exposes the session's
  assurance level. Sensitive actions call `requireRecentMfa` (AAL2 when MFA is enrolled);
  the database checks the same thing with `app.aal_ok()`.
- TOTP MFA via Supabase Auth: enrol, challenge, remove at `/mfa`.
- Client contacts sign in to the portal with a one-time link (send intake). The email
  points to `/auth/confirm`, a page whose button POSTs a Server Action that calls
  `verifyOtp`, so mail scanners that prefetch links cannot use up the token and no GET
  changes state. `/portal/[ws]` resolves the client only from the user's own active
  `portal_access` row (`features/portal/session.ts`).
- Rate limits (`src/config/limits.ts`) apply per IP and per account to sign-in, sign-up,
  password reset, invitations and uploads; failed sign-ins are audited.

## Testing layers

| Layer         | Tool                                     | Runs                                                                           |
| ------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| Unit          | Vitest (`src/**/*.test.ts`)              | everywhere                                                                     |
| RLS           | pgTAP (`supabase/tests/rls`)             | CI on `supabase test db`; locally on embedded Postgres (`pnpm test:rls:local`) |
| RLS coverage  | `supabase/checks/rls_coverage.sql`       | CI + `pnpm db:check-rls`                                                       |
| API isolation | Vitest integration (`tests/integration`) | CI against the local Supabase stack                                            |
| E2E + a11y    | Playwright + axe (`tests/e2e`)           | CI (auth flows need the Supabase stack + Mailpit); auth pages also locally     |
| Lighthouse    | `scripts/lighthouse-shell.mts`           | CI: accessibility ≥ 95 on the agency shell                                     |

## Billing and data rights (Phase 7)

- **Plans**: `src/config/plans.ts` and the `plans` table define limits; triggers raise `PLAN_LIMIT` on new creates only, so a downgrade never deletes data. `PlanLimitDialog` (mounted in the workspace shell) opens for that error from any form (`FormMessage`) or toast.
- **Billing page** (owner): usage from `usage_counters`; with `PAYMENTS_PROVIDER=stripe` and a Price id, "Switch to" opens Stripe Checkout (`mode=subscription`) or, once subscribed, the Customer Portal. The webhook applies `customer.subscription.*` and subscription checkouts through `public.job_apply_subscription` (service role), which audits `billing.plan_changed`. Manual mode: `pnpm plan:set`.
- **Export**: `request_workspace_export` (owner/admin, AAL2 if enrolled, audited) queues a `data_exports` row; the `exports` cron job (`src/features/workspace/data-rights/export.ts`, service role, every query filtered by the row's workspace) builds a stored ZIP with `src/lib/zip.ts`, uploads it to `{ws}/exports/`, and emails a link to `/app/[ws]/settings/data/exports/[id]`, which re-checks the role and redirects to a 60-second signed URL.
- **Deletion**: `request_workspace_deletion` / `cancel_workspace_deletion` (owner, typed name, AAL2) set `deletion_requested_at` through a guarded flag; the purge job hard-deletes after 7 days and removes the storage objects.
- **Observability**: `src/lib/log.ts` writes one JSON line per event with personal fields redacted; `src/lib/adapters/errors` is the error-tracking adapter (log line, plus Sentry by envelope POST when `SENTRY_DSN` is set), wired into `instrumentation.ts` `onRequestError`, `runAction` and the cron route. Error boundaries (`error.tsx`, `global-error.tsx`) show only the error digest.
- **Pagination**: `src/lib/pagination.ts` (opaque base64url keyset cursors, validated on read) and `CursorPager`.

## Dependencies (one line each)

Runtime:

| Package                                                          | Why                                                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `next`, `react`, `react-dom`                                     | The framework and UI runtime (§3).                                                     |
| `@supabase/supabase-js`, `@supabase/ssr`                         | Database/Auth/Storage client; `ssr` handles cookie sessions in RSC, actions and proxy. |
| `zod`                                                            | Input validation for every action and the env parser.                                  |
| `react-hook-form`, `@hookform/resolvers`                         | Accessible forms that share the actions' Zod schemas.                                  |
| `@tanstack/react-table`, `@tanstack/react-virtual`               | Headless DataTable with sorting/filtering and virtualised long lists.                  |
| `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge` | shadcn primitives (accessible behaviour) and variant/class composition.                |
| `cmdk`                                                           | ⌘K command palette with the ARIA combobox pattern.                                     |
| `@dnd-kit/*`                                                     | Kanban drag and drop with a keyboard sensor.                                           |
| `recharts`                                                       | Dashboard charts and sparklines.                                                       |
| `date-fns`, `date-fns-tz`                                        | Date math and workspace-timezone display.                                              |
| `sonner`                                                         | Toasts after mutations.                                                                |
| `@react-pdf/renderer`                                            | Server-side PDFs for invoices, proposals and contracts.                                |
| `papaparse`                                                      | CSV import/export for clients and data export.                                         |
| `lucide-react`                                                   | Icon set required by §8.4.                                                             |
| `server-only`                                                    | Build fails if server modules (admin client, env) leak into client bundles.            |

Phase 7 adds no dependency: the export ZIP writer (`src/lib/zip.ts`), Stripe subscription calls and the Sentry envelope are small `fetch`/byte-level code.

Development:

| Package                                                | Why                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------- |
| `typescript`, `@types/*`                               | Strict typing.                                                              |
| `eslint`, `eslint-config-next`, `typescript-eslint`    | Lint, including the service-role import guard.                              |
| `prettier`, `prettier-plugin-tailwindcss`              | Formatting and class ordering.                                              |
| `tailwindcss`, `@tailwindcss/turbopack`                | Styling through design tokens.                                              |
| `vitest`, `@vitest/coverage-v8`, `vite-tsconfig-paths` | Unit and integration tests with the `@/` alias.                             |
| `@playwright/test`, `@axe-core/playwright`             | E2E tests and automated accessibility checks.                               |
| `lighthouse`                                           | Phase 2 exit gate: Lighthouse accessibility score on the shell in CI.       |
| `supabase`                                             | CLI for the local stack, migrations, pgTAP and type generation.             |
| `embedded-postgres`                                    | Runs the migrations and pgTAP suite without Docker (`scripts/db-local.ts`). |
| `pg`, `@types/pg`                                      | Postgres driver for the embedded-Postgres harness.                          |
| `tsx`                                                  | Runs the TypeScript harness script without a build step.                    |
| `@types/papaparse`                                     | Types for papaparse.                                                        |

## Time tracking (Phase 8)

- Data: `time_entries`, `member_rates`, `projects.hourly_rate_minor` (see SCHEMA). Timers are rows with `started_at` and no minutes; the database guarantees one per person and derives client/project from the task.
- Server: `src/features/time/queries.ts` (reads, RLS), `src/app/app/[ws]/time/actions.ts` (Server Actions: timer, log/edit/delete, rates). The project summary is one RPC so cost rates are applied in the database and only returned to owners/admins.
- UI: task Time section, top-bar running timer (rendered by the workspace layout; the clock ticks with `useSyncExternalStore`), Timesheet with CSV (`/time/export`, reusing `toCsv`), project Time view, Settings → Rates. Duration parsing and week maths live in `src/lib/time/duration.ts` with unit tests.
- No new dependencies.
