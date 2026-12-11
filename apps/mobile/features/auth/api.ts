import { supabase } from '@/lib/supabase';
import { forgetThisDevice } from '@/features/notifications/device';
import { useAuthFlow } from '@/lib/auth-flow';

type Result = { ok: true } | { ok: false; error: { message?: string; status?: number; code?: string } };
const ok: Result = { ok: true };
const fail = (error: { message?: string; status?: number; code?: string }): Result => ({ ok: false, error });

export async function signUp(email: string, password: string): Promise<Result & { needsCode?: boolean }> {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return fail(error);
  // With email confirmation on there is no session yet, only a code in the inbox. Supabase answers the same way for an
  // address that already has an account, so the app never learns (or says) whether one exists.
  return { ...ok, needsCode: !data.session };
}

export async function verifyCode(email: string, token: string, type: 'signup' | 'recovery'): Promise<Result> {
  const { error } = await supabase.auth.verifyOtp({ email, token, type });
  return error ? fail(error) : ok;
}

export async function resendSignupCode(email: string): Promise<Result> {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  return error ? fail(error) : ok;
}

export async function signIn(email: string, password: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? fail(error) : ok;
}

export async function sendRecoveryCode(email: string): Promise<Result> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  return error ? fail(error) : ok;
}

/** Check the emailed code, then save the new password. The app stays "signed out" until both have happened. */
export async function resetPassword(email: string, code: string, password: string): Promise<Result> {
  const flow = useAuthFlow.getState();
  flow.setRecovering(true);
  try {
    const verified = await verifyCode(email, code, 'recovery');
    if (!verified.ok) return verified;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { await supabase.auth.signOut(); return fail(error); }
    return ok;
  } finally {
    flow.setRecovering(false);          // on success this is what lets them into the app, signed in with the new password
  }
}

export async function signOut(): Promise<void> {
  await forgetThisDevice();          // while still signed in: this phone stops receiving this person's notifications
  await supabase.auth.signOut();
}

/** Prove it is really them before something that cannot be undone. Also refreshes the "recent sign-in" the database checks. */
export async function confirmPassword(email: string, password: string): Promise<Result> {
  return signIn(email, password);
}
