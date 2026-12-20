'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { AdminUser } from '@klin/types';
import { lookupUser, setUserDisabled, type DisableState, type LookupState } from '@/app/actions/users';
import { DISABLE_REASON_MAX } from '@klin/types';
import { dateOnly, dateTime, PLAN_SOURCE_LABEL, SPACE_LABEL } from '@/lib/format';
import { Cell } from '@/components/Cell';
import { Notice } from '@/components/PageHeader';

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="t-eyebrow">{term}</dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}

export function UserLookup({ canSeeSubscriptions }: { canSeeSubscriptions: boolean }) {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupUser, {});
  return (
    <div className="space-y-5">
      <Cell>
        <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end" role="search" aria-label="Find an account">
          <div className="min-w-0 flex-1">
            <label htmlFor="q" className="label">Email address or account id</label>
            <input id="q" name="q" type="text" required autoComplete="off" autoCapitalize="none" spellCheck={false} className="field" aria-describedby="q-hint" aria-invalid={state.error ? true : undefined} placeholder="name@example.com" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Looking…' : 'Look up'}</button>
        </form>
        <p id="q-hint" className="t-caption mt-2.5">Exact matches only, so there is no browsing. Every lookup is recorded in the audit log.</p>
      </Cell>

      <div aria-live="polite">
        {state.error ? <Notice tone="error" title={state.error} /> : null}
        {state.notFound ? <Notice title="No account matches that.">{state.asked === 'email' ? 'Check the spelling: the address has to match exactly.' : 'Check the id: it has to be the whole code.'}</Notice> : null}
      </div>

      {state.user ? <UserResult key={state.user.id} user={state.user} canSeeSubscriptions={canSeeSubscriptions} /> : null}
    </div>
  );
}

function UserResult({ user, canSeeSubscriptions }: { user: AdminUser; canSeeSubscriptions: boolean }) {
  const planLine = user.plan.plan === 'plus'
    ? `Plus, through ${PLAN_SOURCE_LABEL[user.plan.source] ?? user.plan.source}${user.plan.current_period_end ? `, to ${dateOnly(user.plan.current_period_end)}` : ''}`
    : 'Free';
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Cell>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="min-w-0 break-all text-lg">{user.email ?? 'No email on file'}</h2>
          {user.is_admin ? <span className="chip" style={{ background: 'var(--rose-subtle)', color: 'var(--rose-text)' }}>Admin</span> : null}
        </div>
        <p className="mt-1 break-all"><code className="text-xs tracking-tight text-text-secondary">{user.id}</code></p>

        <dl className="mt-6 grid gap-x-6 gap-y-5 text-sm sm:grid-cols-2">
          <Fact term="Joined">{dateTime(user.created_at)}</Fact>
          <Fact term="Last signed in">{user.last_sign_in_at ? dateTime(user.last_sign_in_at) : 'Never'}</Fact>
          <Fact term="Email confirmed">{user.email_confirmed ? 'Yes' : 'Not yet'}</Fact>
          <Fact term="Finished setting up">{user.onboarded ? 'Yes' : 'Not yet'}</Fact>
          <Fact term="Their space">{SPACE_LABEL[user.space_status] ?? user.space_status}{user.space_status === 'active' || user.space_status === 'pending' ? ` · ${user.space_members} ${user.space_members === 1 ? 'member' : 'members'}` : ''}</Fact>
          <Fact term="Plan">{planLine}{canSeeSubscriptions ? <> · <Link href={`/subscriptions/${user.id}`} className="underline">Subscription record</Link></> : null}</Fact>
          <Fact term="Devices">{user.device_count === 0 ? 'None registered' : `${user.device_count} · ${user.device_platforms.join(', ') || 'unknown'}`}{user.last_device_seen_at ? ` · seen ${dateOnly(user.last_device_seen_at)}` : ''}</Fact>
          <Fact term="Deletion">{user.deletion_requested_at ? `Requested ${dateOnly(user.deletion_requested_at)}, due ${dateOnly(user.deletion_scheduled_for)}` : 'Not requested'}</Fact>
        </dl>
      </Cell>

      <DisablePanel user={user} />
    </div>
  );
}

function DisablePanel({ user }: { user: AdminUser }) {
  const [open, setOpen] = useState(false);
  const [disabled, setDisabled] = useState(user.disabled);
  const [state, action, pending] = useActionState<DisableState, FormData>(async (prev, form) => {
    const next = await setUserDisabled(prev, form);
    if (next.done) { setDisabled(next.done.disabled); setOpen(false); }
    return next;
  }, {});
  const disabling = !disabled;

  return (
    <Cell tone={disabled ? 'terracotta' : undefined}>
      <h2 className="text-lg">Access</h2>
      <p className="mt-1" role="status">
        {disabled ? 'This account is disabled. They cannot sign in.' : 'This account can sign in.'}
      </p>
      {state.done ? <p role="status" className="callout callout-ok mt-3">{state.done.disabled ? 'Account disabled.' : 'Account re-enabled.'}</p> : null}

      {!open ? (
        <button type="button" className={`btn btn-sm mt-4 ${disabling ? 'btn-danger' : 'btn-secondary'}`} onClick={() => setOpen(true)} aria-expanded={false}>
          {disabling ? 'Disable account…' : 'Re-enable account…'}
        </button>
      ) : (
        <form action={action} className="mt-4 space-y-4">
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="disable" value={String(disabling)} />
          {disabling ? (
            <div>
              <label htmlFor="reason" className="label">Reason</label>
              <textarea id="reason" name="reason" required maxLength={DISABLE_REASON_MAX} className="field" aria-describedby="reason-hint" placeholder="Why this account is being disabled." />
              <p id="reason-hint" className="t-caption mt-1">Required, up to {DISABLE_REASON_MAX} characters. Kept in the audit log.</p>
            </div>
          ) : null}
          <label className="check">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{disabling
              ? 'I understand this signs them out everywhere and switches off their notifications. Their data is not touched.'
              : 'I understand this lets them sign in again.'}</span>
          </label>
          {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={`btn ${disabling ? 'btn-danger' : 'btn-primary'}`} disabled={pending}>{pending ? 'Working…' : disabling ? 'Disable account' : 'Re-enable account'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {disabling && !open ? <p className="t-caption mt-3">A session that is already open can keep working for up to an hour. Disabling stops any new sign-in or refresh straight away.</p> : null}
    </Cell>
  );
}
