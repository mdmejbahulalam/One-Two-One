# Assumptions

One line each, with the phase in which the assumption was made.

- [P0] Next.js 16.5.3 is the latest stable. Its scaffold enables `cacheComponents`; it is **disabled** because the agency app and portal are per-user and per-request (every page reads the session), so a static shell adds complexity without benefit. Revisit for marketing pages.
- [P0] Next.js 16 renamed `middleware.ts` to `proxy.ts`; the spec's "middleware" means `src/proxy.ts`.
- [P0] Node 24 in CI (local machine runs Node 26). `engines.node >= 22`.
- [P0] Fonts ship as variable WOFF2 (one file each for Geist and Geist Mono, weight axis 400–600) converted from the designhub TTFs; one variable file is smaller than three static weights.
- [P0] Satoshi (marketing headings) is deferred: Phase 0/1 have no marketing pages beyond `/`. Geist is used for headings until the FFL licence is reviewed (Phase 2).
- [P0] Supabase CLI 3.x uses `supabase/config.jsonc` (not `config.toml`). Email confirmations and TOTP MFA are enabled there; the storage file limit is 25 MiB.
- [P0] Static security headers live in `next.config.ts`; the nonce-based CSP will be added per request in `src/proxy.ts` in Phase 2 (it needs a per-request nonce).
- [P0] The development machine has no Docker. `supabase start`/`supabase test db` therefore run in CI; locally the same migrations and pgTAP files run on `embedded-postgres` with a Supabase compatibility layer (`pnpm test:rls:local`).
- [P0] `@tanstack/react-table` resolved to v9 (latest stable). If v9 APIs block Phase 2's DataTable, pin v8 and record it here.
- [P1] Migrations 0005–0012 follow the §7 groups: `crm`, `content`, `onboarding`, `sales`, `delivery`, `scope_money`, `comms_ops`, `saas`. A `0016_hardening.sql` (revoke all from `anon`; no direct writes by `authenticated` on server-only tables) was added after 0015.
- [P1] `client_assignments` lives in `0005_crm.sql`, not `0003_tenancy.sql`, because it references `clients`, which is created in 0005.
- [P1] RLS helpers live in an `app` schema that PostgREST does not expose. RPCs that the browser calls (Phase 2+) will be thin `public` functions that call into `app`.
- [P1] The full-text column is named `search_vector` (generated, `simple` config so names in any language match), with a GIN index; trigram indexes cover client, contact and project names.
- [P1] `audit_logs.workspace_id` is nullable so platform-level events (sign-in failures, account deletion) can be recorded; only rows with a workspace are visible, to owner/admin.
- [P1] Trigger order: Postgres fires same-event triggers alphabetically, so triggers that need the inherited `workspace_id` (numbering, plan limits) are named `*_zz_*`.
- [P1] Cross-tenant inserts on child tables fail with a generic `42501 FORBIDDEN` (not a validation error) so the error does not reveal whether the parent id exists.
- [P1] Members may see `clients.monthly_value_minor` and `projects.budget_minor` on assigned clients; §6 forbids members only "financial data" (invoices/payments). Revisit if agencies want MRR hidden (column-level view in Phase 3).
- [P1] Portal users can read their own client row, including `monthly_value_minor`. Phase 5 portal queries select explicit columns; a `portal_clients` view may replace direct access then.
- [P1] Portal UPDATE policies on `file_requests` and `form_responses` allow any column change while the row is open/draft; Phase 3 replaces them with narrow RPCs.
- [P1] Seed workspaces are upgraded to the `pro` plan before members are added, because the free plan allows one member.
- [P1] Locally, pgTAP runs through a small shim (`supabase/local/pgtap_shim.sql`) when the real extension is missing; CI runs real pgTAP via `supabase test db`. Both use the same test files.
- [P1] The spec's `--accent-hover` (#7D66D9) fails 4.5:1 with white text (4.40:1); it is now violet8 #6550B9 (6.17:1). White text on `--danger-solid` fails (3.87:1), so destructive buttons use `--danger-bg` + `--danger`, and solid danger fills carry `--on-danger-solid` text. A `--border-control` token (slate9, ≥ 3.40:1) was added for form-control boundaries.
- [P1] Remaining devDependency ranges (`typescript`, `eslint`, `@types/*`) are now pinned to exact versions, per §3.
