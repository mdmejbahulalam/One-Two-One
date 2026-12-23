import { captureError } from '@/lib/adapters/errors';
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
export type FormState<T = unknown> = ActionResult<T> | null;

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
  const raw = input instanceof FormData ? formDataToObject(input) : input;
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
    if (error.code === 'INTERNAL') await captureError(err, { where: 'action' });
    return fail(error.code, error.message, error.fieldErrors);
  }
}

/** FormData to a plain object, dropping React's progressive-enhancement fields ($ACTION_*). */
export function formDataToObject(form: FormData): Record<string, FormDataEntryValue> {
  const out: Record<string, FormDataEntryValue> = {};
  for (const [key, value] of form.entries()) {
    if (!key.startsWith('$ACTION')) out[key] = value;
  }
  return out;
}
