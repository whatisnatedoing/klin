import { PageSafe } from '@/components/Screen';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useQueryClient } from '@tanstack/react-query';
import type { MemoryRow } from '@klin/types';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Monogram } from '@/components/Monogram';
import { Notice } from '@/components/Notice';
import { Paint } from '@/components/Paint';
import { RoundButton } from '@/components/RoundButton';
import { AlbumSheet } from '@/features/albums/AlbumSheet';
import { TabIcon } from '@/components/TabIcon';
import { Text } from '@/components/Text';
import { deleteMemory, setFavourite } from '@/features/memories/api';
import { BackRow } from '@/features/memories/Back';
import { useMemory } from '@/features/memories/hooks';
import { canDelete, favouriteState, headline, sortedMedia, whenAndWhere } from '@/features/memories/list';
import { VideoPage } from '@/features/memories/VideoPage';
import { longDate } from '@/features/home/together';
import { useSession } from '@/features/session/SessionProvider';
import { ReportLink } from '@/features/reports/ReportLink';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { memoryTarget } from '@/features/reports/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const CREAM = '#F6EDE7';
const HERO_H = 380;

export default function MemoryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, space: mySpace } = useSession();
  const { c, space } = useTheme();
  const router = useRouter();
  const q = useMemory(String(id));
  if (!session || !mySpace || mySpace.status !== 'active' && mySpace.status !== 'ended') return null;

  const shell = (children: React.ReactNode, withBack = true) => (
    <PageSafe edges={withBack ? ['top', 'left', 'right', 'bottom'] : ['left', 'right', 'bottom']}>
      {withBack ? <View style={{ paddingHorizontal: space[5] }}><BackRow /></View> : null}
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
  const mineIt = q.data.row.author_id === session.user.id;
  return shell(<Detail memory={q.data.row} urls={q.data.urls} meId={session.user.id} authorName={mineIt ? 'You' : (mySpace.partnerNickname || mySpace.partnerName || 'Your partner')} authorInitialOf={mineIt ? null : mySpace.partnerName} partner={mySpace.partnerNickname || mySpace.partnerName || 'Your partner'} />, false);
}

