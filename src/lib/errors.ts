export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION',
  'RATE_LIMITED',
  'PLAN_LIMIT',
  'CONFLICT',
  'MFA_REQUIRED',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type FieldErrors = Record<string, string[]>;

export interface ActionError {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: 'Please sign in to continue.',
  FORBIDDEN: 'You do not have permission to do that.',
  NOT_FOUND: 'We could not find that.',
  VALIDATION: 'Please check the highlighted fields.',
  RATE_LIMITED: 'Too many attempts. Please wait a moment and try again.',
  PLAN_LIMIT: 'Your plan limit has been reached. Upgrade to add more.',
  CONFLICT: 'This was changed by someone else. Refresh and try again.',
  MFA_REQUIRED: 'Confirm with your authenticator app to continue.',
  INTERNAL: 'Something went wrong on our side. Please try again.',
};

/** A typed, user-safe application error. `message` is shown to the user. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors: FieldErrors | undefined;

  constructor(code: ErrorCode, message?: string, fieldErrors?: FieldErrors) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(
  code: ErrorCode,
  message?: string,
  fieldErrors?: FieldErrors,
): ActionResult<never> {
  const error: ActionError = { code, message: message ?? DEFAULT_MESSAGES[code] };
  if (fieldErrors) error.fieldErrors = fieldErrors;
  return { ok: false, error };
}

/** Postgres SQLSTATE / PostgREST codes we translate into user-facing codes. */
const PG_CODE_MAP: Record<string, ErrorCode> = {
  '42501': 'FORBIDDEN', // insufficient_privilege (RLS violation)
  '23505': 'CONFLICT', // unique_violation
  '23503': 'VALIDATION', // foreign_key_violation
  '23514': 'VALIDATION', // check_violation
  '22P02': 'VALIDATION', // invalid_text_representation (bad uuid)
  PGRST116: 'NOT_FOUND', // no rows for .single()
  P0001: 'INTERNAL', // raise_exception, refined below by message prefix
};

/**
 * Convert anything thrown into a safe ActionError. Never leaks SQL, stack traces or
 * internal messages: only AppError messages and known prefixed DB errors are passed on.
 */
export function toActionError(err: unknown): ActionError {
  if (isAppError(err)) {
    const out: ActionError = { code: err.code, message: err.message };
    if (err.fieldErrors) out.fieldErrors = err.fieldErrors;
    return out;
  }
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = err as { code?: unknown; message?: unknown };
    const pgCode = typeof raw.code === 'string' ? raw.code : '';
    const msg = typeof raw.message === 'string' ? raw.message : '';
    // Triggers raise "PLAN_LIMIT: ..." / "FORBIDDEN: ..." etc. with SQLSTATE P0001.
    const prefixed = /^([A-Z_]+):\s*(.*)$/.exec(msg);
    if (prefixed && (ERROR_CODES as readonly string[]).includes(prefixed[1] ?? '')) {
      const code = prefixed[1] as ErrorCode;
      // Our own SQL validation messages are written for users ("\"Goals\" is required"),
      // so they are shown; every other prefixed error keeps its generic message.
      const detail = prefixed[2]?.trim() ?? '';
      if (code === 'VALIDATION' && detail && detail.length <= 300) {
        return {
          code,
          message:
            detail.charAt(0).toUpperCase() + detail.slice(1) + (/[.!?]$/.test(detail) ? '' : '.'),
        };
      }
      return { code, message: DEFAULT_MESSAGES[code] };
    }
    const mapped = PG_CODE_MAP[pgCode];
    if (mapped) return { code: mapped, message: DEFAULT_MESSAGES[mapped] };
  }
  return { code: 'INTERNAL', message: DEFAULT_MESSAGES.INTERNAL };
}
