'use client';

import { useActionState } from 'react';
import { signIn, type FormState } from '@/app/actions/auth';

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" inputMode="email" required className="field" autoFocus spellCheck={false} />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
      </div>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? 'Signing in…' : 'Continue'}</button>
      <p className="t-caption">Access is by invitation. If you cannot sign in, ask a super admin.</p>
    </form>
  );
}
