import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminPage, AdminReportListItem } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { parseCursor, parseTab, reportsHref, REPORT_TABS, TAB_LABEL } from '@/lib/query';
import { ago, KIND_LABEL, label, REASON_LABEL } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { StatusChip } from '@/components/StatusChip';

export const metadata: Metadata = { title: 'Reports' };

const PAGE = 25;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { allowed } = await requireArea('reports');
  if (!allowed) return <Forbidden />;

  const sp = await searchParams;
  const tab = parseTab(sp.status);
  const cursor = parseCursor(sp.cursor);
  const res = await rpc<AdminPage<AdminReportListItem>>('admin_list_reports', { p_status: tab, p_limit: PAGE, p_cursor: cursor });
  const now = Date.now();

  return (
    <>
      <PageHeader title="Reports" lede="What people chose to send us. You see only the evidence they attached." />

      <nav aria-label="Report status" className="mb-5 flex flex-wrap gap-2">
        {REPORT_TABS.map((t) => (
          <Link key={t} href={reportsHref(t)} aria-current={t === tab ? 'page' : undefined}
            className={`btn btn-sm ${t === tab ? 'btn-primary' : 'btn-secondary'}`}>
            {TAB_LABEL[t]}
          </Link>
        ))}
      </nav>

      {!res.ok ? (
        <Notice tone="error" title="Reports could not be loaded.">
          {explain(res.code)} {res.code === 'invalid_cursor' ? <Link href={reportsHref(tab)} className="underline">Back to the first page</Link> : null}
        </Notice>
      ) : res.data.items.length === 0 ? (
        <Notice title={cursor ? 'No more reports.' : `Nothing ${tab === 'open' ? 'open' : tab === 'in_review' ? 'in review' : tab} right now.`}>
          {cursor ? <Link href={reportsHref(tab)} className="underline">Back to the newest</Link> : null}
        </Notice>
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
            {res.data.items.map((r) => (
              <li key={r.id} className="border-b border-border-subtle last:border-b-0">
                <Link href={`/reports/${r.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 no-underline hover:bg-bg-sunken sm:grid-cols-[minmax(0,1fr)_8rem_5rem_1.5rem]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{label(REASON_LABEL, r.reason)}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
                      <span>{label(KIND_LABEL, r.target_kind)}</span>
                      {r.has_media ? <span aria-label="Has a photo or video">· Has media</span> : null}
                    </span>
                  </span>
                  <span className="justify-self-end sm:justify-self-start"><StatusChip status={r.status} /></span>
                  <span className="col-span-2 text-sm text-text-secondary sm:col-span-1 sm:text-right" title={r.created_at}>{ago(r.created_at, now)}</span>
                  <span aria-hidden="true" className="hidden text-text-tertiary sm:block">→</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex items-center justify-between gap-3">
            {cursor ? <Link href={reportsHref(tab)} className="btn btn-secondary btn-sm">← Newest</Link> : <span />}
            {res.data.next_cursor ? <Link href={reportsHref(tab, res.data.next_cursor)} className="btn btn-secondary btn-sm">Older →</Link> : <span className="t-caption">End of the list</span>}
          </div>
        </>
      )}
    </>
  );
}
