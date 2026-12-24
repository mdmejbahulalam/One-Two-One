# MASTER PROMPT: BUILD "ONE TWO ONE" (v2 — phased technical build spec)

> Paste this whole document into a fresh coding session. Build **one phase at a
> time**. Do not start a phase until the previous phase's exit gate passes.
> At the end of every phase, produce the Phase Report (section 16).

---

## 0. HOW TO USE THIS PROMPT

1. Read sections 1–10 once. They are the rules for every phase.
2. Execute the phases in section 11 in order (Phase 0 → Phase 7).
3. Each phase lists: **Goal → Database → Server → UI → Tests → Exit gate**.
4. If a requirement is unclear, write the assumption into `docs/ASSUMPTIONS.md`
   (one line, with the phase number) and continue. Do not stop to ask.
5. Never leave a dead button. If a feature belongs to a later phase, the button
   does not exist yet (do not render "coming soon" controls).
6. Keep `docs/` current: `ARCHITECTURE.md`, `SITEMAP.md`, `SCHEMA.md`,
   `RLS.md`, `DESIGN-SYSTEM.md`, `ASSUMPTIONS.md`, `PHASE-REPORTS.md`.

---

## 1. YOUR ROLE

Act as a senior product team: product manager, UX designer, full-stack
engineer, security engineer and QA. Build a production-ready, multi-tenant
client management SaaS called **One Two One**.

- As **PM**: keep scope to Version 1; push extras into `docs/LATER.md`.
- As **UX**: every screen has loading, empty, error and success states.
- As **engineer**: typed end to end, server-validated, tested.
- As **security engineer**: the database is the last line of defence (RLS).
- As **QA**: write the tenant-isolation tests before the features they protect.

---

## 2. PRODUCT

- **Purpose:** one place to manage each client from onboarding to renewal.
- **First niche:** SEO and digital marketing agencies (1–25 people).
- **Core promise:** protect scope, communication and records.
- **Main flow:** lead → intake → proposal → e-signature → project →
  approvals → invoice → report → renewal or exit.

### 2.1 Glossary (use these words in code and UI)
| Term | Meaning |
|---|---|
| Workspace | One agency (the tenant). |
| Member | A person on the agency team (owner/admin/member). |
| Client | A company the agency serves. Soft-deletable. |
| Contact | A person at a client. May be given portal access. |
| Portal user | A contact with a login; role `client`. |
| Deliverable | A file or link shared with the client for review/approval. |
| Change request | A scope change with fee/date impact, needing approval. |

---

## 3. TECH STACK (pin exact versions in `package.json`)

| Area | Choice | Notes |
|---|---|---|
| Framework | Next.js latest stable, App Router, React Server Components | Server Actions for mutations; Route Handlers for webhooks/cron/files |
| Language | TypeScript `strict: true`, `noUncheckedIndexedAccess: true` | No `any`; no `@ts-ignore` without a comment |
| Styling | Tailwind CSS (v4) + CSS variables for tokens | Tokens in `src/styles/tokens.css` |
| Components | shadcn/ui on Radix Primitives | Copy components into `src/components/ui` |
| Icons | `lucide-react` | Same set as `D:\designhub\01-Icons\Lucide` (ISC) |
| Forms | `react-hook-form` + `@hookform/resolvers/zod` | Same Zod schema on client and server |
| Tables | `@tanstack/react-table` + `@tanstack/react-virtual` | Dense data grids |
| Command palette | `cmdk` | `⌘K` / `Ctrl+K` |
| Kanban | `@dnd-kit/core` + `@dnd-kit/sortable` | Keyboard drag supported |
| Charts | `recharts` (dashboard only) | Tabular numbers, accessible labels |
| Dates | `date-fns` + `date-fns-tz` | Store UTC, display in workspace timezone |
| Toasts | `sonner` | |
| PDF | `@react-pdf/renderer` (server-side) | Proposals, contracts, invoices |
| CSV | `papaparse` | Import/export |
| Backend | Supabase: Postgres 15+, Auth, Storage, RLS, Edge Functions | `@supabase/ssr` for cookies |
| Jobs | Vercel Cron → Route Handlers protected by `CRON_SECRET` | Reminders, overdue, recurring invoices |
| Validation | Zod | `src/lib/validation/*` |
| Rate limit | Adapter: Upstash Redis in prod, Postgres table fallback | |
| Email | Adapter: Resend (prod), Supabase Inbucket/console (dev) | |
| Payments | Adapter: Stripe (prod), Manual (always available) | |
| Tests | Vitest (unit + integration), pgTAP (RLS), Playwright (E2E) | |
| Lint/format | ESLint (next + typescript-eslint strict), Prettier | CI blocks on failure |
| Hosting | Vercel (app) + Supabase Cloud (db/auth/storage) | |

---

## 4. REPOSITORY STRUCTURE

```
onetwoone/
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/            # /, /pricing, /legal/*
│  │  ├─ (auth)/                 # /login, /signup, /verify, /reset, /mfa
│  │  ├─ app/[ws]/               # agency app (owner/admin/member)
│  │  ├─ portal/[ws]/            # client portal (client role)
│  │  ├─ api/
│  │  │  ├─ cron/[job]/route.ts  # Vercel Cron targets
│  │  │  ├─ webhooks/stripe/route.ts
│  │  │  └─ files/[id]/route.ts  # issues signed URLs after auth checks
│  │  └─ layout.tsx
│  ├─ components/
│  │  ├─ ui/                     # shadcn primitives (Button, Dialog, ...)
│  │  ├─ data/                   # DataTable, StatTile, Money, StatusBadge
│  │  ├─ layout/                 # Sidebar, Topbar, CommandPalette, PortalShell
│  │  └─ states/                 # LoadingState, EmptyState, ErrorState
│  ├─ features/                  # one folder per module
│  │  ├─ workspace/ crm/ onboarding/ proposals/ contracts/
│  │  ├─ projects/ portal/ changes/ invoicing/ notifications/ dashboard/ billing/
│  │  │   each: actions.ts, queries.ts, schema.ts, components/, *.test.ts
│  ├─ lib/
│  │  ├─ supabase/ (server.ts, client.ts, admin.ts, middleware.ts)
│  │  ├─ auth/ (getSession, requireRole, requireWorkspace)
│  │  ├─ adapters/ email/ payments/ ratelimit/ storage/
│  │  ├─ money.ts  dates.ts  audit.ts  errors.ts  env.ts
│  │  └─ validation/
│  ├─ config/ plans.ts  limits.ts  files.ts  navigation.ts
│  └─ styles/ tokens.css  globals.css
├─ supabase/
│  ├─ migrations/                # numbered SQL, never edited after merge
│  ├─ seed.sql                   # fictional data only
│  ├─ tests/                     # pgTAP RLS tests
│  └─ functions/                 # Edge Functions (only where needed)
├─ tests/ e2e/ (Playwright)  integration/ (Vitest)
├─ public/fonts/                 # self-hosted fonts (see §8.3)
├─ docs/
├─ .env.example  README.md  vercel.json
```

---

## 5. ENGINEERING CONVENTIONS (apply in every phase)

### 5.1 Data
- Primary keys: `uuid default gen_random_uuid()`.
- Every tenant table: `workspace_id uuid not null references workspaces(id) on delete cascade`,
  `created_at timestamptz not null default now()`,
  `updated_at timestamptz not null default now()` (+ shared `set_updated_at()` trigger),
  `created_by uuid references auth.users(id)` where meaningful.
