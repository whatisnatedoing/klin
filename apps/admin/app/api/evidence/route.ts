import { NextResponse, type NextRequest } from 'next/server';
import type { AdminEvidenceAccess, AdminMe, AdminReport } from '@klin/types';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { rpc } from '@/lib/session';
import { canOpenEvidence, isAdminRole } from '@/lib/nav';
import { isSameOrigin } from '@/lib/gate';
import { isUuid } from '@/lib/query';
import { confirmedBy, pickEvidence } from '@/lib/evidence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIGNED_FOR_SECONDS = 60;
const json = (body: Record<string, unknown>, status: number) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Open one piece of a report's evidence.
 *
 * The body names a report and a position in that report's own media list: { reportId, index }. It never carries a path or a bucket.
 * In order:
 *   1. same-origin POST, verified user, aal2 (the proxy checked too; this is the second lock);
 *   2. admin_me: the role must be allowed to open evidence;
 *   3. admin_get_report AS THE ADMIN: the media list comes from the database row, and the path is chosen from it here;
 *   4. admin_log_evidence_access(report, path) AS THE ADMIN: writes the audit row and confirms the path is the report's own;
 *   5. only if 4 succeeded, the service-role client signs that one path for 60 seconds.
 * If any step fails, nothing is signed. Reading the report (step 3) also leaves its own "report.view" audit row.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers.get('origin'), request.url, process.env.NEXT_PUBLIC_ADMIN_URL)) return json({ error: 'bad_origin' }, 403);

  let body: { reportId?: unknown; index?: unknown };
  try {
    const text = await request.text();
    if (text.length > 512) return json({ error: 'invalid_input' }, 400);
    body = JSON.parse(text);
  } catch { return json({ error: 'invalid_input' }, 400); }
  if (!isUuid(body.reportId) || typeof body.index !== 'number') return json({ error: 'invalid_input' }, 400);

  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: 'not_signed_in' }, 401);
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return json({ error: 'mfa_required' }, 401);

  const me = await rpc<AdminMe>('admin_me');
  if (!me.ok) return json({ error: me.code === 'not_authorized' ? 'not_authorized' : 'unavailable' }, me.code === 'not_authorized' ? 403 : 502);
  if (!isAdminRole(me.data.role) || !canOpenEvidence(me.data.role)) return json({ error: 'not_authorized' }, 403);

  const report = await rpc<AdminReport>('admin_get_report', { p_id: body.reportId });
  if (!report.ok) return json({ error: report.code }, report.code === 'not_found' ? 404 : report.code === 'not_authorized' ? 403 : 502);

  const ref = pickEvidence(report.data.evidence, body.index);
  if (!ref) return json({ error: 'not_found' }, 404);

  const access = await rpc<AdminEvidenceAccess>('admin_log_evidence_access', { p_report: body.reportId, p_path: ref.path });
  if (!access.ok) return json({ error: access.code }, access.code === 'not_found' ? 404 : access.code === 'not_authorized' ? 403 : 502);
  if (!confirmedBy(ref, access.data.media)) return json({ error: 'not_found' }, 404);

  // The audit row exists. Only now is the server key used.
  const { data, error } = await createServiceClient().storage.from(ref.bucket).createSignedUrl(ref.path, SIGNED_FOR_SECONDS);
  if (error || !data?.signedUrl) return json({ error: 'unavailable' }, 502);
  return json({ url: data.signedUrl, kind: ref.kind, expiresIn: SIGNED_FOR_SECONDS }, 200);
}
