import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminDailyQuestion, AdminDateIdea, AdminPage } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { contentHref, CONTENT_KINDS, KIND_TAB_LABEL, parseContentKind, parseCursor } from '@/lib/query';
import { explain } from '@/lib/rpc-error';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { ContentManager } from './ContentManager';

export const metadata: Metadata = { title: 'Content' };

const PAGE = 25;

export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { allowed } = await requireArea('content');
  if (!allowed) return <Forbidden />;

  const sp = await searchParams;
  const kind = parseContentKind(Array.isArray(sp.kind) ? sp.kind[0] : sp.kind);
  const cursor = parseCursor(sp.cursor);
  const res = await rpc<AdminPage<AdminDailyQuestion | AdminDateIdea>>('admin_list_content', { p_kind: kind, p_limit: PAGE, p_cursor: cursor });

  return (
    <>
      <PageHeader title="Content" lede="The daily questions and date ideas people see in Klin. Nothing is deleted: switch a row off and it stops being offered, while couples’ history stays intact." />

      <nav aria-label="Kind of content" className="mb-5 flex flex-wrap gap-2">
        {CONTENT_KINDS.map((k) => (
          <Link key={k} href={contentHref(k)} aria-current={k === kind ? 'page' : undefined} className={`btn btn-sm ${k === kind ? 'btn-primary' : 'btn-secondary'}`}>
            {KIND_TAB_LABEL[k]}
          </Link>
        ))}
      </nav>

      {!res.ok ? (
        <Notice tone="error" title="The content could not be loaded.">
          {explain(res.code)} {res.code === 'invalid_cursor' ? <Link href={contentHref(kind)} className="underline">Back to the first page</Link> : null}
        </Notice>
      ) : (
        <ContentManager kind={kind} items={res.data.items} nextCursor={res.data.next_cursor} onFirstPage={!cursor} />
      )}
    </>
  );
}
