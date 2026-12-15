import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Cell, type Wash } from '@/components/Cell';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAlbums } from '@/features/albums/hooks';
import { ALBUMS_MAX, countLine } from '@/features/albums/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

const CREAM = '#F6EDE7';
/** Brand-colour washes that stand in for a cover, one after another, so neighbours never match. */
const COVERS: { base: string; washes: Wash[] }[] = [
  { base: '#B98A78', washes: [{ x: 0.1, y: 0.1, rx: 0.8, ry: 0.7, color: '#E9A77E' }, { x: 0.85, y: 0.25, rx: 0.6, ry: 0.5, color: '#F4B8C5' }] },
  { base: '#46544A', washes: [{ x: 0.25, y: 0.1, rx: 0.7, ry: 0.6, color: '#D5DBCB' }, { x: 0.9, y: 0.8, rx: 0.6, ry: 0.5, color: '#8D9B85' }] },
  { base: '#9C8396', washes: [{ x: 0.75, y: 0.2, rx: 0.7, ry: 0.6, color: '#F6EDE7' }, { x: 0.1, y: 0.1, rx: 0.6, ry: 0.5, color: '#F4B8C5' }] },
  { base: '#8D9B85', washes: [{ x: 0.1, y: 0.15, rx: 0.6, ry: 0.5, color: '#F6EDE7' }, { x: 0.9, y: 0.85, rx: 0.7, ry: 0.6, color: '#E9A77E' }] },
];
const TILE = 180;

/** Fades the foot of a cover to Ink so the title always reads. */
function Fade() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' }}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="albumFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#17151C" stopOpacity={0} />
            <Stop offset="1" stopColor="#17151C" stopOpacity={0.78} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#albumFade)" />
      </Svg>
    </View>
  );
}

export default function Albums() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mine, writable } = useSession();
  const q = useAlbums(mine?.id);
  const albums = q.data ?? [];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/memories'));
  const full = albums.length >= ALBUMS_MAX;
  const canAdd = writable && !full;
  const add = () => router.push('/albums/edit');
  const tiles: ('new' | (typeof albums)[number])[] = [...albums, ...(canAdd && !q.isPending && !q.isError ? ['new' as const] : [])];
  const pairs = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, n) => tiles.slice(n * 2, n * 2 + 2));
  return (
    <Screen band={<Band title="Albums" onBack={back} right={canAdd ? <RoundButton label="New album" kind="glass" size={44} onPress={add}>{(col) => <Glyph name="plus" color={col} size={20} />}</RoundButton> : undefined} />}>
      {q.isError ? <Notice>Albums could not load. Check your connection and open this again.</Notice> : null}
      {full ? <Notice kind="info">{`You have ${ALBUMS_MAX} albums, the most a space can hold. Delete one to make another.`}</Notice> : null}
      {!q.isPending && !q.isError && albums.length === 0 ? (
        <Card padding={24} label="No albums yet">
          <Text variant="title3">No albums yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{writable ? 'Start one for a trip, a year or a place, then add the memories that go in it.' : 'There are no albums in this space.'}</Text>
        </Card>
      ) : null}
      <View style={{ gap: space[3] }}>
        {pairs.map((pair) => (
          <View key={pair.map((t) => (t === 'new' ? 'new' : t.id)).join()} style={{ flexDirection: 'row', gap: space[3] }}>
            {pair.map((t) => {
              if (t === 'new') {
                return (
                  <Cell key="new" cut={34} radius={28} padding={16} onPress={add} label="New album" hint="Starts an album" style={{ flex: 1, height: TILE, alignItems: 'center', justifyContent: 'center', gap: space[2] }}>
                    <Glyph name="plus" color="#17151C" size={26} />
                    <Text variant="small" style={{ color: '#17151C' }}>New album</Text>
                  </Cell>
                );
              }
              const n = albums.indexOf(t);
              const cover = COVERS[n % COVERS.length] as (typeof COVERS)[number];
              const line = countLine(t.album_memories.length);
              return (
                <Cell key={t.id} fill={cover.base} ring={false} cut={34} radius={28} padding={14} washes={cover.washes} onPress={() => router.push({ pathname: '/albums/[id]', params: { id: t.id } })} label={`${t.title}. ${line}.`} hint="Opens the album" style={{ flex: 1, height: TILE, justifyContent: 'flex-end' }}>
                  <Fade />
                  <Text numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21, color: CREAM }}>{t.title}</Text>
                  <Text variant="caption" style={{ color: 'rgba(246,237,231,0.85)' }}>{line}</Text>
                </Cell>
              );
            })}
            {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}