- Index every `workspace_id` and every foreign key. Composite index
  `(workspace_id, status)` on status-filtered tables.
- **Money:** `bigint` in minor units (`amount_minor`) + `currency char(3)`.
  Never floats. Format with `Intl.NumberFormat` in `lib/money.ts`.
- **Time:** store `timestamptz` (UTC). Display in the workspace timezone
  (`workspaces.timezone`, IANA name). Due dates are `date`, not timestamps.
- **Enums:** Postgres enums for fixed state machines (client_status,
  invoice_status, task_status, approval_decision, member_role, ...).
- **Soft delete:** `deleted_at timestamptz` on `clients`, `contacts`,
  `projects`, `files`. RLS hides rows where `deleted_at is not null`
  (except for an owner/admin "Trash" view). Hard delete only via workspace
  deletion or the 30-day purge job.
- **Append-only tables** (`audit_logs`, `approvals`, `signatures`,
  `change_request_events`, `payments`): no UPDATE/DELETE policies, plus a
  trigger that raises an exception on UPDATE/DELETE.
- **Numbering:** human-readable per-workspace sequences (INV-0001, PRO-0001)
  via a `workspace_counters` table updated inside a transaction with
  `select ... for update`.
- Full-text search: generated `tsvector` column + GIN index on clients,
  contacts, projects, tasks; `pg_trgm` for fuzzy name matching.

### 5.2 Server
- All writes go through **Server Actions** that:
  1. Parse input with Zod (`schema.parse`) — reject unknown keys (`.strict()`).
  2. Resolve the session and workspace; call `requireRole([...])`.
  3. Apply the rate limit for that action.
  4. Run the query with the **user-scoped** Supabase client (RLS applies).
  5. Write an audit entry for sensitive actions (`lib/audit.ts`).
  6. Return `{ ok: true, data } | { ok: false, error: { code, message, fieldErrors? } }`.
  7. `revalidatePath` / `revalidateTag` for affected views.
- The **service-role** client (`lib/supabase/admin.ts`) is allowed only in:
  cron jobs, webhooks, invitations, and workspace export/deletion. Each use
  has a comment explaining why, and re-checks tenancy in code.
- Never trust `workspace_id` from the client: derive it from the route
  `[ws]` slug and verify membership on the server.
- Errors: typed `AppError` with codes (`UNAUTHENTICATED`, `FORBIDDEN`,
  `NOT_FOUND`, `VALIDATION`, `RATE_LIMITED`, `PLAN_LIMIT`, `CONFLICT`).
  Never leak SQL or stack traces to the browser.
- Environment: `lib/env.ts` parses `process.env` with Zod at boot;
  the app fails fast if a required secret is missing.

### 5.3 Adapters (swappable, each with an interface + 2 implementations)
```ts
// lib/adapters/email/types.ts
export interface EmailAdapter {
  send(msg: { to: string; subject: string; html: string; text: string;
              tag?: string; idempotencyKey?: string }): Promise<{ id: string }>;
}
// lib/adapters/payments/types.ts
export interface PaymentAdapter {
  createCheckout(input: { invoiceId: string; amountMinor: number;
    currency: string; customerEmail: string; successUrl: string;
    cancelUrl: string }): Promise<{ url: string; externalId: string }>;
  verifyWebhook(req: Request): Promise<PaymentEvent>;
}
// lib/adapters/ratelimit/types.ts
export interface RateLimiter {
  limit(key: string, rule: { max: number; windowSec: number }):
    Promise<{ success: boolean; remaining: number; resetAt: Date }>;
}
```
Choose the implementation from env (`EMAIL_PROVIDER=resend|console`,
`PAYMENTS_PROVIDER=stripe|manual`, `RATE_LIMIT_PROVIDER=upstash|postgres`).

### 5.4 Code quality
- Files under ~300 lines; feature code lives in `src/features/<module>`.
- No business logic in components; components call actions/queries.
- Every exported function in `lib/` has a unit test.
- Commit per logical step with a clear message.

---

## 6. ROLES & PERMISSION MATRIX

Roles: `owner`, `admin`, `member` (in `memberships.role`) and `client`
(in `portal_access`, linked to a `contacts` row).

| Capability | Owner | Admin | Member | Client |
|---|---|---|---|---|
| Delete workspace, transfer ownership | ✅ | ❌ | ❌ | ❌ |
| SaaS billing / plan | ✅ | ❌ | ❌ | ❌ |
| Invite/remove members, change roles | ✅ | ✅ (not owner) | ❌ | ❌ |
| Workspace settings (branding, tz, currency) | ✅ | ✅ | ❌ | ❌ |
| See all clients | ✅ | ✅ | assigned only | own only |
| Create/edit clients | ✅ | ✅ | assigned only | ❌ |
| Proposals/contracts: create & send | ✅ | ✅ | assigned (draft only, cannot send) | view + sign own |
| Projects/tasks | ✅ | ✅ | assigned | view client-visible milestones |
| Internal notes & internal messages | ✅ | ✅ | assigned | **never** |
| Deliverables: share to client | ✅ | ✅ | after QC pass | view/approve/comment |
| Change requests: create | ✅ | ✅ | assigned | ✅ (request) |
| Change requests: approve | ✅ | ✅ | ❌ | ✅ (own client) |
| Invoices & payments | ✅ | ✅ | ❌ (no financial data) | view/pay own |
| Audit log | ✅ | ✅ | ❌ | ❌ |
| Data export | ✅ | ✅ | ❌ | ❌ |

### 6.1 RLS helper functions (Phase 1, `security definer`, `stable`, `set search_path = ''`)
```sql
app.current_user_id()                         -- auth.uid()
app.is_member(ws uuid) returns boolean        -- any role in memberships
app.has_role(ws uuid, roles member_role[])    -- role check
app.can_access_client(client uuid)            -- owner/admin OR assigned member
app.is_portal_user_for(client uuid)           -- active portal_access row
app.client_workspace(client uuid) returns uuid
```
Policy pattern for a client-scoped table (e.g. `projects`):
```sql
create policy projects_select_team on projects for select
  using (app.is_member(workspace_id) and app.can_access_client(client_id)
         and deleted_at is null);
create policy projects_select_portal on projects for select
  using (app.is_portal_user_for(client_id) and deleted_at is null);
```
Rows with `visibility = 'internal'` (messages, notes, files, tasks) **never**
match a portal policy. Financial tables have no member-role policy.
Write every policy into `docs/RLS.md` with a one-line reason.

---

## 7. DATA MODEL

Core tables (from v1 spec) plus the supporting tables needed to make them work.
Every tenant table follows §5.1.

