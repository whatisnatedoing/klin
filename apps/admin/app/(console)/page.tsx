import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminOverview } from '@klin/types';
import { requireAdmin, rpc } from '@/lib/session';
import { canAccess, ROLE_LABEL, type AreaKey } from '@/lib/nav';
import { count, dateTime } from '@/lib/format';
import { explain } from '@/lib/rpc-error';
import { Cell } from '@/components/Cell';
import { Notice } from '@/components/PageHeader';
import { Rings } from '@/components/Rings';
import type { Admin } from '@/lib/session';

export const metadata: Metadata = { title: 'Overview' };

type Stat = { label: string; value: number; note: string; area?: AreaKey; href?: string; calm?: boolean };

function StatCell({ stat, admin }: { stat: Stat; admin: Admin }) {
  const href = stat.area && stat.href && canAccess(admin.role, stat.area) ? stat.href : null;
  // A count that needs a person is tinted; a zero there is a quiet "nothing waiting".
  const tone = !stat.calm && stat.value > 0 ? 'terracotta' : undefined;
  const body = (
    <Cell tone={tone} className="h-full" bodyClassName="p-5">
      <p className="text-sm font-medium text-text-secondary">{stat.label}</p>
      <p className="mt-3 text-[2.25rem] leading-none" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '-0.02em' }}>{count(stat.value)}</p>
      <p className="mt-3 text-[0.8125rem] leading-snug text-text-secondary">{stat.note}</p>
    </Cell>
  );
  return href ? <Link href={href} className="block h-full no-underline transition-transform hover:-translate-y-0.5">{body}</Link> : body;
}

function Group({ title, lede, stats, admin }: { title: string; lede: string; stats: Stat[]; admin: Admin }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-0.5 text-sm text-text-secondary">{lede}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => <StatCell key={s.label} stat={s} admin={admin} />)}
      </div>
    </section>
  );
}

export default async function OverviewPage() {
  const admin = await requireAdmin();
  const res = await rpc<AdminOverview>('admin_overview');

  return (
    <>
      <div className="ink-band cell-solid px-6 py-7 sm:px-9 sm:py-9">
        <Rings rings={6} step={48} opacity={0.1} />
        <div className="relative">
          <p className="t-eyebrow" style={{ color: 'var(--rose-fill)' }}>{ROLE_LABEL[admin.role]}</p>
          <h1 className="mt-2 text-[2rem] leading-tight sm:text-[2.5rem]" style={{ color: 'var(--cream)' }}>Overview</h1>
          <p className="mt-2 max-w-lg text-[0.9375rem]" style={{ color: '#BDB4B8' }}>
            {res.ok ? <>Counts only, as of {dateTime(res.data.generated_at)}. Nothing here is anyone&rsquo;s private content.</> : 'Counts only. Nothing here is anyone’s private content.'}
          </p>
        </div>
      </div>

      {!res.ok ? (
        <div className="mt-8"><Notice tone="error" title="The overview could not be loaded.">{explain(res.code)}</Notice></div>
      ) : (
        <>
          <Group admin={admin} title="Waiting for someone" lede="What needs a person to look at it."
            stats={[
              { label: 'Open reports', value: res.data.open_reports, note: res.data.open_reports === 0 ? 'Nothing waiting.' : 'Not yet picked up.', area: 'reports', href: '/reports' },
              { label: 'Reports in review', value: res.data.reports_in_review, note: 'Picked up, not yet decided.', area: 'reports', href: '/reports?status=in_review' },
              { label: 'Deletions pending', value: res.data.pending_deletions, note: 'Accounts inside their grace period.', calm: true },
              { label: 'Push failures', value: res.data.failed_push, note: 'Notifications that gave up after five tries.' },
            ]} />
          <Group admin={admin} title="People" lede="Accounts, not what is in them."
            stats={[
              { label: 'Accounts', value: res.data.users_total, note: 'Everyone who has signed up.', calm: true },
              { label: 'New this week', value: res.data.signups_7d, note: 'In the last 7 days.', calm: true },
              { label: 'New this month', value: res.data.signups_30d, note: 'In the last 30 days.', calm: true },
              { label: 'Disabled', value: res.data.disabled_users, note: 'Cannot sign in.', area: 'users', href: '/users', calm: true },
            ]} />
          <Group admin={admin} title="Spaces and plans" lede="How couples are using Klin."
            stats={[
              { label: 'Active spaces', value: res.data.active_spaces, note: 'Couples currently connected.', calm: true },
              { label: 'Klin Plus', value: res.data.plus_subscriptions, note: 'Live subscriptions.', area: 'subscriptions', href: '/subscriptions', calm: true },
              { label: 'On the waitlist', value: res.data.waitlist, note: 'Waiting for an invitation.', area: 'waitlist', href: '/waitlist', calm: true },
            ]} />
        </>
      )}
    </>
  );
}
