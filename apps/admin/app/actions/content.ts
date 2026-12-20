'use server';

import { revalidatePath } from 'next/cache';
import type { AdminContentWrite, AdminSetActiveResult } from '@klin/types';
import { requireAdmin, rpc } from '@/lib/session';
import { canAccess } from '@/lib/nav';
import { isUuid, parseContentKind } from '@/lib/query';
import { validateIdea, validateQuestion, type FieldErrors } from '@/lib/content';
import { explain } from '@/lib/rpc-error';

export type SaveState = { error?: string; fields?: FieldErrors; saved?: { id: string; created: boolean } };
export type ActiveState = { error?: string; active?: boolean };

/** Create (no id) or edit a daily question or date idea. Role and limits are checked here for a friendly message, and again inside the RPC and the table checks. */
export async function saveContent(_prev: SaveState, form: FormData): Promise<SaveState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'content')) return { error: explain('not_authorized') };

  const kind = parseContentKind(form.get('contentKind'));
  if (kind === 'daily_question') {
    const v = validateQuestion(form);
    if (!v.ok) return { fields: v.errors, error: v.errors.form };
    const q = v.value;
    const res = await rpc<AdminContentWrite>('admin_upsert_daily_question', {
      p_id: q.id, p_kind: q.kind, p_body: q.body, p_category: q.category, p_tier: q.tier, p_locale: q.locale, p_active: q.active,
    });
    if (!res.ok) return { error: explain(res.code), fields: res.code === 'duplicate' ? { body: explain('duplicate') } : undefined };
    revalidatePath('/content');
    return { saved: { id: res.data.id, created: q.id === null } };
  }

  const v = validateIdea(form);
  if (!v.ok) return { fields: v.errors, error: v.errors.form };
  const d = v.value;
  const res = await rpc<AdminContentWrite>('admin_upsert_date_idea', {
    p_id: d.id, p_title: d.title, p_description: d.description, p_category: d.category, p_tier: d.tier, p_long_distance_friendly: d.long_distance_friendly, p_active: d.active,
  });
  if (!res.ok) return { error: explain(res.code), fields: res.code === 'duplicate' ? { title: 'A date idea with that title already exists.' } : undefined };
  revalidatePath('/content');
  return { saved: { id: res.data.id, created: d.id === null } };
}

/** Switch a row on or off. Rows are never deleted (couples' history points at them). */
export async function setContentActive(_prev: ActiveState, form: FormData): Promise<ActiveState> {
  const admin = await requireAdmin();
  if (!canAccess(admin.role, 'content')) return { error: explain('not_authorized') };

  const kind = parseContentKind(form.get('contentKind'));
  const id = String(form.get('id') ?? '');
  const active = String(form.get('active') ?? '');
  if (!isUuid(id) || (active !== 'true' && active !== 'false')) return { error: explain('invalid_input') };

  const fn = kind === 'daily_question' ? 'admin_set_active_daily_question' : 'admin_set_active_date_idea';
  const res = await rpc<AdminSetActiveResult>(fn, { p_id: id, p_active: active === 'true' });
  if (!res.ok) return { error: explain(res.code) };
  revalidatePath('/content');
  return { active: res.data.active };
}
