# Row Level Security

Every table in `public` has RLS **enabled and forced** (`supabase/checks/rls_coverage.sql`
fails CI otherwise). Policies only ever target the `authenticated` role; `anon` has no
privileges on any table (`0016_hardening.sql`). The service role bypasses RLS and is
used only in the places listed in [ARCHITECTURE.md](ARCHITECTURE.md#service-role).

This file lists **every** policy (133) with a one-line reason. It was generated from
`pg_policies` on a freshly migrated database, so names and expressions match the
migrations exactly. Regenerate it when policies change.

## Principles

1. **Tenant first.** Every team policy starts with `app.is_member(workspace_id)`; every
   portal policy starts with `app.is_portal_user_for(client_id)`. `workspace_id` and
   `client_id` on child rows are copied from the parent by the `app.inherit_scope`
   trigger, so a caller can never place a row in another tenant by lying about ids.
2. **Members see assigned clients only.** `app.can_access_client` is true for owner/admin
   of the client's workspace, or a member assigned through `client_assignments`, and is
   false for trashed clients.
3. **Portal users see their own client only**, and never rows with `visibility = 'internal'`
   or `internal_notes` (no portal policy exists).
4. **Financial tables have no member policy** (invoices, invoice_items, invoice_schedules,
   payments, subscriptions, usage_counters).
5. **Append-only tables** (audit_logs, approvals, signatures, change_request_events,
   payments) have no UPDATE/DELETE policies _and_ a trigger that raises on UPDATE/DELETE/
   TRUNCATE, so even the owner cannot rewrite history (`0013_append_only.sql`).
6. **Unknown → forbidden.** Cross-tenant inserts fail with a generic `42501 FORBIDDEN`
   whether the parent row does not exist or belongs to another tenant, so errors do not
   reveal which ids exist.

## Helper functions (`app` schema, not exposed over the API)

All are `security definer`, `stable`, `set search_path = ''`.

| Function                                                               | Returns true when                                                                                                                  |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `app.current_user_id()`                                                | — returns `auth.uid()`                                                                                                             |
| `app.is_member(ws)`                                                    | caller has any membership in `ws`                                                                                                  |
| `app.has_role(ws, roles[])`                                            | caller's role in `ws` is in `roles`                                                                                                |
| `app.can_access_client(client)`                                        | client not trashed and caller is owner/admin of its workspace or an assigned member                                                |
| `app.is_portal_user_for(client)`                                       | caller has an unrevoked `portal_access` row for `client`                                                                           |
| `app.is_portal_user_in_workspace(ws)`                                  | caller is a portal user of any client in `ws`                                                                                      |
| `app.client_workspace(client)`                                         | — returns the client's workspace id                                                                                                |
| `app.can_see_profile(user)`                                            | own profile; a teammate; a portal user of a client the caller can access; or, for a portal user, the agency team of that workspace |
| `app.portal_can_see_form(form, version?)`                              | a form response for the caller's client uses that form (version)                                                                   |
| `app.proposal_is_draft`, `app.invoice_is_draft`, `app.project_is_live` | parent row state checks used by child policies                                                                                     |
| `app.can_upload_object(path)`                                          | storage path is `{ws}/{client}/{file}` and the caller may write files for that client                                              |
| `app.aal_ok()`                                                         | the session is AAL2, or the caller has no verified MFA factor (sensitive changes need step-up when MFA is enrolled)                |
| `app.try_uuid(text)`                                                   | — casts to uuid, or null when the text is not one (storage paths)                                                                  |

## Tables with no policies (server-only)

| Table                | Why                                                                          |
| -------------------- | ---------------------------------------------------------------------------- |
| `email_outbox`       | Written and drained by server jobs (service role); never read by users.      |
| `jobs_runs`          | Cron bookkeeping, service role only.                                         |
| `rate_limit_hits`    | Postgres rate-limiter storage, service role only.                            |
| `workspace_counters` | Only touched by the numbering trigger (`app.next_number`, security definer). |

In addition, `authenticated` has INSERT/UPDATE/DELETE revoked on `audit_logs`,
`usage_counters`, `subscriptions` and `plans`: those are written only by triggers,
webhooks or the service role.

## Policies by table

### `activities`

| Policy                     | Command | Reason                                                                              |
| -------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `activities_delete_author` | DELETE  | Authors (or owner/admin) may remove activity entries on accessible clients.         |
| `activities_insert_team`   | INSERT  | Team logs activity only on clients it can access.                                   |
| `activities_select_portal` | SELECT  | Portal sees only activity marked client-visible; internal activity never matches.   |
| `activities_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |
| `activities_update_author` | UPDATE  | Only the author (or owner/admin) edits an activity entry.                           |

<details><summary>Expressions</summary>

```sql
-- activities_delete_author (DELETE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((created_by = ( SELECT auth.uid() AS uid)) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
-- activities_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- activities_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility)))
-- activities_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- activities_update_author (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((created_by = ( SELECT auth.uid() AS uid)) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `approvals`

| Policy                    | Command | Reason                                                                              |
| ------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `approvals_select_portal` | SELECT  | Portal sees approvals of its own client (append-only, inserted via server).         |
| `approvals_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |

<details><summary>Expressions</summary>

```sql
-- approvals_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
-- approvals_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `audit_logs`

| Policy                    | Command | Reason                                                                                  |
| ------------------------- | ------- | --------------------------------------------------------------------------------------- |
| `audit_logs_select_admin` | SELECT  | Audit log is owner/admin only (§6); platform-level rows (null workspace) are invisible. |

<details><summary>Expressions</summary>

```sql
-- audit_logs_select_admin (SELECT)
using (((workspace_id IS NOT NULL) AND app.has_role(workspace_id, '{owner,admin}'::member_role[])))
```

</details>

### `change_request_events`

| Policy                                | Command | Reason                                                                              |
| ------------------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `change_request_events_select_portal` | SELECT  | Portal sees the history of its own client's change requests.                        |
| `change_request_events_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |

<details><summary>Expressions</summary>

```sql
-- change_request_events_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
-- change_request_events_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `change_requests`

| Policy                          | Command | Reason                                                                              |
| ------------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `change_requests_insert_portal` | INSERT  | Client may raise an open request for their own client only, as themselves.          |
| `change_requests_insert_team`   | INSERT  | Team raises open requests on accessible clients; decisions go through owner/admin.  |
| `change_requests_select_portal` | SELECT  | Portal user sees only their own client's rows.                                      |
| `change_requests_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |
| `change_requests_update_admin`  | UPDATE  | Only owner/admin decide (approve/reject) change requests (§6).                      |
| `change_requests_update_member` | UPDATE  | Members may edit or withdraw an open request but never approve it.                  |

<details><summary>Expressions</summary>

```sql
-- change_requests_insert_portal (INSERT)
with check ((app.is_portal_user_for(client_id) AND (requested_by_kind = 'client'::requester_kind) AND (requested_by = ( SELECT auth.uid() AS uid)) AND (status = 'open'::change_request_status)))
-- change_requests_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (requested_by_kind = 'team'::requester_kind) AND (status = 'open'::change_request_status)))
-- change_requests_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
-- change_requests_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- change_requests_update_admin (UPDATE)
using ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
-- change_requests_update_member (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = 'open'::change_request_status)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = ANY (ARRAY['open'::change_request_status, 'withdrawn'::change_request_status]))))
```

</details>

### `checklist_items`

| Policy                 | Command | Reason                                                                                                |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `checklist_items_team` | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- checklist_items_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `checklist_templates`

| Policy                            | Command | Reason                                                   |
| --------------------------------- | ------- | -------------------------------------------------------- |
| `checklist_templates_select`      | SELECT  | Every member of the workspace can read it.               |
| `checklist_templates_write_admin` | ALL     | Templates are workspace configuration: owner/admin only. |

<details><summary>Expressions</summary>

```sql
-- checklist_templates_select (SELECT)
using (app.is_member(workspace_id))
-- checklist_templates_write_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `checklists`

