import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminReport } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { canOpenEvidence, canResolveReports } from '@/lib/nav';
import { isUuid } from '@/lib/query';
import { dateTime, KIND_LABEL, label, REASON_LABEL } from '@/lib/format';
import { mediaOf, textOf } from '@/lib/evidence';
import { explain } from '@/lib/rpc-error';
import { Cell } from '@/components/Cell';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { StatusChip } from '@/components/StatusChip';
import { ResolveForm } from './ResolveForm';
import { ViewEvidence } from './ViewEvidence';

export const metadata: Metadata = { title: 'Report' };

const Back = () => <Link href="/reports" className="mb-4 inline-block text-sm text-text-secondary">← All reports</Link>;

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="t-eyebrow">{term}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { admin, allowed } = await requireArea('reports');
  if (!allowed) return <Forbidden />;
  const { id } = await params;

  if (!isUuid(id)) return <><Back /><Notice title="That report could not be found." /></>;
  const res = await rpc<AdminReport>('admin_get_report', { p_id: id });
  if (!res.ok) {
    return <><Back /><Notice tone={res.code === 'not_found' ? 'note' : 'error'} title={res.code === 'not_found' ? 'That report could not be found.' : 'The report could not be loaded.'}>{res.code === 'not_found' ? null : explain(res.code)}</Notice></>;
  }

  const r = res.data;
  const text = textOf(r.evidence);
  const media = mediaOf(r.evidence);
  const closed = r.status === 'resolved' || r.status === 'dismissed';
  const mayResolve = canResolveReports(admin.role);
  const mayOpen = canOpenEvidence(admin.role);

  return (
    <>
      <Back />
      <PageHeader title={label(REASON_LABEL, r.reason)}>
        <StatusChip status={r.status} />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <Cell>
            <h2 className="text-lg">What the reporter sent</h2>
            <p className="t-caption mt-0.5">Only what they chose to attach. Nothing else from the conversation or the account is shown.</p>

            {r.note ? (
              <div className="mt-5">
                <p className="t-eyebrow">Their note</p>
                <p className="mt-1.5 whitespace-pre-wrap break-words">{r.note}</p>
              </div>
            ) : null}

            <div className="mt-5">
              <p className="t-eyebrow">Snapshot</p>
              {text ? <blockquote className="mt-1.5 whitespace-pre-wrap break-words rounded-lg bg-bg-sunken px-4 py-3">{text}</blockquote> : <p className="mt-1.5 text-text-secondary">No text was attached.</p>}
            </div>

            {media.length > 0 ? (
              <div className="mt-5">
                <p className="t-eyebrow">Photos and videos</p>
                <ul className="mt-2 space-y-3">
                  {media.map((m, i) => (
                    <li key={i} className="rounded-lg border border-border-subtle px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-sm font-medium">{m.kind === 'video' ? 'Video' : 'Image'} {i + 1}</span>
                        {mayOpen ? null : <span className="t-caption">Opening media needs the moderator role.</span>}
                      </div>
                      {mayOpen ? <div className="mt-3"><ViewEvidence reportId={r.id} index={i} kind={m.kind} /></div> : null}
                    </li>
                  ))}
                </ul>
                {mayOpen ? <p className="t-caption mt-2">Opening a file is recorded in the audit log, and the link lasts one minute.</p> : null}
              </div>
            ) : null}
          </Cell>

          <Cell tone={closed ? 'sage' : undefined}>
            <h2 className="text-lg">{closed ? (r.status === 'resolved' ? 'Resolved' : 'Dismissed') : 'Decide'}</h2>
            {closed ? (
              <div className="mt-3 space-y-2">
                <p className="whitespace-pre-wrap break-words">{r.resolution_note ?? 'No note was left.'}</p>
                <p className="t-caption">{dateTime(r.resolved_at)}</p>
              </div>
            ) : mayResolve ? (
              <div className="mt-4"><ResolveForm reportId={r.id} status={r.status === 'in_review' ? 'in_review' : 'open'} /></div>
            ) : (
              <p className="mt-2 text-text-secondary">Your role can read reports but not decide them. A moderator or super admin will pick this up.</p>
            )}
            {!closed && r.resolution_note ? <p className="t-caption mt-4">Earlier note: {r.resolution_note}</p> : null}
          </Cell>
        </div>

        <aside>
          <Cell bodyClassName="p-5">
            <dl className="space-y-4 text-sm">
              <Fact term="Reported">{dateTime(r.created_at)}</Fact>
              <Fact term="About">{label(KIND_LABEL, r.target_kind)}</Fact>
              <Fact term="Reporter id"><code className="break-all text-xs tracking-tight">{r.reporter_id ?? 'Account deleted'}</code></Fact>
              <Fact term="Reported account id"><code className="break-all text-xs tracking-tight">{r.reported_user_id ?? 'Unknown'}</code></Fact>
              <Fact term="Report id"><code className="break-all text-xs tracking-tight">{r.id}</code></Fact>
            </dl>
            <p className="t-caption mt-4">Ids, not names. Hand an account to support by id.</p>
          </Cell>
        </aside>
      </div>
    </>
  );
}
