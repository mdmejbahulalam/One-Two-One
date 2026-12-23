import { escapeHtml, layout } from '@/lib/email/templates';
import { formatDueDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

/**
 * Renders email_outbox rows queued by database triggers and jobs (template + data) into
 * subject/html/text. Pure: links are made absolute with appUrl; the PDF link is a signed,
 * expiring URL the worker creates. Unknown templates throw so the row is marked failed.
 */

export interface DigestItem {
  title: string;
  link: string | null;
}

export interface RenderContext {
  appUrl: string;
  pdfUrl?: string | null;
  digest?: DigestItem[];
}

type Data = Record<string, unknown>;

const str = (d: Data, k: string): string => {
  const v = d[k];
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
};
const num = (d: Data, k: string): number => {
  const v = d[k];
  return typeof v === 'number' ? v : Number(v ?? 0);
};

function button(href: string, label: string): string {
  return `<p><a href="${escapeHtml(href)}" style="display:inline-block;background:#6e56cf;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>`;
}

function absolute(appUrl: string, path: string): string {
  if (!path) return appUrl;
  return path.startsWith('/') ? `${appUrl.replace(/\/$/, '')}${path}` : appUrl;
}

export function renderOutboxEmail(
  row: { template: string | null; subject: string; data: unknown },
  ctx: RenderContext,
): { subject: string; html: string; text: string } {
  const d = (row.data && typeof row.data === 'object' ? row.data : {}) as Data;
  switch (row.template) {
    case 'notification': {
      const link = absolute(ctx.appUrl, str(d, 'link'));
      const body = str(d, 'body');
      return {
        subject: row.subject,
        text: `${str(d, 'title')}\n\n${body ? `${body}\n\n` : ''}Open: ${link}\n\nYou get this email because of your notification settings in ${str(d, 'workspace')}.`,
        html: layout(`<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(str(d, 'title'))}</h1>
${body ? `<p>${escapeHtml(body)}</p>` : ''}${button(link, 'Open')}
<p style="font-size:13px;color:#60646c">You get this email because of your notification settings in ${escapeHtml(str(d, 'workspace'))}.</p>`),
      };
    }
    case 'invoice.sent':
    case 'invoice.reminder': {
      const currency = str(d, 'currency');
      const due = formatMoney(num(d, 'due_minor'), currency);
      const dueDate = formatDueDate(str(d, 'due_date'));
      const link = absolute(ctx.appUrl, str(d, 'link'));
      const offset = num(d, 'offset_days');
      const lead =
        row.template === 'invoice.sent'
          ? `${str(d, 'workspace')} sent you invoice ${str(d, 'number')} for ${formatMoney(num(d, 'total_minor'), currency)}, due ${dueDate}.`
          : offset < 0
            ? `A friendly reminder: invoice ${str(d, 'number')} (${due} still due) is due on ${dueDate}.`
            : offset === 0
              ? `Invoice ${str(d, 'number')} (${due} still due) is due today.`
              : `Invoice ${str(d, 'number')} (${due} still due) was due on ${dueDate}. If you have already paid, thank you and please ignore this email.`;
      const pdf = ctx.pdfUrl
        ? {
            text: `\nDownload the PDF (link expires in 7 days): ${ctx.pdfUrl}`,
            html: `<p><a href="${escapeHtml(ctx.pdfUrl)}">Download the PDF</a> <span style="font-size:13px;color:#60646c">(link expires in 7 days)</span></p>`,
          }
        : { text: '', html: '' };
      return {
        subject: row.subject,
        text: `Hi ${str(d, 'client')},\n\n${lead}\n\nView and pay in your client portal: ${link}${pdf.text}`,
        html: layout(`<h1 style="font-size:18px;margin:0 0 12px">Invoice ${escapeHtml(str(d, 'number'))}</h1>
<p>Hi ${escapeHtml(str(d, 'client'))},</p><p>${escapeHtml(lead)}</p>
<p style="font-size:16px"><strong>Still due: ${escapeHtml(due)}</strong></p>${button(link, 'View invoice')}${pdf.html}`),
      };
    }
    case 'digest.daily': {
      const items = ctx.digest ?? [];
      const listText = items
        .map((i) => `- ${i.title}${i.link ? ` (${absolute(ctx.appUrl, i.link)})` : ''}`)
        .join('\n');
      const listHtml = items
        .map((i) =>
          i.link
            ? `<li><a href="${escapeHtml(absolute(ctx.appUrl, i.link))}">${escapeHtml(i.title)}</a></li>`
            : `<li>${escapeHtml(i.title)}</li>`,
        )
        .join('');
      return {
        subject: row.subject,
        text: `Unread in ${str(d, 'workspace')} from the last day:\n\n${listText}\n\nTurn the digest off in Settings > Notifications.`,
        html: layout(`<h1 style="font-size:18px;margin:0 0 12px">Your daily summary</h1>
<p>Unread in ${escapeHtml(str(d, 'workspace'))} from the last day:</p><ul>${listHtml}</ul>
<p style="font-size:13px;color:#60646c">Turn the digest off in Settings &gt; Notifications.</p>`),
      };
    }
    default:
      throw new Error(`Unknown email template: ${row.template ?? 'none'}`);
  }
}

/** Exponential backoff for failed sends: 2^attempts minutes, capped at 6 hours. */
export function nextAttemptAt(attempts: number, now: Date = new Date()): Date {
  const minutes = Math.min(2 ** attempts, 360);
  return new Date(now.getTime() + minutes * 60_000);
}