| Policy            | Command | Reason                                                                                                |
| ----------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `checklists_team` | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- checklists_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `client_assignments`

| Policy                      | Command | Reason                                                                                       |
| --------------------------- | ------- | -------------------------------------------------------------------------------------------- |
| `client_assignments_delete` | DELETE  | Only owner/admin unassign members.                                                           |
| `client_assignments_insert` | INSERT  | Only owner/admin assign members to clients.                                                  |
| `client_assignments_select` | SELECT  | Members see assignments only for clients they can access (no leak of unassigned client ids). |

<details><summary>Expressions</summary>

```sql
-- client_assignments_delete (DELETE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- client_assignments_insert (INSERT)
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- client_assignments_select (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `client_tags`

| Policy             | Command | Reason                                                                                                |
| ------------------ | ------- | ----------------------------------------------------------------------------------------------------- |
| `client_tags_team` | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- client_tags_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `clients`

| Policy                  | Command | Reason                                                                                       |
| ----------------------- | ------- | -------------------------------------------------------------------------------------------- |
| `clients_insert_admin`  | INSERT  | Only owner/admin create clients (§6 "create clients: owner/admin").                          |
| `clients_select_portal` | SELECT  | Portal user sees only their own client row.                                                  |
| `clients_select_team`   | SELECT  | Owner/admin see all clients including Trash; members see only assigned, non-deleted clients. |
| `clients_update_admin`  | UPDATE  | Owner/admin edit any client, including restoring from Trash.                                 |
| `clients_update_member` | UPDATE  | Members edit assigned, non-deleted clients only.                                             |

<details><summary>Expressions</summary>

```sql
-- clients_insert_admin (INSERT)
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- clients_select_portal (SELECT)
using (app.is_portal_user_for(id))
-- clients_select_team (SELECT)
using ((app.is_member(workspace_id) AND (app.has_role(workspace_id, '{owner,admin}'::member_role[]) OR ((deleted_at IS NULL) AND app.can_access_client(id)))))
-- clients_update_admin (UPDATE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- clients_update_member (UPDATE)
using (((deleted_at IS NULL) AND app.can_access_client(id)))
with check (((deleted_at IS NULL) AND app.can_access_client(id)))
```

</details>

### `contacts`

| Policy                   | Command | Reason                                                                                    |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------- |
| `contacts_insert_team`   | INSERT  | Team adds contacts to clients it can access.                                              |
| `contacts_select_portal` | SELECT  | Portal sees its own client's live contacts.                                               |
| `contacts_select_team`   | SELECT  | Team sees contacts of accessible clients; soft-deleted rows only for owner/admin (Trash). |
| `contacts_update_team`   | UPDATE  | Team edits contacts of accessible clients (soft delete is an update).                     |

<details><summary>Expressions</summary>

```sql
-- contacts_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- contacts_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (deleted_at IS NULL)))
-- contacts_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((deleted_at IS NULL) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
-- contacts_update_team (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `contracts`

| Policy                    | Command | Reason                                                                              |
| ------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `contracts_select_portal` | SELECT  | Portal sees its own contracts once sent (never drafts).                             |
| `contracts_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |
| `contracts_write_admin`   | ALL     | Only owner/admin create, send or change contracts (members cannot send).            |

<details><summary>Expressions</summary>

```sql
-- contracts_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (status <> 'draft'::contract_status)))
-- contracts_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- contracts_write_admin (ALL)
using ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
```

</details>

### `deliverable_reviews`

| Policy                       | Command | Reason                                                                         |
| ---------------------------- | ------- | ------------------------------------------------------------------------------ |
| `deliverable_reviews_insert` | INSERT  | QC review is recorded as the current user; trigger forbids reviewing own work. |
| `deliverable_reviews_select` | SELECT  | Team sees QC history for accessible clients; never visible to portal.          |

<details><summary>Expressions</summary>

```sql
-- deliverable_reviews_insert (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (reviewer_id = ( SELECT auth.uid() AS uid))))
-- deliverable_reviews_select (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `deliverables`

| Policy                       | Command | Reason                                                                            |
| ---------------------------- | ------- | --------------------------------------------------------------------------------- |
| `deliverables_select_portal` | SELECT  | Portal sees deliverables only after they are shared (post-QC).                    |
| `deliverables_team`          | ALL     | Team works on deliverables; the state-machine trigger enforces QC before sharing. |

<details><summary>Expressions</summary>

```sql
-- deliverables_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (status = ANY (ARRAY['shared'::deliverable_status, 'approved'::deliverable_status, 'changes_requested'::deliverable_status])) AND app.project_is_live(project_id)))
-- deliverables_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `file_requests`

Portal users cannot update requests directly (0018): an upload fulfils a request only through `fulfil_file_request`, which checks the request is open and the file is one the user uploaded for the same client.

| Policy                        | Command | Reason                                                                                                |
| ----------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `file_requests_select_portal` | SELECT  | Portal sees its own client's non-cancelled file requests.                                             |
| `file_requests_team`          | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- file_requests_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (status <> 'cancelled'::file_request_status)))
-- file_requests_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `files`

| Policy                | Command | Reason                                                                                   |
| --------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `files_insert_portal` | INSERT  | Client uploads are always client-visible, attributed to themselves, on their own client. |
| `files_insert_team`   | INSERT  | Team uploads files to accessible clients.                                                |
| `files_select_portal` | SELECT  | Portal sees only client-visible, non-deleted files of its own client.                    |
| `files_select_team`   | SELECT  | Team sees files of accessible clients; soft-deleted rows only for owner/admin (Trash).   |
| `files_update_team`   | UPDATE  | Team edits metadata / soft-deletes files of accessible clients.                          |

<details><summary>Expressions</summary>

```sql
-- files_insert_portal (INSERT)
with check ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND (uploaded_by = ( SELECT auth.uid() AS uid)) AND (uploaded_by_kind = 'client'::actor_kind) AND (deleted_at IS NULL)))
-- files_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- files_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND (deleted_at IS NULL)))
-- files_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((deleted_at IS NULL) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
-- files_update_team (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `form_responses`

Portal users cannot update responses directly (0018): autosave and submit go through `save_form_response`, which checks the caller, the answered version's field ids, file ownership, required fields, and freezes a submitted response for the portal.

| Policy                         | Command | Reason                                                                                                |
| ------------------------------ | ------- | ----------------------------------------------------------------------------------------------------- |
| `form_responses_select_portal` | SELECT  | Portal sees its own client's intake responses.                                                        |
| `form_responses_team`          | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- form_responses_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
-- form_responses_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `intake_form_fields`

| Policy                             | Command | Reason                                                              |
| ---------------------------------- | ------- | ------------------------------------------------------------------- |
| `intake_form_fields_select_portal` | SELECT  | Portal sees fields only of the form version assigned to its client. |
| `intake_form_fields_select_team`   | SELECT  | Every member can read form definitions.                             |
| `intake_form_fields_write_admin`   | ALL     | Only owner/admin create or change workspace-level configuration.    |

<details><summary>Expressions</summary>

```sql
-- intake_form_fields_select_portal (SELECT)
using (app.portal_can_see_form(form_id, version))
-- intake_form_fields_select_team (SELECT)
using (app.is_member(workspace_id))
-- intake_form_fields_write_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `intake_forms`

| Policy                       | Command | Reason                                                           |
| ---------------------------- | ------- | ---------------------------------------------------------------- |
| `intake_forms_select_portal` | SELECT  | Portal sees only forms with a response for its client.           |
| `intake_forms_select_team`   | SELECT  | Every member can read form definitions.                          |
| `intake_forms_write_admin`   | ALL     | Only owner/admin create or change workspace-level configuration. |

<details><summary>Expressions</summary>

```sql
-- intake_forms_select_portal (SELECT)
using (app.portal_can_see_form(id))
-- intake_forms_select_team (SELECT)
using (app.is_member(workspace_id))
-- intake_forms_write_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `internal_notes`

| Policy                | Command | Reason                                                          |
| --------------------- | ------- | --------------------------------------------------------------- |
| `internal_notes_team` | ALL     | Internal notes are team-only; there is no portal policy at all. |

<details><summary>Expressions</summary>

```sql
-- internal_notes_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `invitations`

| Policy              | Command | Reason                                                                                  |
| ------------------- | ------- | --------------------------------------------------------------------------------------- |
| `invitations_admin` | ALL     | Only owner/admin invite or withdraw; acceptance and preview go through token-hash RPCs. |

<details><summary>Expressions</summary>

```sql
-- invitations_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `invoice_items`

| Policy                        | Command | Reason                                                    |
| ----------------------------- | ------- | --------------------------------------------------------- |
| `invoice_items_select_admin`  | SELECT  | Financial data: owner/admin only; members have no policy. |
| `invoice_items_select_portal` | SELECT  | Portal sees line items of its own non-draft invoices.     |
| `invoice_items_write_admin`   | ALL     | Line items can change only while the invoice is a draft.  |

<details><summary>Expressions</summary>

```sql
-- invoice_items_select_admin (SELECT)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- invoice_items_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (NOT app.invoice_is_draft(invoice_id))))
-- invoice_items_write_admin (ALL)
using ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.invoice_is_draft(invoice_id)))
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.invoice_is_draft(invoice_id)))
```

</details>

### `invoice_schedules`

| Policy                    | Command | Reason                                                       |
| ------------------------- | ------- | ------------------------------------------------------------ |
| `invoice_schedules_admin` | ALL     | Recurring invoice schedules are financial: owner/admin only. |

<details><summary>Expressions</summary>

```sql
-- invoice_schedules_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `invoices`

| Policy                   | Command | Reason                                                                           |
| ------------------------ | ------- | -------------------------------------------------------------------------------- |
| `invoices_delete_draft`  | DELETE  | Only drafts can be deleted; issued invoices are voided instead.                  |
| `invoices_insert_admin`  | INSERT  | Owner/admin create invoices, always as drafts.                                   |
| `invoices_select_admin`  | SELECT  | Financial data: owner/admin only; members have no policy.                        |
| `invoices_select_portal` | SELECT  | Portal sees its own invoices once issued (never drafts).                         |
| `invoices_update_admin`  | UPDATE  | Owner/admin edit invoices; guard trigger locks issued fields and derives status. |

<details><summary>Expressions</summary>

```sql
-- invoices_delete_draft (DELETE)
using ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND (status = 'draft'::invoice_status)))
-- invoices_insert_admin (INSERT)
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND (status = 'draft'::invoice_status)))
-- invoices_select_admin (SELECT)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- invoices_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (status <> 'draft'::invoice_status)))
-- invoices_update_admin (UPDATE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `memberships`

| Policy               | Command | Reason                                                                                                             |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `memberships_insert` | INSERT  | Owner/admin add members; the owner role cannot be granted directly.                                                |
| `memberships_select` | SELECT  | Members see who else is in their workspace.                                                                        |
| `memberships_update` | UPDATE  | Owner/admin change non-owner roles, with AAL2 if they enrolled MFA. Ownership moves only via `transfer_ownership`. |

No DELETE policy: members are removed only through `remove_member` (owner/admin, AAL2 when
enrolled), which reassigns their clients and tasks first and never removes the owner.

<details><summary>Expressions</summary>

```sql
-- memberships_insert (INSERT)
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND (role <> 'owner'::member_role)))
-- memberships_select (SELECT)
using (app.is_member(workspace_id))
-- memberships_update (UPDATE)
using ((app.has_role(workspace_id, ARRAY['owner'::member_role, 'admin'::member_role]) AND (role <> 'owner'::member_role) AND app.aal_ok()))
with check ((app.has_role(workspace_id, ARRAY['owner'::member_role, 'admin'::member_role]) AND (role <> 'owner'::member_role) AND app.aal_ok()))
```

</details>

### `messages`

| Policy                          | Command | Reason                                                                   |
| ------------------------------- | ------- | ------------------------------------------------------------------------ |
| `messages_insert_portal`        | INSERT  | Client messages are always client-visible and authored as themselves.    |
| `messages_insert_team`          | INSERT  | Team posts as itself on accessible clients (internal or client-visible). |
| `messages_select_portal`        | SELECT  | Portal never sees internal messages.                                     |
| `messages_select_team`          | SELECT  | Team sees all messages of accessible clients.                            |
| `messages_update_portal_author` | UPDATE  | Clients may edit only their own messages.                                |
| `messages_update_team_author`   | UPDATE  | Team members may edit only their own messages.                           |

<details><summary>Expressions</summary>

```sql
-- messages_insert_portal (INSERT)
with check ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND (author_id = ( SELECT auth.uid() AS uid)) AND (author_kind = 'client'::actor_kind)))
-- messages_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid)) AND (author_kind = 'member'::actor_kind)))
-- messages_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility)))
-- messages_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- messages_update_portal_author (UPDATE)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND (author_id = ( SELECT auth.uid() AS uid))))
with check ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND (author_id = ( SELECT auth.uid() AS uid))))
-- messages_update_team_author (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid))))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid))))
```

</details>

### `milestones`

| Policy                     | Command | Reason                                                                                                |
| -------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `milestones_select_portal` | SELECT  | Portal sees client-visible milestones of live projects only.                                          |
| `milestones_team`          | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- milestones_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND app.project_is_live(project_id)))
-- milestones_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `notification_preferences`

