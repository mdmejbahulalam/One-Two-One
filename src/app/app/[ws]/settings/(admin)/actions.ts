'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { INVITATION_TTL_DAYS } from '@/config/limits';
import { parseInput, runAction, type FormState } from '@/lib/actions';
import { email } from '@/lib/adapters/email';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { audit } from '@/lib/audit';
import { ADMIN_ROLES, OWNER_ONLY } from '@/lib/auth/roles';
import {
  requireRecentMfa,
  requireRole,
  requireWorkspace,
  type WorkspaceContext,
} from '@/lib/auth/session';
import { invitationEmail } from '@/lib/email/templates';
import { publicEnv } from '@/lib/env';
import { AppError, type ActionResult } from '@/lib/errors';
import { sniffImage, stripImageMetadata } from '@/lib/image';
import { generateInviteToken } from '@/lib/invitations/token';
import { clientIp } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import { checkSvg } from '@/lib/svg';
import { emailSchema } from '@/lib/validation/auth';
import { brandColorSchema, generalSettingsSchema } from '@/lib/validation/workspace';

/** Resolves the route slug to a workspace the caller belongs to, with one of `roles`. */
async function workspaceFor(
  slug: string,
  roles: readonly ('owner' | 'admin' | 'member')[],
): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, roles);
  return ctx;
}

function settingsPath(slug: string, page: string): string {
  return `/app/${slug}/settings/${page}`;
}

// ---------- General ----------

export async function updateGeneralAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let newSlug = slug;
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    const input = parseInput(generalSettingsSchema, formData);
    const supabase = await createClient();
    const { error } = await supabase
      .from('workspaces')
      .update({
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        currency: input.currency,
      })
      .eq('id', ctx.workspace.id);
    if (error) {
      if (error.code === '23505') {
        throw new AppError('CONFLICT', 'That address is taken. Choose another.', {
          slug: ['That address is taken.'],
        });
      }
      throw error;
    }
    const before = {
      name: ctx.workspace.name,
      slug: ctx.workspace.slug,
      timezone: ctx.workspace.timezone,
      currency: ctx.workspace.currency,
    };
    await audit({
      action: 'workspace.settings_changed',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      before,
      after: input,
    });
    newSlug = input.slug;
  });
  if (result.ok && newSlug !== slug) redirect(settingsPath(newSlug, 'general'));
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

// ---------- Branding ----------

const MAX_LOGO_BYTES = 1024 * 1024;
const LOGO_TYPES = { 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' } as const;

export async function uploadLogoAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    const file = formData.get('logo');
    if (!(file instanceof File) || file.size === 0)
      throw new AppError('VALIDATION', 'Choose a logo file.');
    if (file.size > MAX_LOGO_BYTES)
      throw new AppError('VALIDATION', 'The logo must be 1 MB or smaller.');
    await enforceRateLimit('fileUpload', [await clientIp(), ctx.user.id]);
    let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (type !== 'image/png' && type !== 'image/webp' && type !== 'image/svg+xml') {
      throw new AppError('VALIDATION', 'Use a PNG, WebP or SVG file.');
    }
    if (type === 'image/svg+xml') {
      const check = checkSvg(new TextDecoder().decode(bytes));
      if (!check.ok) throw new AppError('VALIDATION', `This SVG cannot be used: ${check.reason}.`);
    } else {
      bytes = stripImageMetadata(bytes, type);
    }
    const path = `${ctx.workspace.id}/logo-${randomUUID()}.${LOGO_TYPES[type]}`;
    const supabase = await createClient();
    const upload = await supabase.storage
      .from('branding')
      .upload(path, Buffer.from(bytes), { contentType: type, upsert: false });
    if (upload.error) throw new AppError('INTERNAL');
    const { error } = await supabase
      .from('workspaces')
      .update({ logo_path: path })
      .eq('id', ctx.workspace.id);
    if (error) {
      await supabase.storage.from('branding').remove([path]);
      throw error;
    }
    if (ctx.workspace.logo_path)
      await supabase.storage.from('branding').remove([ctx.workspace.logo_path]);
    await audit({
      action: 'workspace.settings_changed',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      after: { logo_path: path },
    });
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'branding'));
  return result;
}

export async function removeLogoAction(slug: string, _prev: FormState): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    if (!ctx.workspace.logo_path) return;
    const supabase = await createClient();
    const { error } = await supabase
      .from('workspaces')
      .update({ logo_path: null })
      .eq('id', ctx.workspace.id);
    if (error) throw error;
    await supabase.storage.from('branding').remove([ctx.workspace.logo_path]);
    await audit({
      action: 'workspace.settings_changed',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      before: { logo_path: ctx.workspace.logo_path },
      after: { logo_path: null },
    });
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'branding'));
  return result;
}

export async function updateBrandColorAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    const { brandColor } = parseInput(z.strictObject({ brandColor: brandColorSchema }), formData);
    const supabase = await createClient();
    const { error } = await supabase
      .from('workspaces')
      .update({ brand_color: brandColor })
      .eq('id', ctx.workspace.id);
    if (error) throw error;
    await audit({
      action: 'workspace.settings_changed',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      before: { brand_color: ctx.workspace.brand_color },
      after: { brand_color: brandColor },
    });
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'branding'));
  return result;
}

// ---------- Team ----------

const inviteSchema = z.strictObject({ email: emailSchema, role: z.enum(['admin', 'member']) });

