# Phase reports

## Phase 0 — Project bootstrap — 2026-12-22

Commands run: typecheck ✅ / lint ✅ (0 warnings) / format:check ✅ / unit ✅ 26/26 (6 files) / build ✅ / e2e ✅ 2/2 (home page + axe, security headers; run against a production build with placeholder env)

What works (user-visible):

- Next.js 16.5.3 app (App Router, Turbopack, React 19.3, TypeScript strict + `noUncheckedIndexedAccess`) with a token-styled placeholder home page and a skip link.
- Design tokens (§8.2) as CSS variables mapped into Tailwind 4, `.glass` with reduced-transparency / no-blur fallbacks, a focus ring, `.num`, and reduced-motion rules.
- Self-hosted Geist and Geist Mono (variable WOFF2, OFL licence alongside).
- `lib/` foundations with unit tests: `env` (Zod, fails fast at boot via `instrumentation.ts`, prints key names only), `errors` (AppError + PG-code mapping that never leaks SQL), `money` (minor units, string arithmetic), `dates` (workspace timezone, date-only due dates), `utils`; `config/` for plans, limits and files.
- Tooling: ESLint (strictTypeChecked + service-role import guard), Prettier with the Tailwind plugin, Vitest, Playwright + axe, and a GitHub Actions CI pipeline covering the full chain.
- `.env.example` with every §15 key.

What is missing / deferred (and why):

- Nonce CSP: it needs a per-request nonce in `src/proxy.ts`, so it comes in Phase 2 with auth; static headers are already set.
- Satoshi display font: there are no marketing pages yet and its licence still needs review (see ASSUMPTIONS).

Assumptions made this phase:

- See `docs/ASSUMPTIONS.md` [P0]: `cacheComponents` off, `proxy.ts` naming, Node 24 in CI, variable WOFF2, `config.jsonc`, Docker-free local DB, react-table v9.

Security notes (new policies, service-role uses, new audit events):

