import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import type { z } from 'zod';
import {
  AppError,
  type ActionResult,
  type FieldErrors,
  fail,
  ok,
  toActionError,
} from '@/lib/errors';

/** Form state used with React's useActionState. */
export type FormState<T = undefined> = ActionResult<T> | null;

/** Flattens a Zod error into `{ field: [messages] }` for the form. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/** Parses FormData (or an object) with a strict schema; throws VALIDATION with field errors. */
export function parseInput<S extends z.ZodType>(
  schema: S,
  input: FormData | Record<string, unknown>,
): z.infer<S> {
  const raw = input instanceof FormData ? Object.fromEntries(input.entries()) : input;
  const result = schema.safeParse(raw);
  if (!result.success) throw new AppError('VALIDATION', undefined, fieldErrorsOf(result.error));
  return result.data;
}

/**
 * Wraps an action body: returns `{ ok, data }` or a safe `{ ok: false, error }`. Errors
 * are mapped by toActionError, so SQL and stack traces never reach the browser.
 * Framework control flow (redirect/notFound) is re-thrown.
 */
export async function runAction<T>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await body());
  } catch (err) {
    unstable_rethrow(err);
    const error = toActionError(err);
    if (error.code === 'INTERNAL') console.error('[action] unexpected error', err);
    return fail(error.code, error.message, error.fieldErrors);
  }
}
