import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { leaveSpace } from '@/features/account/api';
import { ConfirmPassword } from '@/features/account/ConfirmPassword';
import { confirmPassword } from '@/features/auth/api';
import { useSession } from '@/features/session/SessionProvider';
import { track } from '@/lib/analytics';
import { authMessage, dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { READ_ONLY_DAYS } from '@klin/types';

export default function Leave() {
  const router = useRouter();
  const { space } = useTheme();
  const { session, space: mySpace, refresh } = useSession();
  const waiting = mySpace?.status === 'pending';
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (!password) return setError('Enter your password to continue.');
    setBusy(true); setError(null);
    const auth = await confirmPassword(session?.user.email ?? '', password);
    if (!auth.ok) { setBusy(false); return setError(authMessage(auth.error)); }
    const { data, error: err } = await leaveSpace();
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    track({ name: 'space_left', as: data?.state === 'cancelled' ? 'inviter_cancelled' : 'ended' });
    await refresh();
    setBusy(false);
    router.replace('/');
  };

  return (
    <Screen footer={<><Button label={waiting ? 'Cancel the invitation' : 'Leave the space'} kind="danger" onPress={go} busy={busy} /><Button label="Stay" kind="quiet" onPress={() => router.back()} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">{waiting ? 'Cancel your invitation?' : 'Leave your space?'}</Text>
        {waiting ? (
          <Text tone="textSecondary">The code stops working and the space you started is removed. You can start a new one whenever you like.</Text>
        ) : (
          <>
            <Text tone="textSecondary">Leaving ends the space for both of you. It cannot be reopened.</Text>
            <Text tone="textSecondary">Nothing is deleted straight away. For {READ_ONLY_DAYS} days what you shared stays readable by both of you, and then it is permanently removed.</Text>
          </>
        )}
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <ConfirmPassword value={password} onChange={setPassword} />
    </Screen>
  );
}
