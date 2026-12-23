/** Rate limits per IP and per user (spec §9). windowSec is the sliding window. */
export const RATE_LIMITS = {
  signIn: { max: 5, windowSec: 60 },
  signUp: { max: 3, windowSec: 3600 },
  invite: { max: 20, windowSec: 3600 },
  portalComment: { max: 30, windowSec: 60 },
  fileUpload: { max: 60, windowSec: 3600 },
  publicSigning: { max: 10, windowSec: 60 },
  csvImport: { max: 5, windowSec: 3600 },
  checkout: { max: 10, windowSec: 60 },
} as const satisfies Record<string, { max: number; windowSec: number }>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export const CSV_IMPORT_MAX_ROWS = 2000;
export const TRASH_RETENTION_DAYS = 30;
export const WORKSPACE_DELETION_GRACE_DAYS = 7;
export const INVITATION_TTL_DAYS = 7;
export const EXPORT_LINK_TTL_HOURS = 24;
