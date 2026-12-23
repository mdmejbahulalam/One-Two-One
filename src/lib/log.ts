import 'server-only';

type Level = 'info' | 'warn' | 'error';
export type LogFields = Record<string, string | number | boolean | null | undefined>;

/** Field names that may carry personal data or secrets; their values are never logged. */
const SENSITIVE =
  /(e-?mail|name|phone|address|token|secret|password|key|authorization|cookie|ip|body|content|note|message_text)/i;

export function scrub(fields: LogFields): LogFields {
  const out: LogFields = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = SENSITIVE.test(k) ? '[redacted]' : typeof v === 'string' ? v.slice(0, 300) : v;
  }
  return out;
}

/**
 * Structured server log: one JSON line per event (Vercel and most log drains parse it).
 * Pass ids and codes, never personal data; sensitive-looking fields are redacted anyway.
 */
function write(level: Level, event: string, fields: LogFields = {}) {
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...scrub(fields) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, fields?: LogFields) => {
    write('info', event, fields);
  },
  warn: (event: string, fields?: LogFields) => {
    write('warn', event, fields);
  },
  error: (event: string, fields?: LogFields) => {
    write('error', event, fields);
  },
};
