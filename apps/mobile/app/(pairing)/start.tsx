import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { createInvitation } from '@/features/pairing/api';
import { useSession } from '@/features/session/SessionProvider';
import { track } from '@/lib/analytics';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export default function Start() {
  const router = useRouter();
  const { space } = useTheme();
  const { profile, endedSpace, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invite = async () => {
    setBusy(true); setError(null);
    const { data, error: err } = await createInvitation();
    setBusy(false);
    if (err) return setError(dbMessage(err));
    if (!data?.ok) return setError('You have created several codes in the last hour. Wait a little and try again.');
    track({ name: 'invite_created' });
    router.push({ pathname: '/invite', params: { code: data.code, expires: data.expires_at } });   // show the code first: refreshing moves them to "waiting"
    void refresh();
  };

  return (
    <Screen
      footer={
        <>
          <Button label="Invite my partner" arrow onPress={invite} busy={busy} />
          <Button label="I have a code" kind="secondary" onPress={() => router.push('/join')} />
          <Button label="Account" kind="quiet" onPress={() => router.push('/account')} />
        </>
      }
    >
      <View style={{ gap: space[2] }}>
        <Text variant="title1">{profile?.first_name ? `Welcome, ${profile.first_name}.` : 'Welcome.'}</Text>
        <Text tone="textSecondary">Klin is a space for two. Invite your partner with a code, or join theirs if they have already started one.</Text>
      </View>
      {endedSpace ? (
        <Notice kind="info">{`Your last space ended on ${date(endedSpace.endedAt)}. It stays read-only until ${date(endedSpace.readOnlyUntil)}, then it is permanently removed.`}</Notice>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
