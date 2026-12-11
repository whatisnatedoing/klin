import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useItemActions, useMemoriesLite } from '@/features/bucket/hooks';
import { dayHeading, todayIso } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Attach() {
  const router = useRouter();
  const { space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const memories = useMemoriesLite(!!session);
  const actions = useItemActions();
  const [error, setError] = useState<string | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/bucket'));
  const pick = async (memoryId: string) => { setError(null); try { await actions.memory.mutateAsync({ id: String(id), memoryId }); back(); } catch (e) { setError(dbMessage(e as never)); } };
  return (
    <Screen footer={<Button label="Cancel" kind="quiet" onPress={back} />}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>Attach a memory</Display>
        <Text tone="textSecondary">Pick the memory that goes with this. Only memories you have shared with each other are here.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {memories.isError ? <Notice>Your memories could not load. Check your connection and try again.</Notice> : null}
      {memories.data?.length === 0 ? <Card padding={20} label="No memories yet"><Text variant="title3">No memories yet</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>Save a memory first, then come back and attach it.</Text></Card> : null}
      <View style={{ gap: space[3] }}>
        {memories.data?.map((m) => (
          <Card key={m.id} padding={16} onPress={() => { void pick(m.id); }} label={`${m.title ?? 'Untitled memory'}. ${dayHeading(m.happened_on, todayIso())}.`} hint="Attaches this memory">
            <Text variant="bodyStrong" numberOfLines={1}>{m.title ?? 'Untitled memory'}</Text>
            <Text variant="small" tone="textSecondary">{dayHeading(m.happened_on, todayIso())}</Text>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