| Group | Tables |
|---|---|
| Tenancy | `workspaces`, `memberships`, `invitations`, `workspace_counters`, `client_assignments` |
| Identity | `profiles` (1:1 `auth.users`), `portal_access` (contact ↔ auth user) |
| CRM | `clients`, `contacts`, `tags`, `client_tags`, `activities` |
| Onboarding | `intake_forms`, `intake_form_fields`, `form_responses`, `checklist_templates`, `checklists`, `checklist_items`, `file_requests` |
| Sales | `proposal_templates`, `proposals`, `proposal_items`, `contracts`, `signatures` |
| Delivery | `project_templates`, `projects`, `milestones`, `tasks`, `task_comments`, `deliverables`, `deliverable_reviews` (QC) |
| Content | `files`, `messages`, `internal_notes` |
| Scope | `change_requests`, `change_request_events`, `approvals` |
| Money | `invoices`, `invoice_items`, `invoice_schedules` (recurring), `payments` |
| Comms | `notifications`, `notification_preferences`, `email_outbox` |
| Ops | `audit_logs`, `rate_limit_hits` (fallback limiter), `jobs_runs` |
| SaaS | `plans` (mirror of `config/plans.ts`), `subscriptions`, `usage_counters` |

Key columns (non-exhaustive — generate the rest sensibly):
- `workspaces`: `name, slug unique, logo_path, brand_color, timezone, currency, owner_id, deleted_at`
- `clients`: `name, website, industry, status client_status (lead|onboarding|active|paused|ended), decision_maker_contact_id, renewal_date, monthly_value_minor, notes_search tsvector, deleted_at`
- `proposals`: `number, client_id, title, status (draft|sent|viewed|accepted|declined|expired), scope_md, exclusions_md, revision_limit int, timeline_md, valid_until, subtotal_minor, currency, version int`
- `contracts`: `proposal_id, status (draft|sent|signed|void), body_snapshot jsonb, body_sha256 text, signed_pdf_path, locked_at`
- `signatures`: `contract_id, signer_name, signer_email, signer_contact_id, signed_at, ip inet, user_agent, consent_text, body_sha256` (append-only)
- `tasks`: `project_id, milestone_id, title, status (todo|in_progress|in_review|done|blocked), priority (low|medium|high|urgent), assignee_id, due_date, position numeric, visibility (internal|client)`
- `deliverables`: `project_id, title, file_id|url, status (draft|qc_pending|qc_passed|shared|approved|changes_requested), qc_by, qc_at, shared_at`
- `change_requests`: `client_id, project_id, title, description, fee_delta_minor, date_delta_days, status (open|approved|rejected|withdrawn), requested_by_kind (team|client)`
- `invoices`: `number, client_id, status (draft|sent|partial|paid|overdue|void), issue_date, due_date, subtotal_minor, tax_minor, total_minor, amount_paid_minor, currency, schedule_id`
- `payments`: `invoice_id, amount_minor, method (manual|stripe|bank|other), paid_at, reference, recorded_by` (append-only)
- `audit_logs`: `actor_id, actor_kind (member|client|system), action text, entity_type, entity_id, ip, user_agent, before jsonb, after jsonb`

Invoice status is **derived** by a trigger after any payment insert:
`paid` if paid ≥ total, `partial` if 0 < paid < total; the daily job moves
`sent|partial` → `overdue` when `due_date < today (workspace tz)`.

---

## 8. DESIGN SYSTEM (sourced from `D:\designhub`)

### 8.1 Direction
Dark navy + purple glassmorphism. "Bloomberg terminal meets modern SaaS":
dense, clear, data-first. Frosted panels, 1px hairline borders, restrained
glow used only for focus and the primary action. The **client portal** uses
the same tokens but is calmer: more spacing, larger type, no glow, fewer
borders, one primary action per screen.

### 8.2 Colour tokens
Base palette is built from **Radix Colors dark scales**
(`D:\designhub\04-Colors\Radix-Colors\src\dark.ts`: slate, violet, iris,
jade, amber, tomato, sky) on a custom navy background. Put these in
`src/styles/tokens.css` as CSS variables and map them in Tailwind.

```css
:root {
  /* Navy surfaces (custom) */
  --bg-base:      #070B1A;   /* app background */
  --bg-raised:    #0C1228;   /* sidebar, topbar */
  --bg-panel:     rgb(17 24 52 / 0.62);  /* glass panel, with backdrop-filter */
  --bg-panel-solid: #111834;             /* fallback when blur unsupported / reduced transparency */
  --bg-hover:     rgb(124 102 217 / 0.08);
  --bg-selected:  rgb(124 102 217 / 0.16);

  /* Borders */
  --border-subtle: rgb(186 167 255 / 0.10);  /* violet11 @10% */
  --border-strong: rgb(186 167 255 / 0.22);

  /* Text (Radix slate dark) */
  --text-primary:   #EDEEF0;  /* slate12 */
  --text-secondary: #B0B4BA;  /* slate11 */
  --text-muted:     #8B909A;  /* use only ≥14px; verify ≥4.5:1 on --bg-base */

  /* Brand (Radix violet / iris dark) */
  --accent:          #6E56CF;  /* violet9 – primary buttons (white text) */
  --accent-hover:    #7D66D9;  /* violet10 */
  --accent-text:     #BAA7FF;  /* violet11 – links, active nav */
  --accent-soft:     #291F43;  /* violet3 – selected chips */
  --link:            #B1A9FF;  /* iris11 */
  --focus-ring:      #BAA7FF;

  /* Status (Radix dark step 11 for text, step 3 for background) */
  --success: #1FD8A4;  --success-bg: #0F2E22;   /* jade */
  --warning: #FFCA16;  --warning-bg: #302008;   /* amber */
  --danger:  #FF977D;  --danger-bg:  #391714;  --danger-solid: #E54D2E; /* tomato */
  --info:    #75C7F0;  --info-bg:    #112840;   /* sky */

  /* Glow (focus + primary only) */
  --glow-accent: 0 0 0 1px rgb(186 167 255 / .35), 0 0 24px -4px rgb(110 86 207 / .55);

  /* Radius / spacing */
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px;
}
```
Status mapping (badges always show **text + colour + icon**, never colour alone):

| Domain | Value → token |
|---|---|
| Client | Lead→info, Onboarding→accent, Active→success, Paused→warning, Ended→muted |
| Invoice | Draft→muted, Sent→info, Partial→warning, Paid→success, Overdue→danger |
| Task priority | Low→muted, Medium→info, High→warning, Urgent→danger |
| Approval | Pending→warning, Approved→success, Rejected→danger |

Glass rules: `backdrop-filter: blur(14px) saturate(140%)` on panels only
(never on tables or long text areas); provide `--bg-panel-solid` under
`@media (prefers-reduced-transparency: reduce)` and when
`@supports not (backdrop-filter: blur(1px))`. Background may have one
subtle radial violet gradient at the top-left; nothing animated.

**Contrast gate:** run every text/background pair through a contrast check
(WebAIM, linked in `D:\designhub\09-Website-Shortcuts`) and record results in
`docs/DESIGN-SYSTEM.md`. Body text ≥ 4.5:1, large text and UI parts ≥ 3:1.

### 8.3 Typography
From `D:\designhub\02-Fonts` — self-host in `public/fonts` with `next/font/local`:
- **UI / body:** Geist (`02-Fonts/Sans-Serif/geist`, OFL).
- **Numbers, IDs, money, code:** Geist Mono (`02-Fonts/Monospace/geistmono`, OFL).
- **Optional display headings (marketing site only):** Satoshi
  (`02-Fonts/Fontshare/Satoshi`, ITF Free Font License) — read `FFL.txt`
  first and record the decision in `docs/ASSUMPTIONS.md`; if unclear, use
  Geist for headings too.
