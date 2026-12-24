/**
 * Notification events (keys match notifications.kind / notification_preferences.event) and
 * who can switch them. Team members default to in-app; portal users default to email.
 */
export const TEAM_NOTIFICATION_EVENTS = [
  { event: 'task.assigned', label: 'A task is assigned to me' },
  { event: 'task.due_tomorrow', label: 'My task is due tomorrow' },
  { event: 'deliverable.qc_requested', label: 'A deliverable needs QC' },
  { event: 'deliverable.approved', label: 'A client approves a deliverable' },
  { event: 'deliverable.changes_requested', label: 'A client asks for changes' },
  { event: 'message.posted', label: 'A client sends a message' },
  { event: 'change_request.opened', label: 'A change request is opened' },
  { event: 'change_request.decided', label: 'A client decides a change request' },
  { event: 'proposal.viewed', label: 'A client opens a proposal' },
  { event: 'proposal.signed', label: 'A client signs' },
  { event: 'intake.submitted', label: 'A client submits an intake form' },
  { event: 'invoice.sent', label: 'An invoice is sent', admin: true },
  { event: 'invoice.paid', label: 'An invoice is paid', admin: true },
  { event: 'invoice.overdue', label: 'An invoice becomes overdue', admin: true },
  { event: 'report.drafted', label: 'A monthly report draft is ready', admin: true },
  { event: 'renewal.due', label: 'A client renewal is coming up' },
  { event: 'feedback.received', label: 'A client answers a feedback request' },
  { event: 'referral.received', label: 'A client refers a business', admin: true },
  { event: 'invitation.accepted', label: 'Someone accepts my invitation' },
] as const;

export const TEAM_CHANNEL_LABELS = {
  in_app: 'In the app',
  email: 'Email and in the app',
  off: 'Off',
} as const;

export const DIGEST_EVENT = 'digest.daily';

export type NotificationChannel = keyof typeof TEAM_CHANNEL_LABELS;
