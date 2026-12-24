import { PageSafe } from '@/components/Screen';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { useTabInset } from '@/components/TabBar';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { MemoryCard } from '@/features/memories/MemoryCard';
import { useMemories, useMemorySearch } from '@/features/memories/hooks';
import { gallery } from '@/features/memories/list';
import { Hero } from '@/features/home/Hero';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Memories() {
  const { session, space } = useSession();
  if (!session || !space || space.status !== 'active' && space.status !== 'ended') return null;
  return <Vault meId={session.user.id} relationshipId={space.id} partner={space.partnerNickname || space.partnerName || 'your partner'} />;
}

function Vault({ meId, relationshipId, partner }: { meId: string; relationshipId: string; partner: string }) {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const focused = useIsFocused();
  const inset = useTabInset();
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const q = useMemories({ relationshipId, meId, favouritesOnly });
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState('');
  const found = useMemorySearch(relationshipId, searching ? text : '');
  const showingSearch = searching && found.active;

  const memories = useMemo(() => q.data?.pages.flatMap((p) => p.rows) ?? [], [q.data]);
  const urls = useMemo(() => Object.assign({}, ...(q.data?.pages.map((p) => p.urls) ?? [])) as Record<string, string>, [q.data]);
  const searchRows = found.q.data?.rows;
  const items = useMemo(() => gallery(searching ? (showingSearch ? searchRows ?? [] : []) : memories), [searching, showingSearch, searchRows, memories]);
  const shownUrls = showingSearch ? { ...urls, ...(found.q.data?.urls ?? {}) } : urls;
  const closeSearch = () => { setSearching(false); setText(''); };

  const { writable } = useSession();
  const add = () => router.push('/memory/new');
  return (
    <PageSafe edges={['left', 'right']}>
      {focused ? <StatusBar style="light" /> : null}
      <Hero>
        <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[2] }}>
          <RoundButton label={q.isRefetching && !q.isFetchingNextPage ? 'Refreshing' : 'Refresh'} kind="glass" size={44} disabled={q.isRefetching && !q.isFetchingNextPage} onPress={() => void q.refetch()}>{(col) => <Glyph name="refresh" color={col} size={20} />}</RoundButton>
          <RoundButton label={searching ? 'Close search' : 'Search memories'} kind="glass" size={44} onPress={() => (searching ? closeSearch() : setSearching(true))}>{(col) => <Glyph name={searching ? 'close' : 'search'} color={col} size={20} />}</RoundButton>
          {writable ? <RoundButton label="Add a memory" kind="ink" size={44} onPress={add} style={{ backgroundColor: c.roseFill }}>{() => <Glyph name="plus" color="#17151C" size={20} />}</RoundButton> : null}
        </View>
        <Display size={40} accessibilityRole="header" style={{ color: '#F6EDE7', marginTop: space[4] }}>Memories</Display>
        {searching ? (
          <TextInput
            accessibilityLabel="Search memories" autoFocus autoCorrect={false} returnKeyType="search" value={text} onChangeText={setText}
            placeholder="A title, a word or a place" placeholderTextColor="rgba(246,237,231,0.6)" selectionColor="#F4B8C5"
            style={{ marginTop: space[4], height: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: 'rgba(246,237,231,0.14)', color: '#F6EDE7', fontFamily: 'DMSans_400Regular', fontSize: 16 }}
          />
        ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel="Show" style={{ flexDirection: 'row', gap: space[2], marginTop: space[4] }}>
          {([{ value: 'all', label: 'All' }, { value: 'hearted', label: 'Hearted' }, { value: 'albums', label: 'Albums' }] as const).map((o) => {
            const on = o.value === (favouritesOnly ? 'hearted' : 'all');
            return (
              <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => { if (o.value === 'albums') router.push('/albums'); else setFavouritesOnly(o.value === 'hearted'); }}
                style={{ height: 32, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: on ? c.roseFill : 'rgba(246,237,231,0.14)' }}>
                <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? '#17151C' : '#F6EDE7' }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
        )}
      </Hero>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        contentContainerStyle={{ padding: space[4], paddingTop: space[4], paddingBottom: inset, flexGrow: 1 }}
        bounces={false}
        overScrollMode="never"
        onEndReachedThreshold={0.5}
        onEndReached={() => { if (!showingSearch && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }}
        ListHeaderComponent={
          showingSearch ? (found.q.isError ? <View style={{ marginBottom: space[4] }}><Notice>The search did not work. Check your connection and try again.</Notice></View> : undefined)
          : q.isError ? <View style={{ marginBottom: space[4] }}><Notice>Memories could not load. Tap refresh to try again.</Notice></View> : undefined
        }
        ListEmptyComponent={
          searching ? (
            found.active ? (found.q.isPending ? <View style={{ paddingVertical: space[8] }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Searching" /></View>
              : found.q.isError ? <View /> : <View style={{ gap: space[2], paddingVertical: space[6] }}><Text variant="title2">Nothing found</Text><Text tone="textSecondary">{`No memory mentions “${found.term}”. Try a shorter word.`}</Text></View>)
            : <View style={{ paddingVertical: space[6] }}><Text tone="textSecondary">Looks through titles, words and places. Type at least two letters.</Text></View>
          ) : q.isPending ? <View style={{ paddingVertical: space[8] }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading memories" /></View>
          : q.isError ? <View />
          : favouritesOnly ? (
            <View style={{ gap: space[2], paddingVertical: space[6] }}>
              <Text variant="title2">No hearts yet</Text>
            </View>
          ) : (
            <View style={{ gap: space[3], paddingVertical: space[6] }}>
              <Text variant="title2">{writable ? `Keep a moment with ${partner}` : 'No memories here'}</Text>
              {writable ? <View style={{ alignItems: 'flex-start' }}><Button label="Add the first one" arrow onPress={add} /></View> : null}
            </View>
          )
        }
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={{ margin: space[4] }} color={c.textSecondary} accessibilityLabel="Loading more memories" /> : undefined}
        renderItem={({ item }) => {
          const open = (id: string) => () => router.push({ pathname: '/memory/[id]', params: { id } });
          if (item.type === 'month') return <Text variant="bodyStrong" style={{ marginBottom: space[3], marginTop: space[2] }}>{item.label}</Text>;
          if (item.type === 'large') return <View style={{ marginBottom: space[3] }}><MemoryCard memory={item.memory} meId={meId} urls={shownUrls} onPress={open(item.memory.id)} /></View>;
          return (
            <View style={{ flexDirection: 'row', gap: space[3], marginBottom: space[3] }}>
              <MemoryCard size="small" memory={item.a} meId={meId} urls={shownUrls} onPress={open(item.a.id)} />
              <MemoryCard size="small" memory={item.b} meId={meId} urls={shownUrls} onPress={open(item.b.id)} />
            </View>
          );
        }}
      />
    </PageSafe>
  );
}
