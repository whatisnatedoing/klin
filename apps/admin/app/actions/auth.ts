'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServer } from '@/lib/supabase/server';

export type FormState = { error?: string };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

/** One message for every way a sign-in can fail (wrong password, unknown address, unconfirmed account), so the form never says which emails exist. */
const SIGN_IN_FAILED = 'Those details did not work. Check them and try again.';

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!EMAIL.test(email) || password.length === 0 || password.length > 1024) return { error: SIGN_IN_FAILED };

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) return { error: 'Too many attempts. Wait a minute, then try again.' };
    if (error.name === 'AuthRetryableFetchError' || (error.status && error.status >= 500)) return { error: 'Sign-in is unavailable right now. Try again in a moment.' };
    return { error: SIGN_IN_FAILED };
  }
  redirect('/mfa');
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect('/login');
}

export type EnrolState = { error?: string; factorId?: string; qr?: string; secret?: string };

/** Starts TOTP enrolment. Refuses if a verified factor already exists: adding a second one is not something a password-only session may do. */
export async function startEnrol(): Promise<EnrolState> {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { error: 'Could not start set-up. Try again.' };
  if (factors.totp.length > 0) return { error: 'This account already has an authenticator. Use it to sign in.' };

  // An abandoned, unverified attempt would block a new one (same friendly name), so clear those first.
  for (const f of factors.all) {
    if (f.factor_type === 'totp' && f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Klin admin', issuer: 'Klin admin' });
  if (error || !data) return { error: 'Could not start set-up. Try again.' };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

const CODE = /^\d{6}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Challenge and verify in one step. On success the session cookie is upgraded to aal2. */
export async function verifyCode(_prev: FormState, form: FormData): Promise<FormState> {
  const factorId = String(form.get('factorId') ?? '');
  const code = String(form.get('code') ?? '').replace(/\s+/g, '');
  if (!UUID.test(factorId)) return { error: 'Something went wrong. Reload the page and try again.' };
  if (!CODE.test(code)) return { error: 'Enter the six digits from your authenticator app.' };

  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    if (error.status === 429) return { error: 'Too many attempts. Wait a minute, then try again.' };
    return { error: 'That code did not match. Codes change every 30 seconds, so try the next one.' };
  }
  redirect('/');
}
