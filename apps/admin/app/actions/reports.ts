'use server';

import { revalidatePath } from 'next/cache';
import { REPORT_RESOLUTION_NOTE_MAX, type AdminResolveReportResult } from '@klin/types';
import { requireAdmin, rpc } from '@/lib/session';
import { canResolveReports } from '@/lib/nav';
import { isUuid } from '@/lib/query';
import { explain } from '@/lib/rpc-error';

export type ResolveState = { error?: string; done?: 'in_review' | 'resolved' | 'dismissed' };

const STATUSES = ['in_review', 'resolved', 'dismissed'] as const;

/**
 * Move a report along. Runs as the signed-in admin: role is checked here for a friendly message, and again by admin_resolve_report itself.
 * A note is required to close a report.
 */
export async function resolveReport(_prev: ResolveState, form: FormData): Promise<ResolveState> {
  const admin = await requireAdmin();
  if (!canResolveReports(admin.role)) return { error: explain('not_authorized') };

  const id = String(form.get('reportId') ?? '');
  const status = String(form.get('status') ?? '');
  const note = String(form.get('note') ?? '').trim();
  if (!isUuid(id) || !(STATUSES as readonly string[]).includes(status)) return { error: explain('invalid_status') };
  if (note.length > REPORT_RESOLUTION_NOTE_MAX) return { error: explain('invalid_note') };
  if (status !== 'in_review' && note.length === 0) return { error: explain('note_required') };

  const res = await rpc<AdminResolveReportResult>('admin_resolve_report', { p_id: id, p_status: status, p_note: note || null });
  if (!res.ok) return { error: explain(res.code) };

  revalidatePath(`/reports/${id}`);
  revalidatePath('/reports');
  revalidatePath('/');
  return { done: res.data.status };
}
