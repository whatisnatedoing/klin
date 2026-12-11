import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { CellMeter } from '@/components/CellMeter';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Band, BandLink } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { useItemActions, useItems } from '@/features/bucket/hooks';
import { Chips, Tick } from '@/features/bucket/Parts';
import { CATEGORIES, SORTS, applyView, categoryLabel, doneLine, progress, targetLine, usedCategories, type Category, type Sort, type Status } from '@/features/bucket/state';
import { nextUp } from '@/features/plan/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Bucket() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { session } = useSession();
  const today = todayIso();
  const q = useItems(!!session);
  const actions = useItemActions();
  const [status, setStatus] = useState<Status>('todo');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [error, setError] = useState<string | null>(null);
  const all = q.data ?? [];
  const p = progress(all);
  const used = usedCategories(all, status);
  const chosen = cat !== 'all' && !used.includes(cat) ? 'all' : cat;
  const shown = applyView(all, status, chosen, sort);
  const featured = status === 'todo' && chosen === 'all' ? nextUp(shown) : null;
  const rows = featured ? shown.filter((i) => i.id !== featured.id) : shown;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const sortMenu = () => Alert.alert('Sort the list', undefined, [...SORTS.map((s) => ({ text: `${s.value === sort ? '✓ ' : ''}${s.label}`, onPress: () => setSort(s.value) })), { text: 'Cancel', style: 'cancel' as const }]);
  const toggle = async (id: string, done: boolean) => { setError(null); try { await actions.done.mutateAsync({ id, done }); } catch (e) { setError(dbMessage(e as never)); } };

  return (
    <Screen band={<Band title="Bucket list" onBack={back} right={<BandLink label="Find ideas" onPress={() => router.push('/ideas')} />} />} footer={<Button label="Add to the list" arrow onPress={() => router.push('/bucket/edit')} />}>
      <View style={{ gap: space[4] }}>
        {p.total > 0 ? (
          <View accessible accessibilityLabel={p.line} style={{ gap: space[3] }}>
            <CellMeter done={p.done} total={p.total} height={34} filled={c.roseFill} empty={c.bgSunken} />
            <Display size={19} soft accessibilityRole="text">{p.line}</Display>
          </View>
        ) : <Text tone="textSecondary">{p.line}</Text>}
      </View>
      <Segmented label="Which part of the list" value={status} onChange={(v) => { setStatus(v); setCat('all'); }} options={[{ value: 'todo', label: 'To do' }, { value: 'done', label: 'Done' }]} />
      {used.length > 1 ? <Chips label="Category" all="All" options={CATEGORIES.filter((c) => used.includes(c.value))} value={chosen} onChange={setCat} /> : null}
      {status === 'todo' && rows.length > 1 ? <View style={{ alignItems: 'flex-start' }}><Button label={SORTS.find((s) => s.value === sort)?.label ?? 'Sort'} kind="quiet" onPress={sortMenu} /></View> : null}
      {q.isError ? <Notice>The list could not load. Check your connection and open this again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      {featured ? (
        <Cell fill="#FBEFE8" ring={false} cut={34} radius={26} padding={20} washes={[{ x: 0.1, y: 0.05, rx: 0.7, ry: 0.95, color: '#F4B8C5' }, { x: 1, y: 1, rx: 0.6, ry: 0.95, color: '#E9A77E' }]}
          onPress={() => router.push({ pathname: '/bucket/[id]', params: { id: featured.id } })} label={`Nearest date: ${featured.title}. ${categoryLabel(featured.category)}.${targetLine(featured, today) ? ` ${targetLine(featured, today)}.` : ''}`} hint="Opens the item" style={{ minHeight: 150, justifyContent: 'space-between', gap: space[4] }}>
          <Text variant="small" style={{ color: '#3B363E', fontFamily: 'DMSans_500Medium' }}>Nearest date</Text>
          <View style={{ gap: 6 }}>
            <Display size={28} accessibilityRole="text" style={{ color: '#17151C' }}>{featured.title}</Display>
            <Text variant="small" style={{ color: '#3B363E' }}>{categoryLabel(featured.category)}{targetLine(featured, today) ? ` · ${targetLine(featured, today)}` : ''}</Text>
          </View>
        </Cell>
      ) : null}

      {q.isPending ? null : rows.length === 0 && !featured && !q.isError ? (
        <Card padding={24} label="Nothing here yet">
          <Text variant="title3">{status === 'done' ? 'Nothing done yet' : all.length === 0 ? 'Nothing on the list yet' : 'All done for now'}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>
            {status === 'done' ? 'When you tick something off it moves here.' : all.length === 0 ? 'Add something you would like to do together, big or small. Or start from a date idea.' : 'Add something new, or find an idea.'}
          </Text>
        </Card>
      ) : rows.length === 0 ? null : (
        <Card padding={0}>
          {rows.map((i, n) => {
            const when = status === 'done' ? doneLine(i.completed_at, today) : targetLine(i, today);
            return (
              <Pressable key={i.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/bucket/[id]', params: { id: i.id } })} accessibilityLabel={`${i.title}. ${categoryLabel(i.category)}.${when ? ` ${when}.` : ''}`} accessibilityHint="Opens the item"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[2], padding: 8, paddingRight: 16, borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.borderSubtle, opacity: pressed ? 0.85 : 1 })}>
                <Tick done={i.completed_at !== null} label={i.completed_at ? `Mark “${i.title}” as not done` : `Mark “${i.title}” as done`} onPress={() => { void toggle(i.id, i.completed_at === null); }} disabled={actions.done.isPending} />
                <View style={{ flex: 1, gap: 2, paddingVertical: 4 }}>
                  <Text variant="bodyStrong" numberOfLines={2} tone={i.completed_at ? 'textSecondary' : 'textPrimary'}>{i.title}</Text>
                  <Text variant="caption" tone="textTertiary">{categoryLabel(i.category)}{when ? ` · ${when}` : ''}</Text>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
