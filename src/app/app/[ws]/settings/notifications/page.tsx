import type { Metadata } from 'next';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { TEAM_NOTIFICATION_EVENTS } from '@/lib/notifications/events';
import { createClient } from '@/lib/supabase/server';
import { saveTeamPreferencesAction } from '../../notifications/actions';
import { TeamPreferencesForm } from './team-preferences-form';

export const metadata: Metadata = { title: 'Notification settings' };

/** Every role sets their own preferences; invoice events are listed for owners/admins only. */
export default async function NotificationSettingsPage({
  params,
}: PageProps<'/app/[ws]/settings/notifications'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const { data } = await supabase
    .from('notification_preferences')
    .select('event, channel')
    .eq('workspace_id', ctx.workspace.id)
    .eq('user_id', ctx.user.id);
  const admin = hasRole(ctx.role, ['owner', 'admin']);
  const events = TEAM_NOTIFICATION_EVENTS.filter((e) => admin || !('admin' in e)).map((e) => ({
    event: e.event,
    label: e.label,
  }));
  return (
    <section aria-labelledby="prefs-heading" className="flex max-w-3xl flex-col gap-4">
      <div>
        <h2 id="prefs-heading" className="text-lg font-semibold">
          Your notifications
        </h2>
        <p className="text-base text-fg-secondary">
          Only you see these settings. Email goes to {ctx.user.email}.
        </p>
      </div>
      <TeamPreferencesForm
        events={events}
        initial={Object.fromEntries((data ?? []).map((p) => [p.event, p.channel]))}
        save={saveTeamPreferencesAction.bind(null, ctx.workspace.slug)}
      />
    </section>
  );
}
