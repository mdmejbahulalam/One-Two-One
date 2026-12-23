import type { Metadata } from 'next';
import { requireWorkspace } from '@/lib/auth/session';
import { describeOffset } from '@/lib/invoices/rules';
import { createClient } from '@/lib/supabase/server';
import { saveReminderDaysAction } from '../actions';
import { ReminderDaysForm } from './reminder-days-form';

export const metadata: Metadata = { title: 'Payment reminders' };

export default async function RemindersPage({ params }: PageProps<'/app/[ws]/invoices/reminders'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const supabase = await createClient();
  const { data } = await supabase
    .from('workspaces')
    .select('invoice_reminder_days')
    .eq('id', ctx.workspace.id)
    .single();
  const days = [...(data?.invoice_reminder_days ?? [])].sort((a, b) => a - b);
  return (
    <>
      <header>
        <h1 className="text-xl font-semibold">Payment reminders</h1>
        <p className="max-w-2xl text-base text-fg-secondary">
          Unpaid invoices are emailed to the client&apos;s billing contacts on these days. Reminders
          stop as soon as an invoice is paid or voided. Days count in {ctx.workspace.timezone}.
        </p>
      </header>
      <section aria-labelledby="current-heading" className="flex flex-col gap-2">
        <h2 id="current-heading" className="text-lg font-semibold">
          Current schedule
        </h2>
        {days.length ? (
          <ul className="list-disc pl-5 text-base">
            {days.map((d) => (
              <li key={d}>{describeOffset(d).replace(/^./, (c) => c.toUpperCase())}</li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">Reminders are off.</p>
        )}
      </section>
      <ReminderDaysForm
        initial={days.join(', ')}
        save={saveReminderDaysAction.bind(null, ctx.workspace.slug)}
      />
    </>
  );
}