export async function inviteMemberAction(
  slug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    const input = parseInput(inviteSchema, formData);
    await enforceRateLimit('invite', [await clientIp(), ctx.user.id]);
    const supabase = await createClient();
    // One live invitation per address: withdraw any earlier pending one first.
    await supabase
      .from('invitations')
      .update({ revoked_at: new Date().toISOString() })
      .eq('workspace_id', ctx.workspace.id)
      .eq('email', input.email)
      .is('accepted_at', null)
      .is('revoked_at', null);
    const { token, hash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 86_400_000).toISOString();
    const { data: invitation, error } = await supabase
      .from('invitations')
      .insert({
        workspace_id: ctx.workspace.id,
        email: input.email,
        role: input.role,
        token_hash: hash,
        expires_at: expiresAt,
      })
      .select('id')
      .single();
    if (error) {
      if (error.message.startsWith('CONFLICT')) {
        throw new AppError('CONFLICT', 'That person is already a member.', {
          email: ['Already a member.'],
        });
      }
      throw error;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', ctx.user.id)
      .maybeSingle();
    const url = new URL(`/invite/${token}`, publicEnv().NEXT_PUBLIC_APP_URL).toString();
    await email().send({
      ...invitationEmail({
        to: input.email,
        workspaceName: ctx.workspace.name,
        inviterName: profile?.full_name || 'A teammate',
        role: input.role,
        url,
        expiresDays: INVITATION_TTL_DAYS,
      }),
      idempotencyKey: `invitation-${invitation.id}`,
    });
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'team'));
  return result;
}

export async function revokeInvitationAction(
  slug: string,
  invitationId: string,
): Promise<ActionResult<unknown>> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    const id = z.uuid().parse(invitationId);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('invitations')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('workspace_id', ctx.workspace.id)
      .is('accepted_at', null)
      .select('id');
    if (error) throw error;
    if (!data.length) throw new AppError('NOT_FOUND');
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'team'));
  return result;
}

export async function changeRoleAction(
  slug: string,
  userId: string,
  role: string,
): Promise<ActionResult<unknown>> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    requireRecentMfa(ctx);
    const input = z
      .object({ userId: z.uuid(), role: z.enum(['admin', 'member']) })
      .parse({ userId, role });
    if (input.userId === ctx.user.id)
      throw new AppError('FORBIDDEN', 'You cannot change your own role.');
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('memberships')
      .update({ role: input.role })
      .eq('workspace_id', ctx.workspace.id)
      .eq('user_id', input.userId)
      .select('user_id');
    if (error) throw error;
    if (!data.length) throw new AppError('FORBIDDEN');
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'team'));
  return result;
}

export async function removeMemberAction(
  slug: string,
  userId: string,
  reassignTo: string | null,
): Promise<ActionResult<unknown>> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, ADMIN_ROLES);
    requireRecentMfa(ctx);
    const input = z
      .object({ userId: z.uuid(), reassignTo: z.uuid().nullable() })
      .parse({ userId, reassignTo });
    if (input.userId === ctx.user.id)
      throw new AppError('FORBIDDEN', 'You cannot remove yourself.');
    const supabase = await createClient();
    const { error } = await supabase.rpc('remove_member', {
      p_workspace: ctx.workspace.id,
      p_user: input.userId,
      ...(input.reassignTo ? { p_reassign_to: input.reassignTo } : {}),
    });
    if (error) {
      if (error.message.startsWith('CONFLICT')) {
        throw new AppError(
          'CONFLICT',
          'This person still has clients or tasks. Choose who takes them over.',
        );
      }
      throw error;
    }
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'team'));
  return result;
}

export async function transferOwnershipAction(
  slug: string,
  newOwnerId: string,
): Promise<ActionResult<unknown>> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, OWNER_ONLY);
    requireRecentMfa(ctx);
    const id = z.uuid().parse(newOwnerId);
    const supabase = await createClient();
    const { error } = await supabase.rpc('transfer_ownership', {
      p_workspace: ctx.workspace.id,
      p_new_owner: id,
    });
    if (error) throw error;
    await audit({
      action: 'workspace.ownership_transferred',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      before: { owner_id: ctx.user.id },
      after: { owner_id: id },
    });
  });
  if (result.ok) revalidatePath(`/app/${slug}`, 'layout');
  return result;
}

// ---------- Security ----------

export async function setRequireMfaAction(
  slug: string,
  enabled: boolean,
): Promise<ActionResult<unknown>> {
  const result = await runAction(async () => {
    const ctx = await workspaceFor(slug, OWNER_ONLY);
    if (enabled && !ctx.assurance.enrolled) {
      throw new AppError(
        'VALIDATION',
        'Turn on two-factor authentication for your own account first.',
      );
    }
    requireRecentMfa(ctx);
    const supabase = await createClient();
    const { error } = await supabase
      .from('workspaces')
      .update({ require_mfa: enabled })
      .eq('id', ctx.workspace.id);
    if (error) throw error;
    await audit({
      action: 'workspace.settings_changed',
      actorId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      entityType: 'workspace',
      entityId: ctx.workspace.id,
      before: { require_mfa: ctx.workspace.require_mfa },
      after: { require_mfa: enabled },
    });
  });
  if (result.ok) revalidatePath(settingsPath(slug, 'security'));
  return result;
}
