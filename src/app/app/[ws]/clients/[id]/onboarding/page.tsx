import type { Metadata } from 'next';
import { ProgressBar } from '@/components/ui/progress-bar';
import { getClientHub, getProgressData } from '@/features/clients/hub';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { onboardingProgress } from '@/lib/onboarding/progress';
import { createClient } from '@/lib/supabase/server';
import {
  applyChecklistTemplateAction,
  cancelFileRequestAction,
  createFileRequestAction,
  updateChecklistItemAction,
} from '../../actions';
import { ChecklistsPanel, FileRequestsPanel, ResponsesPanel } from './onboarding-panels';

export const metadata: Metadata = { title: 'Onboarding' };

export default async function ClientOnboardingPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/onboarding'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [progressData, members, responses, checklists, templates, requests] = await Promise.all([
    getProgressData(client.id),
    listMembers(ctx.workspace.id),
    supabase
      .from('form_responses')
      .select(
        'id, status, form_id, form_version, answers, submitted_at, updated_at, form:intake_forms(name), contact:contacts(full_name)',
      )
      .eq('client_id', client.id)
      .order('created_at'),
    supabase
      .from('checklists')
      .select(
        'id, name, checklist_items(id, title, required, done_at, owner_id, due_date, position)',
      )
      .eq('client_id', client.id)
      .order('created_at'),
    supabase
      .from('checklist_templates')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .order('name'),
    supabase
      .from('file_requests')
      .select('id, title, description, status, due_date, fulfilled_file_id')
      .eq('client_id', client.id)
      .order('created_at'),
  ]);
  const progress = onboardingProgress(progressData);

  // Field labels for the answered versions, so answers are shown by label.
  const versions = [
    ...new Set((responses.data ?? []).map((r) => `${r.form_id}:${String(r.form_version)}`)),
  ];
  const formIds = [...new Set((responses.data ?? []).map((r) => r.form_id))];
  const { data: fields } = formIds.length
    ? await supabase
        .from('intake_form_fields')
        .select('id, form_id, version, label, type, position')
        .in('form_id', formIds)
        .order('position')
    : { data: [] };
  const fieldsFor = (formId: string, version: number) =>
    (fields ?? []).filter(
      (f) =>
        f.form_id === formId &&
        f.version === version &&
        versions.includes(`${formId}:${String(version)}`),
    );
  const fileIds = (responses.data ?? []).flatMap((r) =>
    Object.values(r.answers as Record<string, unknown>).flatMap((v) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [],
    ),
  );
  const { data: answerFiles } = fileIds.length
    ? await supabase.from('files').select('id, name').in('id', fileIds)
    : { data: [] };
  const slug = ctx.workspace.slug;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="progress-heading" className="flex max-w-xl flex-col gap-2">
        <h2 id="progress-heading" className="text-lg font-semibold">
          Progress
        </h2>
        <ProgressBar value={progress.percent} label="Onboarding progress" />
        <p className="text-base text-fg-secondary" data-testid="onboarding-progress">
          {progress.total === 0
            ? 'Nothing to collect yet. Send an intake form, apply a checklist or request files.'
            : `${String(progress.percent)}% complete (${String(progress.done)} of ${String(progress.total)} done)`}
        </p>
      </section>
      <ResponsesPanel
        timeZone={ctx.workspace.timezone}
        files={answerFiles ?? []}
        responses={(responses.data ?? []).map((r) => ({
          id: r.id,
          status: r.status,
          formName: r.form.name,
          contactName: r.contact?.full_name ?? null,
          submittedAt: r.submitted_at,
          updatedAt: r.updated_at,
          answers: r.answers as Record<string, unknown>,
          fields: fieldsFor(r.form_id, r.form_version).map((f) => ({
            id: f.id,
            label: f.label,
            type: f.type,
          })),
        }))}
      />
      <ChecklistsPanel
        members={members.map((m) => ({ id: m.id, name: m.name }))}
        templates={templates.data ?? []}
        checklists={(checklists.data ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          items: [...c.checklist_items]
            .sort((a, b) => a.position - b.position)
            .map((i) => ({
              id: i.id,
              title: i.title,
              required: i.required,
              done: i.done_at !== null,
              ownerId: i.owner_id,
              dueDate: i.due_date,
            })),
        }))}
        apply={applyChecklistTemplateAction.bind(null, slug, client.id)}
        update={updateChecklistItemAction.bind(null, slug, client.id)}
      />
      <FileRequestsPanel
        requests={(requests.data ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          status: r.status,
          dueDate: r.due_date,
          fileId: r.fulfilled_file_id,
        }))}
        create={createFileRequestAction.bind(null, slug, client.id)}
        cancel={cancelFileRequestAction.bind(null, slug, client.id)}
      />
    </div>
  );
}
