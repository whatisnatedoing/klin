import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminEntitlement } from '@klin/types';
import { requireArea, rpc } from '@/lib/session';
import { canAccess } from '@/lib/nav';
import { isUuid } from '@/lib/query';
import { dateOnly, dateTime, PLAN_SOURCE_LABEL, STORE_LABEL } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Cell } from '@/components/Cell';
import { Notice, PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { SubChip } from '@/components/SubChip';

export const metadata: Metadata = { title: 'Subscription' };

const Back = () => <Link href="/subscriptions" className="mb-4 inline-block text-sm text-text-secondary">← All subscriptions</Link>;

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="t-eyebrow">{term}</dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}

export default async function SubscriptionPage({ params }: { params: Promise<{ user: string }> }) {
  const { admin, allowed } = await requireArea('subscriptions');
  if (!allowed) return <Forbidden />;
  const { user } = await params;

  if (!isUuid(user)) return <><Back /><Notice title="That account could not be found." /></>;
  const res = await rpc<AdminEntitlement>('admin_get_entitlement', { p_user: user });
  if (!res.ok) {
    return <><Back /><Notice tone={res.code === 'not_found' ? 'note' : 'error'} title={res.code === 'not_found' ? 'That account could not be found.' : 'The subscription could not be loaded.'}>{res.code === 'not_found' ? null : explain(res.code)}</Notice></>;
  }

  const { effective, subscription: s } = res.data;
  return (
    <>
      <Back />
      <PageHeader title="Subscription">{s ? <SubChip status={s.status} /> : null}</PageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <Cell tone={effective.plan === 'plus' ? 'sage' : undefined}>
            <h2 className="text-lg">Plan in effect</h2>
            <p className="mt-2 text-[1.0625rem]">
              {effective.plan === 'plus'
                ? <>Klin Plus, through {PLAN_SOURCE_LABEL[effective.source] ?? effective.source}{effective.current_period_end ? <>, to {dateOnly(effective.current_period_end)}</> : null}.</>
                : 'Free. Nothing live, their own or their partner’s.'}
            </p>
            {effective.source === 'partner' ? <p className="t-caption mt-2">Covered by a partner&rsquo;s subscription. Who that is isn&rsquo;t shown here.</p> : null}
          </Cell>

          <Cell>
            <h2 className="text-lg">Store record</h2>
            {!s ? (
              <p className="mt-2 text-text-secondary">This account has no subscription record of its own.</p>
            ) : (
              <dl className="mt-5 grid gap-x-6 gap-y-5 text-sm sm:grid-cols-2">
                <Fact term="Store">{STORE_LABEL[s.store] ?? s.store}{s.environment === 'sandbox' ? ' (sandbox)' : ''}</Fact>
                <Fact term="Product"><code className="break-all text-xs">{s.product_id}</code></Fact>
                <Fact term="Gives access now">{s.live ? 'Yes' : 'No'}</Fact>
                <Fact term="Paid to">{dateTime(s.current_period_end)}</Fact>
                <Fact term="Cancelled">{s.cancelled_at ? dateTime(s.cancelled_at) : 'No'}</Fact>
                <Fact term="Last store event">{s.last_event_type.replace(/_/g, ' ').toLowerCase()} · {dateTime(s.last_event_at)}</Fact>
                <Fact term="First recorded">{dateTime(s.created_at)}</Fact>
                <Fact term="Last changed">{dateTime(s.updated_at)}</Fact>
              </dl>
            )}
          </Cell>
        </div>

        <aside>
          <Cell>
            <dl className="space-y-4 text-sm">
              <Fact term="Account id"><code className="break-all text-xs tracking-tight">{res.data.user_id}</code></Fact>
              {s ? <Fact term="Record id"><code className="break-all text-xs tracking-tight">{s.id}</code></Fact> : null}
            </dl>
            <p className="t-caption mt-4">Read-only. {canAccess(admin.role, 'users') ? 'Look the account up on the Users page for more.' : 'Changes happen in the store.'}</p>
          </Cell>
        </aside>
      </div>
    </>
  );
}
