import { MarkdownView } from '@/components/markdown-view';
import { formatDueDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { ReportData } from '@/lib/reports';
import { formatMinutes } from '@/lib/time/duration';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `report-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-md border border-border-subtle p-4"
    >
      <h3 id={id} className="text-md font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** The client-facing body of a report: the team's summary, then the period's sections. */
export function ReportView({ summary, data }: { summary: string; data: ReportData }) {
  const cr = data.change_requests;
  return (
    <div className="flex flex-col gap-4" data-testid="report-view">
      {summary.trim() ? (
        <Section title="Summary">
          <MarkdownView source={summary} />
        </Section>
      ) : null}
      <Section title="At a glance">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Tasks completed" value={data.tasks_done.count} />
          <Stat label="Deliverables approved" value={data.deliverables.approved.length} />
          <Stat label="Hours of work" value={formatMinutes(data.time.minutes)} />
          <Stat label="Change requests" value={cr.opened} />
        </dl>
      </Section>
      <Section title="Work completed">
        {data.tasks_done.items.length ? (
          <ul className="flex flex-col gap-1 text-base">
            {data.tasks_done.items.map((t, n) => (
              <li key={n}>
                {t.title}{' '}
                <span className="text-fg-secondary">
                  · {t.project} · {formatDueDate(t.date)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">
            {data.tasks_done.count
              ? `${String(data.tasks_done.count)} tasks completed behind the scenes.`
              : 'No tasks completed in this period.'}
          </p>
        )}
        {data.tasks_done.count > data.tasks_done.items.length && data.tasks_done.items.length ? (
          <p className="text-sm text-fg-secondary">
            Plus {data.tasks_done.count - data.tasks_done.items.length} more behind the scenes.
          </p>
        ) : null}
      </Section>
      <Section title="Deliverables">
        <p className="text-base">
          {data.deliverables.shared} shared for review, {data.deliverables.approved.length}{' '}
          approved.
        </p>
        {data.deliverables.approved.length ? (
          <ul className="flex flex-col gap-1 text-base">
            {data.deliverables.approved.map((d, n) => (
              <li key={n}>
                {d.title}{' '}
                <span className="text-fg-secondary">· approved {formatDueDate(d.date)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Section>
      <Section title="Scope">
        <p className="text-base">
          {cr.opened} change requests opened, {cr.approved} approved, {cr.rejected} declined.
        </p>
      </Section>
      <Section title="Time">
        {data.time.projects.length ? (
          <table className="w-full text-base">
            <caption className="sr-only">Hours by project</caption>
            <thead>
              <tr className="text-left text-sm text-fg-muted">
                <th scope="col" className="font-normal">
                  Project
                </th>
                <th scope="col" className="text-right font-normal">
                  Hours
                </th>
              </tr>
            </thead>
            <tbody>
              {data.time.projects.map((p, n) => (
                <tr key={n}>
                  <td>{p.project}</td>
                  <td className="text-right tabular-nums">{formatMinutes(p.minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-base text-fg-secondary">No time tracked in this period.</p>
        )}
      </Section>
      <Section title="Billing">
        {data.invoices.issued.length ? (
          <ul className="flex flex-col gap-1 text-base">
            {data.invoices.issued.map((i) => (
              <li key={i.number}>
                {i.number} · {formatDueDate(i.date)} · {formatMoney(i.total_minor, i.currency)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">No invoices issued in this period.</p>
        )}
        {data.invoices.paid.length ? (
          <p className="text-base">
            Payments received:{' '}
            {data.invoices.paid.map((p) => formatMoney(p.amount_minor, p.currency)).join(', ')}
          </p>
        ) : null}
      </Section>
      <Section title="Coming up">
        {data.upcoming.length ? (
          <ul className="flex flex-col gap-1 text-base">
            {data.upcoming.map((t, n) => (
              <li key={n}>
                {t.title}{' '}
                <span className="text-fg-secondary">
                  · {t.project} · due {formatDueDate(t.due)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-fg-secondary">Nothing scheduled for the next 30 days.</p>
        )}
      </Section>
    </div>
  );
}