- `lib/supabase/admin.ts` may be imported only from cron, webhooks, invitations and data-rights paths (ESLint). Reading the service-role key is restricted by lint, and `server-only` keeps it out of client bundles.
- Static security headers: HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`; `poweredByHeader` off.

Known issues / risks:

- This machine has no Docker, so Supabase CLI commands that need the local stack run only in CI.

Next phase starts with:

- Phase 1: migrations, RLS, seed, pgTAP.

## Phase 1 — Architecture, sitemap, database schema, RLS — 2026-12-22

Commands run:

- typecheck ✅ / lint ✅ (0 warnings) / format:check ✅ / unit ✅ 26/26
- pgTAP ✅ **1,105/1,105** assertions in 7 files, run locally on embedded Postgres 17 with the pgTAP shim:
  - schema: 11
  - tenant isolation: 839
  - member scope: 64
  - portal scope: 111
  - append-only: 33
  - business rules: 35
  - storage: 12
- RLS coverage check ✅
- type generation ✅ (regenerated from a clean database, byte-identical to the committed file)
- build ✅ / e2e ✅ 2/2 (re-run after the token changes)
- API integration test: written; **skipped locally** (11 tests) because no Supabase API is running here.
- CI-only and **not yet run**:
  - `supabase start` / `supabase db reset` / `supabase test db` with real pgTAP
  - the integration test against the stack
  - the `git diff` check on the generated types

What works (user-visible):

- No new screens; this phase is data and security only, as specified.
- Migrations:
  - 16 migrations create 50 tables, all enums, triggers and storage policies.
  - All 50 tables have RLS **enabled and forced**.
  - There are 133 policies, every one listed with its reason in `docs/RLS.md`.
- Database-enforced rules:
  - scope inheritance from parent rows
  - per-workspace numbering (PRO/CON/CR/INV)
  - the deliverable QC state machine (reviewer ≠ author)
  - invoice status derived from payments
  - locked signed contracts
  - append-only history tables
  - plan limits (`PLAN_LIMIT:`)
  - a private `files` bucket whose objects are readable only through a visible `files` row
- Seed (fictional):
  - Northwind has owner, admin and 2 members, 8 clients across every status, 3 portal users, and projects, tasks, deliverables, change requests and invoices in every status.
  - Bluepeak has owner, 1 member, 3 clients and 1 portal user.
- Typed Supabase clients: `server.ts` (user JWT, cookies), `client.ts` (browser) and `admin.ts` (service role, restricted). Types are generated in `types.ts`.
- `pnpm test:rls:local`, `db:check-rls` and `db:types:local` run the whole database suite without Docker.
- Docs: ARCHITECTURE, SITEMAP, SCHEMA (Mermaid ER), RLS, DESIGN-SYSTEM (with computed contrast), ASSUMPTIONS, plus seed logins in the README.

What is missing / deferred (and why):

- Real `supabase test db` and the API integration test have not run yet. They need Docker, which this machine lacks, and are wired into CI. The same SQL test files run locally through a pgTAP shim, so CI is the first run under real pgTAP and real PostgREST/Auth.
- RPCs for workflows (accept an invitation, decide a change request, transfer ownership) are built in the phases that use them.

Assumptions made this phase:

- See `docs/ASSUMPTIONS.md` [P1], which covers:
  - migration grouping and the extra `0016_hardening`
  - `client_assignments` placed in 0005
  - helpers in the unexposed `app` schema
  - the `*_zz_*` trigger naming
  - the generic 42501 error for cross-tenant writes
  - members can see MRR and budget
  - seed plans set to `pro`
  - the local pgTAP shim
  - token fixes from the contrast gate
  - exact version pins

Security notes (new policies, service-role uses, new audit events):

- 133 RLS policies, all for `authenticated`. `anon` has no table privileges.
- Financial tables have no member policy.
- Portal policies never match `visibility = 'internal'`, and `internal_notes` has no portal policy at all.
- Members see only assigned clients, enforced through `app.can_access_client`.
- Server-only tables have no policies, and `authenticated` writes on them are revoked: `email_outbox`, `jobs_runs`, `rate_limit_hits`, `workspace_counters`, `audit_logs`, `usage_counters`, `subscriptions`, `plans`.
- Append-only tables reject UPDATE/DELETE/TRUNCATE even for owners. Purging is possible only with the service role plus the `app.allow_purge` flag.
- Bugs found and fixed by the new tests:
  1. A cross-tenant insert into `client_assignments` returned a validation error that revealed the row existed. It now returns a generic `FORBIDDEN`.
  2. Members could list assignments for clients not assigned to them, which leaked client ids. Assignments are now visible only for accessible clients.
  3. A workspace purge failed in `usage_counters`. The refresh is now a no-op once the workspace is gone.
- No service-role code paths yet; `admin.ts` exists, but nothing imports it.
- No audit events yet; `audit_logs` is ready for Phase 2.

Known issues / risks:

- CI is the first true run of real pgTAP, PostgREST and the types diff. The shim implements only the pgTAP functions the suite uses. The CLI's generated types could differ slightly from the local `--db-url` output, and if they do, the CI types step will fail until the file is regenerated there.
- Portal UPDATE policies on `file_requests` and `form_responses` allow changes to other columns while the row is open/draft. Phase 3 narrows this with RPCs.
- Members can read `monthly_value_minor` and `budget_minor` for assigned clients, and portal users can read their own client's `monthly_value_minor`. This is recorded in ASSUMPTIONS for a product decision.
- Contrast gate changes:
  - the spec's `--accent-hover` was replaced (white text was 4.40:1)
  - white text on `--danger-solid` is not allowed
  - a new `--border-control` token was added

Next phase starts with:

- Phase 2:
  - auth pages (login, signup, verify, reset, MFA, invite)
  - `src/proxy.ts` with session refresh and the nonce CSP
  - `lib/auth` (`getSession`, `requireWorkspace`, `requireRole`)
  - workspace creation and settings (general, branding, team, security)
  - adapters (email, rate limit)
  - the core component library and agency shell

### Phase 1 exit gate — CI confirmation — 2026-12-22

GitHub Actions run #3 (`a3b28b1`) is green on `main`. It runs every step of the pipeline against the real Supabase CLI stack:

- install, typecheck, lint, format, unit tests
- `supabase start` and `supabase db reset` (all migrations and the seed on a clean database)
- the RLS coverage check
- the generated-types diff (no changes)
- `supabase test db` with real pgTAP
- the API cross-tenant integration test, which now fails in CI instead of skipping
- build, then the Playwright and axe tests

Run #1 failed because the Next route types (`LayoutProps`) are generated into the ignored `.next/` folder. `typecheck` now runs `next typegen` first. **Phase 1 exit gate: passed.**

## Phase 2 — Auth, workspaces, team, design system, shell — 2026-12-23

Commands run: typecheck ✅ / lint ✅ / format:check ✅ / unit ✅ 87/87 / pgTAP ✅ 1,159 assertions (local shim + real `supabase test db` in CI) / RLS coverage ✅ / integration ✅ 10 (+1 skipped) / build ✅ / e2e ✅ 11/11 in CI / Lighthouse accessibility ✅ 100 on `/app/northwind/dashboard` and `/app/northwind/settings/team`. CI run #9 green.

What works (user-visible):

- Sign up with email + password → confirm via email (PKCE `/auth/callback`) → create a workspace (name, address, time zone, currency) → dashboard. Sign in/out, password reset, TOTP two-factor (enrol, challenge, remove).
- Invitations: hashed 32-byte token, 7-day expiry, single use, works for new and existing accounts, seat limit enforced, resend replaces the previous invite, withdraw.
- Team: role change, member removal with reassignment, ownership transfer (owner only, type-to-confirm, AAL2 when MFA is enrolled). Workspace setting "Require 2FA".
- Settings → General, Branding (logo png/svg/webp ≤ 1 MB, SVG checked, metadata stripped; brand colour with contrast ratios), Team, Security. Members get 404.
- Agency shell: sidebar 240/56 px (remembered), mobile sheet, workspace switcher, ⌘K palette, account menu; no bell. Every sidebar link returns 200 (E2E-checked).
- All §8.5 components plus a dev-only gallery at `/app/[ws]/_dev/ui` (404 in production).
- Per-request nonce CSP, rate limits on sign-in/sign-up/reset/invite/upload, audit of sign-in, failed sign-in, sign-out, MFA changes, workspace settings, ownership transfer, and (DB triggers) member/invitation changes.

What is missing / deferred (and why):

- Portal magic-link sign-in → Phase 5 with the portal.
- Security page session list: Supabase Auth has no per-user session listing.
- Billing (plan upgrade UI) → Phase 7; a new workspace is on Free (1 seat), so inviting needs a plan change.

Assumptions made this phase:

- See `docs/ASSUMPTIONS.md` [P2] (21 entries): RPC-based invitations, the two extra service-role uses, trigger-based team audit, `style-src 'unsafe-inline'`, the `/auth/callback` GET exception, 404 for members on Settings, Free = 1 seat in E2E, native DatePicker, gallery placement and others.

Security notes (new policies, service-role uses, new audit events):

- Migration `0017_phase2_team.sql`: `create_workspace`, `invitation_preview` (only function granted to `anon`), `accept_invitation`, `remove_member`, `transfer_ownership`; guard triggers on workspaces and invitations; `app.aal_ok()` on role changes; memberships lose their DELETE policy (RPC only); private `branding` bucket with 3 policies (135 policies total).
- Service role additionally in `src/lib/audit.ts` and the Postgres rate limiter (server-only tables); ESLint allow-list updated, invitations removed from it.
- `<Button asChild>` crash on the invite page was found by CI E2E and fixed, with a regression test.

Known issues / risks:

- auth-js logs a "getSession user object could be insecure" warning from MFA assurance checks; identity is always validated with `getUser`/`getClaims`.
- Auth E2E and Lighthouse only run in CI (no Docker locally); auth-page axe/CSP tests also run locally.

Next phase starts with:

- Phase 3: clients, contacts, CRM pipeline, onboarding intake.

## Phase 3 — Clients, CRM and onboarding intake — 2026-12-23

Commands run: typecheck ✅ / lint ✅ / format:check ✅ / unit ✅ 118/118 / pgTAP ✅ 1,205 assertions in 9 files (local shim + real `supabase test db` in CI) / RLS coverage ✅ / build ✅ / integration ✅ 10 (+1 skipped) / e2e ✅ 13/13 in CI, including the full intake flow and the 500-row import / Lighthouse accessibility ✅ 100. CI green on `ba3057c` after two fixes found by CI: an axe failure (preview scroll boxes were not keyboard-focusable) and an ambiguous test locator.

What works (user-visible):

- Clients list: full-text + trigram search; filters for status, tag, assignee and renewal window; column visibility saved per browser; bulk status and tag changes; CSV export with the same filters and RLS (formula-injection safe).
- CSV import: upload → automatic column mapping (editable) → per-row validation preview → one transaction → summary. Duplicates by website or contact email are skipped and listed; 2,000-row limit; 5/hour rate limit. A 500-row fixture with 56 invalid rows and 9 duplicates imports 435 clients.
- Client hub with tabs: Overview (details, status, tags, assignees, onboarding progress, move to Trash), Contacts (CRUD, decision maker, send intake), Onboarding (responses, checklists, file requests), Files, Messages (internal notes), Activity (automatic + manual entries).
- Status changes, creation, Trash and restore are logged on the timeline and in the audit log. Trash in Settings with 30-day restore (owner/admin).
- Onboarding settings: versioned form builder (10 field types, no secret/password type, required, help text, Move up/down with live announcements) and checklist templates with due-date offsets.
- Send intake → contact receives a one-time portal link → `/auth/confirm` (POST) → portal shows progress, forms and file requests; the form autosaves (800 ms debounce) and submits with required-field checks; uploads fulfil file requests. The agency then sees 100%.
- Uploads: type from magic bytes, JPEG/PNG/WebP metadata stripped, SHA-256, 25 MB limit, 60/hour; downloads only through `/api/files/[id]` (5-minute signed URL).

What is missing / deferred (and why):

- The rest of the portal (messages, deliverables, client switcher, settings) → Phase 5. Only the intake slice was built so the exit test can run end to end.
- Hard-deleting Trash after 30 days → the `purge` cron job (Phase 6).
- Server-side pagination beyond 2,000 clients and orphaned-object cleanup → LATER.md.

Assumptions made this phase:

- See `docs/ASSUMPTIONS.md` [P3] (15 entries): hub tabs as sub-routes, portal sign-in via one-time link with a POST confirm page, first client for multi-client portal users, progress rules for agency vs portal, answers keyed by field id, currency-aware money, dedupe rules, CSV escaping, search strategy, VALIDATION messages, magic-byte typing, Agency plan in the E2E fixture.

Security notes (new policies, service-role uses, new audit events):

- Migration `0018_phase3_crm_onboarding.sql`: client history trigger; RPCs `import_clients`, `publish_form_version` (invoker), `save_form_response`, `fulfil_file_request` (definer, caller and ownership checks), `apply_checklist_template`. The portal UPDATE policies on `form_responses` and `file_requests` were dropped so portal writes go only through the RPCs (133 policies). New pgTAP file `080_crm_onboarding_test.sql` (46 assertions) covers form-response visibility, frozen submissions, foreign file ids, cross-tenant import and fulfilment.
- Service role: `src/features/workspace/invitations/**` back on the allow-list for portal invitations (Auth account + one-time token only); tenant rows are written with the member's RLS client.
- New audit events: `client.deleted`, `client.restored` (trigger); portal sign-in is audited as `auth.sign_in` with `method: magic_link`. Sending an intake is recorded on the client timeline.
- No new state-changing GET: the magic link lands on a page whose button POSTs.

Known issues / risks:

- A portal account that already exists for another agency is linked rather than recreated; access is still scoped by `portal_access`.
- If writing a `files` row fails after the storage upload, the object can stay in the bucket (cleanup in LATER).

Next phase starts with:

- Phase 4: proposals, contracts, projects and tasks.

## Phase 4 — Proposals, contracts, projects and tasks — 2026-12-23

Commands run: typecheck ✅ / lint ✅ / format:check ✅ / unit ✅ 152/152 / pgTAP ✅ 1,270 assertions in 10 files (local shim + real `supabase test db` in CI) / RLS coverage ✅ / build ✅ / integration ✅ 10 (+1 skipped) / e2e ✅ 14/14 in CI with no retries, including "get a contract signed, run a project". CI green on `f58a9de`. CI also found two real bugs, both fixed (below), plus a contrast issue and nested controls on the board.

What works (user-visible):

- Proposals: list, New proposal (blank or from a template; `{{client.name}}`, `{{workspace.name}}`, `{{today}}` filled in and HTML-escaped), editor with Markdown sections + Preview, fee lines (quantity × unit price, live totals, one-time and recurring, workspace currency), revision limit, valid-until, and "when the client accepts" (create a project from a template, move the client to Onboarding/Active).
- Owners/admins send to a contact (email + one-time portal link), move back to draft, mark declined/expired; members write drafts for assigned clients. Viewed is recorded when the client opens it.
- Proposal templates (owner/admin).
- Portal: proposals and contracts on the home page; review → Accept → contract generated from a frozen snapshot (SHA-256) → typed-name signature with the exact consent sentence. Server time, IP (first `x-forwarded-for` hop) and user agent are stored in append-only `signatures`; the contract locks.
- Signed PDF rendered on the server with a certificate page (name, email, time in UTC and the workspace time zone, IP, browser, consent, hash), stored as a client file, downloadable by team and client. Agency countersign (owner/admin, AAL2 when MFA is enrolled) and "Re-create signed PDF".
- Projects: list, New project (blank or template), client hub Proposals and Projects tabs. Project page with header (client, dates, budget, progress), list view by milestone with inline status/owner/due-date edits and quick add, Kanban board (drag by handle, Space + arrows, or Alt + ←/→; column counts; optimistic with rollback), deliverables tab.
- Tasks: page with title, description, owner, due date, priority, status, visibility, checklist, comments (team or client-visible), attachments. My tasks grouped into Overdue / Today / This week / Later.
- Deliverables: link and/or file → Submit for QC → a reviewer who is not the author passes or fails with notes → only QC-passed can be shared (enforced in the database); sharing makes the file client-visible.
- Project templates editor with a live "if started today" schedule preview.

What is missing / deferred (and why):

- Rest of the portal (shared deliverables view and approvals, messages, client-visible tasks, settings) → Phase 5. Only the proposal and contract pages were built so the exit test runs end to end.
- Unicode font in PDFs, proposal version history and reminders → LATER.md.

Assumptions made this phase:

- See `docs/ASSUMPTIONS.md` [P4] (14 entries): snapshot and hash computed in SQL, consent text owned by the database, IP/UA supplied by the server action, PDF attached by the signer within 15 minutes, Latin-1 PDF font, built-in Markdown subset, recurring lines in the subtotal, accept then sign as two steps, project start date and author on accept, members draft but do not send, portal slice, deliverable visibility, Alt+arrow board shortcut, task visibility.

Security notes (new policies, service-role uses, new audit events):

- Migrations `0019_phase4_sales_delivery.sql` and `0020_import_clients_set_based.sql` are in the repo and CI; they are not applied to the hosted Supabase project yet (that needs your go-ahead).
- Migration `0019_phase4_sales_delivery.sql`: computed line amounts and subtotals; proposal guard (currency from the workspace, content frozen after draft, status machine, owner/admin-only status changes); definer RPCs `mark_proposal_viewed`, `accept_proposal`, `sign_contract`, `signing_consent_text`, `attach_contract_pdf`, `create_project_from_template` (each re-checks the caller's client access); invoker RPC `review_deliverable`. No new tables or policies (133). New pgTAP file `090_sales_delivery_test.sql` (65 assertions): locked contracts cannot change, signatures are immutable, portal users cannot see internal tasks, deliverables cannot be shared before QC, members cannot send, numbering.
- No new service-role use. Portal links reuse the invitation module (already on the allow-list).
- New audit events: `contract.signed`, `contract.countersigned`. Proposal sent/accepted and project creation are on the client timeline.
- "Viewed" is a POST from the page, never a GET. Markdown is rendered to React elements (no raw HTML).

Bugs found and fixed this phase:

- Proposal numbers: the insert sent `number: 'pending'`, but the numbering trigger only fills null numbers, so every second proposal in a workspace hit the unique constraint. Fixed; pgTAP now checks two inserts get distinct `PRO-` numbers.
- `text-base` colour: the page-background token was named `--color-base`, so Tailwind compiled `.text-base` to `color: var(--bg-base)` (text in the page colour) instead of the 14px size. Renamed to `--color-canvas` / `bg-canvas`; a unit test stops colour and font-size token names from colliding again.
- Kanban cards were the drag button and contained the task link (nested controls). Cards now drag by a handle.
- Client CSV import (Phase 3) was too slow: one RLS-checked duplicate query per row (quadratic) and four statements per row. 444 rows took ~4 s on an idle machine and sometimes hit the 8 s statement timeout in CI (SQLSTATE 57014); the documented 2,000 rows could never finish. Migration `0020_import_clients_set_based.sql` keeps the same rules and one transaction but reads existing websites/emails once and writes in three set-based statements: 2,000 rows in ~2.6 s.
- Test isolation: the import holds its workspace's plan-limit lock for the whole transaction and stalled uploads in parallel tests; the import test now runs in the Bluepeak workspace.

Known issues / risks:

- A direct API caller can misstate their own IP/user agent on a signature (their user, email and server time are still recorded). A client could replace their own PDF within 15 minutes; the database evidence stays authoritative and admins can re-create it.
- Non-Latin-1 characters print as "?" in PDFs (web view unaffected).

Next phase starts with:

- Phase 5: client portal (deliverables, approvals, change requests, messages, settings).

## Phase 5 — Client portal, change requests, approvals

### Commands run

- `pnpm test:rls:local` — 1,309 pgTAP assertions in 11 files pass (new: `100_portal_scope_test.sql`, 38).
- `pnpm db:check-rls`, `pnpm db:types:local`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm test` (160 unit tests), `pnpm build`.
- CI on `3f5f948`: all green — unit, pgTAP, integration, and 17 Playwright tests including
  `tests/e2e/portal-scope.spec.ts`.

### What works

- **Portal** (`/portal/[ws]`): agency-branded header; tabs Home, Deliverables, Changes,
  Messages, Files, Settings. Home shows onboarding and project progress (client-visible
  milestones), "Needs your attention" (deliverables to review, change requests to decide,
  proposals, contracts, unpaid invoices, file requests) and recent activity.
- **Deliverables**: inline image or PDF preview from a 5-minute signed URL, download,
  Approve or Request changes (comment required), and a decision history.
- **Change requests**: the client decides, raises (description only) and withdraws their own;
  the team creates, prices, edits and withdraws its own, and owners/admins record a decision on
  the client's behalf with a reason (AAL2 when MFA is enrolled). Approval moves the project
  end date (with an activity) and adds a positive fee to the client's draft invoice. Every
  transition writes an append-only `change_request_events` row; decisions write an approval,
  an activity and an audit entry.
- **Revisions**: each "Request changes" uses one of the accepted proposal's revisions; the
  agency Approvals page lists deliverables over the limit with "Raise a change request".
- **Approvals page** (`/app/[ws]/approvals`): everything waiting for clients, plus client
  requests to price.
- **Messages**: one thread per client; the team can post internal notes, labelled "Internal —
  client can't see this", that the portal can never read (no policy, visibility frozen).
- **Files**: client-visible files plus an upload area (magic bytes, EXIF stripped, rate
  limited). **Settings**: the portal user's own notification preferences.
- **Exit gate**: a QC-passed deliverable is shared, the client approves it in the portal and
  an audit entry exists (E2E); a portal user of client A guessing client B's deliverable,
  proposal, file or workspace URLs gets 404 (E2E).

### What is missing / deferred

- Notification delivery that honours the preferences (Phase 6 notifications).
- Portal invoice page and payment (Phase 6); unpaid invoices show as text for now.
- Threaded replies, per-deliverable comment threads and a client switcher for portal users
  with several clients (`docs/LATER.md`).
- Migration `0021` is not yet applied to the hosted Supabase project (needs your go-ahead).

### Assumptions

See the `[P5]` lines in `docs/ASSUMPTIONS.md` (decisions only through RPCs, the decision
comment as the deliverable comment, one thread per client, revision limit from the proposal,
positive fees only invoiced, team prices client-raised requests, Approvals folded into Home,
CSP `frame-src` for PDF preview).

### Security notes

- Decisions run in definer RPCs that resolve the decider (this client's portal user, or an
  owner/admin with a reason and AAL2) and raise `NOT_FOUND` for anyone else; triggers refuse
  decisive status changes made directly, so approvals cannot be skipped or forged.
- Approvals and change request events are append-only (`app.prevent_mutation`).
- Portal pages validate ids and return 404 for anything outside the user's client; files
  still go only through `/api/files/[id]`.
- Rate limits: portal comment 30/min (decisions, messages, raised requests), file upload 60/h.
- No new service-role use and no new dependency. CSP `frame-src` now allows only the
  Supabase origin (signed PDF previews).

### Known issues

- Portal users linked to several clients in one workspace see the oldest link only.
- Invoice totals for the draft are recomputed by the change request RPC until Phase 6 adds
  invoice total triggers.

### Next phase

Phase 6 — invoicing and payments, notifications and jobs, dashboard KPIs.

## Phase 6 — Invoicing, notifications, dashboard and jobs — 2026-12-23

### Commands run

- `pnpm test:rls:local` — 1,377 pgTAP assertions in 12 files pass (new:
  `110_invoicing_notifications_test.sql`, 68).
- `pnpm db:check-rls`, `pnpm db:types:local`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm test` (182 unit tests: invoice rules, Stripe signatures, email templates), `pnpm build`.
- CI on `c26e84f`: green — unit, pgTAP, integration and all 19 Playwright tests (including
  `tests/e2e/invoicing.spec.ts`) pass with no retries. Earlier runs showed two retries because
  parallel sign-ins hit the sign-in rate limit; the E2E sign-in helper now clears the counters.

### What works

- **Invoices** (owner/admin; members get 404 and 0 rows): list with status filters, new invoice
  from scratch, from an accepted proposal's fees or from approved unbilled change requests;
  draft editor with lines, tax rate, net 7/14/30 terms, notes and live totals; send (needs
  lines and a positive total, stores a branded PDF, emails the billing contacts, locks the
  invoice); void instead of delete after sending; delete drafts; live PDF download.
- **Payments**: partial manual payments (append-only, AAL2 when MFA is enrolled); status is
  derived (Sent → Part paid → Paid, Overdue after the due date). With
  `PAYMENTS_PROVIDER=stripe` the portal shows "Pay" (Stripe Checkout for what is still due)
  and the signed webhook records the payment once per event id.
- **Recurring invoices** with month-end-safe dates, optional automatic sending, pause and end
  date; **reminders** on workspace-configurable days that stop when paid.
- **Portal**: Invoices tab, invoice detail with payments and PDF; Home links unpaid invoices.
- **Notifications**: events for assignments, due tomorrow, QC, client decisions, messages,
  change requests, proposals viewed/signed, invoices sent/paid/overdue, intake and accepted
  invitations; a Realtime unread bell, the notifications page (mark read / all read), a
  per-user event × channel matrix with a daily digest, and portal preferences honoured.
- **Email outbox** worker with templates, a 7-day signed PDF link, retries with exponential
  backoff and idempotency keys.
- **Jobs**: `/api/cron/[job]` for invoices-overdue, invoices-recurring, reminders,
  email-outbox and purge, each idempotent, batched and recorded in `jobs_runs`;
  `vercel.json` schedules them.
- **Dashboard**: tiles (active clients, overdue tasks, pending approvals, renewals in 30 days,
  unpaid total and MRR for owners/admins) linking to pre-filtered lists, and tables for
  overdue tasks (mine/all), work waiting for the client, invoices due this week and renewals.
- **Audit log** page for owners/admins; sending, voiding and payments are audited.
- **Exit gate**: the E2E creates an invoice, sends it, delivers its email through the cron
  worker, records a partial then a full payment, the client sees Paid in the portal and the
  admin has the paid notification; dashboard tiles match the database (E2E and pgTAP).

### What is missing / deferred

- Credit notes and discounts, Stripe refunds and disputes, per-client reminder schedules and
  multi-currency dashboard totals (`docs/LATER.md`).
- The dashboard's 300 ms budget is met by indexed, `limit 10` RPCs, but has not been measured
  against production-sized data.
- Migration `0022` is not yet applied to the hosted Supabase project (needs your go-ahead).
  Vercel needs `CRON_SECRET` (and Stripe keys if you turn Stripe on) in its environment.

### Assumptions

See the `[P6]` lines in `docs/ASSUMPTIONS.md` (email channel = in-app plus email, billing
recipients, positive lines, PDF snapshot at send, reminder days, anchor day, GET cron with a
bearer secret, Stripe over fetch, the `(admin)` settings group, dashboard definitions).

### Security notes

- Members have no invoice, payment or schedule policies, and the dashboard RPCs return null
  money for them; portal users read only their client's sent invoices and cannot write.
- Job functions are reachable only through service-role-only `public.job_*` wrappers; the
  cron route checks the bearer secret in constant time. The service role is used only in
  `src/app/api/cron/**` and `src/app/api/webhooks/**`, with tenancy re-checked in code.
- The Stripe webhook verifies the HMAC signature with a 5-minute tolerance, ignores other
  events, and is idempotent through the unique `payments.external_id`.
- Triggers queue emails instead of sending them, so no secrets or network calls run in the
  database. Error messages from jobs are truncated and never include payloads.
- The CSP `connect-src` adds the Supabase websocket origin for Realtime only.
- New rate limit: checkout 10/min per user.

### Known issues

- Signed PDFs use the standard Latin-1 font (as in Phase 4); non-Latin names print as `?`.
- Realtime needs the `notifications` table in the `supabase_realtime` publication; the
  migration adds it when the publication exists.

### Next phase

Phase 7: SaaS billing and plans, data export and workspace deletion, and launch hardening.

## Phase 7 — SaaS billing, data rights, hardening, tests, deployment guide — 2026-12-24

### Commands run

- `pnpm test:rls:local` — 1,434 pgTAP assertions in 13 files pass (new:
  `120_billing_data_rights_test.sql`, 39).
- `pnpm db:check-rls`, `pnpm db:types:local`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm test` (194 unit tests; new: ZIP/CRC-32 and CSV, cursors, log redaction, Sentry DSN),
  `pnpm build`, `pnpm audit` (no known vulnerabilities, production and dev).
- `pnpm tsx scripts/db-local.ts sql supabase/checks/explain_lists.sql` — the index review
  (results in `docs/SCHEMA.md`; migration `0024` adds three indexes).
- CI on `35d5b8d`: green — unit, pgTAP, integration, Lighthouse and all 33 Playwright tests
  pass with no retries (golden path 33 s, isolation matrix 10/10, axe and keyboard specs).
  Earlier runs failed on test bugs (an early URL read, a missing `workspace.created` in the
  expected audit list) and once timed out; Playwright now fails a stuck action after 15 s.

### What works

- **Billing** (Settings → Billing, owner only, 404 for others): current plan, status and renewal,
  usage meters for clients, seats and storage against the plan's limits, a plan grid. With
  `PAYMENTS_PROVIDER=stripe` and Price ids, "Switch to" opens Stripe Checkout (subscription
  mode) or, once subscribed, the Customer Portal; "Manage billing" opens the portal. The
  webhook applies `customer.subscription.*` and subscription checkouts through a service-role
  function and audits `billing.plan_changed`. With `manual`, the page shows "Contact us" and
  `pnpm plan:set <slug> <plan>` changes plans.
- **Plan limits**: the existing triggers block new clients, seats and storage over the limit; any
  form or toast that hits `PLAN_LIMIT` opens an upgrade dialog ("See plans" for owners). A
  downgrade deletes nothing (pgTAP and E2E).
- **Export** (owner/admin, AAL2 if enrolled, audited): a job builds a ZIP with every tenant
  table as CSV and JSON plus a files manifest, emails a link that re-checks the role and gives
  a 60-second signed URL; archives expire after 24 hours.
- **Workspace deletion** (owner, type the name, AAL2, audited): 7-day grace period with a
  banner for everyone and Cancel for the owner; the purge then hard-deletes the workspace,
  every row and its storage objects.
- **Hardening**: error boundaries (root, workspace, portal, global) that show only a digest;
  structured JSON logs with personal fields redacted; an error-tracking adapter (Sentry by DSN,
  optional) hooked into `onRequestError`, Server Actions and cron; keyset pagination on
  invoices and notifications; three list indexes (invoices 350 → 7 ms, overdue tasks
  181 → 2 ms, clients 91 → 32 ms at 20k/20k/5k rows); dialogs now return focus to the element
  that opened them (found by the keyboard spec). Security headers and CSP are unchanged and
  still covered by `csp.test.ts` and the smoke spec; `server-only` guards every server module
  that touches the service role, env or logs.
- **Tests**: `golden-path.spec.ts` runs section 13 in a brand-new "Northwind Test" workspace
  (sign-up and email verification, invitation, client and decision maker, intake with upload,
  proposal signed with a locked PDF, project from a template, member completes a task,
  deliverable through QC and client approval, invoice partial then paid), then checks that a
  second client's portal user and another workspace's owner get 404 in the UI and zero rows
  through PostgREST, then billing, the plan-limit dialog, the export download and the deletion
  grace period. `isolation.spec.ts` runs every seeded role in both workspaces against team and
  portal URLs. `a11y.spec.ts` runs axe on 30 team pages and 8 portal pages and a keyboard-only
  flow.
- **`docs/DEPLOYMENT.md`**: Supabase (URLs, SMTP, MFA, `db push`, bucket by migration), Vercel
  (env table, crons, `CRON_SECRET`), Stripe (products, portal, webhook events), Resend
  (SPF/DKIM/DMARC), a smoke-test checklist and rollback.

### What is missing / deferred

- **Exit gate on a Vercel preview with a fresh Supabase project has not been run**: it needs a
  Vercel project and a second Supabase project, which you have not created or approved. The
  same golden path passes in CI against a fresh local Supabase stack. The spec reads emails
  from the local capture file and Mailpit, so on a preview the guide's smoke checklist is the
  manual version.
- Migrations `0023` and `0024` are not applied to the hosted Supabase project (needs your
  go-ahead).
- Exports over 25 MB, file contents inside the export, cancelling Stripe on deletion, cursor
  pagination for the clients table, activity and messages, and a keyboard-only run of the
  whole golden path (`docs/LATER.md`).

### Assumptions

See the `[P7]` lines in `docs/ASSUMPTIONS.md` (Checkout/Portal split, webhook trust rule, usage
source, one upgrade dialog, export contents and link, grace-period behaviour, golden-path
template fixture, pagination scope, keyboard coverage, Sentry payload).

### Security notes

- The service role is used only in the exports job and export download
  (`src/features/workspace/data-rights/**`), the Stripe webhook and cron routes (all in the lint
  allow-list), and the operator `plan:set` script. Every query in the export filters by the
  export row's own workspace; the download route first proves owner/admin access with an RLS
  read.
- `data_exports` has one policy (owner/admin select); there are no insert, update or delete
  policies, so only the RPC and the job write it. The service-role job functions are revoked
  from `anon` and `authenticated`.
- Deletion fields can change only through the owner RPCs (guard trigger flag); billing,
  export, deletion and cancel require AAL2 when MFA is enrolled, and all are audited.
- Subscription webhooks are signature-checked and accept a workspace from metadata only when
  it has no Stripe customer yet or the customer matches.
- Logs and Sentry events carry ids, codes and error types, never emails, names, bodies or
  tokens.

### Known issues

- CI's E2E job prints many Supabase "getSession() could be insecure" warnings from the server
  log; they come from the Supabase client reading the cookie session and are harmless (the app
  authorises with `getUser()`).

### Next phase

Phase 7 is the last build phase in the master prompt. Remaining work is operational: create the
Vercel project and a fresh Supabase project for the preview exit gate, apply `0023`/`0024` to
the hosted project, and work through `docs/LATER.md`.

## Phase 8 — Time and profit tracking — 2026-12-24

Added after Phase 7 at the owner's request, from §12 "Later phases"; the scope is written into
`docs/MASTER-PROMPT.md` as Phase 8.

### Commands run

- `pnpm test:rls:local` — 1,509 pgTAP assertions in 14 files pass (new:
  `130_time_tracking_test.sql`, 36). `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (221 unit tests; new: duration
  parsing, formatting, money and week maths), `pnpm build` (new routes `/time`, `/time/export`,
  `/settings/rates`).
- CI on `8e69676`: green — unit, pgTAP, integration, Lighthouse and all 36 Playwright tests pass
  with no retries (3 new time-tracking tests; axe now also covers the timesheet, project time
  view and rates page). The run before failed once on a test bug (a second sign-in in the same
  session), fixed in the spec.

### What works

- **Task page → Time**: Start/Stop timer, "Log time" (date, `1h 30m` / `45m` / `1:30`, note,
  billable), the task's entries with edit and delete, total vs estimate. Tasks get an Estimate
  field.
- **Running timer** in the top bar on every workspace page, with Stop. Starting a timer
  elsewhere stops the first; a stopped timer logs at least one minute.
- **Timesheet** (sidebar → Timesheet): the week Monday–Sunday with hours per day, entries by
  day, week and billable totals, previous/next week, a member picker for owners and admins,
  and a CSV download of the week.
- **Project → Time**: logged vs estimate per task with remaining or overrun, billable value at
  the project's hourly rate, budget used, and for owners/admins cost and margin from member
  rates. Owners/admins set the project's hourly rate there.
- **Settings → Rates** (owner/admin): internal cost per hour for each member.

### What is missing / deferred

- Turning billable time into invoice lines, locking invoiced entries, timesheet approval,
  reminders and currency conversion between project and cost-rate currencies
  (`docs/LATER.md`).
- Migrations `0023`, `0024` and `0025` were applied to the hosted Supabase project on 2026-12-24 (security advisor: only the expected, role-checked RPC notices).

### Assumptions

See the `[P8]` lines in `docs/ASSUMPTIONS.md` (who sees and edits time, one timer per person,
local dates and Monday weeks, the money formulas, estimates up to 999 hours).

### Security notes

- `time_entries`: team members read time on clients they can access; people write only their
  own entries; owners/admins edit any. A trigger derives client and project from the task, so an
  entry can never point at a client the author cannot see, and the author never changes.
  Portal users have no access.
- `member_rates`: owner/admin only. `project_time_summary` (security definer) re-checks
  membership and client access and returns cost only to owners/admins, so members never see
  rates even indirectly.
- Timer RPCs run with the caller's rights (RLS applies). The CSV route uses the same scope as
  the page: members can only export their own week.
- No service-role use and no new dependencies.

### Known issues

None found.

### Next phase

Time to invoice (billable time → invoice lines) is the natural follow-up; other §12 items
(warnings, reports, integrations) remain.

## Phase 9 — Time to invoice — 2026-12-24

The follow-up named in the Phase 8 report; scope written into `docs/MASTER-PROMPT.md`.

### Commands run

- `pnpm test:rls:local` — 1,537 pgTAP assertions in 15 files pass (new:
  `140_time_to_invoice_test.sql`, 28). `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (221), `pnpm build`.
- CI on `29ed98d`: success (all steps, including Playwright with the new
  `time-to-invoice.spec.ts`).

### What works

- **Draft invoice → Add time**: lists the client's projects with unbilled billable time and
  its value at the project rate; pick a project, an "up to" date, and one line per task or one
  line. Lines show the task, hours and date range and stay editable like any line.
- **Billed time is locked**: entries show "Invoiced" and lose Edit/Delete for everyone, owners
  included. The invoice shows how much tracked time it bills; drafts offer "Release time".
- **Void or delete releases**: voiding a sent invoice or deleting a draft makes the time
  unbilled again; sent invoices keep their time.
- **Project → Time** shows billed vs not-yet-billed hours and value.

### What is missing / deferred

- Billing several projects at once, billing from the timesheet, per-member billable rates
  (`docs/LATER.md`).
- Migration `0026` is applied to the hosted Supabase project (2026-12-24).

### Assumptions

See the `[P9]` lines in `docs/ASSUMPTIONS.md` (link to the invoice rather than the line,
2-decimal hours, what counts as billable, the lock).

### Security notes

- `invoice_id` on time entries is written only by `bill_time` / `release_time` (security
  definer; owner/admin of the invoice's workspace, draft only, project of the same client and
  currency) and by the void trigger; a lock trigger rejects every other change to billed time.
  Both functions are audited. No new policies, no service role, no new dependencies.

### Known issues

None found.

### Next phase

Remaining §12 ideas: warnings (late payment, slow replies, scope creep), automated client
reports, integrations.

## Phase 10 — Warnings — 2026-12-24

The first remaining §12 idea; scope written into `docs/MASTER-PROMPT.md`.

### Commands run

- `pnpm test:rls:local` — 1,604 pgTAP assertions in 16 files pass (new:
  `150_warnings_test.sql`, 28). `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (223), `pnpm build`.
- CI on `8f6156f`: success, including the new `warnings.spec.ts` and axe on `/warnings` and
  `/settings/warnings`. The first run (`59a7b16`) failed on two test bugs (a text match that
  also hit the intro sentence, and a retry that found the warning still snoozed); fixed.

### What works

- **Warnings page** (all members): late payments, clients slow to review a deliverable or
  decide a change request, replies the team owes, and scope creep (many change requests, or
  tracked time near the budget). Each links to the place to act and can be snoozed for a
  week for the whole team. Serious at twice the threshold.
- **Dashboard** card with the top five, **client overview** section for that client.
- **Settings → Warnings** (owner/admin): thresholds; blank turns a warning off.
- Members see only their clients and never invoice warnings; portal users see none.

### What is missing / deferred

- Notifications or an email digest when a warning appears, un-snooze in the UI, per-client
  thresholds (`docs/LATER.md`).
- Migration `0027` is applied to the hosted Supabase project (2026-12-24); the security advisor shows only the expected notices.

### Assumptions

See the `[P10]` lines in `docs/ASSUMPTIONS.md`.

### Security notes

- `client_warnings` is security invoker and checks team membership, so RLS decides every row
  (invoices stay owner/admin). Snoozes require access to the client, the client's workspace
  and the caller as author. No service role in app code (the E2E resets state with it in
  tests only), no new dependencies.

### Known issues

None found.

### Next phase

Remaining §12 ideas: automated client reports, integrations (email, calendar, WhatsApp), AI
meeting summaries, renewal/feedback/referral tools, white-labelling.

## Phase 11 — Client reports — 2026-12-25

The next remaining §12 idea; scope written into `docs/MASTER-PROMPT.md`.

### Commands run

- `pnpm test:rls:local` — 1,664 pgTAP assertions in 17 files pass (new:
  `160_client_reports_test.sql`, 39). `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (231), `pnpm build`.
- CI on `4abf331`: success, including the new `client-reports.spec.ts` and axe on the team
  and portal Reports pages. The first run (`ef4db28`) failed: the team Reports page passed a
  plain function to a client component, which Next.js cannot serialise, so it returned 500.
  Fixed by passing the URL instead.

### What works

- **Client → Reports** (owner/admin): create a report for a month or custom dates. It
  collects the period's completed tasks, deliverables shared and approved, change requests,
  hours by project, invoices issued and payments received, and what is due in the next 30
  days. Write a summary in your own words, refresh the data, preview, send, or delete a draft.
- **Monthly drafts**: a per-client switch; a daily job drafts last month's report and tells
  owners/admins. Nothing is sent without a person.
- **Portal → Reports**: the client sees sent reports, gets a notification (email by
  default), and can download a branded PDF. Members read reports for their clients.
- Sent reports are frozen; internal task titles never reach the client.

### What is missing / deferred

- Auto-send, other schedules, charts, SEO tool data, PDF attached to the email, member-made
  reports without money (`docs/LATER.md`).
- Migration `0028` is applied to the hosted Supabase project (2026-12-25); the security advisor shows only the expected notices.

### Assumptions

See the `[P11]` lines in `docs/ASSUMPTIONS.md`.

### Security notes

- No insert policy on `client_reports`: rows come only from `generate_report` (owner/admin,
  AAL-checked, audited) and the service-role job. A trigger limits direct edits to the title
  and summary of drafts and freezes sent reports. Portal users read sent reports of their own
  client only. Only owners/admins can switch monthly drafts on. No new dependencies; the
  service role is used only by the existing cron runner.

### Known issues

None found.

### Next phase

Remaining §12 ideas: integrations (email, calendar, WhatsApp), AI meeting summaries,
renewal/feedback/referral tools, white-labelling.

## Phase 12 — Renewals, feedback and referrals — 2026-12-25

The next remaining §12 idea; scope written into `docs/MASTER-PROMPT.md`, and §12 now lists
only what is left (integrations, AI meeting summaries, white-labelling).

### Commands run

- `pnpm test:rls:local` — 1,782 pgTAP assertions in 18 files pass (new:
  `170_renewals_feedback_referrals_test.sql`, 55). `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (236), `pnpm build`.
- CI on `186f2e7`: success, including the new `renewals-feedback-referrals.spec.ts` and axe on
  the five new pages. The first run (`ec6afd3`) failed one accessibility rule: the "Record
  outcome" buttons had a screen-reader name that did not contain their visible text. Fixed.
- Also fixed an existing test that failed for a few hours each day: the invoice reminder test
  compared the server's UTC date with the workspace's local date.

### What works

- **Renewals** (sidebar): clients renewing in the next 90 days or overdue. Owners/admins record
  "Renewed" (next date, optional new monthly value) or "Did not renew" (the client is ended);
  each decision is logged on the client's timeline and audited. The team is reminded 30 and 7
  days before a renewal date.
- **Feedback** (sidebar): Net Promoter Score for the last 12 months, ask a client a 0–10
  question, see who has not answered yet and every answer. The client is notified (email by
  default) and answers once in **Portal → Feedback**; the team is notified.
- **Referrals** (sidebar): clients refer a business from **Portal → Refer** and follow its
  status. Owners/admins are notified, set the status and convert it into a lead client in one
  click.

### What is missing / deferred

- Renewal proposals, automatic feedback requests, trends, referral rewards, a public referral
  link (`docs/LATER.md`).
- Migration `0029` is applied to the hosted Supabase project (2026-12-25); the security advisor shows only the expected notices.

### Assumptions

See the `[P12]` lines in `docs/ASSUMPTIONS.md`.

### Security notes

- `client_renewals` has no write policies (only `record_renewal`, owner/admin, AAL-checked,
  audited). Feedback answers and referral lead links can only be set through security-definer
  functions that check the caller; a trigger limits direct referral edits to the status. Portal
  users only ever see their own client's rows, and members only their assigned clients'.
  Referral submissions are rate-limited. No new dependencies; the service role is used only by
  the existing cron runner.

### Known issues

None found.

### Next phase

Remaining §12 ideas: integrations (email, calendar, WhatsApp), AI meeting summaries and
follow-up drafts, white-labelling (custom domains).

## Phase 13 — Platform admin console — 2026-12-25

Not from §12: a console for the people who run One Two One. Scope written into
`docs/MASTER-PROMPT.md`.

### Commands run

- `pnpm test:rls:local`: 1,836 pgTAP assertions in 19 files pass, including the new
  `180_platform_admin_test.sql` (36). The tenant isolation suite still passes with the stricter
  access helpers. `pnpm db:check-rls` OK; `pnpm db:types:local`.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (236) and `pnpm build` pass.
- CI on `8badfac`: success, including the new `platform-admin.spec.ts` and axe on the console
  and suspended pages. The first run (`7719e78`) failed because the test looked for the suspend
  confirmation by the wrong role (it is an alert dialog). The test was fixed; the app was not
  changed.

### What works

- **`/admin`** (platform admins only; two-factor is always required):
  - **Overview:** totals, sign-ups, plans, the last run of each job, and the email queue.
  - **Workspaces:** search, then a page per workspace with plan, usage, team and recent
    actions, where an admin changes the plan or suspends the workspace and lifts it again.
  - **Users:** search by email or name.
  - **Log:** everything platform admins did, including opening a workspace.
- **Suspension:** the workspace's team and its portal users are locked out at the database
  level and see `/suspended/[ws]` with the reason. Scheduled jobs keep running.
- Admins are added with SQL only (`docs/DEPLOYMENT.md` §1).

### What is missing / deferred

- Managing admins from the console, support impersonation, emailing the owner on suspension,
  and growth charts (`docs/LATER.md`).
- Migration `0030` is applied to the hosted Supabase project (2026-12-25), and the owner has
  been added as a platform admin. The security advisor shows only the expected notices.

### Assumptions

See the `[P13]` lines in `docs/ASSUMPTIONS.md`.

### Security notes

- There is no service role and no table access. Every console read and write goes through a
  security-definer function that checks platform-admin membership and AAL2. Writes and
  workspace views are logged to an append-only table. Only metadata and counts are returned,
  never client content. Non-admins get a 404, so the console's existence is not confirmed.
- Suspension is enforced in the RLS helpers, so it holds for direct API calls too.
  `my_suspension` reveals a suspension only to that workspace's own members and portal users.
- No new dependencies. The E2E test generates TOTP codes with `node:crypto`.

### Known issues

None found.

### Next phase

Remaining §12 ideas: integrations (email, calendar, WhatsApp), AI meeting summaries and
follow-up drafts, white-labelling (custom domains).
