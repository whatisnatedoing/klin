import type { Metadata } from 'next';
import type { AdminListedAdmin } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { ROLE_LABEL } from '@/lib/nav';
import { dateOnly } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Cell } from '@/components/Cell';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { GrantForm, RevokeButton } from './AdminForms';

export const metadata: Metadata = { title: 'Admins' };

const ROLE_BLURB: Record<string, string> = {
  super_admin: 'Everything, including this page and the audit log.',
  support: 'Accounts, subscriptions, waitlist; reports read-only.',
  moderator: 'Reports and the evidence people attached.',
  content_editor: 'Daily questions and date ideas.',
  finance_readonly: 'Subscriptions, read-only.',
};

export default async function AdminsPage() {
  const { admin, allowed } = await requireArea('admins');
  if (!allowed) return <Forbidden />;

  const res = await rpc<AdminListedAdmin[]>('admin_list_admins');
  const rows = res.ok ? res.data : [];
  const current = rows.filter((a) => !a.disabled_at);
  const past = rows.filter((a) => a.disabled_at);

  return (
    <>
      <PageHeader title="Admins" lede="Who can sign in here, and what each role can do. Every change is recorded in the audit log." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          {!res.ok ? (
            <Notice tone="error" title="The admin list could not be loaded.">{explain(res.code)}</Notice>
          ) : current.length === 0 ? (
            <Notice title="No current admins.">That should not happen while you are signed in. Reload the page.</Notice>
          ) : (
            <ul className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
              {current.map((a) => {
                const me = a.user_id === admin.id;
                return (
                  <li key={a.user_id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border-subtle px-4 py-3.5 last:border-b-0">
                    <div className="min-w-0">
                      <p className="break-all font-medium">{a.email ?? 'No email'}{me ? <span className="chip ml-2" style={{ background: 'var(--rose-subtle)', color: 'var(--rose-text)' }}>You</span> : null}</p>
                      <p className="mt-0.5 text-sm text-text-secondary">{ROLE_LABEL[a.role]} · since {dateOnly(a.created_at)}</p>
                      <p className="mt-0.5"><code className="break-all text-xs tracking-tight text-text-tertiary">{a.user_id}</code></p>
                    </div>
                    <RevokeButton userId={a.user_id} email={a.email} self={me} />
                  </li>
                );
              })}
            </ul>
          )}

          {past.length > 0 ? (
            <section aria-labelledby="past-h">
              <h2 id="past-h" className="text-lg">Former admins</h2>
              <p className="t-caption mt-0.5">Access removed. Granting a role again restores them.</p>
              <ul className="mt-3 overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
                {past.map((a) => (
                  <li key={a.user_id} className="border-b border-border-subtle px-4 py-3 text-sm last:border-b-0">
                    <p className="break-all font-medium">{a.email ?? 'No email'}</p>
                    <p className="mt-0.5 text-text-secondary">Was {ROLE_LABEL[a.role].toLowerCase()} · access removed {dateOnly(a.disabled_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5">
          <Cell>
            <h2 className="text-lg">Give someone a role</h2>
            <p className="t-caption mt-1">Also changes a role, or restores a former admin. The person needs an account already; use their account id from the Users page.</p>
            <div className="mt-4"><GrantForm /></div>
          </Cell>
          <Cell>
            <h2 className="text-lg">What each role can do</h2>
            <dl className="mt-3 space-y-3 text-sm">
              {Object.entries(ROLE_BLURB).map(([r, text]) => (
                <div key={r}><dt className="font-medium">{ROLE_LABEL[r as keyof typeof ROLE_LABEL]}</dt><dd className="text-text-secondary">{text}</dd></div>
              ))}
            </dl>
          </Cell>
        </aside>
      </div>
    </>
  );
}
