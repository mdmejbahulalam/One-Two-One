# One Two One

Multi-tenant client management SaaS for SEO and digital marketing agencies (1–25 people):
lead → intake → proposal → e-signature → project → approvals → invoice → report → renewal.

The full build spec is in [`docs/MASTER-PROMPT.md`](docs/MASTER-PROMPT.md). Progress per phase is in
[`docs/PHASE-REPORTS.md`](docs/PHASE-REPORTS.md).

## Stack

Next.js 16 (App Router, RSC, Server Actions) · TypeScript strict · Tailwind CSS 4 · shadcn/ui on Radix ·
Supabase (Postgres 17, Auth, Storage, RLS) · Zod · Vitest · pgTAP · Playwright. Exact versions are pinned in
`package.json`.

## Local setup

Requirements: Node ≥ 22, pnpm (`npm i -g pnpm`), and **Docker** (for the local Supabase stack).

```bash
pnpm install
pnpm db:start                 # supabase start (Docker): Postgres, Auth, Storage, Inbucket
pnpm db:reset                 # apply all migrations + supabase/seed.sql on a clean database
cp .env.example .env.local    # then fill the values from `pnpm exec supabase status`
pnpm dev                      # http://localhost:3000
```

Supabase Auth emails (sign-up confirmation, password reset) appear in the local mail UI
(`supabase status` → Mailpit URL, usually http://127.0.0.1:54324). Team invitations go through the
app's email adapter: with `EMAIL_PROVIDER=console` they are printed in the server log (and appended to
`EMAIL_CAPTURE_FILE` if set).

First run: open http://localhost:3000/signup, confirm the email from Mailpit, and create a workspace — or
sign in with a seed login below. Settings → Team invites people; the Free plan has one seat, so use a seed
workspace (Pro) or change the plan in the database to try invitations.

### Scripts

| Script                  | What it does                                                                 |
| ----------------------- | ---------------------------------------------------------------------------- |
| `pnpm dev` / `build`    | Next.js dev server / production build                                        |
| `pnpm typecheck`        | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`)                          |
| `pnpm lint`             | ESLint (next + typescript-eslint strict-type-checked), zero warnings         |
| `pnpm test`             | Vitest unit tests (`src/**/*.test.ts`)                                       |
| `pnpm test:rls`         | pgTAP tests via `supabase test db` (needs the Docker stack)                  |
| `pnpm test:rls:local`   | Same pgTAP suite on an embedded Postgres — **no Docker needed** (see below)  |
| `pnpm db:check-rls`     | Fails if any `public` table lacks RLS (embedded Postgres)                    |
| `pnpm test:integration` | Cross-tenant checks over the Supabase API as real seed users (needs stack)   |
| `pnpm test:e2e`         | Playwright + axe (runs `pnpm start`; build first). Auth flows need the stack |
| `pnpm db:reset`         | Re-create the local database from migrations + seed                          |
| `pnpm db:types`         | Regenerate `src/lib/supabase/types.ts` from the local stack                  |
| `pnpm plan:set`         | Operator script: set a workspace's plan (manual billing; service role env)   |

### Without Docker

`pnpm test:rls:local` starts a throw-away Postgres 17 (`embedded-postgres`), installs a small Supabase
compatibility layer (`auth`/`storage` schemas, roles, `auth.uid()`), applies every migration and the seed,
and runs the pgTAP files in `supabase/tests`. If the real pgTAP extension is not installed, a minimal
compatible subset (`supabase/tests/_local/pgtap_shim.sql`) is loaded. CI always uses the real Supabase stack
and real pgTAP.

## Seed logins (local only — fictional data)

All seed users have the password `Password123!`. Never use these outside local development.

| Workspace            | Email                    | Role                         |
| -------------------- | ------------------------ | ---------------------------- |
| Northwind Search Co. | owner@northwind.test     | owner                        |
| Northwind Search Co. | admin@northwind.test     | admin                        |
| Northwind Search Co. | mia@northwind.test       | member (Acme, Lumen, Willow) |
| Northwind Search Co. | leo@northwind.test       | member (Harbor, Pine Street) |
| Northwind — portal   | portal@acmebakery.test   | client (Acme Bakery)         |
| Northwind — portal   | portal@lumendental.test  | client (Lumen Dental)        |
| Northwind — portal   | portal@harborbikes.test  | client (Harbor Bikes)        |
| Bluepeak Digital     | owner@bluepeak.test      | owner                        |
| Bluepeak Digital     | sam@bluepeak.test        | member (Quarry Coffee)       |
| Bluepeak — portal    | portal@quarrycoffee.test | client (Quarry Coffee)       |

## Docs

`docs/ARCHITECTURE.md`, `docs/SITEMAP.md`, `docs/SCHEMA.md`, `docs/RLS.md`, `docs/DESIGN-SYSTEM.md`,
`docs/ASSUMPTIONS.md`, `docs/LATER.md`, `docs/PHASE-REPORTS.md`, `docs/DEPLOYMENT.md` (production setup, smoke test, rollback).
