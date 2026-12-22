import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { saveFormAction } from '../../../actions';
import { FormBuilder } from './form-builder';

export const metadata: Metadata = { title: 'Form builder' };

export default async function BuilderPage({
  params,
}: PageProps<'/app/[ws]/onboarding/forms/[id]/builder'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: form } = await supabase
    .from('intake_forms')
    .select('id, name, description, version')
    .eq('id', id)
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  if (!form) notFound();
  const [{ data: fields }, { count }] = await Promise.all([
    supabase
      .from('intake_form_fields')
      .select('id, type, label, help_text, required, options')
      .eq('form_id', form.id)
      .eq('version', form.version)
      .order('position'),
    supabase
      .from('form_responses')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', form.id)
      .eq('form_version', form.version),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/app/${ctx.workspace.slug}/onboarding/forms`} className="text-sm">
        ← Intake forms
      </Link>
      <FormBuilder
        version={form.version}
        answered={(count ?? 0) > 0}
        initial={{
          name: form.name,
          description: form.description ?? '',
          fields: (fields ?? []).map((f) => ({
            key: f.id,
            type: f.type,
            label: f.label,
            help_text: f.help_text ?? '',
            required: f.required,
            options: Array.isArray(f.options) ? f.options.map(String) : [],
          })),
        }}
        save={saveFormAction.bind(null, ctx.workspace.slug, form.id)}
      />
    </div>
  );
}
