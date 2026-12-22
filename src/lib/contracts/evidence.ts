import { formatInTimeZone } from 'date-fns-tz';

export interface SignatureEvidence {
  signer_kind: 'client' | 'agency';
  signer_name: string;
  signer_email: string;
  signed_at: string;
  ip: string | null;
  user_agent: string | null;
  consent_text: string;
  body_sha256: string;
}

export function isSha256Hex(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

/** 64 hex chars in groups of 8, easier to compare by eye on the certificate. */
export function formatHash(hex: string): string {
  if (!isSha256Hex(hex)) throw new RangeError('Not a SHA-256 hex digest');
  return hex.match(/.{8}/g)?.join(' ') ?? hex;
}

/** Rows of the signature certificate page: time in UTC and in the workspace timezone. */
export function certificateRows(
  sig: SignatureEvidence,
  timeZone: string,
  contractHash: string,
): [label: string, value: string][] {
  const at = new Date(sig.signed_at);
  return [
    ['Signed by', `${sig.signer_name} (${sig.signer_kind === 'client' ? 'client' : 'agency'})`],
    ['Email', sig.signer_email],
    ['Signed at (UTC)', formatInTimeZone(at, 'UTC', "yyyy-MM-dd HH:mm:ss 'UTC'")],
    [`Signed at (${timeZone})`, formatInTimeZone(at, timeZone, 'yyyy-MM-dd HH:mm:ss zzz')],
    ['IP address', sig.ip ?? 'Not recorded'],
    ['Browser', sig.user_agent ?? 'Not recorded'],
    ['Consent', sig.consent_text],
    ['Document hash (SHA-256)', formatHash(sig.body_sha256)],
    ['Hash matches contract', sig.body_sha256 === contractHash ? 'Yes' : 'NO — document changed'],
  ];
}
