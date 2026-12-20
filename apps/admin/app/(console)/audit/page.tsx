import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminAuditPage } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { auditHref, parseActor, parseAuditAction, parseBigintCursor } from '@/lib/query';
import { actionLabel, changeSummary, KNOWN_ACTIONS, TARGET_LABEL } from '@/lib/audit';
import { dateTime, shortId } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';

export const metadata: Metadata = { title: 'Audit log' };

const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { admin, allowed } = await requireArea('audit');
  if (!allowed) return <Forbidden />;

  const sp = await searchParams;
  const actor = parseActor(sp.actor);
  const action = parseAuditAction(sp.action);
  const cursor = parseBigintCursor(sp.cursor);
  const res = await rpc<AdminAuditPage>('admin_list_audit', { p_limit: PAGE, p_cursor: cursor, p_actor: actor, p_action: action });
  const filtered = Boolean(actor || action);

  return (
    <>
      <PageHeader title="Audit log" lede="Everything an admin did, newest first. The log can be read but never edited, and it holds ids and facts, not anyone’s content." />

      <form method="get" action="/audit" className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" role="search" aria-label="Filter the audit log">
        <div>
          <label htmlFor="actor" className="label">Admin id</label>
          <input id="actor" name="actor" type="text" defaultValue={actor ?? ''} autoComplete="off" spellCheck={false} className="field font-mono text-sm" placeholder="Any admin" />
        </div>
        <div>
          <label htmlFor="action" className="label">Action</label>
          <input id="action" name="action" type="text" list="actions" defaultValue={action ?? ''} autoComplete="off" spellCheck={false} className="field font-mono text-sm" placeholder="Any, e.g. user.disable" />
          <datalist id="actions">{KNOWN_ACTIONS.map((a) => <option key={a} value={a} />)}</datalist>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">Filter</button>
          {filtered ? <Link href="/audit" className="btn btn-secondary">Clear</Link> : null}
        </div>
      </form>
      {(sp.actor && !actor) || (sp.action && !action) ? <p role="status" className="t-caption mb-4">One of those filters was not in a recognised format, so it was ignored.</p> : null}

      {!res.ok ? (
        <Notice tone="error" title="The audit log could not be loaded.">
          {explain(res.code)} {res.code === 'invalid_cursor' ? <Link href={auditHref({ actor, action })} className="underline">Back to the newest</Link> : null}
        </Notice>
      ) : res.data.items.length === 0 ? (
        <Notice title={cursor ? 'No older entries.' : filtered ? 'Nothing matches those filters.' : 'Nothing has been recorded yet.'}>
          {cursor || filtered ? <Link href={auditHref({ actor, action })} className="underline">{cursor ? 'Back to the newest' : 'Clear the filters'}</Link> : null}
        </Notice>
      ) : (
        <>
          <ol className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
            {res.data.items.map((e) => {
              const changes = changeSummary(e.before_meta, e.after_meta);
              return (
                <li key={e.id} className="border-b border-border-subtle px-4 py-3.5 last:border-b-0">
                  <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_11rem]">
                    <div className="min-w-0">
                      <p className="font-medium">{actionLabel(e.action)} <code className="ml-1 text-xs font-normal text-text-tertiary">{e.action}</code></p>
                      <p className="mt-0.5 text-sm text-text-secondary">
                        By{' '}
                        <Link href={auditHref({ actor: e.actor_id, action })} className="underline" title={e.actor_id}>
                          {e.actor_id === admin.id ? 'you' : <code className="text-xs">{shortId(e.actor_id)}</code>}
                        </Link>
                        {' · '}{TARGET_LABEL[e.target_kind] ?? e.target_kind}
                        {e.target_id ? <> <code className="text-xs" title={e.target_id}>{shortId(e.target_id)}</code></> : null}
                      </p>
                    </div>
                    <p className="text-sm text-text-secondary sm:text-right"><time dateTime={e.created_at}>{dateTime(e.created_at)}</time></p>
                  </div>
                  {changes.length > 0 || e.ip ? (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-text-secondary">Details</summary>
                      <ul className="mt-1.5 space-y-0.5 pl-4 text-text-secondary">
                        {changes.map((c) => <li key={c}>{c}</li>)}
                        {e.target_id ? <li>Target id: <code className="break-all text-xs">{e.target_id}</code></li> : null}
                        <li>Admin id: <code className="break-all text-xs">{e.actor_id}</code></li>
                        {e.ip ? <li>From {e.ip}</li> : null}
                      </ul>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <div className="mt-5 flex items-center justify-between gap-3">
            {cursor ? <Link href={auditHref({ actor, action })} className="btn btn-secondary btn-sm">← Newest</Link> : <span />}
            {res.data.next_cursor ? <Link href={auditHref({ actor, action, cursor: String(res.data.next_cursor) })} className="btn btn-secondary btn-sm">Older →</Link> : <span className="t-caption">End of the log</span>}
          </div>
        </>
      )}
    </>
  );
}
