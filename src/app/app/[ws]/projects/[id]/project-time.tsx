import { Timer } from 'lucide-react';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatTile } from '@/components/ui/stat-tile';
import { EmptyState } from '@/components/ui/states';
import { projectBilling, projectTimeSummary } from '@/features/time/queries';
import { fromMinorUnits, formatMoney } from '@/lib/money';
import { formatMinutes, valueOf } from '@/lib/time/duration';
import { saveProjectRateAction } from '../../time/actions';
import { RateForm } from '@/components/time/rate-form';

/** Project → Time: estimate vs logged per task, budget burn, billable value; cost for admins. */
export async function ProjectTime({
  workspaceId,
  slug,
  projectId,
  currency,
  budgetMinor,
  hourlyRateMinor,
  isAdmin,
}: {
  workspaceId: string;
  slug: string;
  projectId: string;
  currency: string;
  budgetMinor: number | null;
  hourlyRateMinor: number | null;
  isAdmin: boolean;
}) {
  const [rows, billing] = await Promise.all([
    projectTimeSummary(projectId),
    projectBilling(workspaceId, projectId),
  ]);
  const money = (minutes: number) =>
    hourlyRateMinor === null
      ? ''
      : ` · ${formatMoney(valueOf(minutes, hourlyRateMinor), currency)}`;
  const logged = rows.reduce((s, r) => s + r.loggedMinutes, 0);
  const billable = rows.reduce((s, r) => s + r.billableMinutes, 0);
  const estimate = rows.reduce((s, r) => s + (r.estimateMinutes ?? 0), 0);
  const value = hourlyRateMinor === null ? null : valueOf(billable, hourlyRateMinor);
  const cost = isAdmin ? rows.reduce((s, r) => s + (r.costMinor ?? 0), 0) : null;
  const burn =
    value !== null && budgetMinor ? Math.min(100, Math.round((value / budgetMinor) * 100)) : null;
  const visible = rows.filter((r) => r.loggedMinutes > 0 || r.estimateMinutes);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Logged"
          value={<span data-testid="project-logged">{formatMinutes(logged)}</span>}
          hint={estimate ? `of ${formatMinutes(estimate)} estimated` : 'No estimates yet'}
        />
        <StatTile
          label="Billable value"
          value={value === null ? '—' : formatMoney(value, currency)}
          hint={
            hourlyRateMinor === null
              ? 'Set an hourly rate to see value'
              : `${formatMinutes(billable)} at ${formatMoney(hourlyRateMinor, currency)}/h`
          }
        />
        <StatTile
          label="Budget used"
          value={burn === null ? '—' : `${String(burn)}%`}
          hint={
            budgetMinor === null
              ? 'No budget on this project'
              : `of ${formatMoney(budgetMinor, currency)}`
          }
        />
        {cost !== null ? (
          <StatTile
            label="Margin"
            value={
              <span data-testid="project-margin">
                {value === null ? '—' : formatMoney(value - cost, currency)}
              </span>
            }
            hint={`Cost ${formatMoney(cost, currency)} from member rates`}
          />
        ) : null}
      </div>
      {burn !== null ? <ProgressBar value={burn} label="Budget used" /> : null}
      <p className="text-base text-fg-secondary" data-testid="project-billing">
        Billed {formatMinutes(billing.billed)}
        {money(billing.billed)} · Not yet billed {formatMinutes(billing.unbilled)}
        {money(billing.unbilled)}
        {isAdmin && billing.unbilled > 0 ? ' — add it from a draft invoice for this client.' : ''}
      </p>

      {isAdmin ? (
        <RateForm
          label={`Hourly rate (${currency})`}
          hint="What this project bills per hour. Leave empty to clear."
          initial={hourlyRateMinor === null ? '' : fromMinorUnits(hourlyRateMinor, currency)}
          save={saveProjectRateAction.bind(null, slug, projectId)}
        />
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={Timer}
          title="No time logged yet"
          description="Start a timer or log time from a task to see it here."
        />
      ) : (
        <table className="w-full text-base">
          <caption className="sr-only">Time per task</caption>
          <thead>
            <tr className="border-b border-border-subtle text-left text-sm text-fg-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Task
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Estimate
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Logged
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Remaining
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Billable
              </th>
              {isAdmin ? (
                <th scope="col" className="py-2 font-medium">
                  Cost
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const left = r.estimateMinutes === null ? null : r.estimateMinutes - r.loggedMinutes;
              return (
                <tr key={r.taskId ?? 'none'} className="border-b border-border-subtle">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    {r.taskId ? (
                      <a href={`/app/${slug}/projects/${projectId}/tasks/${r.taskId}`}>
                        {r.taskTitle}
                      </a>
                    ) : (
                      <span className="text-fg-secondary">{r.taskTitle}</span>
                    )}
                  </th>
                  <td className="num py-2 pr-3">
                    {r.estimateMinutes === null ? '—' : formatMinutes(r.estimateMinutes)}
                  </td>
                  <td className="num py-2 pr-3">{formatMinutes(r.loggedMinutes)}</td>
                  <td
                    className={
                      left !== null && left < 0 ? 'num py-2 pr-3 text-danger' : 'num py-2 pr-3'
                    }
                  >
                    {left === null
                      ? '—'
                      : left < 0
                        ? `${formatMinutes(-left)} over`
                        : formatMinutes(left)}
                  </td>
                  <td className="num py-2 pr-3">{formatMinutes(r.billableMinutes)}</td>
                  {isAdmin ? (
                    <td className="num py-2">{formatMoney(r.costMinor ?? 0, currency)}</td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
