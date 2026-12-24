# Later (not in Version 1)

Seams are designed in; no code is built for these yet. TODOs live only in this file.

- **Automated client reports** — a `reports` table (workspace_id, client_id, period_start, period_end, status, file_id, sent_at); deliverables already support report files.
- **Email / calendar / WhatsApp integrations** — adapter folders under `src/lib/adapters/*`; `activity_source` enum already includes `email`, `calendar`, `whatsapp`.
- **Time to invoice** — turn unbilled billable time into invoice lines and mark entries invoiced (`time_entries` would gain `invoice_id`); lock invoiced entries.
- **Time tracking extras** — currency conversion when a project's currency differs from the workspace's cost-rate currency; timesheet approval; reminders for empty days.
- **Warnings** (late payment, slow replies, scope creep) — computed from `activities`, `change_request_events` and `payments` timestamps.
- **AI meeting summaries / follow-up drafts** — `activity_kind` includes `meeting`.
- **Renewal, feedback, referral tools; white-labelling** — `workspaces.custom_domain` column reserved (nullable, unused).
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
