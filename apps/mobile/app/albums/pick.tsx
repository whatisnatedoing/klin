import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { dayHeading, todayIso } from '@/features/calendar/schedule';
import { useAlbum, useAlbumActions, usePickable } from '@/features/albums/hooks';
import { memberSet, pickAction, roomFor } from '@/features/albums/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

/** Every memory in a list. Tap one to put it in the album or take it out. */
export default function Pick() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space: mine, session } = useSession();
  const { album } = useAlbum(String(id), mine?.id);
  const memories = usePickable();
  const actions = useAlbumActions();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const inside = memberSet(album);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/albums'));

  const toggle = async (memoryId: string) => {
    if (!album || !mine || !session) return;
    const action = pickAction(inside.has(memoryId));
    if (action === 'add' && !roomFor(inside.size)) return setError('An album holds up to 200 memories.');
    setError(null); setBusyId(memoryId);
    try {
      if (action === 'remove') await actions.take.mutateAsync({ albumId: album.id, memoryId });
      else await actions.add.mutateAsync({ albumId: album.id, memoryId, relationshipId: mine.id, userId: session.user.id });
    } catch (e) { setError(dbMessage(e as never)); } finally { setBusyId(null); }
  };

  return (
    <Screen footer={<Button label="Done" onPress={back} />}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{album ? album.title : 'Album'}</Display>
        <Text tone="textSecondary">Tap a memory to put it in or take it out. Taking one out never deletes it.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {memories.isError ? <Notice>Your memories could not load. Check your connection and try again.</Notice> : null}
      {memories.data?.length === 0 ? <Card padding={20} label="No memories yet"><Text variant="title3">No memories yet</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>Save a memory first, then come back and add it.</Text></Card> : null}
      <View style={{ gap: space[3] }}>
        {memories.data?.map((m) => {
          const on = inside.has(m.id);
          const name = m.title ?? (m.caption?.split('\n')[0]?.trim() || 'Untitled memory');
          return (
            <Pressable key={m.id} accessibilityRole="checkbox" accessibilityState={{ checked: on, busy: busyId === m.id }} accessibilityLabel={`${name}. ${dayHeading(m.happened_on, todayIso())}.`} disabled={busyId !== null}
              onPress={() => { void toggle(m.id); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], padding: 16, borderRadius: 24, borderWidth: 1, borderColor: on ? c.roseOnFill : c.borderSubtle, backgroundColor: on ? c.roseFill : c.bgRaised, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
                <Text variant="small" tone="textSecondary">{dayHeading(m.happened_on, todayIso())}</Text>
              </View>
              {on ? <Glyph name="check" color={c.roseOnFill} size={20} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
