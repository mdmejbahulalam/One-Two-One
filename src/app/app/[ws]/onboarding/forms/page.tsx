import type { Metadata } from 'next';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { createFormAction, setFormArchivedAction } from '../actions';
import { FormsList } from './forms-list';

export const metadata: Metadata = { title: 'Intake forms' };

export default async function FormsPage({ params }: PageProps<'/app/[ws]/onboarding/forms'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const [{ data: forms }, { data: fields }, { data: responses }] = await Promise.all([
    supabase
      .from('intake_forms')
      .select('id, name, description, version, archived_at, updated_at')
      .eq('workspace_id', ctx.workspace.id)
      .order('name'),
    supabase
      .from('intake_form_fields')
      .select('form_id, version')
      .eq('workspace_id', ctx.workspace.id),
    supabase.from('form_responses').select('form_id, status').eq('workspace_id', ctx.workspace.id),
  ]);
  const slug = ctx.workspace.slug;
  return (
    <FormsList
      slug={slug}
      timeZone={ctx.workspace.timezone}
      forms={(forms ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        description: f.description,
        version: f.version,
        archived: f.archived_at !== null,
        updatedAt: f.updated_at,
        fieldCount: (fields ?? []).filter((x) => x.form_id === f.id && x.version === f.version)
          .length,
        submitted: (responses ?? []).filter((r) => r.form_id === f.id && r.status === 'submitted')
          .length,
      }))}
      create={createFormAction.bind(null, slug)}
      setArchived={setFormArchivedAction.bind(null, slug)}
    />
  );
}
