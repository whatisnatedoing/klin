import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { AdminMe, AdminRole } from '@klin/types';
import { createSupabaseServer } from '@/lib/supabase/server';
import { errorCode, type RpcCode } from '@/lib/rpc-error';
import { canAccess, isAdminRole, type AreaKey } from '@/lib/nav';

export type Admin = { id: string; email: string; role: AdminRole };
export type RpcResult<T> = { ok: true; data: T } | { ok: false; code: RpcCode };

/** Call an admin_* function as the signed-in admin. Errors come back as codes, never as raw database text. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<RpcResult<T>> {
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { ok: false, code: errorCode(error) };
  return { ok: true, data: data as T };
}

/**
 * Who is this? Checks, in order: a verified user (getUser asks Supabase Auth, it does not trust the cookie), the second factor, then admin_me.
 * Redirects to /login, /mfa or /not-admin. The proxy already routes the first two; this is the second lock on the same door.
 */
export const requireAdmin = cache(async (): Promise<Admin> => {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') redirect('/mfa');

  const me = await rpc<AdminMe>('admin_me');
  if (!me.ok) {
    if (me.code === 'not_authorized') redirect('/not-admin');
    if (me.code === 'mfa_required') redirect('/mfa');
    if (me.code === 'not_signed_in') redirect('/login');
    throw new Error('Could not check admin access.');
  }
  if (!isAdminRole(me.data.role)) redirect('/not-admin');
  return { id: me.data.user_id, email: user.email ?? '', role: me.data.role };
});

/** For a page that belongs to one area: a role without it sees the plain "not for your role" page, never a half-loaded screen. */
export async function requireArea(area: AreaKey): Promise<{ admin: Admin; allowed: boolean }> {
  const admin = await requireAdmin();
  return { admin, allowed: canAccess(admin.role, area) };
}
