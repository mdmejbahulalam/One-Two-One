import { ALLOWED_FILE_TYPES, type AllowedMime } from '@/config/files';
import { sniffImage } from './image';

const OFFICE = new Set<AllowedMime>([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

function mimeForExtension(ext: string): AllowedMime | null {
  for (const [mime, exts] of Object.entries(ALLOWED_FILE_TYPES) as [
    AllowedMime,
    readonly string[],
  ][]) {
    if (exts.includes(ext)) return mime;
  }
  return null;
}

function isUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * Decides an upload's real type from its bytes (spec §9: verify magic bytes), using the
 * file name only to tell apart formats that share a container (zip vs. Office files, csv vs.
 * txt). Returns null when the content is not an allowed type or does not match the name.
 * SVG is not accepted for general files (it can carry script).
 */
export function detectFileType(bytes: Uint8Array, name: string): AllowedMime | null {
  const claimed = mimeForExtension(extensionOf(name));
  if (!claimed) return null;
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);

  const image = sniffImage(bytes);
  if (image && image !== 'image/svg+xml') return image === claimed ? image : null;
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return claimed === 'application/pdf' ? claimed : null;
  if (starts([0x50, 0x4b, 0x03, 0x04]) || starts([0x50, 0x4b, 0x05, 0x06])) {
    return claimed === 'application/zip' || OFFICE.has(claimed) ? claimed : null;
  }
  if ((claimed === 'text/csv' || claimed === 'text/plain') && isUtf8Text(bytes)) return claimed;
  return null;
}
