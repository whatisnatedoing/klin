import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAlbums } from '@/features/albums/hooks';
import { ALBUMS_MAX, countLine } from '@/features/albums/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Albums() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mine, writable } = useSession();
  const q = useAlbums(mine?.id);
  const albums = q.data ?? [];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/memories'));
  const full = albums.length >= ALBUMS_MAX;
  return (
    <Screen band={<Band title="Albums" onBack={back} />} footer={writable && !full ? <Button label="New album" arrow onPress={() => router.push('/albums/edit')} /> : undefined}>
      {q.isError ? <Notice>Albums could not load. Check your connection and open this again.</Notice> : null}
      {full ? <Notice kind="info">{`You have ${ALBUMS_MAX} albums, the most a space can hold. Delete one to make another.`}</Notice> : null}
      {q.isPending || q.isError ? null : albums.length === 0 ? (
        <Card padding={24} label="No albums yet">
          <Text variant="title3">No albums yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{writable ? 'Start one for a trip, a year or a place, then add the memories that go in it.' : 'There are no albums in this space.'}</Text>
        </Card>
      ) : (
        <View style={{ gap: space[3] }}>
          {albums.map((a) => (
            <Card key={a.id} padding={18} onPress={() => router.push({ pathname: '/albums/[id]', params: { id: a.id } })} label={`${a.title}. ${countLine(a.album_memories.length)}.`} hint="Opens the album">
              <Text variant="title3" numberOfLines={2}>{a.title}</Text>
              <Text variant="small" tone="textSecondary">{countLine(a.album_memories.length)}</Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
