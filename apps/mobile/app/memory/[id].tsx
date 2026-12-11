import { PageSafe } from '@/components/Screen';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import type { MemoryRow } from '@klin/types';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { deleteMemory, setFavourite } from '@/features/memories/api';
import { BackRow } from '@/features/memories/Back';
import { useMemory } from '@/features/memories/hooks';
import { canDelete, favouriteState, headline, sortedMedia, whenAndWhere } from '@/features/memories/list';
import { VideoPage } from '@/features/memories/VideoPage';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function MemoryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, space: mySpace } = useSession();
  const { c, space } = useTheme();
  const router = useRouter();
  const q = useMemory(String(id));
  if (!session || !mySpace || mySpace.status !== 'active' && mySpace.status !== 'ended') return null;

  const shell = (children: React.ReactNode) => (
    <PageSafe edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ paddingHorizontal: space[5] }}><BackRow /></View>
      {children}
    </PageSafe>
  );
  if (q.isPending) return shell(<View style={{ padding: space[8] }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading memory" /></View>);
  if (q.isError) return shell(<View style={{ padding: space[5], gap: space[3] }}><Notice>This memory could not load.</Notice><View style={{ alignItems: 'flex-start' }}><Button label="Try again" kind="secondary" onPress={() => { void q.refetch(); }} /></View></View>);
  if (!q.data.row) return shell(
    <View style={{ padding: space[5], gap: space[2] }}>
      <Text variant="title1">Memory not found</Text>
      <Text tone="textSecondary">It may have been deleted.</Text>
      <View style={{ alignItems: 'flex-start', marginTop: space[3] }}><Button label="Back to memories" onPress={() => router.replace('/memories')} /></View>
    </View>,
  );
  return shell(<Detail memory={q.data.row} urls={q.data.urls} meId={session.user.id} authorName={q.data.row.author_id === session.user.id ? 'You' : (mySpace.partnerNickname || mySpace.partnerName || 'Your partner')} />);
}

function Detail({ memory: m, urls, meId, authorName }: { memory: MemoryRow; urls: Record<string, string>; meId: string; authorName: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, radius, space } = useTheme();
  const { width } = useWindowDimensions();
  const { writable } = useSession();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const media = sortedMedia(m);
  const fav = favouriteState(m, meId);
  const gutter = space[5];
  const pageW = width - gutter * 2;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['memory', m.id] }), qc.invalidateQueries({ queryKey: ['memories', m.relationship_id] })]);

  const toggle = async () => {
    setBusy(true); setError(null);
    const { error: err } = await setFavourite(m.id, m.relationship_id, meId, !fav.mine);
    if (err) setError(dbMessage(err));
    await refresh();
    setBusy(false);
  };

  const confirmDelete = () => Alert.alert(
    'Delete this memory?',
    'The photos and words are removed for both of you. This cannot be undone.',
    [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void doDelete(); } },
    ],
  );
  const doDelete = async () => {
    setBusy(true); setError(null);
    const { error: err } = await deleteMemory(m);
    if (err) { setBusy(false); return setError(`${dbMessage(err)} Nothing was deleted.`); }
    qc.removeQueries({ queryKey: ['memory', m.id] });
    await qc.invalidateQueries({ queryKey: ['memories', m.relationship_id] });
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: gutter, paddingTop: space[2], gap: space[5] }}>
      {media.length > 0 ? (
        <View style={{ gap: space[2] }}>
          <FlatList
            data={media}
            keyExtractor={(x) => x.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / pageW))}
            getItemLayout={(_, i) => ({ length: pageW, offset: pageW * i, index: i })}
            renderItem={({ item, index }) => {
              const uri = urls[item.storage_path];
              const ratio = item.width && item.height ? Math.min(Math.max(item.width / item.height, 0.6), 1.6) : 4 / 3;
              return (
                <View style={{ width: pageW, aspectRatio: ratio, borderRadius: radius.tile, overflow: 'hidden', backgroundColor: c.bgSunken }}>
                  {item.kind === 'video' ? <VideoPage url={uri} still={item.thumb_path ? urls[item.thumb_path] : undefined} durationMs={item.duration_ms} label={`Video ${index + 1} of ${media.length}`} /> : uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors accessibilityLabel={`Photo ${index + 1} of ${media.length}`} /> : null}
                </View>
              );
            }}
          />
          {media.length > 1 ? (
            <View accessibilityLabel={`${media[page]?.kind === 'video' ? 'Video' : 'Photo'} ${page + 1} of ${media.length}`} style={{ flexDirection: 'row', justifyContent: 'center', gap: space[2] }}>
              {media.map((x, i) => <View key={x.id} style={{ width: 8, height: 8, backgroundColor: i === page ? c.textPrimary : c.borderStrong }} />)}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: space[2] }}>
        <Text variant="title1">{headline(m)}</Text>
        <Text variant="small" tone="textSecondary">{whenAndWhere(m)}</Text>
        <Text variant="small" tone="textTertiary">Kept by {authorName}</Text>
      </View>

      {m.title && m.caption ? <Text>{m.caption}</Text> : null}
      {!m.title && m.caption && m.caption.includes('\n') ? <Text>{m.caption.split('\n').slice(1).join('\n').trim()}</Text> : null}

      {error ? <Notice>{error}</Notice> : null}

      {!writable ? <Text variant="small" tone="textTertiary">{fav.count === 0 ? 'No hearts' : fav.count === 1 ? '1 heart' : `${fav.count} hearts`}. This space has ended, so it can be read but not changed.</Text> : null}
      {writable ? <View style={{ gap: space[3] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: fav.mine, busy }}
          accessibilityLabel={fav.mine ? 'Remove your heart' : 'Heart this memory'}
          disabled={busy}
          onPress={() => { void toggle(); }}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: fav.mine ? 2 : 1, borderColor: fav.mine ? c.borderFocus : c.borderStrong, backgroundColor: fav.mine ? c.roseSubtle : 'transparent', alignSelf: 'flex-start' }}
        >
          <Text style={{ fontSize: 20, color: fav.mine ? c.roseText : c.textSecondary }}>{fav.mine ? '♥' : '♡'}</Text>
          <Text variant="small">{fav.count === 0 ? 'Heart this' : fav.count === 1 ? '1 heart' : `${fav.count} hearts`}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
          <Button label="Edit" kind="secondary" disabled={busy} onPress={() => router.push({ pathname: '/memory/edit', params: { id: m.id } })} />
          {canDelete(m, meId) ? <Button label="Delete" kind="danger" disabled={busy} onPress={confirmDelete} /> : null}
        </View>
        {!canDelete(m, meId) ? <Text variant="small" tone="textTertiary">Only the person who kept a memory can delete it. You can both edit the words.</Text> : null}
      </View> : null}
    </ScrollView>
  );
}