| Policy                         | Command | Reason                                                                       |
| ------------------------------ | ------- | ---------------------------------------------------------------------------- |
| `notification_preferences_own` | ALL     | Each user manages only their own preferences, in a workspace they belong to. |

<details><summary>Expressions</summary>

```sql
-- notification_preferences_own (ALL)
using ((user_id = ( SELECT auth.uid() AS uid)))
with check (((user_id = ( SELECT auth.uid() AS uid)) AND (app.is_member(workspace_id) OR app.is_portal_user_in_workspace(workspace_id))))
```

</details>

### `notifications`

| Policy                     | Command | Reason                                                                    |
| -------------------------- | ------- | ------------------------------------------------------------------------- |
| `notifications_delete_own` | DELETE  | Users dismiss only their own notifications.                               |
| `notifications_select_own` | SELECT  | Users see only their own notifications (created server-side).             |
| `notifications_update_own` | UPDATE  | Users mark only their own notifications read (trigger limits to read_at). |

<details><summary>Expressions</summary>

```sql
-- notifications_delete_own (DELETE)
using ((user_id = ( SELECT auth.uid() AS uid)))
-- notifications_select_own (SELECT)
using ((user_id = ( SELECT auth.uid() AS uid)))
-- notifications_update_own (UPDATE)
using ((user_id = ( SELECT auth.uid() AS uid)))
with check ((user_id = ( SELECT auth.uid() AS uid)))
```