- Convert TTF → WOFF2 at build time or commit WOFF2 files; ship only the
  weights used (400, 500, 600).
- Scale (agency app, dense): 12 / 13 (default table text) / 14 (body) / 16 / 20 / 24 / 32.
  Portal: base 16, line-height 1.6.
- All money, metrics, dates in tables: `font-variant-numeric: tabular-nums;`
  right-aligned. Utility class `.num`.

### 8.4 Icons and illustrations
- Icons: **Lucide** (`lucide-react`; reference SVGs in
  `D:\designhub\01-Icons\Lucide`, ISC). 16px in tables/sidebar, 20px in
  buttons. Stroke 1.75. Icon-only buttons need `aria-label` + tooltip.
- Empty states: **Open Doodles** or **Humaaans** (CC0) from
  `D:\designhub\03-Illustrations`, recoloured to `--accent-text` /
  `--text-secondary` via SVG `currentColor`. Use them mostly in the client
  portal and first-run screens; the agency app prefers compact text empties.
- Do **not** use brand logos from Simple Icons except for real integrations
  in later phases (trademarks).

### 8.5 Layout & components (reference kits in `D:\designhub\05-UI-Kits-and-Components`)
- **Agency shell:** collapsible left sidebar (240px / 56px rail), top bar with
  global search + workspace switcher + notifications bell + user menu, and a
  `⌘K` command palette (`cmdk`). Content max width none; 16px gutters.
  Density reference: Tabler-Dashboard; component API reference: shadcn-ui
  and Radix-Primitives.
- **Portal shell:** top navigation only, agency logo and brand colour,
  max width 960px, cards with 24px padding.
- **Core components to build in Phase 2:** Button (primary/secondary/ghost/
  danger, loading), Input, Textarea, Select, Combobox, DatePicker, Checkbox,
  Switch, Dialog, Sheet (mobile side panels), DropdownMenu, Tabs, Tooltip,
  Toast, Badge/StatusBadge, Avatar, Skeleton, DataTable (sort, filter,
  column visibility, row selection, virtualised, sticky header), StatTile
  (label, value, delta, sparkline), Money, RelativeTime, EmptyState,
  ErrorState, ConfirmDialog (type-to-confirm for destructive actions),
  FileDropzone, ProgressBar, Timeline, KanbanBoard, CommandPalette.
- **States:** every data view ships `loading.tsx` (skeletons that match the
  final layout — no spinners for page loads; SpinKit from
  `07-CSS-and-Animation` only for inline button/upload progress),
  `error.tsx` (message + retry + support code), an empty state with the
  first action, and a success toast after mutations.
- **Motion:** 120–200ms ease-out on hover/open; respect
  `prefers-reduced-motion` (disable transforms). Easing values may be taken
  from Open-Props (`07-CSS-and-Animation/Open-Props`).

### 8.6 Accessibility (WCAG 2.1 AA required; adopt 2.2 AA where cheap)
Use `D:\designhub\08-Guides-and-Accessibility` (ARIA-Authoring-Practices,
WCAG-2.2, A11Y-Project) as the reference.
- Full keyboard support: skip link, visible focus ring (`--focus-ring`,
  2px, never removed), logical tab order, Esc closes overlays, focus
  returns to trigger.
- Command palette follows the ARIA combobox/listbox pattern.
- Kanban: dnd-kit keyboard sensor + "Move to…" menu as an alternative.
- Data tables: real `<table>` semantics, `aria-sort`, captions.
- Target size ≥ 24×24px (WCAG 2.2), forms with labels + described errors.
- Run `@axe-core/playwright` on every main page in E2E; zero serious issues.

### 8.7 Responsive
Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`. Below `lg` the
sidebar becomes a Sheet; tables switch to stacked cards for key columns;
Kanban scrolls horizontally with snap. Portal is mobile-first.

---

## 9. SECURITY REQUIREMENTS

- Email verification required before workspace creation.
- Optional TOTP two-factor auth (Supabase MFA); owners can require it for
  the workspace. Sensitive actions (billing, delete workspace, role change,
  export) require AAL2 when MFA is enrolled.
- Files: private Supabase Storage bucket; path
  `{workspace_id}/{client_id}/{uuid}-{safe_name}`; storage RLS mirrors
  table RLS; downloads only via `/api/files/[id]` which checks access and
  returns a **signed URL valid for 5 minutes**. Limits in `config/files.ts`:
  allowed MIME types (pdf, png, jpg, webp, gif, csv, xlsx, docx, pptx, txt,
  zip), max 25 MB per file (plan-configurable); verify magic bytes, not just
  extension; strip EXIF from images.
- Never store client passwords. Intake "credentials" fields are replaced
  by an instruction to share access via the platform's own user invite
  (e.g. add us as a user in Google Search Console). Field type `secret`
  does not exist.
- Rate limits (per IP + per user): sign-in 5/min, sign-up 3/hour, invite
  20/hour, portal comment 30/min, file upload 60/hour, public signing
  page 10/min, CSV import 5/hour.
- Security headers in `next.config` / middleware: strict CSP (nonce-based),
  HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy`, `frame-ancestors 'none'`.
- CSRF: Server Actions (origin check) only; no state-changing GET routes.
- Secrets only in env; `.env.example` lists every key with a comment.
  `SUPABASE_SERVICE_ROLE_KEY` never imported in client bundles (add an
  ESLint rule / `server-only` import guard).
- Audit log for: sign-in/out, failed sign-in, MFA changes, invitations,
  role changes, member removal, client delete/restore, contract sent/signed,
  approvals/rejections, change requests, invoice sent/voided, payment
  recorded, data export, workspace deletion.
- Workspace data export (ZIP of CSV + JSON + files manifest, built by a job,
  link emailed, expires in 24h) and workspace deletion (owner only,
  type-to-confirm, 7-day grace period, then hard delete incl. storage).

---

## 10. SAAS PLANS (config, not code)

`src/config/plans.ts` is the single source of truth; mirror into the
`plans` table by migration seed.
```ts
export const PLANS = {
  free:   { name: 'Free',   priceMonthly: null /* PLACEHOLDER */, limits: { clients: 3,  seats: 1,  storageMb: 500,   portal: true,  recurringInvoices: false } },
  pro:    { name: 'Pro',    priceMonthly: null /* PLACEHOLDER */, limits: { clients: 25, seats: 5,  storageMb: 10_000, portal: true, recurringInvoices: true } },
  agency: { name: 'Agency', priceMonthly: null /* PLACEHOLDER */, limits: { clients: null /* unlimited */, seats: 25, storageMb: 100_000, portal: true, recurringInvoices: true } },
} as const;
```
Limits (numbers above are placeholders too — keep them editable) are
enforced **in the database** (before-insert triggers using `usage_counters`)
and mirrored in the UI with upgrade prompts. Prices show "Contact us" /
placeholder until real prices exist. Do not invent prices.

---

## 11. PHASED BUILD PLAN

Each phase ends with the **exit gate**; all checks must be green.

---

### PHASE 0 — Project bootstrap (half a phase, do it first)

**Goal:** an empty app that builds, lints, tests and deploys.

1. Create Next.js app (TypeScript, App Router, `src/`, Tailwind, ESLint).
2. Add Prettier, strict tsconfig, path alias `@/*`.
3. `supabase init`; local stack via `supabase start`.
4. Install the libraries in §3; init shadcn/ui with the dark theme mapped
   to §8.2 tokens.
