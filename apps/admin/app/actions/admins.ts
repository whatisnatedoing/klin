'use server';

import { revalidatePath } from 'next/cache';
import type { AdminGrantRoleResult, AdminRevokeRoleResult } from '@klin/types';
import { requireAdmin, rpc } from '@/lib/session';
import { canAccess } from '@/lib/nav';
import { isUuid } from '@/lib/query';
import { CONFIRMED, isRole } from '@/lib/admin-input';
import { explain } from '@/lib/rpc-error';

export type GrantState = { error?: string; done?: { role: string } };
export type RevokeState = { error?: string; done?: boolean };

/** Give an existing account a role, change it, or restore a revoked admin. Super admin only; the person must already have an account (by id). */
export async function grantRole(_prev: GrantState, form: FormData): Promise<GrantState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'admins')) return { error: explain('not_authorized') };

  const id = String(form.get('userId') ?? '').trim().toLowerCase();
  const role = String(form.get('role') ?? '');
  if (!isUuid(id)) return { error: 'Enter the account id (a long code like 3f8c2f1e-…). Find it on the Users page.' };
  if (!isRole(role)) return { error: explain('invalid_role') };

  const res = await rpc<AdminGrantRoleResult>('admin_grant_role', { p_user: id, p_role: role });
  if (!res.ok) return { error: res.code === 'not_found' ? 'No account has that id. The person needs to have signed up first.' : explain(res.code) };
  revalidatePath('/admins');
  return { done: { role: res.data.role } };
}

/** Take an admin's access away. Needs the confirm box. The database refuses to remove the last working super admin. */
export async function revokeRole(_prev: RevokeState, form: FormData): Promise<RevokeState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'admins')) return { error: explain('not_authorized') };

  const id = String(form.get('userId') ?? '');
  if (!isUuid(id)) return { error: explain('invalid_input') };
  if (String(form.get('confirm') ?? '') !== CONFIRMED) return { error: 'Confirm first.' };

  const res = await rpc<AdminRevokeRoleResult>('admin_revoke_role', { p_user: id });
  if (!res.ok) return { error: res.code === 'not_found' ? 'That person is not a current admin.' : explain(res.code) };
  revalidatePath('/admins');
  return { done: true };
}