</details>

### `payments`

| Policy                   | Command | Reason                                                                          |
| ------------------------ | ------- | ------------------------------------------------------------------------------- |
| `payments_insert_admin`  | INSERT  | Owner/admin record manual payments; Stripe payments come only from the webhook. |
| `payments_select_admin`  | SELECT  | Financial data: owner/admin only; members have no policy.                       |
| `payments_select_portal` | SELECT  | Portal sees payments on its own client's invoices.                              |

<details><summary>Expressions</summary>

```sql
-- payments_insert_admin (INSERT)
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND (method <> 'stripe'::payment_method)))
-- payments_select_admin (SELECT)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- payments_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
```

</details>

### `plans`

| Policy         | Command | Reason                                                      |
| -------------- | ------- | ----------------------------------------------------------- |
| `plans_select` | SELECT  | Plan catalogue is public configuration for signed-in users. |

<details><summary>Expressions</summary>

```sql
-- plans_select (SELECT)
using (true)
```

</details>

### `portal_access`

| Policy                       | Command | Reason                                                                         |
| ---------------------------- | ------- | ------------------------------------------------------------------------------ |
| `portal_access_delete_admin` | DELETE  | Only owner/admin hard-remove portal access (members revoke instead).           |
| `portal_access_insert_team`  | INSERT  | Team grants portal access for contacts of accessible clients.                  |
| `portal_access_select_own`   | SELECT  | A portal user sees their own, unrevoked access rows (to resolve their client). |
| `portal_access_select_team`  | SELECT  | Team sees portal access for accessible clients.                                |
| `portal_access_update_team`  | UPDATE  | Team revokes/updates portal access for accessible clients.                     |

