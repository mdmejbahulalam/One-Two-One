import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_MAX_FILE_BYTES, STORAGE_BUCKET, storagePath } from '@/config/files';
import { AppError } from '@/lib/errors';
import { detectFileType } from '@/lib/file-type';
import { sniffImage, stripImageMetadata } from '@/lib/image';
import type { Database } from '@/lib/supabase/types';

export interface UploadInput {
  /** The caller's own (RLS) client: storage and table policies decide what is allowed. */
  supabase: SupabaseClient<Database>;
  workspaceId: string;
  clientId: string;
  file: File;
  visibility: 'internal' | 'client';
  uploader: { id: string; kind: 'member' | 'client' };
  /** Optional links (task attachments, deliverables). */
  projectId?: string | null;
  taskId?: string | null;
}

/**
 * Stores one file for a client (spec §9): size limit, type from magic bytes (never the
 * browser's MIME), image metadata stripped, SHA-256 recorded, private bucket path
 * {workspace}/{client}/{id}-{name}. Returns the files row id. The object is removed again
 * if the row cannot be written (for example a plan storage limit).
 */
export async function uploadClientFile(input: UploadInput): Promise<string> {
  const { supabase, file } = input;
  if (file.size === 0) throw new AppError('VALIDATION', 'Choose a file to upload.');
  if (file.size > DEFAULT_MAX_FILE_BYTES) {
    throw new AppError('VALIDATION', 'Files can be up to 25 MB.');
  }
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  const type = detectFileType(bytes, file.name);
  if (!type) {
    throw new AppError(
      'VALIDATION',
      'This file type is not allowed, or the file does not match its name. Use PDF, images, Office documents, CSV, TXT or ZIP.',
    );
  }
  const image = sniffImage(bytes);
  if (image) bytes = stripImageMetadata(bytes, image);

  const id = randomUUID();
  const path = storagePath(input.workspaceId, input.clientId, id, file.name);
  const upload = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, Buffer.from(bytes), { contentType: type, upsert: false });
  if (upload.error) throw new AppError('FORBIDDEN', 'You cannot upload files for this client.');

  const { error } = await supabase.from('files').insert({
    id,
    client_id: input.clientId,
    workspace_id: input.workspaceId,
    storage_path: path,
    name: file.name.slice(0, 255),
    mime_type: type,
    size_bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    visibility: input.visibility,
    project_id: input.projectId ?? null,
    task_id: input.taskId ?? null,
    uploaded_by: input.uploader.id,
    uploaded_by_kind: input.uploader.kind,
  });
  if (error) {
    await supabase.storage.from(STORAGE_BUCKET).remove([path]);
    throw error;
  }
  return id;
}
