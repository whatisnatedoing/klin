'use server';

import { revalidatePath } from 'next/cache';
import type { AdminSetUserDisabledResult, AdminUser } from '@klin/types';
import { requireAdmin, rpc } from '@/lib/session';
import { canAccess } from '@/lib/nav';
import { isUuid } from '@/lib/query';
import { checkReason, CONFIRMED, parseLookup } from '@/lib/admin-input';
import { explain } from '@/lib/rpc-error';

export type LookupState = { error?: string; user?: AdminUser; notFound?: boolean; asked?: string };
export type DisableState = { error?: string; done?: { disabled: boolean } };

/**
 * Find one account by exact email or id. A POST, so the address never lands in a URL, the browser history or a server log.
 * Looking someone up is audited by admin_find_user itself.
 */
export async function lookupUser(_prev: LookupState, form: FormData): Promise<LookupState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'users')) return { error: explain('not_authorized') };

  const parsed = parseLookup(String(form.get('q') ?? ''));
  if (!parsed.ok) return { error: parsed.error };

  const res = await rpc<AdminUser>('admin_find_user', { p_query: parsed.query });
  if (!res.ok) return res.code === 'not_found' ? { notFound: true, asked: parsed.kind } : { error: explain(res.code) };
  return { user: res.data };
}

/** Disable or re-enable an account. Needs the confirm box ticked, and a reason to disable. The database re-checks the role, the reason and "not yourself". */
export async function setUserDisabled(_prev: DisableState, form: FormData): Promise<DisableState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'users')) return { error: explain('not_authorized') };

  const id = String(form.get('userId') ?? '');
  const disabling = String(form.get('disable') ?? '') === 'true';
  if (!isUuid(id)) return { error: explain('invalid_input') };
  if (String(form.get('confirm') ?? '') !== CONFIRMED) return { error: 'Tick the box to confirm.' };

  const reason = checkReason(String(form.get('reason') ?? ''), disabling);
  if (!reason.ok) return { error: reason.error };

  const res = await rpc<AdminSetUserDisabledResult>('admin_set_user_disabled', { p_user: id, p_disabled: disabling, p_reason: reason.reason });
  if (!res.ok) return { error: explain(res.code) };

  revalidatePath('/users');
  revalidatePath('/');
  return { done: { disabled: res.data.disabled } };
}