function Detail({ memory: m, urls, meId, authorName, authorInitialOf, partner }: { memory: MemoryRow; urls: Record<string, string>; meId: string; authorName: string; authorInitialOf: string | null; partner: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, radius, space } = useTheme();
  const { width } = useWindowDimensions();
  const { writable, profile } = useSession();
  const { top } = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);

  const media = sortedMedia(m);
  const fav = favouriteState(m, meId);
  const gutter = space[5];
  const pageW = width;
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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/memories'));
  const place = m.place_name;
  return (
    <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ paddingBottom: space[6] }}>
      {media.length > 0 ? (
        <View>
          <View style={{ height: HERO_H, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', backgroundColor: c.bgSunken }}>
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
                return (
                  <View style={{ width: pageW, height: HERO_H, backgroundColor: c.bgSunken }}>
                    {item.kind === 'video' ? <VideoPage url={uri} still={item.thumb_path ? urls[item.thumb_path] : undefined} durationMs={item.duration_ms} label={`Video ${index + 1} of ${media.length}`} /> : uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors accessibilityLabel={`Photo ${index + 1} of ${media.length}`} /> : null}
                  </View>
                );
              }}
            />
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 140 }}>
              <Paint render={(w, h) => (
                <>
                  <Defs>
                    <LinearGradient id="memTop" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#17151C" stopOpacity={0.4} /><Stop offset="1" stopColor="#17151C" stopOpacity={0} /></LinearGradient>
                  </Defs>
                  <Rect x={0} y={0} width={w} height={h} fill="url(#memTop)" />
                </>
              )} />
            </View>
            {media.length > 1 ? (
              <View accessibilityLabel={`${media[page]?.kind === 'video' ? 'Video' : 'Photo'} ${page + 1} of ${media.length}`} style={{ position: 'absolute', left: 0, right: 0, bottom: space[4], flexDirection: 'row', justifyContent: 'center', gap: space[2] }}>
                {media.map((x, i) => <View key={x.id} style={{ width: 8, height: 8, backgroundColor: i === page ? CREAM : 'rgba(246,237,231,0.45)' }} />)}
              </View>
            ) : null}
          </View>
          <View style={{ position: 'absolute', top: top + space[2], left: gutter }}>
            <RoundButton label="Back" kind="glass" size={44} onPress={back} style={{ borderWidth: 1, borderColor: 'rgba(246,237,231,0.3)' }}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
          </View>
        </View>
      ) : (
        <View style={{ paddingTop: top, paddingHorizontal: gutter }}><BackRow /></View>
      )}

      <View style={{ paddingHorizontal: gutter, paddingTop: space[5], gap: space[4] }}>
        <Display size={34} accessibilityRole="header">{headline(m)}</Display>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          <View accessible accessibilityLabel={`Date: ${longDate(m.happened_on)}`} style={{ height: 32, paddingHorizontal: 14, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle }}>
            <TabIcon name="calendar" color={c.textPrimary} size={16} />
            <Text variant="small" style={{ fontFamily: 'DMSans_500Medium' }}>{longDate(m.happened_on)}</Text>
          </View>
          {place ? (
            <View accessible accessibilityLabel={`Place: ${place}`} style={{ height: 32, paddingHorizontal: 14, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle }}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.textPrimary} strokeWidth={1.75} strokeLinejoin="miter" strokeLinecap="square" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.2a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z" /></Svg>
              <Text variant="small" style={{ fontFamily: 'DMSans_500Medium' }}>{place}</Text>
            </View>
          ) : null}
        </View>

        {m.title && m.caption ? <Text style={{ fontSize: 16, lineHeight: 24 }}>{m.caption}</Text> : null}
        {!m.title && m.caption && m.caption.includes('\n') ? <Text style={{ fontSize: 16, lineHeight: 24 }}>{m.caption.split('\n').slice(1).join('\n').trim()}</Text> : null}

        <View accessible accessibilityLabel={`Kept by ${authorName}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Monogram name={authorInitialOf ?? profile?.first_name ?? authorName} tone="rose" size={28} />
          <Text variant="small" tone="textSecondary">Kept by {authorName}</Text>
        </View>

        {error ? <Notice>{error}</Notice> : null}

        {!writable ? <Text variant="small" tone="textTertiary">{fav.count === 0 ? 'No hearts' : fav.count === 1 ? '1 heart' : `${fav.count} hearts`}. This space has ended, so it can be read but not changed.</Text> : null}
        {writable ? <View style={{ gap: space[3], marginTop: space[3] }}>
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: fav.mine, busy }}
              accessibilityLabel={fav.mine ? 'Remove your heart' : 'Heart this memory'}
              disabled={busy}
              onPress={() => { void toggle(); }}
              style={{ flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: fav.mine ? 2 : 1.5, borderColor: fav.mine ? c.borderFocus : c.actionSecondaryBorder, backgroundColor: fav.mine ? c.roseSubtle : 'transparent' }}
            >
              <Text style={{ fontSize: 20, color: fav.mine ? c.roseText : c.textPrimary }}>{fav.mine ? '♥' : '♡'}</Text>
              <Text variant="bodyStrong">{fav.count === 0 ? 'Heart this' : fav.count === 1 ? '1 heart' : `${fav.count} hearts`}</Text>
            </Pressable>
            <Button label="Edit" kind="secondary" disabled={busy} style={{ flex: 1, borderWidth: 1.5 }} onPress={() => router.push({ pathname: '/memory/edit', params: { id: m.id } })} />
          </View>
          <Button label="Add to album" kind="secondary" disabled={busy} style={{ borderWidth: 1.5 }} onPress={() => setAlbumOpen(true)} />
          {canDelete(m, meId) ? <Button label="Delete" kind="danger" disabled={busy} onPress={confirmDelete} /> : null}
          {!canDelete(m, meId) ? <Text variant="small" tone="textTertiary">Only the person who kept a memory can delete it. You can both edit the words.</Text> : null}
        </View> : null}
      </View>
      {m.author_id && m.author_id !== meId ? <View style={{ paddingHorizontal: gutter, paddingTop: space[2] }}><ReportLink label="Report this memory" onPress={() => setReporting(true)} /></View> : null}
      <AlbumSheet visible={albumOpen} memoryId={m.id} relationshipId={m.relationship_id} meId={meId} onClose={() => setAlbumOpen(false)} />
      <ReportSheet target={reporting && m.author_id ? memoryTarget({ id: m.id, title: m.title, caption: m.caption, place_name: m.place_name, media: media.map((x) => ({ storage_path: x.storage_path, kind: x.kind })) }, m.relationship_id, m.author_id, partner) : null} partner={partner} onClose={() => setReporting(false)} />
    </ScrollView>
  );
}