<details><summary>Expressions</summary>

```sql
-- portal_access_delete_admin (DELETE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- portal_access_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- portal_access_select_own (SELECT)
using (((user_id = ( SELECT auth.uid() AS uid)) AND (revoked_at IS NULL)))
-- portal_access_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- portal_access_update_team (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `profiles`

| Policy                | Command | Reason                                                                       |
| --------------------- | ------- | ---------------------------------------------------------------------------- |
| `profiles_select`     | SELECT  | Profiles are visible to people who share a workspace or client relationship. |
| `profiles_update_own` | UPDATE  | Users edit only their own profile.                                           |

<details><summary>Expressions</summary>

```sql
-- profiles_select (SELECT)
using (app.can_see_profile(id))
-- profiles_update_own (UPDATE)
using ((id = ( SELECT auth.uid() AS uid)))
with check ((id = ( SELECT auth.uid() AS uid)))
```

</details>

### `project_templates`

| Policy                          | Command | Reason                                                           |
| ------------------------------- | ------- | ---------------------------------------------------------------- |
| `project_templates_select`      | SELECT  | Every member of the workspace can read it.                       |
| `project_templates_write_admin` | ALL     | Only owner/admin create or change workspace-level configuration. |

<details><summary>Expressions</summary>

```sql
-- project_templates_select (SELECT)
using (app.is_member(workspace_id))
-- project_templates_write_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `projects`

