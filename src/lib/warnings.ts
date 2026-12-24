/** Warning kinds and their labels; mirrors the check on warning_dismissals.kind. */
export const WARNING_KINDS = [
  'late_payment',
  'client_slow_deliverable',
  'client_slow_change',
  'team_slow_reply',
  'scope_requests',
  'scope_budget',
] as const;
export type WarningKind = (typeof WARNING_KINDS)[number];

export const WARNING_LABELS: Record<WarningKind, string> = {
  late_payment: 'Late payment',
  client_slow_deliverable: 'Client slow to review',
  client_slow_change: 'Client slow to decide',
  team_slow_reply: 'Reply owed',
  scope_requests: 'Scope creep',
  scope_budget: 'Budget burn',
};

export function isWarningKind(v: string): v is WarningKind {
  return (WARNING_KINDS as readonly string[]).includes(v);
}

/** Defaults when a workspace has no settings row (keep in step with 0027). */
export const WARNING_DEFAULTS = {
  late_payment_days: 7,
  client_reply_days: 5,
  team_reply_days: 2,
  scope_requests: 3,
  scope_budget_pct: 90,
} as const;
export type WarningSettings = { [K in keyof typeof WARNING_DEFAULTS]: number | null };
