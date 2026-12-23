import type { Metadata } from 'next';
import { requirePortal } from '@/features/portal/session';
import { createClient } from '@/lib/supabase/server';
import { savePortalPreferencesAction } from '../scope-actions';
import { PreferencesForm } from './preferences-form';

export const metadata: Metadata = { title: 'Settings' };

/** A portal user manages only their own notification preferences. */
export default async function PortalSettings({ params }: PageProps<'/portal/[ws]/settings'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  const { data } = await supabase
    .from('notification_preferences')
    .select('event, channel')
    .eq('workspace_id', ctx.workspace.id)
    .eq('user_id', ctx.user.id);
  const initial = Object.fromEntries((data ?? []).map((p) => [p.event, p.channel]));
  return (
    <section aria-labelledby="settings-heading" className="flex flex-col gap-4">
      <h1 id="settings-heading" className="text-xl font-semibold">
        Notifications
      </h1>
      <p className="text-base text-fg-secondary">
        Signed in as {ctx.user.email}. Choose how {ctx.workspace.name} lets you know about new
        things.
      </p>
      <PreferencesForm
        initial={initial}
        save={savePortalPreferencesAction.bind(null, ctx.workspace.slug)}
      />
    </section>
  );
}
