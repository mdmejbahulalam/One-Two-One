import type { Metadata } from 'next';
import { getClientHub } from '@/features/clients/hub';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import {
  deleteContactAction,
  saveContactAction,
  sendIntakeAction,
  setDecisionMakerAction,
} from '../../actions';
import { ContactsManager } from './contacts-manager';

export const metadata: Metadata = { title: 'Contacts' };

export default async function ContactsPage({
  params,
}: PageProps<'/app/[ws]/clients/[id]/contacts'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: contacts }, { data: access }, { data: forms }] = await Promise.all([
    supabase
      .from('contacts')
      .select('id, full_name, email, phone, title, is_billing')
      .eq('client_id', client.id)
      .is('deleted_at', null)
      .order('created_at'),
    supabase
      .from('portal_access')
      .select('contact_id, invited_at, last_seen_at, revoked_at')
      .eq('client_id', client.id),
    supabase
      .from('intake_forms')
      .select('id, name')
      .eq('workspace_id', ctx.workspace.id)
      .is('archived_at', null)
      .order('name'),
  ]);
  const accessBy = new Map((access ?? []).map((a) => [a.contact_id, a]));
  const slug = ctx.workspace.slug;
  return (
    <ContactsManager
      timeZone={ctx.workspace.timezone}
      decisionMakerId={client.decisionMaker?.id ?? null}
      forms={forms ?? []}
      contacts={(contacts ?? []).map((c) => {
        const a = accessBy.get(c.id);
        return {
          id: c.id,
          name: c.full_name,
          email: c.email,
          phone: c.phone,
          title: c.title,
          isBilling: c.is_billing,
          portal:
            a && !a.revoked_at ? { invitedAt: a.invited_at, lastSeenAt: a.last_seen_at } : null,
        };
      })}
      actions={{
        save: saveContactAction.bind(null, slug, client.id),
        remove: deleteContactAction.bind(null, slug, client.id),
        makeDecisionMaker: setDecisionMakerAction.bind(null, slug, client.id),
        sendIntake: sendIntakeAction.bind(null, slug, client.id),
      }}
    />
  );
}
