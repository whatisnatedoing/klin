'use client';

import { useActionState } from 'react';
import { verifyCode, type FormState } from '@/app/actions/auth';

export function Challenge({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(verifyCode, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="factorId" value={factorId} />
      <div>
        <label htmlFor="code" className="label">Six-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7} required autoFocus className="field text-center text-xl tracking-[0.4em]" />
      </div>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? 'Checking…' : 'Verify and continue'}</button>
    </form>
  );
}