| Policy                   | Command | Reason                                                                                    |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------- |
| `projects_insert_team`   | INSERT  | Team creates rows only on clients it can access.                                          |
| `projects_select_portal` | SELECT  | Portal sees its own client's non-deleted projects.                                        |
| `projects_select_team`   | SELECT  | Team sees projects of accessible clients; soft-deleted rows only for owner/admin (Trash). |
| `projects_update_team`   | UPDATE  | Team edits rows only on clients it can access.                                            |

<details><summary>Expressions</summary>

```sql
-- projects_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- projects_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (deleted_at IS NULL)))
-- projects_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((deleted_at IS NULL) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
-- projects_update_team (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `proposal_items`

| Policy                         | Command | Reason                                                                              |
| ------------------------------ | ------- | ----------------------------------------------------------------------------------- |
| `proposal_items_select_portal` | SELECT  | Portal sees line items of sent proposals only.                                      |
| `proposal_items_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |
| `proposal_items_write_team`    | ALL     | Line items change only while the proposal is a draft.                               |

<details><summary>Expressions</summary>

```sql
-- proposal_items_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (NOT app.proposal_is_draft(proposal_id))))
-- proposal_items_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- proposal_items_write_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND app.proposal_is_draft(proposal_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND app.proposal_is_draft(proposal_id)))
```

</details>

### `proposal_templates`

| Policy                           | Command | Reason                                                           |
| -------------------------------- | ------- | ---------------------------------------------------------------- |
| `proposal_templates_select`      | SELECT  | Every member of the workspace can read it.                       |
| `proposal_templates_write_admin` | ALL     | Only owner/admin create or change workspace-level configuration. |

<details><summary>Expressions</summary>

```sql
-- proposal_templates_select (SELECT)
using (app.is_member(workspace_id))
-- proposal_templates_write_admin (ALL)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `proposals`

| Policy                    | Command | Reason                                                                              |
| ------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `proposals_delete_member` | DELETE  | Members may delete their drafts on assigned clients.                                |
| `proposals_insert_member` | INSERT  | Members may create proposals only as drafts (cannot send, §6).                      |
| `proposals_select_portal` | SELECT  | Portal sees its own proposals once sent (never drafts).                             |
| `proposals_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |
| `proposals_update_member` | UPDATE  | Members edit drafts only and cannot change status away from draft.                  |
| `proposals_write_admin`   | ALL     | Owner/admin create, send and manage proposals.                                      |

<details><summary>Expressions</summary>

```sql
-- proposals_delete_member (DELETE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = 'draft'::proposal_status)))
-- proposals_insert_member (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = 'draft'::proposal_status)))
-- proposals_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (status <> 'draft'::proposal_status)))
-- proposals_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
-- proposals_update_member (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = 'draft'::proposal_status)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (status = 'draft'::proposal_status)))
-- proposals_write_admin (ALL)
using ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
with check ((app.has_role(workspace_id, '{owner,admin}'::member_role[]) AND app.can_access_client(client_id)))
```

</details>

### `signatures`

| Policy                     | Command | Reason                                                                              |
| -------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `signatures_select_portal` | SELECT  | Portal sees signatures on its own client's documents (append-only).                 |
| `signatures_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |

<details><summary>Expressions</summary>

```sql
-- signatures_select_portal (SELECT)
using (app.is_portal_user_for(client_id))
-- signatures_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `subscriptions`

| Policy                       | Command | Reason                           |
| ---------------------------- | ------- | -------------------------------- |
| `subscriptions_select_owner` | SELECT  | SaaS billing is owner-only (§6). |

<details><summary>Expressions</summary>

```sql
-- subscriptions_select_owner (SELECT)
using (app.has_role(workspace_id, '{owner}'::member_role[]))
```

</details>

### `tags`

| Policy              | Command | Reason                                            |
| ------------------- | ------- | ------------------------------------------------- |
| `tags_delete_admin` | DELETE  | Only owner/admin delete tags (shared vocabulary). |
| `tags_insert`       | INSERT  | Any member can create tags.                       |
| `tags_select`       | SELECT  | Every member of the workspace can read it.        |
| `tags_update_admin` | UPDATE  | Only owner/admin rename tags.                     |

<details><summary>Expressions</summary>

```sql
-- tags_delete_admin (DELETE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
-- tags_insert (INSERT)
with check (app.is_member(workspace_id))
-- tags_select (SELECT)
using (app.is_member(workspace_id))
-- tags_update_admin (UPDATE)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
with check (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `task_comments`

| Policy                        | Command | Reason                                                                              |
| ----------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `task_comments_delete_author` | DELETE  | Authors (or owner/admin) delete comments.                                           |
| `task_comments_insert_team`   | INSERT  | Team comments as itself on accessible clients.                                      |
| `task_comments_modify_author` | UPDATE  | Only the author edits a comment.                                                    |
| `task_comments_select_portal` | SELECT  | Portal sees only client-visible comments.                                           |
| `task_comments_select_team`   | SELECT  | Team sees rows only for clients it can access (owner/admin: all; member: assigned). |

<details><summary>Expressions</summary>

```sql
-- task_comments_delete_author (DELETE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND ((author_id = ( SELECT auth.uid() AS uid)) OR app.has_role(workspace_id, '{owner,admin}'::member_role[]))))
-- task_comments_insert_team (INSERT)
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid))))
-- task_comments_modify_author (UPDATE)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid))))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id) AND (author_id = ( SELECT auth.uid() AS uid))))
-- task_comments_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility)))
-- task_comments_select_team (SELECT)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `tasks`

