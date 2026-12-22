import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';
import { saveResponseAction, uploadAnswerFileAction } from '../../actions';
import { IntakeForm } from './intake-form';

export const metadata: Metadata = { title: 'Intake form' };

export default async function PortalFormPage({
  params,
}: PageProps<'/portal/[ws]/forms/[responseId]'>) {
  const { ws, responseId } = await params;
  const ctx = await requirePortal(ws);
  if (!/^[0-9a-f-]{36}$/i.test(responseId)) notFound();
  const supabase = await createClient();
  const { data: response } = await supabase
    .from('form_responses')
    .select('id, status, answers, form_id, form_version, form:intake_forms(name, description)')
    .eq('id', responseId)
    .eq('client_id', ctx.client.id)
    .maybeSingle();
  if (!response) notFound();
  const { data: fields } = await supabase
    .from('intake_form_fields')
    .select('id, type, label, help_text, required, options')
    .eq('form_id', response.form_id)
    .eq('version', response.form_version)
    .order('position');
  const answers = response.answers as Record<string, unknown>;
  const fileIds = Object.values(answers).flatMap((v) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [],
  );
  const { data: files } = fileIds.length
    ? await supabase.from('files').select('id, name').in('id', fileIds)
    : { data: [] };
  const slug = ctx.workspace.slug;
  return (
    <div className="flex flex-col gap-6">
      <Link href={`/portal/${slug}`} className="text-sm">
        ← Back to your portal
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{response.form.name}</h1>
        {response.form.description ? (
          <p className="text-base whitespace-pre-wrap text-fg-secondary">
            {response.form.description}
          </p>
        ) : null}
      </header>
      {response.status === 'submitted' ? (
        <p role="status" className="text-base">
          You sent this form. Thank you! Contact {ctx.workspace.name} if something needs to change.
        </p>
      ) : (
        <IntakeForm
          slug={slug}
          fields={(fields ?? []).map((f) => ({
            id: f.id,
            type: f.type,
            label: f.label,
            help: f.help_text,
            required: f.required,
            options: Array.isArray(f.options) ? f.options.map(String) : [],
          }))}
          initialAnswers={answers}
          initialFiles={files ?? []}
          save={saveResponseAction.bind(null, slug, response.id)}
          uploadFile={uploadAnswerFileAction.bind(null, slug)}
        />
      )}
    </div>
  );
}
