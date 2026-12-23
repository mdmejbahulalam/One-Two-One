-- Index review for the main lists (Phase 7). Run: pnpm tsx scripts/db-local.ts sql supabase/checks/explain_lists.sql
-- Loads production-like volumes into Northwind (5k clients, 20k invoices, 20k tasks, 20k
-- notifications), then explains each list query as the signed-in owner so RLS applies.
begin;
set local session_replication_role = replica; -- skip plan-limit, audit and counter triggers for the bulk load
insert into public.clients (id, workspace_id, name, status)
select gen_random_uuid(), '22222222-0000-4000-8000-000000000001', 'Load client ' || g, 'active'
from generate_series(1, 5000) g;
insert into public.invoices (workspace_id, client_id, number, status, issue_date, due_date, subtotal_minor, total_minor)
select '22222222-0000-4000-8000-000000000001', c.id, 'LD-' || lpad(g::text, 6, '0'),
  (array['draft','sent'])[1 + g % 2]::public.invoice_status,
  current_date - (g % 400), current_date - (g % 400) + 30, 10000, 10000
from generate_series(1, 20000) g
join lateral (select id from public.clients where name = 'Load client ' || (1 + g % 5000) limit 1) c on true;
insert into public.tasks (workspace_id, client_id, project_id, title, status, due_date, assignee_id)
select '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001',
  '55555555-0000-4000-8000-000000000001', 'Load task ' || g,
  (array['todo','in_progress','done'])[1 + g % 3]::public.task_status, current_date - 200 + g % 400,
  '11111111-0000-4000-8000-000000000003'
from generate_series(1, 20000) g;
insert into public.notifications (workspace_id, user_id, kind, title, created_at)
select '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'task.assigned',
  'Load notification ' || g, now() - make_interval(mins => g)
from generate_series(1, 20000) g;
set local session_replication_role = origin;
analyze public.clients; analyze public.invoices; analyze public.tasks; analyze public.notifications;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);

-- Invoices list (page 1 and a keyset page), as listInvoices builds it.
explain (analyze, costs off, timing off, summary on)
select i.id from public.invoices i
where i.workspace_id = '22222222-0000-4000-8000-000000000001'
order by i.issue_date desc, i.number desc limit 51;
explain (analyze, costs off, timing off, summary on)
select i.id from public.invoices i
where i.workspace_id = '22222222-0000-4000-8000-000000000001' and i.status in ('sent','overdue')
  and (i.issue_date < current_date - 200 or (i.issue_date = current_date - 200 and i.number < 'LD-010000'))
order by i.issue_date desc, i.number desc limit 51;
-- Clients list (name order) and search.
explain (analyze, costs off, timing off, summary on)
select id from public.clients where workspace_id = '22222222-0000-4000-8000-000000000001'
  and deleted_at is null order by name limit 2000;
explain (analyze, costs off, timing off, summary on)
select id from public.clients where workspace_id = '22222222-0000-4000-8000-000000000001'
  and deleted_at is null and name ilike '%client 42%' order by name limit 200;
-- My tasks / overdue tasks.
explain (analyze, costs off, timing off, summary on)
select id from public.tasks where workspace_id = '22222222-0000-4000-8000-000000000001'
  and status <> 'done' and due_date < current_date order by due_date limit 50;
-- Notifications page and unread count.
explain (analyze, costs off, timing off, summary on)
select id from public.notifications where workspace_id = '22222222-0000-4000-8000-000000000001'
order by created_at desc limit 51;
explain (analyze, costs off, timing off, summary on)
select count(*) from public.notifications where workspace_id = '22222222-0000-4000-8000-000000000001'
  and read_at is null;
rollback;
