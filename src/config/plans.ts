/**
 * SaaS plans: the single source of truth (spec §10). Mirrored into the `plans`
 * table by migration 0012. Prices and limits are PLACEHOLDERS — do not invent prices.
 * `null` limit = unlimited. `null` price = "Contact us".
 */
export const PLAN_IDS = ['free', 'pro', 'agency'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanLimits {
  clients: number | null;
  seats: number | null;
  storageMb: number | null;
  portal: boolean;
  recurringInvoices: boolean;
}

export interface Plan {
  name: string;
  priceMonthly: number | null;
  limits: PlanLimits;
}

export const PLANS = {
  free: {
    name: 'Free',
    priceMonthly: null /* PLACEHOLDER */,
    limits: { clients: 3, seats: 1, storageMb: 500, portal: true, recurringInvoices: false },
  },
  pro: {
    name: 'Pro',
    priceMonthly: null /* PLACEHOLDER */,
    limits: { clients: 25, seats: 5, storageMb: 10_000, portal: true, recurringInvoices: true },
  },
  agency: {
    name: 'Agency',
    priceMonthly: null /* PLACEHOLDER */,
    limits: {
      clients: null /* unlimited */,
      seats: 25,
      storageMb: 100_000,
      portal: true,
      recurringInvoices: true,
    },
  },
} as const satisfies Record<PlanId, Plan>;

export function isPlanId(value: string): value is PlanId {
  return (PLAN_IDS as readonly string[]).includes(value);
}

/** True when `used + adding` stays within the limit (null = unlimited). */
export function withinLimit(limit: number | null, used: number, adding = 1): boolean {
  return limit === null || used + adding <= limit;
}
