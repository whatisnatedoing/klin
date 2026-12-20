import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminWaitlistPage } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { parseCursor, waitlistHref } from '@/lib/query';
import { count, dateTime } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Cell } from '@/components/Cell';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';

export const metadata: Metadata = { title: 'Waitlist' };

const PAGE = 50;

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { allowed } = await requireArea('waitlist');
  if (!allowed) return <Forbidden />;

  const sp = await searchParams;
  const cursor = parseCursor(sp.cursor);
  const res = await rpc<AdminWaitlistPage>('admin_list_waitlist', { p_limit: PAGE, p_cursor: cursor });

  return (
    <>
      <PageHeader title="Waitlist" lede="People who asked to hear when Klin opens. Oldest first.">
        {res.ok ? (
          <Cell bodyClassName="px-5 py-3">
            <p className="t-eyebrow">On the list</p>
            <p className="mt-1 text-2xl leading-none" style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>{count(res.data.total)}</p>
          </Cell>
        ) : null}
      </PageHeader>

      {!res.ok ? (
        <Notice tone="error" title="The waitlist could not be loaded.">
          {explain(res.code)} {res.code === 'invalid_cursor' ? <Link href={waitlistHref()} className="underline">Back to the start</Link> : null}
        </Notice>
      ) : res.data.items.length === 0 ? (
        <Notice title={cursor ? 'No more sign-ups.' : 'Nobody has joined yet.'}>
          {cursor ? <Link href={waitlistHref()} className="underline">Back to the start</Link> : null}
        </Notice>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Waitlist sign-ups, oldest first</caption>
              <thead>
                <tr className="border-b border-border-subtle bg-bg-sunken">
                  <th scope="col" className="t-eyebrow px-4 py-2.5">Email</th>
                  <th scope="col" className="t-eyebrow hidden px-4 py-2.5 sm:table-cell">Source</th>
                  <th scope="col" className="t-eyebrow px-4 py-2.5 text-right">Joined</th>
                </tr>
              </thead>
              <tbody>
                {res.data.items.map((w) => (
                  <tr key={w.id} className="border-b border-border-subtle last:border-b-0">
                    <td className="max-w-0 break-all px-4 py-3 font-medium sm:max-w-none">{w.email}</td>
                    <td className="hidden px-4 py-3 text-text-secondary sm:table-cell">{w.source}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-text-secondary">{dateTime(w.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex items-center justify-between gap-3">
            {cursor ? <Link href={waitlistHref()} className="btn btn-secondary btn-sm">← Start</Link> : <span />}
            {res.data.next_cursor ? <Link href={waitlistHref(res.data.next_cursor)} className="btn btn-secondary btn-sm">Next →</Link> : <span className="t-caption">End of the list</span>}
          </div>
          <p className="t-caption mt-4">Email addresses are personal data. Opening the list is recorded in the audit log, and there is no export here.</p>
        </>
      )}
    </>
  );
}