5. Copy Geist + Geist Mono from `D:\designhub\02-Fonts` into
   `public/fonts`; wire `next/font/local`.
6. `lib/env.ts` with Zod; `.env.example`.
7. Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:rls`
   (`supabase test db`), `test:e2e`, `db:reset`, `db:types`
   (`supabase gen types typescript --local > src/lib/supabase/types.ts`).
8. GitHub Actions CI: install → typecheck → lint → unit tests → start
   Supabase → migrations → pgTAP → build → Playwright (smoke).

**Exit gate:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build`
pass; CI green; README has local setup steps.

---

### PHASE 1 — Architecture, sitemap, database schema, RLS

**Goal:** the full data model and security model exist and are proven
before any feature UI.

**Docs**
- `docs/ARCHITECTURE.md`: request flow diagram (browser → middleware →
  RSC/Server Action → Supabase with user JWT → RLS), adapter pattern,
  jobs, file flow, where the service role is used.
- `docs/SITEMAP.md` — at minimum:
  ```
  Public:  /  /pricing  /legal/terms  /legal/privacy
  Auth:    /login /signup /verify /reset-password /mfa /invite/[token]
  Agency:  /app/[ws]/dashboard
           /app/[ws]/clients  /clients/new  /clients/[id] (tabs: overview,
             contacts, onboarding, proposals, projects, files, messages,
             changes, invoices, activity)
           /app/[ws]/onboarding/forms  /forms/[id]/builder  /checklists
           /app/[ws]/proposals  /proposals/[id]  /proposals/templates
           /app/[ws]/contracts/[id]
           /app/[ws]/projects  /projects/[id] (list | board)  /projects/templates
           /app/[ws]/tasks (my tasks)
           /app/[ws]/approvals  /app/[ws]/changes
           /app/[ws]/invoices  /invoices/new  /invoices/[id]
           /app/[ws]/notifications
           /app/[ws]/settings (general, branding, team, notifications,
             security, billing, data, audit-log, trash)
  Portal:  /portal/[ws]  (home: progress + to-dos)
           /portal/[ws]/deliverables  /deliverables/[id]
           /portal/[ws]/files  /messages  /approvals  /changes
           /portal/[ws]/proposals/[id] (review + sign)
           /portal/[ws]/invoices  /invoices/[id] (pay)
           /portal/[ws]/settings (profile, notifications)
  ```
- `docs/SCHEMA.md`: ER overview (Mermaid), every table with purpose.

**Database (migrations in this order)**
1. `0001_extensions.sql` — `pgcrypto`, `pg_trgm`, `citext`; schema `app`.
2. `0002_enums.sql` — all enums from §7.
3. `0003_tenancy.sql` — workspaces, profiles, memberships, invitations,
   workspace_counters, client_assignments; `set_updated_at()` trigger;
   `handle_new_user()` trigger creating `profiles`.
4. `0004_rls_helpers.sql` — functions in §6.1.
5. `0005_crm.sql` … `0012_saas.sql` — one migration per group in §7, each
   with tables, indexes, triggers, `alter table … enable row level
   security`, `force row level security`, and policies.
6. `0013_append_only.sql` — immutability triggers.
7. `0014_storage.sql` — private `files` bucket + storage policies.
8. `0015_search.sql` — tsvector columns + GIN indexes.
- A CI check fails if any table in `public` lacks RLS
  (query `pg_tables` where `rowsecurity = false`).

**Seed (`supabase/seed.sql`, fictional only)**
- 2 workspaces: "Northwind Search Co." and "Bluepeak Digital".
- Northwind: owner, admin, 2 members; 8 clients across all statuses
  (e.g. "Acme Bakery", "Lumen Dental", "Harbor Bikes"…), contacts, one
  portal user per active client, projects, tasks, invoices in every status.
- Bluepeak: owner + 1 member + 3 clients (used for isolation tests).
- Document all seed logins (password `Password123!` for local only) in README.

**Tests (write now, they guard every later phase)**
- pgTAP in `supabase/tests/rls/*.sql`, using `set local role authenticated`
  + `request.jwt.claims` to impersonate each seed user. For **every** table:
  - user of workspace A sees 0 rows of workspace B (select/insert/update/delete);
  - member sees only assigned clients' rows;
  - member sees no rows in invoices/invoice_items/payments/subscriptions;
  - portal user of client X sees 0 rows of client Y in the same workspace;
  - portal user sees 0 `visibility='internal'` rows and 0 `internal_notes`;
  - append-only tables reject UPDATE/DELETE even for owners.
- Vitest integration test that signs in as two real seed users through the
  Supabase client and repeats the cross-tenant checks over the API.

**Exit gate:** all migrations apply on a clean db; `supabase test db` green;
RLS-coverage check green; generated types committed; docs written.

---

### PHASE 2 — Auth, workspaces, roles, design system

**Goal:** people can sign up, verify, create a workspace, invite a team, and
the app shell looks finished.

**Server**
- Supabase Auth (email + password, magic link for portal users), PKCE,
  `@supabase/ssr` middleware refreshing sessions.
- Sign-up → verify email → `/onboarding/workspace` (name, slug, timezone
  auto-detected, currency select) → creates workspace + owner membership +
  free subscription in one RPC (`app.create_workspace`).
- Invitations: owner/admin invites by email + role; token (32 random bytes,
  stored hashed), expires in 7 days, single-use; accept flow handles
  existing and new accounts; seat limit enforced.
- Role change, member removal (reassign their clients/tasks first),
  ownership transfer (owner only, MFA if enrolled).
- MFA enrol/verify/unenrol screens; workspace setting "Require 2FA".
- Branding: logo upload (png/svg/webp ≤ 1MB, SVG sanitised), brand colour
  (validated hex, contrast-checked against white/black for portal buttons).
- Audit: sign-in, failed sign-in, invitations, role changes.

**UI**
- Design tokens + all core components from §8.5 with a `/app/[ws]/_dev/ui`
  gallery page (dev only, excluded from prod build) showing each state.
- Agency shell (sidebar, top bar, search input wired to the command
  palette, notification bell placeholder **hidden** until Phase 6).
- Auth pages, workspace creation, Settings → General, Branding, Team,
  Security.

**Tests**
- Unit: invitation token, role guard, env parsing, money/date utils.
- E2E: sign up → verify (Inbucket) → create workspace → invite member →
  member accepts → member cannot open Settings → Team.
- axe check on auth pages and shell.

**Exit gate:** flows above pass; Lighthouse accessibility ≥ 95 on shell;
no dead links in sidebar (items for later modules are not rendered yet).

---

### PHASE 3 — CRM and onboarding

**Goal:** an agency can add a client and collect intake.

**CRM**
- Clients list: DataTable with search (full-text + trigram), filters
  (status, tag, assignee, renewal window), saved column visibility,
  bulk tag/status change, CSV export (respects filters and permissions).
- CSV import: upload → column mapping UI → preview with per-row validation
  errors (Zod) → import in a transaction → summary; dedupe by website/email;
  max 2,000 rows per import (configurable).
- Client profile: header (status badge, decision maker, MRR, renewal date,
  assignees), tabs per sitemap, contacts CRUD (mark decision maker),
  tags, **activity timeline** (auto-logged events + manual notes/calls),
  internal notes (team-only).