| Policy                | Command | Reason                                                                                                |
| --------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `tasks_select_portal` | SELECT  | Portal sees client-visible tasks of live projects only.                                               |
| `tasks_team`          | ALL     | Owner/admin and assigned members manage rows of clients they can access; portal users have no policy. |

<details><summary>Expressions</summary>

```sql
-- tasks_select_portal (SELECT)
using ((app.is_portal_user_for(client_id) AND (visibility = 'client'::visibility) AND app.project_is_live(project_id)))
-- tasks_team (ALL)
using ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
with check ((app.is_member(workspace_id) AND app.can_access_client(client_id)))
```

</details>

### `usage_counters`

| Policy                        | Command | Reason                                                       |
| ----------------------------- | ------- | ------------------------------------------------------------ |
| `usage_counters_select_admin` | SELECT  | Usage meters shown to owner/admin; written only by triggers. |

<details><summary>Expressions</summary>

```sql
-- usage_counters_select_admin (SELECT)
using (app.has_role(workspace_id, '{owner,admin}'::member_role[]))
```

</details>

### `workspaces`

| Policy                     | Command | Reason                                                                |
| -------------------------- | ------- | --------------------------------------------------------------------- |
| `workspaces_select_portal` | SELECT  | Portal users can read the workspace they have a client in (branding). |
| `workspaces_select_team`   | SELECT  | Members read their own workspaces only.                               |
| `workspaces_update_admin`  | UPDATE  | Owner/admin change workspace settings (§6).                           |

<details><summary>Expressions</summary>

```sql
-- workspaces_select_portal (SELECT)
using (app.is_portal_user_in_workspace(id))
-- workspaces_select_team (SELECT)
using (app.is_member(id))
-- workspaces_update_admin (UPDATE)
using (app.has_role(id, '{owner,admin}'::member_role[]))
with check (app.has_role(id, '{owner,admin}'::member_role[]))
```

</details>

### `storage.objects`

| Policy                | Command | Reason                                                                               |
| --------------------- | ------- | ------------------------------------------------------------------------------------ |
| `files_bucket_delete` | DELETE  | Only the team deletes objects, and only for files rows of accessible clients.        |
| `files_bucket_insert` | INSERT  | Uploads must use path {workspace}/{client}/{file} that the caller may write to.      |
| `files_bucket_select` | SELECT  | An object is readable only if the caller can see its public.files row (RLS applies). |
| `branding_delete`     | DELETE  | Owner/admin of the workspace in the path's first segment remove logos.               |
| `branding_insert`     | INSERT  | Owner/admin upload `{workspace}/logo-{uuid}.(png\|webp\|svg)` only.                  |
| `branding_select`     | SELECT  | Members and that workspace's portal users can read its logo.                         |

<details><summary>Expressions</summary>

```sql
-- files_bucket_delete (DELETE)
using (((bucket_id = 'files'::text) AND (EXISTS ( SELECT 1 FROM files f WHERE ((f.storage_path = objects.name) AND app.is_member(f.workspace_id) AND app.can_access_client(f.client_id))))))
-- files_bucket_insert (INSERT)
with check (((bucket_id = 'files'::text) AND app.can_upload_object(name)))
-- branding_delete (DELETE)
using (((bucket_id = 'branding'::text) AND app.has_role(app.try_uuid(split_part(name, '/'::text, 1)), ARRAY['owner'::member_role, 'admin'::member_role])))
-- branding_insert (INSERT)
with check (((bucket_id = 'branding'::text) AND (name ~ '^[0-9a-f-]{36}/logo-[0-9a-f-]{36}\.(png|webp|svg)$'::text) AND app.has_role(app.try_uuid(split_part(name, '/'::text, 1)), ARRAY['owner'::member_role, 'admin'::member_role])))
-- branding_select (SELECT)
using (((bucket_id = 'branding'::text) AND (app.is_member(app.try_uuid(split_part(name, '/'::text, 1))) OR app.is_portal_user_in_workspace(app.try_uuid(split_part(name, '/'::text, 1))))))
-- files_bucket_select (SELECT)
using (((bucket_id = 'files'::text) AND (EXISTS ( SELECT 1 FROM files f WHERE (f.storage_path = objects.name)))))
```

</details>

## How this is tested

`110_invoicing_notifications_test.sql` (Phase 6): members get 0 invoice, payment and
schedule rows and null dashboard money; portal users see only their client's sent invoices
and cannot pay or edit; send/lock/void/overpayment rules; payments are append-only;
notifications follow preferences and never reach the actor; job functions are
service-role only and idempotent; dashboard figures match direct counts; purge.

