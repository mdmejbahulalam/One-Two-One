/** Keyset ("cursor") pagination helpers: cursors are opaque base64url JSON, validated on read. */

export const PAGE_SIZE = 50;

export function encodeCursor(values: (string | number)[]): string {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

/** Decodes a cursor into `n` string/number parts; anything malformed is treated as "no cursor". */
export function decodeCursor(raw: unknown, n: number): (string | number)[] | null {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  try {
    const v: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!Array.isArray(v) || v.length !== n) return null;
    if (!v.every((x) => (typeof x === 'string' && x.length <= 100) || typeof x === 'number'))
      return null;
    return v as (string | number)[];
  } catch {
    return null;
  }
}

/** Value safe inside a PostgREST or() filter: double-quoted, quotes and backslashes escaped. */
export function pgrstQuote(v: string | number): string {
  return `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Splits a page fetched with limit(size + 1) into rows and whether there is more. */
export function takePage<T>(rows: T[], size = PAGE_SIZE): { rows: T[]; hasMore: boolean } {
  return { rows: rows.slice(0, size), hasMore: rows.length > size };
}
