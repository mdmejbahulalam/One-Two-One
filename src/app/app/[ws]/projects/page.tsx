import { FolderKanban } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProjectsList } from '@/components/delivery/projects-list';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { listProjects, listProjectTemplates } from '@/features/delivery/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { todayInTimeZone } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import { createProjectAction } from './actions';
import { NewProjectDialog } from './new-project-dialog';

export const metadata: Metadata = { title: 'Projects' };

export default async function ProjectsPage({ params }: PageProps<'/app/[ws]/projects'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [rows, templates, { data: clients }] = await Promise.all([
    listProjects(ctx.workspace.id),
    listProjectTemplates(ctx.workspace.id),
    supabase
      .from('clients')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .order('name'),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-base text-fg-secondary">
            Milestones, tasks and deliverables for each client.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasRole(ctx.role, ['owner', 'admin']) ? (
            <Button asChild variant="ghost">
              <Link href={`/app/${slug}/projects/templates`}>Templates</Link>
            </Button>
          ) : null}
          <NewProjectDialog
            clients={(clients ?? []).map((c) => ({ value: c.id, label: c.name }))}
            templates={templates.map((t) => ({ value: t.id, label: t.name }))}
            create={createProjectAction.bind(null, slug)}
            today={todayInTimeZone(ctx.workspace.timezone)}
          />
        </div>
      </header>
      {rows.length ? (
        <ProjectsList rows={rows} slug={slug} showClient />
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create one, or accept a proposal that starts one."
        />
      )}
    </div>
  );
}
