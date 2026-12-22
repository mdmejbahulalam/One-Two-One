# Later (not in Version 1)

Seams are designed in; no code is built for these yet. TODOs live only in this file.

- **Automated client reports** — a `reports` table (workspace_id, client_id, period_start, period_end, status, file_id, sent_at); deliverables already support report files.
- **Email / calendar / WhatsApp integrations** — adapter folders under `src/lib/adapters/*`; `activity_source` enum already includes `email`, `calendar`, `whatsapp`.
- **Time & profit tracking** — `tasks.estimate_minutes` exists; no UI.
- **Warnings** (late payment, slow replies, scope creep) — computed from `activities`, `change_request_events` and `payments` timestamps.
- **AI meeting summaries / follow-up drafts** — `activity_kind` includes `meeting`.
- **Renewal, feedback, referral tools; white-labelling** — `workspaces.custom_domain` column reserved (nullable, unused).
