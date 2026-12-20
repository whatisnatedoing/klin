import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminEntitlementItem, AdminPage } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { ENTITLEMENT_FILTERS, FILTER_LABEL, parseCursor, parseEntitlementFilter, subscriptionsHref } from '@/lib/query';
import { ago, dateOnly, shortId, STORE_LABEL } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { SubChip } from '@/components/SubChip';

export const metadata: Metadata = { title: 'Subscriptions' };

const PAGE = 25;

export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { allowed } = await requireArea('subscriptions');
  if (!allowed) return <Forbidden />;

  const sp = await searchParams;
  const filter = parseEntitlementFilter(sp.filter);
  const cursor = parseCursor(sp.cursor);
  const res = await rpc<AdminPage<AdminEntitlementItem>>('admin_list_entitlements', { p_filter: filter === 'all' ? null : filter, p_limit: PAGE, p_cursor: cursor });
  const now = Date.now();

  return (
    <>
      <PageHeader title="Subscriptions" lede="Store records for Klin Plus, newest change first. Read-only: refunds and changes happen in the stores." />

      <nav aria-label="Filter by status" className="mb-5 flex flex-wrap gap-2">
        {ENTITLEMENT_FILTERS.map((f) => (
          <Link key={f} href={subscriptionsHref(f)} aria-current={f === filter ? 'page' : undefined} className={`btn btn-sm ${f === filter ? 'btn-primary' : 'btn-secondary'}`}>
            {FILTER_LABEL[f]}
          </Link>
        ))}
      </nav>

      {!res.ok ? (
        <Notice tone="error" title="Subscriptions could not be loaded.">
          {explain(res.code)} {res.code === 'invalid_cursor' ? <Link href={subscriptionsHref(filter)} className="underline">Back to the first page</Link> : null}
        </Notice>
      ) : res.data.items.length === 0 ? (
        <Notice title={cursor ? 'No more subscriptions.' : filter === 'all' ? 'No subscriptions yet.' : `No ${FILTER_LABEL[filter].toLowerCase()} subscriptions.`}>
          {cursor ? <Link href={subscriptionsHref(filter)} className="underline">Back to the newest</Link> : null}
        </Notice>
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
            {res.data.items.map((s) => (
              <li key={s.id} className="border-b border-border-subtle last:border-b-0">
                <Link href={`/subscriptions/${s.user_id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 no-underline hover:bg-bg-sunken sm:grid-cols-[minmax(0,1fr)_9rem_8rem_5rem_1.5rem]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{STORE_LABEL[s.store] ?? s.store} · {s.product_id}</span>
                    <span className="mt-0.5 block text-sm text-text-secondary">
                      <code className="text-xs" title={s.user_id}>{shortId(s.user_id)}</code>
                      {s.environment === 'sandbox' ? ' · Sandbox' : ''}
                    </span>
                  </span>
                  <span className="justify-self-end sm:justify-self-start"><SubChip status={s.status} /></span>
                  <span className="text-sm text-text-secondary">{s.live ? 'Live' : 'Not live'} · to {dateOnly(s.current_period_end)}</span>
                  <span className="text-sm text-text-secondary sm:text-right" title={s.updated_at}>{ago(s.updated_at, now)}</span>
                  <span aria-hidden="true" className="hidden text-text-tertiary sm:block">→</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex items-center justify-between gap-3">
            {cursor ? <Link href={subscriptionsHref(filter)} className="btn btn-secondary btn-sm">← Newest</Link> : <span />}
            {res.data.next_cursor ? <Link href={subscriptionsHref(filter, res.data.next_cursor)} className="btn btn-secondary btn-sm">Older →</Link> : <span className="t-caption">End of the list</span>}
          </div>
        </>
      )}
    </>
  );
}
