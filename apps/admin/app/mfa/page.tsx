import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/AuthShell';
import { SignOutButton } from '@/components/SignOutButton';
import { createSupabaseServer } from '@/lib/supabase/server';
import { Enrol } from './Enrol';
import { Challenge } from './Challenge';

export const metadata: Metadata = { title: 'Second factor' };

export default async function MfaPage() {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === 'aal2') redirect('/');

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp[0]; // only verified factors are listed here

  return (
    <AuthShell
      title={verified ? 'Enter your code' : 'Set up your authenticator'}
      lede={verified
        ? 'Open your authenticator app and enter the six-digit code for Klin admin.'
        : 'Admin access needs a second factor. Scan the code with an authenticator app, then enter the six digits it shows.'}
    >
      {verified ? <Challenge factorId={verified.id} /> : <Enrol />}
      <div className="mt-8 border-t border-border-subtle pt-5">
        {verified ? (
          <p className="t-caption">Lost your authenticator? The project owner can remove it in the Supabase database, and you set up a new one.</p>
        ) : null}
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="t-caption truncate">Signed in as {user.email}</p>
          <SignOutButton />
        </div>
      </div>
    </AuthShell>
  );
}
