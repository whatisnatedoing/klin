'use client';

import { useActionState, useRef, useState } from 'react';
import { ADMIN_ROLES } from '@klin/types';
import { grantRole, revokeRole, type GrantState, type RevokeState } from '@/app/actions/admins';
import { ROLE_LABEL } from '@/lib/nav';

export function GrantForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<GrantState, FormData>(async (prev, form) => {
    const next = await grantRole(prev, form);
    if (next.done) ref.current?.reset();
    return next;
  }, {});
  return (
    <form ref={ref} action={action} className="space-y-4">
      <div>
        <label htmlFor="userId" className="label">Account id</label>
        <input id="userId" name="userId" type="text" required autoComplete="off" spellCheck={false} className="field font-mono text-sm" placeholder="3f8c2f1e-9a6b-4c1d-8e55-0a1b2c3d4e5f" />
      </div>
      <div>
        <label htmlFor="role" className="label">Role</label>
        <select id="role" name="role" required defaultValue="" className="field">
          <option value="" disabled>Choose a role…</option>
          {ADMIN_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      {state.done ? <p role="status" className="callout callout-ok">Done. They are now {ROLE_LABEL[state.done.role as keyof typeof ROLE_LABEL]?.toLowerCase() ?? state.done.role}.</p> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save role'}</button>
    </form>
  );
}

/** Two steps: the button opens a confirm box, and only the box's own button sends the request. */
export function RevokeButton({ userId, email, self }: { userId: string; email: string | null; self: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<RevokeState, FormData>(revokeRole, {});
  const who = email ?? 'this person';

  if (!open) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button type="button" className="btn btn-danger btn-sm" onClick={() => setOpen(true)} aria-label={`Revoke access for ${who}`}>Revoke…</button>
      </div>
    );
  }
  return (
    <form action={action} className="w-full space-y-3 rounded-xl border border-border-strong p-4 sm:w-80" aria-label={`Revoke access for ${who}`}>
      <input type="hidden" name="userId" value={userId} />
      <p className="text-sm">{self ? 'You are about to remove your own access. You will lose access to this console straight away.' : `Remove ${who}’s access to this console?`} Their account is untouched; you can grant a role again later.</p>
      <label className="check"><input type="checkbox" name="confirm" value="yes" required /><span>Yes, revoke access</span></label>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-danger btn-sm" disabled={pending}>{pending ? 'Revoking…' : 'Revoke access'}</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
