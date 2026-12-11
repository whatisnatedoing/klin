import { PageSafe } from '@/components/Screen';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Header } from '@/components/Header';
import { Segmented } from '@/components/Segmented';
import { useTabInset } from '@/components/TabBar';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { MemoryCard } from '@/features/memories/MemoryCard';
import { useMemories } from '@/features/memories/hooks';
import { gallery } from '@/features/memories/list';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Memories() {
  const { session, space } = useSession();
  if (!session || !space || space.status !== 'active' && space.status !== 'ended') return null;
  return <Vault meId={session.user.id} relationshipId={space.id} partner={space.partnerNickname || space.partnerName || 'your partner'} />;
}

function Vault({ meId, relationshipId, partner }: { meId: string; relationshipId: string; partner: string }) {
  const router = useRouter();
  const { c, space } = useTheme();
  const inset = useTabInset();
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const q = useMemories({ relationshipId, meId, favouritesOnly });

  const memories = useMemo(() => q.data?.pages.flatMap((p) => p.rows) ?? [], [q.data]);
  const urls = useMemo(() => Object.assign({}, ...(q.data?.pages.map((p) => p.urls) ?? [])) as Record<string, string>, [q.data]);
  const items = useMemo(() => gallery(memories), [memories]);

  const { writable } = useSession();
  const add = () => router.push('/memory/new');
  return (
    <PageSafe edges={['top', 'left', 'right']}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        contentContainerStyle={{ padding: space[5], paddingBottom: inset, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={c.textSecondary} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }}
        ListHeaderComponent={
          <View style={{ gap: space[4], marginBottom: space[5] }}>
            <Header title="Memories" action={writable ? { label: 'Add a memory', onPress: add } : undefined} />
            <Segmented label="Show" value={favouritesOnly ? 'hearted' : 'all'} onChange={(v) => { if (v === 'albums') router.push('/albums'); else setFavouritesOnly(v === 'hearted'); }} options={[{ value: 'all', label: 'All' }, { value: 'hearted', label: 'Hearted' }, { value: 'albums', label: 'Albums' }]} />
            {q.isError ? <Notice>Memories could not load. Pull down to try again.</Notice> : null}
          </View>
        }
        ListEmptyComponent={
          q.isPending ? <View style={{ paddingVertical: space[8] }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading memories" /></View>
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
          if (item.type === 'large') return <View style={{ marginBottom: space[3] }}><MemoryCard memory={item.memory} meId={meId} urls={urls} onPress={open(item.memory.id)} /></View>;
          return (
            <View style={{ flexDirection: 'row', gap: space[3], marginBottom: space[3] }}>
              <MemoryCard size="small" memory={item.a} meId={meId} urls={urls} onPress={open(item.a.id)} />
              <MemoryCard size="small" memory={item.b} meId={meId} urls={urls} onPress={open(item.b.id)} />
            </View>
          );
        }}
      />
    </PageSafe>
  );
}
