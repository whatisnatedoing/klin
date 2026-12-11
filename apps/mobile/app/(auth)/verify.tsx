import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { otpCode } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { AuthShell } from '@/components/AuthShell';
import { resendSignupCode, verifyCode } from '@/features/auth/api';
import { authMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const COOLDOWN = 30;

export default function Verify() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const router = useRouter();
  const { space } = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(COOLDOWN);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (value = code) => {
    const parsed = otpCode.safeParse(value);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter the 6 digit code.');
    setBusy(true); setError(null);
    const res = await verifyCode(email, parsed.data, 'signup');
    setBusy(false);
    if (!res.ok) setError(authMessage(res.error));
    // On success a session now exists and the app moves on by itself.
  };

  const resend = async () => {
    setError(null); setInfo(null);
    const res = await resendSignupCode(email);
    if (!res.ok) return setError(authMessage(res.error));
    setWait(COOLDOWN); setInfo('We sent a new code.');
  };

  return (
    <AuthShell title="Check your email" lead={`We sent a 6 digit code to ${email}. It works for an hour.`} footer={<Button label="Confirm" arrow onPress={() => submit()} busy={busy} />}>
      {error ? <Notice>{error}</Notice> : null}
      {info ? <Notice kind="success">{info}</Notice> : null}
      <Field
        label="Code" value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); if (d.length === 6) void submit(d); }}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus
        hint="No email? Check spam, or the address may already have an account. Try signing in, or reset your password."
      />
      <View style={{ gap: space[2] }}>
        <Button label={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'} kind="secondary" disabled={wait > 0} onPress={resend} />
        <Button label="Use a different email" kind="quiet" onPress={() => router.replace('/register')} />
      </View>
    </AuthShell>
  );
}
