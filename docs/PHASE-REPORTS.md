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
