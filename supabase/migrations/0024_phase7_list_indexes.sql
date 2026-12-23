-- 0024 · Phase 7 index review (supabase/checks/explain_lists.sql at 5k clients, 20k invoices,
-- 20k tasks): indexes that match each list's sort, so LIMIT stops after one page instead of
-- sorting the whole workspace.

-- Invoices list: workspace, newest issue date first, then number (keyset cursor).
create index invoices_workspace_issue_idx on public.invoices (workspace_id, issue_date desc, number desc);

-- Clients list: active clients by name.
create index clients_workspace_name_idx on public.clients (workspace_id, name) where deleted_at is null;

-- Overdue / due-soon tasks across the workspace (dashboard, My tasks "all").
create index tasks_workspace_open_due_idx on public.tasks (workspace_id, due_date) where status <> 'done';
