import { FolderKanban } from 'lucide-react';
import type { Metadata } from 'next';
import { ProjectsList } from '@/components/delivery/projects-list';
import { EmptyState } from '@/components/ui/states';
import { getClientHub } from '@/features/clients/hub';
import { listProjects, listProjectTemplates } from '@/features/delivery/queries';
import { requireWorkspace } from '@/lib/auth/session';
import { todayInTimeZone } from '@/lib/dates';
import { createProjectAction } from '../../../projects/actions';
import { NewProjectDialog } from '../../../projects/new-project-dialog';

export const metadata: Metadata = { title: 'Client projects' };

export default async function ClientProjectsPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/projects'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const [rows, templates] = await Promise.all([
    listProjects(ctx.workspace.id, { clientId: client.id }),
    listProjectTemplates(ctx.workspace.id),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <section aria-labelledby="client-projects" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="client-projects" className="text-lg font-semibold">
          Projects
        </h2>
        <NewProjectDialog
          clientId={client.id}
          clients={[{ value: client.id, label: client.name }]}
          templates={templates.map((t) => ({ value: t.id, label: t.name }))}
          create={createProjectAction.bind(null, slug)}
          today={todayInTimeZone(ctx.workspace.timezone)}
        />
      </div>
      {rows.length ? (
        <ProjectsList rows={rows} slug={slug} />
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Start one from a template to schedule milestones and tasks."
        />
      )}
    </section>
  );
}
