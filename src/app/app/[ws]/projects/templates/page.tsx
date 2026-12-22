import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listProjectTemplates } from '@/features/delivery/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { todayInTimeZone } from '@/lib/dates';
import { projectTemplateBodySchema } from '@/lib/projects/schedule';
import { deleteProjectTemplateAction, saveProjectTemplateAction } from '../actions';
import { ProjectTemplatesEditor } from './templates-editor';

export const metadata: Metadata = { title: 'Project templates' };

export default async function ProjectTemplatesPage({
  params,
}: PageProps<'/app/[ws]/projects/templates'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const templates = await listProjectTemplates(ctx.workspace.id);
  const slug = ctx.workspace.slug;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={`/app/${slug}/projects`} className="text-sm">
          ← Projects
        </Link>
        <h1 className="text-xl font-semibold">Project templates</h1>
        <p className="text-base text-fg-secondary">
          Milestones and tasks with due dates counted in days from the project start.
        </p>
      </header>
      <ProjectTemplatesEditor
        today={todayInTimeZone(ctx.workspace.timezone)}
        templates={templates.map((t) => {
          const body = projectTemplateBodySchema.safeParse(t.body);
          return {
            id: t.id,
            name: t.name,
            description: t.description ?? '',
            body: body.success ? body.data : { milestones: [] },
          };
        })}
        save={saveProjectTemplateAction.bind(null, slug)}
        remove={deleteProjectTemplateAction.bind(null, slug)}
      />
    </div>
  );
}
