import type { EmailMessage } from '@/lib/adapters/email';
import { ROLE_LABELS, type MemberRole } from '@/lib/auth/roles';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function layout(body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f5f7;font-family:system-ui,sans-serif;color:#1c2024">
<div style="max-width:520px;margin:32px auto;background:#fff;border-radius:12px;padding:32px">${body}
<p style="margin-top:32px;font-size:12px;color:#60646c">Sent by One Two One.</p></div></body></html>`;
}

export function invitationEmail(input: {
  to: string;
  workspaceName: string;
  inviterName: string;
  role: MemberRole;
  url: string;
  expiresDays: number;
}): Omit<EmailMessage, 'idempotencyKey'> {
  const role = ROLE_LABELS[input.role].toLowerCase();
  const subject = `${input.inviterName} invited you to ${input.workspaceName}`;
  const text = `${input.inviterName} invited you to join ${input.workspaceName} on One Two One as ${role}.

Accept the invitation: ${input.url}

The link works once and expires in ${String(input.expiresDays)} days. If you did not expect this, ignore this email.`;
  const html =
    layout(`<h1 style="font-size:20px;margin:0 0 12px">Join ${escapeHtml(input.workspaceName)}</h1>
<p>${escapeHtml(input.inviterName)} invited you to join <strong>${escapeHtml(input.workspaceName)}</strong> as ${escapeHtml(role)}.</p>
<p><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#6e56cf;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Accept invitation</a></p>
<p style="font-size:13px;color:#60646c">The link works once and expires in ${String(input.expiresDays)} days. If you did not expect this, ignore this email.</p>`);
  return { to: input.to, subject, text, html, tag: 'invitation' };
}

export function intakeEmail(input: {
  to: string;
  contactName: string;
  workspaceName: string;
  formName: string;
  url: string;
}): Omit<EmailMessage, 'idempotencyKey'> {
  const subject = `${input.workspaceName}: please complete "${input.formName}"`;
  const text = `Hi ${input.contactName},

${input.workspaceName} asked you to fill in "${input.formName}" so they can get started.

Open your client portal: ${input.url}

The link signs you in once and expires in 1 hour. If it has expired, ask ${input.workspaceName} to send a new one. We never ask for passwords to your other accounts.`;
  const html = layout(`<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(input.formName)}</h1>
<p>Hi ${escapeHtml(input.contactName)},</p>
<p><strong>${escapeHtml(input.workspaceName)}</strong> asked you to fill in this form so they can get started.</p>
<p><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#6e56cf;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open the form</a></p>
<p style="font-size:13px;color:#60646c">The link signs you in once and expires in 1 hour. We never ask for passwords to your other accounts.</p>`);
  return { to: input.to, subject, text, html, tag: 'intake' };
}

export function proposalEmail(input: {
  to: string;
  contactName: string;
  workspaceName: string;
  proposalTitle: string;
  url: string;
}): Omit<EmailMessage, 'idempotencyKey'> {
  const subject = `${input.workspaceName} sent you a proposal: ${input.proposalTitle}`;
  const text = `Hi ${input.contactName},

${input.workspaceName} sent you a proposal: "${input.proposalTitle}".

Review it in your client portal: ${input.url}

The link signs you in once and expires in 1 hour. If it has expired, ask ${input.workspaceName} to send a new one.`;
  const html =
    layout(`<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(input.proposalTitle)}</h1>
<p>Hi ${escapeHtml(input.contactName)},</p>
<p><strong>${escapeHtml(input.workspaceName)}</strong> sent you a proposal to review.</p>
<p><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#6e56cf;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Review the proposal</a></p>
<p style="font-size:13px;color:#60646c">The link signs you in once and expires in 1 hour.</p>`);
  return { to: input.to, subject, text, html, tag: 'proposal' };
}
