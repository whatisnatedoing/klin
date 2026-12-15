import { useState } from 'react';
import { useRouter } from 'expo-router';
import { forgotSchema } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { AuthShell } from '@/components/AuthShell';
import { Text } from '@/components/Text';
import { sendRecoveryCode } from '@/features/auth/api';
import { authMessage } from '@/lib/errors';

export default function Forgot() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = forgotSchema.safeParse({ email });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter your email.');
    setBusy(true); setError(null);
    const res = await sendRecoveryCode(parsed.data.email);
    setBusy(false);
    // The same next step whether or not the address has an account, so this screen cannot be used to find out.
    if (!res.ok && res.error.status !== 400) return setError(authMessage(res.error));
    router.push({ pathname: '/reset', params: { email: parsed.data.email } });
  };

  return (
    <AuthShell title="Reset your password" footer={<><Button label="Send a code" arrow onPress={submit} busy={busy} /><Button label="Back to sign in" kind="quiet" onPress={() => router.replace('/login')} /></>}>
      <Text tone="textSecondary">We will send a 6 digit code, if there is an account for that email.</Text>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCorrect={false} autoFocus icon="mail" />
    </AuthShell>
  );
}
