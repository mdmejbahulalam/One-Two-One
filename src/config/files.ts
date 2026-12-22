/** Upload rules (spec §9). Max size is plan-configurable; this is the default. */
export const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024;
export const SIGNED_URL_TTL_SECONDS = 5 * 60;
export const STORAGE_BUCKET = 'files';

export const ALLOWED_FILE_TYPES = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'text/csv': ['csv'],
  'text/plain': ['txt'],
  'application/zip': ['zip'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
} as const satisfies Record<string, readonly string[]>;

export type AllowedMime = keyof typeof ALLOWED_FILE_TYPES;

export function isAllowedMime(mime: string): mime is AllowedMime {
  return Object.hasOwn(ALLOWED_FILE_TYPES, mime);
}

/** Lowercase, ASCII-only, no path separators; keeps the extension. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .toLowerCase()
    .slice(0, 120);
  return cleaned || 'file';
}

/** Storage path: {workspace_id}/{client_id}/{uuid}-{safe_name}. */
export function storagePath(
  workspaceId: string,
  clientId: string,
  fileId: string,
  name: string,
): string {
  return `${workspaceId}/${clientId}/${fileId}-${safeFileName(name)}`;
}