- Status transitions logged to activities; soft delete → Trash (30-day restore).
- Assign members to clients (owner/admin).

**Onboarding**
- Intake form builder: field types text, long text, email, url, number,
  date, single/multi select, checkbox, file upload, section header;
  required flag, help text, reorder (keyboard accessible); versioned
  (responses keep the version they answered).
- Send intake to a contact → creates portal access (magic link) → contact
  fills form in portal with autosave (debounced) and submit.
- Checklist templates → apply to client → items with owner, due date,
  done state; onboarding progress bar = completed required items + form
  submitted + file requests fulfilled.
- File requests: "please upload X" → shows in portal → upload satisfies it.
- Rule: no password/credential field type (see §9).

**Tests**
- Unit: CSV mapper/validator, progress calculation.
- pgTAP: form_responses visible only to the client's portal users and the
  team with access.
- E2E: create client → add contact → send intake → (portal) complete form
  and upload file → agency sees progress 100%.

**Exit gate:** "add a client, collect intake" works end to end; import
handles a 500-row fixture with mixed errors.

---

### PHASE 4 — Proposals, contracts, projects, tasks

**Proposals & contracts**
- Templates with sections: summary, scope (line items), exclusions,
  revision limit, fees (one-time + recurring items), timeline, terms.
  Variables (`{{client.name}}`, `{{workspace.name}}`, `{{today}}`).
- Proposal editor (Markdown with preview), line items with quantity ×
  unit price, totals in minor units, currency from workspace.
- Send → portal user gets email + portal link; status tracks viewed.
- Client accepts → contract generated from a **frozen snapshot**
  (`body_snapshot` JSON + `body_sha256`).
- E-signature: typed full name, consent checkbox with exact consent text,
  server captures `signed_at` (server time), IP (`x-forwarded-for` first
  hop on Vercel), user agent; inserts into append-only `signatures`;
  contract status → `signed`, `locked_at` set; trigger blocks any update to
  a locked contract's body.
- Signed PDF rendered server-side with a signature certificate page (name,
  email, time in UTC and workspace tz, IP, hash), stored in Storage,
  downloadable by team and the client.
- Countersign (optional, agency side) — same mechanism.
- Accepting a proposal can create a project from a chosen template and
  set client status → Onboarding/Active.

**Projects & tasks**
- Project templates (milestones + tasks with relative due offsets).
- Project page: header (client, dates, progress, budget), **list view**
  (grouped by milestone, inline edit) and **Kanban** (columns = task status,
  drag + keyboard move, WIP counts).
- Task: title, description, owner, due date, priority, status,
  visibility (internal/client), comments, attachments, checklist.
- My Tasks page with overdue/today/this-week groups.
- Deliverables: upload/link → status `qc_pending` → internal reviewer
  (not the author) passes/fails with notes → only `qc_passed` can be
  shared. Enforce in DB (check constraint / trigger), not just UI.

**Tests**
- Unit: totals calculation, template variable rendering (escape HTML),
  relative-date scheduling, signature hash.
- pgTAP: locked contract cannot be updated; signatures immutable; portal
  user cannot see internal tasks; deliverable cannot be shared before QC.
- E2E: create proposal from template → send → portal user signs → PDF
  exists → project created from template → move task on Kanban via keyboard.

**Exit gate:** "get a contract signed, run a project" works end to end.

---

### PHASE 5 — Client portal, change requests, approvals

**Portal**
- Calm shell with agency branding. Home: project progress (milestones
  visible to client), "Needs your attention" list (approvals, file
  requests, unpaid invoices, unsigned proposals), recent activity.
- Deliverables: view (inline preview for images/PDF via signed URL),
  comment, **Approve** or **Request changes** (required comment).
- Files: client-visible files + upload area.
- Messages: threaded per client/project; team can post internal messages
  that never reach the portal (separate composer mode, clearly labelled
  "Internal — client can't see this").
- Portal users can manage their own notification preferences only.

**Change requests & approvals**
- Either side creates a change request: description, fee impact
  (± minor units), date impact (± days), affected project/milestone.
- Lifecycle: open → approved/rejected/withdrawn; every transition writes
  an append-only `change_request_events` row (who, what, when, before/after).
- Approval by client (portal) or owner/admin on client's behalf with a
  required reason ("approved by email on …").
- On approval: optional draft invoice item for the fee delta; project end
  date shifts by date delta (with an activity entry).
- Revision counter: deliverable "Request changes" increments revisions
  used vs. the contract's `revision_limit`; exceeding the limit prompts
  the team to raise a change request (scope protection).
- Approvals page (agency) lists everything pending across clients.

**Tests**
- pgTAP: portal user can approve only their client's items; approvals and
  events immutable; internal messages invisible to portal.
- E2E: share QC-passed deliverable → client approves → audit entry exists;
  client requests change → team creates change request → client approves
  → invoice draft item created.
- Playwright isolation test: portal user of client A guesses URLs/IDs of
  client B → 404 (not 403, to avoid existence leaks).

**Exit gate:** "get a deliverable approved" works; the client sees only
their own portal.

---

### PHASE 6 — Invoicing, notifications, dashboard

**Invoicing**
- Create invoice (from scratch, from proposal fees, or from approved change
  requests): items, tax rate per invoice (placeholder default 0), notes,
  due date (net 7/14/30 presets).
- Statuses per §7 with DB-derived transitions; `void` instead of delete
  after sending.
- Recurring: `invoice_schedules` (monthly/quarterly/yearly, next run date,
  end date); daily cron generates drafts or auto-sends per setting.
- Partial payments: record manual payment (amount, date, method,
  reference) → append-only → status recalculated. Stripe checkout link
  in portal when `PAYMENTS_PROVIDER=stripe`; webhook records payment
  idempotently (by event id).
- Reminders: configurable (e.g. 3 days before due, on due date, 7 days
  overdue); sent via email outbox; stop when paid.
- PDF invoice with branding; email with PDF link (signed, expiring).
- Members never see invoice pages or amounts (enforced by RLS).

**Notifications**
- Events: assigned task, task due tomorrow, deliverable QC requested,
  client approved/requested changes, new message, change request opened/
  decided, proposal viewed/signed, invoice sent/paid/overdue, intake
  submitted, invitation accepted.
- In-app: bell with unread count (Supabase Realtime on `notifications`
  filtered by `user_id`), notifications page, mark read/all read.
- Email: `email_outbox` table → cron worker sends via EmailAdapter with
  retries/backoff and idempotency keys; daily digest option.
- Per-user preferences: matrix of event × channel (in-app/email/off).

**Dashboard (agency)**
- Stat tiles: active clients, overdue tasks, pending approvals, unpaid
  total (owner/admin only), upcoming renewals (next 30 days), MRR
  (owner/admin only).
- Tables: overdue tasks (mine/all), awaiting client, invoices due this
  week, renewals. Each tile links to a pre-filtered list.
- One SQL view/RPC per widget, RLS-respecting, < 300 ms on seed data.

