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
