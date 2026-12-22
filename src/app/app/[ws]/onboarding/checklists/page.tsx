import type { Metadata } from 'next';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { deleteChecklistTemplateAction, saveChecklistTemplateAction } from '../actions';
import { TemplatesEditor, type TemplateRow } from './templates-editor';

export const metadata: Metadata = { title: 'Checklist templates' };

function toItems(raw: unknown): TemplateRow['items'] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((it: unknown) => {
    if (!it || typeof it !== 'object') return [];
    const o = it as Record<string, unknown>;
    return typeof o.title === 'string'
      ? [
          {
            title: o.title,
            required: o.required !== false,
            offset_days: typeof o.offset_days === 'number' ? o.offset_days : null,
          },
        ]
      : [];
  });
}

export default async function ChecklistsPage({
  params,
}: PageProps<'/app/[ws]/onboarding/checklists'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const { data } = await supabase
    .from('checklist_templates')
    .select('id, name, items')
    .eq('workspace_id', ctx.workspace.id)
    .order('name');
  const slug = ctx.workspace.slug;
  return (
    <TemplatesEditor
      templates={(data ?? []).map((t) => ({ id: t.id, name: t.name, items: toItems(t.items) }))}
      save={saveChecklistTemplateAction.bind(null, slug)}
      remove={deleteChecklistTemplateAction.bind(null, slug)}
    />
  );
}