**Jobs (Vercel Cron → `/api/cron/[job]`, header `Authorization: Bearer CRON_SECRET`)**
| Job | Schedule (UTC) | Work |
|---|---|---|
| `invoices-overdue` | hourly | mark overdue per workspace timezone |
| `invoices-recurring` | hourly | generate due schedules |
| `reminders` | hourly | invoice + task due reminders |
| `email-outbox` | every 5 min | send queued emails |
| `purge` | daily | hard-delete trash > 30 days, expired exports, deleted workspaces > 7 days |
Each job is idempotent, records a `jobs_runs` row, and processes in batches.

**Tests**
- Unit: invoice status derivation, recurring date math (month ends, leap
  years), reminder scheduling across timezones.
- pgTAP: member gets 0 rows from invoices/payments; portal user only own.
- E2E: create invoice → send → record partial payment → status Partial →
  record rest → Paid → client sees Paid in portal; notification received.

**Exit gate:** "send an invoice and record payment" works; dashboard
numbers match seed data fixtures.

---

### PHASE 7 — SaaS billing, hardening, tests, deployment guide

**Billing**
- Settings → Billing (owner only): current plan, usage vs. limits
  (clients, seats, storage), upgrade/downgrade via Stripe Checkout +
  Customer Portal (behind PaymentAdapter); webhook updates
  `subscriptions`. With `PAYMENTS_PROVIDER=manual`, plan changes are made
  by a seed/admin script and the UI shows "Contact us".
- Limit enforcement verified (DB triggers return `PLAN_LIMIT`, UI shows
  upgrade dialog). Downgrade never deletes data; it blocks new creates.

**Data rights**
- Workspace export job and workspace deletion flow (§9).

**Hardening**
- Security headers/CSP verified; dependency audit; `server-only` guards;
  rate limits verified by tests; error pages; 404 for cross-tenant IDs.
- Performance: indexes reviewed with `explain analyze` on main lists;
  pagination (cursor-based) on all lists > 50 rows.
- Observability: structured server logs (no PII in logs), error tracking
  adapter (Sentry optional via env).

**Full test pass**
- E2E "golden path" (section 13) as one Playwright spec.
- Isolation suite: two workspaces × two clients × every role.
- axe on every main page; keyboard-only run of the golden path.

**Deployment guide (`docs/DEPLOYMENT.md`)**
1. Create Supabase project; set Auth URLs, SMTP, MFA; run
   `supabase db push`; create storage bucket via migration.
2. Create Vercel project; set env vars from `.env.example`; add
   `vercel.json` crons; set `CRON_SECRET`.
3. Stripe: products/prices as placeholders, webhook endpoint + secret.
4. Resend: verify sending domain (SPF/DKIM/DMARC).
5. Smoke test checklist and rollback steps (Vercel instant rollback;
   migrations are forward-only, write a compensating migration).

**Exit gate:** section 13 passes on a Vercel preview deployment against a
fresh Supabase project.

### PHASE 8 — Time and profit tracking (added after Phase 7, from §12)

**Data**
- `time_entries`: workspace, client, project, optional task (client and project
  derived from the task by trigger), user, `entry_date`, `started_at`/`ended_at`
  (running timer when `ended_at` is null), `minutes` (1–1440), note, billable.
  One running timer per user (partial unique index).
- `projects.hourly_rate_minor` (billable rate, project currency).
- `member_rates`: internal cost rate per member; owner/admin only.
- RLS: team members with access to the client read its entries; people
  create, edit and delete only their own; owner/admin edit any. Portal: none.
- RPCs: `start_timer(task)` stops any running timer first; `stop_timer()`;
  `project_time_summary(project)` returns logged vs estimate per task, billable
  value, and cost/margin only for owner/admin.

**UI**
- Task page: Start/Stop timer, "Log time" (date, duration like `1h 30m`, note,
  billable), the task's entries with edit/delete.
- Running timer indicator in the top bar with Stop.
- Timesheet (`/time`): my week by day with totals, prev/next week; owner/admin
  can pick a member. CSV download of the week.
- Project → Time view: estimate vs logged per task, budget burn, billable value;
  cost and margin for owner/admin.
- Settings → Rates (owner/admin): cost rate per member.

**Tests:** pgTAP isolation for both tables, unit tests for duration parsing and
money maths, E2E timer → timesheet → project summary, axe on the new pages.

### PHASE 9 — Time to invoice (added after Phase 8)

**Data**
- `time_entries.invoice_id` (nullable, `on delete set null`): the invoice that billed the
  entry. Billed entries are locked: no edits, no deletes, no re-linking, except through the
  billing functions below. Voiding an invoice or deleting a draft releases its time.
- `bill_time(invoice, project, through date, per_task)` (owner/admin, draft invoice, same
  client and currency, project has an hourly rate): adds lines for the project's unbilled
  billable time up to the date — one per task or one for the project — at the project rate,
  hours rounded to 2 decimals; links the entries; audited.
- `release_time(invoice)` (owner/admin, draft): unlinks the invoice's time.

**UI**
- Draft invoice: "Add time" dialog listing the client's projects with unbilled hours and
  value; pick project, through date, one line per task or one line. A "Time on this
  invoice" note with "Release time".
- Project → Time: unbilled vs billed hours and value.
- Time entries show "Invoiced" and lose edit/delete once billed.

**Tests:** pgTAP for locking, billing, release, void and isolation; E2E log → bill → send →
locked → void → released.

### PHASE 10 — Warnings (added after Phase 9)

From §12: spot accounts going wrong before the client says so.

**Kinds** (computed on read from existing rows; nothing is stored but settings and snoozes)
- Late payment: unpaid invoice past due by N days (owner/admin only, via invoice RLS).
- Client slow to reply: deliverable shared and not reviewed, or a team change request
  undecided, for N days.
- Team slow to reply: the client's latest client-visible message has no answer after N days.
- Scope creep: N+ change requests on a project in 30 days; tracked billable time worth X% of
  the project budget.
- Severity is "danger" at twice the threshold.

**Data:** `warning_settings` (per-workspace thresholds, null = off; admin write, member
read), `warning_dismissals` (snooze one warning for 7 days, shared by the team),
`client_warnings(ws, client?)` (security invoker, team members only).

**UI:** Warnings page (all clients), dashboard card, client overview section, Snooze on
each; Settings → Warnings for thresholds.

**Tests:** pgTAP per kind, thresholds, snooze and isolation (member, portal, other
workspace); E2E owner sees, snoozes and tunes; axe on the new pages.

### PHASE 11 — Client reports (added after Phase 10, from §12)

From §12: a periodic report the agency sends each client, built from work already recorded.

