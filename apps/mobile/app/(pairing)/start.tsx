import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { GoCircle } from '@/components/GoCircle';
import { Notice } from '@/components/Notice';
import { Rings } from '@/components/Rings';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { StepBand } from '@/features/onboarding/StepBand';
import { createInvitation } from '@/features/pairing/api';
import { useSession } from '@/features/session/SessionProvider';
import { track } from '@/lib/analytics';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';
const ROSE = '#F4B8C5';
const SAGE = '#8D9B85';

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
      band={<StepBand title={profile?.first_name ? `Welcome, ${profile.first_name}.` : 'Welcome.'} lead="Klin is a space for two. Invite your partner with a code, or join theirs if they have already started one." />}
      footer={<Button label="Account" kind="quiet" onPress={() => router.push('/account')} />}
    >
      {endedSpace ? (
        <Notice kind="info">{`Your last space ended on ${date(endedSpace.endedAt)}. It stays read-only until ${date(endedSpace.readOnlyUntil)}, then it is permanently removed.`}</Notice>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ gap: space[3] }}>
        <Cell fill={ROSE} padding={18} cut={30} label="Invite my partner" onPress={() => { if (!busy) void invite(); }} style={{ minHeight: 190 }}>
          <Rings color={INK} opacity={0.14} step={34} rings={5} />
          <Display size={28} soft style={{ color: INK }}>Invite my partner</Display>
          <Text style={{ color: INK, marginTop: 8, maxWidth: 220 }}>{busy ? 'Making your code…' : 'You get a code to give your partner.'}</Text>
          <GoCircle />
        </Cell>
        <Cell fill={SAGE} padding={18} cut={30} label="I have a code" onPress={() => router.push('/join')} style={{ minHeight: 170 }}>
          <Rings color={INK} opacity={0.16} step={34} rings={5} />
          <Display size={28} soft style={{ color: INK }}>I have a code</Display>
          <Text style={{ color: INK, marginTop: 8, maxWidth: 220 }}>Your partner already made one.</Text>
          <GoCircle />
        </Cell>
      </View>
    </Screen>
  );
}
