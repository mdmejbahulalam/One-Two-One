# Deployment guide

How to run ONE TWO ONE in production on **Supabase** (database, auth, storage) and **Vercel**
(app and crons), with **Resend** for email and, optionally, **Stripe** for SaaS billing and
client invoice payments. Work through the sections in order. Every value named here is listed
in `.env.example` with a comment.

> Never paste the Supabase service-role key, Stripe secret key or `CRON_SECRET` into chat,
> tickets or the browser. Set them only in the Vercel and Supabase dashboards.

## 1. Supabase

1. **Create the project** at [supabase.com/dashboard](https://supabase.com/dashboard): pick a
   region close to your users and a strong database password (store it in your password
   manager; the app never needs it).
2. **Link and push the migrations** from a clean checkout of `main`:

   ```bash
   pnpm install
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <project-ref>
   pnpm exec supabase db push
   ```

   This applies every file in `supabase/migrations/` in order, including the private `files`
   storage bucket and its policies (`0014_storage.sql`, `0017_phase2_team.sql`). Do **not**
   load `supabase/seed.sql` in production; it is fictional demo data.

3. **Auth → URL configuration**
   - Site URL: `https://<your-domain>`
   - Redirect URLs: `https://<your-domain>/**` and, for previews,
     `https://*-<your-team>.vercel.app/**`
4. **Auth → Providers → Email**: enable email sign-up, keep **Confirm email** on, and set
   **Secure email change** on.
5. **Auth → SMTP**: enable custom SMTP with your Resend SMTP credentials (host
   `smtp.resend.com`, port 465, user `resend`, password = a Resend API key) and the same
   sender as `EMAIL_FROM`. Supabase's built-in mailer is for testing only.
6. **Auth → Multi-factor**: enable **TOTP** (enroll and verify). Workspaces can then require
   2FA, and billing, role changes, exports and deletion require AAL2 when a user has enrolled.
7. **Auth → Rate limits**: keep the defaults or lower them; the app adds its own limits
   (sign-in 5/min, sign-up 3/h, and others listed in `docs/ARCHITECTURE.md`).
8. **Project settings → API**: copy the project URL and the anon key for the next section.
   Copy the service-role key directly into Vercel (never into a file in the repository).
9. **Check** with the advisors: Dashboard → Advisors → Security and Performance should show no
   errors (RLS is enabled and forced on every table; `pnpm db:check-rls` verifies this in CI).

### Platform admins (Phase 13)

The console at `/admin` is closed until someone is made a platform admin. Sign up in the app
first, then run this in the Supabase SQL editor with your own sign-in email:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'you@example.com';
```

Open `/admin`; you will be asked to set up two-factor before the console loads. Remove an
admin with `delete from public.platform_admins where user_id = '…';`.

## 2. Vercel

1. **Import the repository** in Vercel (framework preset: Next.js; install command
   `pnpm install`; build command `pnpm build`). Node 22 or later.
2. **Environment variables** (Production and Preview), from `.env.example`:

   | Variable                                     | Value                                                                  |
   | -------------------------------------------- | ---------------------------------------------------------------------- |
   | `NEXT_PUBLIC_APP_URL`                        | `https://<your-domain>` (Preview: the preview URL or a staging domain) |
   | `NEXT_PUBLIC_SUPABASE_URL`                   | Supabase project URL                                                   |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY`              | Supabase anon key                                                      |
   | `SUPABASE_SERVICE_ROLE_KEY`                  | Supabase service-role key (server only)                                |
   | `EMAIL_PROVIDER`                             | `resend`                                                               |
   | `RESEND_API_KEY`                             | Resend API key                                                         |
   | `EMAIL_FROM`                                 | `Your Agency <no-reply@mail.your-domain>` (verified domain)            |
   | `PAYMENTS_PROVIDER`                          | `manual` or `stripe` (see section 3)                                   |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | when `PAYMENTS_PROVIDER=stripe`                                        |
   | `STRIPE_PRICE_PRO`, `STRIPE_PRICE_AGENCY`    | optional, Stripe Price ids for online plan changes                     |
   | `RATE_LIMIT_PROVIDER`                        | `postgres` (default) or `upstash` with its two variables               |
   | `CRON_SECRET`                                | a random string of 32+ characters, e.g. `openssl rand -hex 32`         |
   | `SENTRY_DSN`                                 | optional; server errors are then also sent to Sentry                   |
   | `SUPPORT_EMAIL`                              | optional; the "Contact us" address on Billing                          |

   Leave `EMAIL_CAPTURE_FILE` unset outside development and CI. The app refuses to start if a
   required variable is missing or malformed (`src/lib/env.ts`), so a bad deploy fails fast.

3. **Crons**: `vercel.json` already declares the jobs (overdue invoices, recurring invoices,
   reminders, email outbox, purge, exports). Vercel sends `Authorization: Bearer $CRON_SECRET`
   automatically once `CRON_SECRET` is set. The 5- and 10-minute schedules need a Vercel plan
   that allows sub-daily crons; on a plan that allows only daily crons, change the schedules
   (emails and exports then wait for the next run). Check **Settings → Cron Jobs** after the
   first production deploy.
4. **Domain**: add your domain under **Settings → Domains** and update `NEXT_PUBLIC_APP_URL`
   and the Supabase Site URL to match.
5. **Function region**: set it next to the Supabase region (Settings → Functions).

## 3. Stripe (optional)

With `PAYMENTS_PROVIDER=manual` there is no Stripe at all: Billing shows "Contact us", plans are
changed with `pnpm plan:set <workspace-slug> <free|pro|agency>` from an operator machine with
`NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in its environment, and client
invoices are marked paid with **Record payment**.

For online payments:

1. **Products and prices** (placeholders until you decide pricing): create products "Pro" and
   "Agency", each with a recurring monthly price. Put the Price ids in `STRIPE_PRICE_PRO` and
   `STRIPE_PRICE_AGENCY`. Plan limits live in `src/config/plans.ts` and the `plans` table.
2. **Customer portal** (Settings → Billing → Customer portal): allow updating payment methods,
   switching between the Pro and Agency prices, and cancelling. Cancelling returns the workspace
   to Free at period end; nothing is deleted, new creates over the Free limits are blocked.
3. **Webhook endpoint**: `https://<your-domain>/api/webhooks/stripe` with events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
4. Test in Stripe test mode first (test keys, test card `4242 4242 4242 4242`), then switch the
   Vercel variables to live keys.

## 4. Resend (email)

1. Add and verify a sending domain, ideally a subdomain such as `mail.your-domain`.
2. Add the DNS records Resend shows:
   - **SPF**: the `TXT` record including `amazonses.com` on the sending subdomain,
   - **DKIM**: the `resend._domainkey` `TXT`/`CNAME` records,
   - **DMARC**: `_dmarc.your-domain TXT "v=DMARC1; p=none; rua=mailto:dmarc@your-domain"`
     to start, then move to `p=quarantine` once reports are clean.
3. Create an API key with "Sending access" only and set `RESEND_API_KEY`.
4. Use the same domain for Supabase Auth SMTP (section 1.5) so sign-up and portal links come
   from the same sender.

## 5. Smoke test (after every production deploy)

Run through this on the deployed URL with a throwaway account.

- [ ] `/` loads; response headers include `Content-Security-Policy` with a nonce,
      `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.
- [ ] Sign up, receive the confirmation email (check SPF/DKIM pass in the email headers),
      create a workspace.
- [ ] Invite a second address; accept; the member cannot open Settings → Team.
- [ ] Create a client and a contact; send intake; open the portal link; upload a PDF; download
      it again from the agency side.
- [ ] Send a proposal; sign it in the portal; the signed PDF downloads.
- [ ] Create, send and record payment on an invoice; with Stripe, pay one in test mode and see
      it marked paid by the webhook.
- [ ] Settings → Billing shows the plan and usage (owner only).
- [ ] Settings → Data: request an export; within 10 minutes the email arrives and the ZIP
      downloads.
- [ ] Vercel → Cron Jobs: every job's last run is 200; `jobs_runs` has `succeeded` rows.
- [ ] Vercel → Logs: JSON log lines, no email addresses or names in them; Sentry (if set)
      receives a test error.
- [ ] Supabase → Advisors: no security errors.

## 6. Rollback

- **App**: Vercel → Deployments → pick the last good deployment → **Instant Rollback**. This
  is immediate and does not touch the database.
- **Database**: migrations are forward-only. Never edit or delete an applied migration. To undo
  a change, write a new compensating migration (for example `0024_revert_x.sql` that drops a
  column or restores a function), test it with `pnpm test:rls:local` and in CI, then
  `supabase db push`. Roll the app back first if the new code depends on the schema you are
  reverting.
- **Data**: enable Point-in-Time Recovery (Supabase Pro) for production; deleted workspaces are
  hard-deleted 7 days after the owner's request and cannot be restored by the app.
- **Secrets**: if a key leaks, rotate it in its dashboard (Supabase service role / JWT secret,
  Stripe, Resend, `CRON_SECRET`), update Vercel, and redeploy.

## Exit gate

Section 13 of the master prompt (the golden path) must pass on a Vercel preview against a
fresh Supabase project. The automated spec (`tests/e2e/golden-path.spec.ts`) runs in CI against
a fresh local Supabase stack on every push; it reads emailed links from the local mail capture
and Mailpit, so it cannot read a preview's email. On the preview, walk the same steps by hand
with the smoke-test checklist above (sign-up through paid invoice, then the isolation checks
with a second client contact and a second account), using a dedicated test project, never
production.
