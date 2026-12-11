import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { requestDeletion } from '@/features/account/api';
import { ConfirmPassword } from '@/features/account/ConfirmPassword';
import { confirmPassword } from '@/features/auth/api';
import { useSession } from '@/features/session/SessionProvider';
import { track } from '@/lib/analytics';
import { authMessage, dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { READ_ONLY_DAYS } from '@klin/types';

export default function DeleteAccount() {
  const router = useRouter();
  const { space } = useTheme();
  const { session, space: mySpace } = useSession();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (!password) return setError('Enter your password to continue.');
    setBusy(true); setError(null);
    const auth = await confirmPassword(session?.user.email ?? '', password);
    if (!auth.ok) { setBusy(false); return setError(authMessage(auth.error)); }
    track({ name: 'account_deletion_requested' });   // sent before sign-out; a no-op unless they opted in
    const res = await requestDeletion();
    setBusy(false);
    if (!res.ok) setError(dbMessage({ message: res.code }));
    // On success they are signed out everywhere and the app returns to the welcome screen.
  };

  return (
    <Screen footer={<><Button label="Delete my account" kind="danger" onPress={go} busy={busy} /><Button label="Keep my account" kind="quiet" onPress={() => router.back()} /></>}>
      <View style={{ gap: space[3] }}>
        <Text variant="title1">Delete your account?</Text>
        <Text tone="textSecondary">You are signed out everywhere straight away. For 14 days you can sign back in and restore your account. After that it is permanently removed, along with the photos and files you uploaded.</Text>
        {mySpace?.status === 'active' ? (
          <Text tone="textSecondary">Your space ends now, and it cannot be restored. For {READ_ONLY_DAYS} days your partner can still read what you shared, and then it is removed.</Text>
        ) : mySpace ? (
          <Text tone="textSecondary">The space you started is cancelled and its code stops working.</Text>
        ) : null}
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <ConfirmPassword value={password} onChange={setPassword} />
    </Screen>
  );
}
