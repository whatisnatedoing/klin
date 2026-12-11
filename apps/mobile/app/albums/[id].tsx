import { useMemo } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAlbum, useAlbumActions, useAlbumMemories } from '@/features/albums/hooks';
import { canDeleteAlbum, countLine } from '@/features/albums/state';
import { MemoryCard } from '@/features/memories/MemoryCard';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function AlbumPage() {
  const router = useRouter();
  const { space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const albumId = String(id);
  const { session, space: mine, writable } = useSession();
  const { album, isPending, isError } = useAlbum(albumId, mine?.id);
  const ids = useMemo(() => (album?.album_memories ?? []).map((m) => m.memory_id), [album]);
  const items = useAlbumMemories(albumId, ids);
  const actions = useAlbumActions();
  const [error, setError] = useState<string | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/albums'));
  const meId = session?.user.id ?? '';

  if (isPending) return <Screen><View /></Screen>;
  if (!album) return <Screen footer={<Button label="Back" kind="secondary" onPress={back} />}><Notice kind="info">{isError ? 'This album could not load. Check your connection and try again.' : 'This album could not be found. It may have been deleted.'}</Notice></Screen>;

  const remove = () => Alert.alert('Delete this album?', 'The memories in it stay in your memories. Only the album goes, for both of you.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete the album', style: 'destructive', onPress: () => { setError(null); void actions.remove.mutateAsync(album.id).then(back, (e) => setError(dbMessage(e as never))); } },
  ]);
  const menu = () => Alert.alert(album.title, undefined, [
    { text: 'Rename', onPress: () => router.push({ pathname: '/albums/edit', params: { id: album.id } }) },
    ...(canDeleteAlbum(album, meId) ? [{ text: 'Delete the album', style: 'destructive' as const, onPress: remove }] : []),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
  const rows = items.data?.rows ?? [];
  const open = (mid: string) => () => router.push({ pathname: '/memory/[id]', params: { id: mid } });

  return (
    <Screen footer={writable ? <Button label={ids.length === 0 ? 'Add memories' : 'Add or remove memories'} arrow onPress={() => router.push({ pathname: '/albums/pick', params: { id: album.id } })} /> : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
        {writable ? <Button label="Options" kind="secondary" onPress={menu} /> : null}
      </View>
      <View style={{ gap: space[2] }}>
        <Display size={44} style={{ marginLeft: -1 }} accessibilityRole="header">{album.title}</Display>
        <Text tone="textSecondary">{countLine(ids.length)}</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {items.isError ? <Notice>The memories could not load. Check your connection and open this again.</Notice> : null}
      {ids.length === 0 ? (
        <Card padding={24} label="Nothing in this album yet"><Text variant="title3">Nothing in here yet</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>{writable ? 'Add the memories that belong together.' : 'No memories have been added.'}</Text></Card>
      ) : (
        <View style={{ gap: space[3] }}>
          {Array.from({ length: Math.ceil(rows.length / 2) }, (_, n) => rows.slice(n * 2, n * 2 + 2)).map((pair) => (
            <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: space[3] }}>
              {pair.map((m) => <MemoryCard key={m.id} size="small" memory={m} meId={meId} urls={items.data?.urls ?? {}} onPress={open(m.id)} />)}
              {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