`supabase/tests/rls/*.sql` (pgTAP, 1,377 assertions) impersonates every seed user with
`set local role authenticated` + `request.jwt.claims`, and for every table checks:
cross-tenant select/insert/update/delete see or affect 0 rows; members see only assigned
clients and no financial rows; portal users see only their client and no internal rows;
append-only tables reject UPDATE/DELETE even for the owner; storage objects follow the
same rules. `070_team_test.sql` covers workspace creation, invitations (seat limit,
anonymous preview, acceptance), member removal with reassignment, MFA step-up for role
changes, ownership transfer and the branding bucket. `090_sales_delivery_test.sql` covers
proposal totals and the status machine (members cannot send), view/accept only by the
client, the snapshot hash, signing (consent text, locked contract cannot change, signatures
are immutable, countersign once), PDF attachment rules, project creation from templates,
portal users not seeing internal tasks, and deliverables that cannot be shared before a
non-author passes QC. `100_portal_scope_test.sql` covers client decisions on deliverables and change requests (only that client's portal user, or an owner/admin with a reason), approvals and change request events being append-only and impossible to insert or decide directly, the revision limit, the draft invoice line and end-date shift on approval, withdrawal rules, internal messages staying invisible (and unchangeable into client-visible), and portal users editing only their own notification preferences. `tests/integration/cross-tenant.test.ts` repeats the cross-tenant checks over
the real Supabase API with signed-in seed users.

`120_billing_data_rights_test.sql` covers export requests (owner/admin only, one open request, no direct writes, invisible to members and other workspaces, audited), the service-role-only export claim, owner-only workspace deletion with the typed name, AAL2 when MFA is enrolled, cancel, the 7-day grace period before the purge hard-deletes a workspace and its rows, subscriptions that users cannot change (admins cannot even read them), audited plan changes, and a downgrade that deletes nothing but blocks new clients. `tests/e2e/isolation.spec.ts` checks every seeded role in both workspaces against team and portal URLs (404 for everything not theirs).

## Time tracking (Phase 8)

| Table          | Select                                 | Insert                                         | Update / delete             |
| -------------- | -------------------------------------- | ---------------------------------------------- | --------------------------- |
| `time_entries` | team members who can access the client | own entries on accessible clients              | own entries, or owner/admin |
| `member_rates` | owner/admin                            | owner/admin, for members of the workspace only | owner/admin                 |

Portal users have no policy on either table. Tested in `supabase/tests/rls/130_time_tracking_test.sql`.

## Time to invoice (Phase 9)

No new policies: `time_entries.invoice_id` is written only by the security-definer billing functions, which check owner/admin on the invoice's workspace, the draft status and that the project belongs to the invoice's client. The billing lock trigger stops anyone else changing billed time. Tested in `supabase/tests/rls/140_time_to_invoice_test.sql`.

## Warnings (Phase 10)

- `warning_settings`: select for members of the workspace; all writes owner/admin.
- `warning_dismissals`: select/insert/update/delete for anyone who can access the client; inserts must use the client's workspace and the caller as `dismissed_by`.
- `client_warnings` runs as the caller, so invoice warnings only reach owners/admins and members only see assigned clients; it returns nothing to portal users even though they can read some of the same rows. Tested in `supabase/tests/rls/150_warnings_test.sql`.

## Client reports (Phase 11)

- `client_reports`: select for anyone who can access the client, and for the client's portal users once the report is sent. No insert policy: rows come only from `generate_report` and the monthly job. Update and delete for owner/admin on drafts only; a trigger lets direct updates touch only `title` and `summary`.
- `generate_report` and `send_report` are security definer: they check owner/admin on the client's workspace and AAL2 when MFA is enrolled, and write an audit row. Reports include invoices and payments, so members cannot generate them.
- `clients.monthly_reports` can only be changed by owners/admins (trigger), although members may edit other fields of their clients.
- Tested in `supabase/tests/rls/160_client_reports_test.sql`.

## Renewals, feedback and referrals (Phase 12)

- `client_renewals`: select for anyone who can access the client; no write policies (only `record_renewal`, owner/admin, AAL-checked, audited). Portal users see none.
- `feedback_requests`: select for the team with access to the client and the client's portal users; insert by the team with access, as themselves, unanswered, in the client's workspace; delete by owner/admin while unanswered; no update policy (answers only through `answer_feedback`, which checks the caller is the client's portal user and the request is open).
- `referrals`: select for the team with access to the referring client and its portal users; insert only by the client's portal users, as themselves, status `new`, no lead; update by owner/admin, and a trigger allows only the status to change (the lead link is set by `convert_referral`, owner/admin, AAL-checked, audited).
- Tested in `supabase/tests/rls/170_renewals_feedback_referrals_test.sql`.

## Platform admin console (Phase 13)

- `platform_admins`, `platform_audit_logs`: RLS enabled and forced, no policies; read and written only through the `platform_*` functions, which check `app.is_platform_admin()` and AAL2 and log every write.
- Suspension: `app.is_member`, `app.has_role`, `app.can_access_client`, `app.is_portal_user_for` and `app.is_portal_user_in_workspace` return false while the workspace is suspended, so every policy built on them closes the workspace to its team and portal users. The service role (jobs) is unaffected.
- Tested in `supabase/tests/rls/180_platform_admin_test.sql`.
