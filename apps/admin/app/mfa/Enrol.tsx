'use client';

import { useState, useActionState } from 'react';
import { startEnrol, verifyCode, type EnrolState, type FormState } from '@/app/actions/auth';

export function Enrol() {
  const [enrol, setEnrol] = useState<EnrolState>({});
  const [starting, setStarting] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(verifyCode, {});

  if (!enrol.factorId) {
    return (
      <div className="space-y-5">
        <ol className="list-decimal space-y-2 pl-5 text-text-secondary">
          <li>Install an authenticator app (1Password, Authy, Google Authenticator or similar).</li>
          <li>Scan the code we show you, or type the secret in by hand.</li>
          <li>Enter the six digits to finish.</li>
        </ol>
        {enrol.error ? <p role="alert" className="callout callout-error">{enrol.error}</p> : null}
        <button type="button" className="btn btn-primary w-full" disabled={starting} onClick={async () => { setStarting(true); try { setEnrol(await startEnrol()); } catch { setEnrol({ error: 'Could not start set-up. Try again.' }); } finally { setStarting(false); } }}>
          {starting ? 'Preparing…' : 'Show my code'}
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="factorId" value={enrol.factorId} />
      <div className="flex justify-center">
        {/* Supabase returns the QR as an SVG data: URI; the CSP allows data: images. Always on a white tile so any authenticator can read it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={enrol.qr} alt="QR code to add Klin admin to your authenticator app" width={176} height={176} className="rounded-lg border border-border-subtle bg-[#fff] p-2" />
      </div>
      <div>
        <p className="label">Can't scan? Type this secret in</p>
        <code className="block select-all break-all rounded-lg bg-bg-sunken px-3 py-2 text-sm tracking-wider">{enrol.secret}</code>
        <p className="t-caption mt-1">Keep it private. Anyone with it can generate your codes.</p>
      </div>
      <div>
        <label htmlFor="code" className="label">Six-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7} required className="field text-center text-xl tracking-[0.4em]" />
      </div>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>{pending ? 'Checking…' : 'Finish set-up'}</button>
    </form>
  );
}