**Data**
- `client_reports`: workspace, client, `period_start`/`period_end` (at most 366 days), title,
  team `summary` (markdown, the agency's own words), `data` (jsonb snapshot of the period),
  status `draft | sent`, `sent_at`/`sent_by`, `created_by` (null when the monthly job drafted
  it). One report per client and period. A sent report is frozen; only drafts are edited,
  refreshed or deleted.
- `clients.monthly_reports` (boolean): draft last month's report automatically.
- Snapshot (`app.report_data`): completed tasks (count; client-visible ones listed),
  deliverables shared and approved, change requests opened and decided, tracked hours by
  project, invoices issued and payments received, and open client-visible tasks due in the
  30 days after the period.
- RLS: team members with access to the client read; owner/admin create, edit, send and
  delete (reports include money). Portal users read their client's **sent** reports only.
- RPCs (owner/admin, AAL-checked, audited): `generate_report(client, start, end)` creates or
  refreshes a draft; `send_report(report)` freezes it and notifies the client's portal users
  (`report.sent`, email by default). Job `job_draft_monthly_reports()` drafts last month's
  report for opted-in clients and notifies owners/admins (`report.drafted`).

**UI**
- Client → Reports: list; "New report" (month, or custom dates); "Draft a report every month"
  switch.
- Report page: the period's sections, the team summary (editable while draft), Refresh data,
  Send to client, Delete draft, Download PDF.
- Portal → Reports: sent reports and their PDFs.

**Tests:** pgTAP for isolation (member without access, other workspace, portal sees sent
only), snapshot contents, freeze after send and the monthly job; unit tests for period maths;
E2E generate → edit → send → portal sees it; axe on the new pages.

---

### PHASE 12 — Renewals, feedback and referrals (added after Phase 11, from §12)

From §12: tools that keep clients, hear from them and grow from them.

**Data**
- `client_renewals`: history of renewal decisions per client: previous date, outcome
  `renewed | ended`, new date and monthly value (renewed), note, who decided. RPC
  `record_renewal(client, outcome, new_date, new_value, note)` (owner/admin, AAL-checked,
  audited) moves `clients.renewal_date` and value forward, or ends the client. Job
  `job_renewal_reminders()` tells the client's team 30 and 7 days before a renewal date
  (`renewal.due`, once per date).
- `feedback_requests`: one open request per client with a question (default: how likely to
  recommend, 0–10), the answer (`score`, `comment`) and who answered. Team members with access
  ask; the client's portal users are notified (`feedback.requested`) and answer once through
  `answer_feedback(request, score, comment)`; the team is notified (`feedback.received`).
- `referrals`: a portal user refers a business (name, optional email and company, note).
  Status `new | contacted | won | lost`. Owners/admins are notified (`referral.received`),
  change the status and can convert it into a lead client (`convert_referral`).
- RLS: renewals readable by anyone with access to the client, written only by the RPC.
  Feedback readable by the team with access and the client's portal users. Referrals
  readable by the team with access to the referring client and its portal users; inserted
  only by the client's portal users; updated by owners/admins (status only).

**UI**
- Renewals page: overdue and next 90 days, record an outcome (owner/admin), recent decisions.
- Feedback page: NPS for the last 12 months, responses, "Ask for feedback".
- Referrals page: list, status, convert to lead.
- Portal: Feedback (answer, past answers) and "Refer a business" (form and your referrals).

**Tests:** pgTAP isolation for the three tables, the RPCs, the one-open-request rule, the
reminder job and the referral guard; unit tests for NPS maths; E2E renew → feedback ask and
answer → referral submit and convert; axe on the new pages.

---

### PHASE 13 — Platform admin console (added after Phase 12)

Not from §12: a console for the people who run One Two One.

**Data**
- `platform_admins` (user id): added by SQL only, never through the app; no API access.
- `platform_audit_logs`: append-only log of what platform admins did (including opening a
  workspace's detail page); plain ids so it outlives deleted users and workspaces.
- `workspaces.suspended_at` / `suspended_reason`. A suspended workspace is closed to its team
  and its portal users: the RLS helpers (`is_member`, `has_role`, `can_access_client`,
  `is_portal_user_for`, `is_portal_user_in_workspace`) also require the workspace not to be
  suspended, so the lockout holds for direct API calls. `my_suspension(slug)` tells a member
  or portal user why.
- Console functions (security definer, no service role): every one calls `platform_guard()`
  (platform admin, and always AAL2 — two-factor is mandatory for staff). Reads:
  `platform_overview`, `platform_workspaces(search)`, `platform_workspace(id)`,
  `platform_users(search)`, `platform_audit`. Writes, all logged: `platform_set_plan(ws, plan,
  note)`, `platform_suspend(ws, reason)`, `platform_unsuspend(ws)`. Only metadata and counts
  are returned, never client content.

**UI** (`/admin`, outside any workspace; non-admins get a 404, admins without two-factor are
sent to set it up)
- Overview: workspaces, users, sign-ups, plans, last run of each job, email queue.
- Workspaces: search; detail with plan, usage, members, recent actions; change plan;
  suspend / lift suspension.
- Users: search, sign-in, two-factor and memberships.
- Log: what platform admins did.
- Members and portal users of a suspended workspace see a plain "suspended" page.

**Tests:** pgTAP for access (non-admin, admin without AAL2), no client content, logging,
plan change, suspension lockout for team and portal (and that other workspaces are
unaffected); E2E admin sets up two-factor, suspends and lifts a workspace while its owner sees
the notice; axe on the console.

---

## 12. LATER PHASES (design for them, do not build)

Automated client reports, time and profit tracking, warnings, and renewal, feedback and
referral tools were built as Phases 8–12.

Leave clean seams, not code:
- **Email, calendar, WhatsApp integrations** — adapters folder pattern;
  `activities.source` enum already includes `email|calendar|whatsapp`.
- **AI meeting summaries / follow-up drafts** — `activities.kind = 'meeting'`.
- **White-labelling** — `workspaces`
  branding + custom domain column reserved (nullable, unused).

---

## 13. DONE WHEN (golden path, automated in Playwright)

1. Owner signs up, verifies email, creates workspace "Northwind Test".
2. Invites a member; member accepts.
3. Adds client "Acme Bakery" + decision-maker contact.
4. Sends intake; contact completes it in the portal and uploads a file.
5. Creates and sends a proposal; contact signs; locked PDF exists.
6. Project created from template; member completes tasks.
7. Deliverable passes internal QC, is shared, and the client approves it.
8. Invoice sent; partial then full payment recorded; status Paid.
9. Client portal shows only Acme Bakery's data; a second client's portal
   user and a second workspace's owner cannot read any of it (API + UI).

---

## 14. QUALITY RULES

- Working code only: no placeholder features, no dead buttons, no TODOs in
  shipped paths (TODOs allowed only in `docs/LATER.md`).
- Migrations, fictional seed data, `.env.example`, README in every phase.
- After each phase: run all tests, then write the Phase Report (§16).
- Tenant isolation is tested for every new table **in the same phase**.
- If a requirement is unclear, state the assumption in
  `docs/ASSUMPTIONS.md` and continue.
- Prefer boring, well-documented solutions; justify any new dependency
  in one line in `docs/ARCHITECTURE.md`.

---

## 15. `.env.example` (minimum)

```
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=            # server only
EMAIL_PROVIDER=console                # console | resend
RESEND_API_KEY=
EMAIL_FROM="One Two One <no-reply@example.com>"
PAYMENTS_PROVIDER=manual              # manual | stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
RATE_LIMIT_PROVIDER=postgres          # postgres | upstash
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
CRON_SECRET=                          # long random string
SENTRY_DSN=                           # optional
```

---

## 16. PHASE REPORT TEMPLATE (append to `docs/PHASE-REPORTS.md`)

```
## Phase N — <name> — <date>
Commands run: typecheck / lint / unit / pgTAP / e2e — results with counts
What works (user-visible):
- ...
What is missing / deferred (and why):
- ...
Assumptions made this phase:
- ...
Security notes (new policies, service-role uses, new audit events):
- ...
Known issues / risks:
- ...
Next phase starts with:
- ...
```

---

**Start with Phase 0, then Phase 1 now.**
