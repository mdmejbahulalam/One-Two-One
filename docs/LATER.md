# Later (not in Version 1)

Seams are designed in; no code is built for these yet. TODOs live only in this file.

- **Report extras** — send monthly reports automatically without review; weekly or quarterly schedules; charts; ranking and traffic data from SEO tools (needs integrations); a branded email with the PDF attached instead of a portal link; let members create reports for their clients without the money sections.
- **Email / calendar / WhatsApp integrations** — adapter folders under `src/lib/adapters/*`; `activity_source` enum already includes `email`, `calendar`, `whatsapp`.
- **Time billing extras** — bill several projects at once; bill from the timesheet; per-member billable rates.
- **Time tracking extras** — currency conversion when a project's currency differs from the workspace's cost-rate currency; timesheet approval; reminders for empty days.
- **Warning extras** — notify or email a digest when a warning appears; un-snooze from the UI; per-client thresholds; warnings from email/calendar integrations.
- **AI meeting summaries / follow-up drafts** — `activity_kind` includes `meeting`.
- **White-labelling** — `workspaces.custom_domain` column reserved (nullable, unused).
- **Renewal, feedback and referral extras** — renewal proposals generated from the current contract; automatic feedback requests (for example after a project closes or every quarter); feedback trends per client and team member; referral rewards or discounts; a public referral link for people without portal access; e-signature of renewals.
- **Orphaned storage objects** — if a `files` row cannot be written after an upload (for example the plan's storage limit), the object may stay in the bucket; a cleanup job compares bucket paths with `files.storage_path`.
- **Server-side pagination for very large client lists** — the list loads up to 2,000 clients; beyond that, page and sort in SQL.
- **Unicode font in signed PDFs** — embed a font (for example Noto Sans) so non-Latin-1 names print correctly; the web view already does.
- **Proposal versions and e-mail reminders** — keep a history of sent versions and remind clients about unsigned contracts.
- **Threaded replies and per-deliverable comments** — `messages.parent_id` exists; the UI shows one thread per client.
- **Several clients per portal user** — a portal user with access to two clients of the same agency sees the oldest one; add a client switcher.
- **Credit notes and discounts** — negative invoice lines are refused; a `credit_notes` table linked to invoices and payments.
- **Stripe refunds and disputes** — the webhook records `checkout.session.completed` only; handle `charge.refunded` / `charge.dispute.created` as negative adjustments.
- **Per-client reminder schedules and reminder email preview** — reminders use the workspace's days for every client.
- **Multi-currency dashboard totals** — unpaid total and MRR assume the workspace currency.
- **Exports bigger than 25 MB** — the `files` bucket caps objects at 25 MB; give exports their own bucket with a higher limit, and stream the ZIP instead of building it in memory.
- **File contents in the export** — the export lists files in a manifest; add an option that copies the objects into the archive.
- **Proration preview and invoices list on Billing** — plan changes after the first one happen in Stripe's Customer Portal.
- **Stripe cancellation on workspace deletion** — cancel an active subscription automatically when the purge deletes a workspace.
- **Cursor pagination everywhere** — the clients table (virtualised, 2,000 rows), client activity and messages (latest 200) still load a window instead of pages.
- **Full keyboard-only golden path** — extend the keyboard spec from client creation to the portal and invoicing steps.
- **Platform admin extras** — add/remove platform admins from the console (with a second admin's approval), impersonation for support (read-only, time-limited, logged and shown to the workspace), email the workspace owner on suspension, and charts of sign-ups and revenue over time.
