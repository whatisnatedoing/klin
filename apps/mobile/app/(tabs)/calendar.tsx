import { PageSafe } from '@/components/Screen';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Header } from '@/components/Header';
import { RoundButton } from '@/components/RoundButton';
import { Segmented } from '@/components/Segmented';
import { useTabInset } from '@/components/TabBar';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useEvents } from '@/features/calendar/hooks';
import { EventRow } from '@/features/calendar/EventRow';
import {
  addDays, addMonths, agenda, busyDays, dayHeading, gridRange, groupByDay, monthGrid, monthTitle, onDay, parts, todayIso, tripDays, type Occurrence,
} from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

const CREAM = '#F6EDE7';
const SOFT = 'rgba(246,237,231,0.6)';
const RING = { borderWidth: 1, borderColor: 'rgba(246,237,231,0.3)' } as const;
const HEADS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const HEAD_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function Calendar() {
  const { session, space } = useSession();
  if (!session || !space || space.status !== 'active') return null;
  return <View style={{ flex: 1 }}><CalendarView meId={session.user.id} relationshipId={space.id} /></View>;
}

function CalendarView({ meId, relationshipId }: { meId: string; relationshipId: string }) {
  const router = useRouter();
  const { c, space } = useTheme();
  const inset = useTabInset();
  const today = todayIso();
  const [view, setView] = useState<'month' | 'upcoming'>('month');
  const [[year, month], setMonth] = useState<[number, number]>(() => [parts(today)[0], parts(today)[1]]);
  const [selected, setSelected] = useState(today);

  const range = useMemo(() => (view === 'month' ? gridRange(year, month) : { from: today, to: addDays(today, 90) }), [view, year, month, today]);
  const q = useEvents(relationshipId, range.from, range.to);
  const occs = useMemo(() => agenda(q.data ?? [], range.from, range.to), [q.data, range]);
  const busy = useMemo(() => busyDays(occs, range.from, range.to), [occs, range]);
  const trips = useMemo(() => tripDays(occs, range.from, range.to), [occs, range]);
  const grid = useMemo(() => monthGrid(year, month), [year, month]);

  const open = (o: Occurrence) => router.push({ pathname: '/event/[id]', params: { id: o.event.id, on: o.on } });
  const add = (day?: string) => router.push({ pathname: '/event/new', params: { day: day ?? (view === 'month' ? selected : today) } });
  const step = (n: number) => { const [y, m] = addMonths(year, month, n); setMonth([y, m]); setSelected(y === parts(today)[0] && m === parts(today)[1] ? today : `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`); };
  const goToday = () => { setMonth([parts(today)[0], parts(today)[1]]); setSelected(today); };

  const selectedOccs = onDay(occs, selected);

  return (
    <PageSafe edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: space[5], paddingBottom: inset, gap: space[5] }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.textSecondary} />}>
        <Header title="Calendar" action={{ label: 'Add an event', onPress: () => add() }} />
        <Segmented label="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'upcoming', label: 'Coming up' }]} />
        {q.isError ? <Notice>The calendar could not load. Pull down to try again.</Notice> : null}

        {view === 'month' ? (
          <>
            <Cell fill="#1E1B24" gradient={['#35242F', '#1E1B24', '#2A2023']} ring={false} cut={44} radius={30} padding={16}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${monthTitle(year, month)}. Go to today`} onPress={goToday} style={{ minHeight: 44, justifyContent: 'center', flexShrink: 1 }}>
                  <Display size={22} style={{ color: CREAM }}>{monthTitle(year, month)}</Display>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <RoundButton kind="glass" size={44} style={RING} label="Previous month" onPress={() => step(-1)}>{(col) => <Glyph name="chevronLeft" color={col} size={18} />}</RoundButton>
                  <RoundButton kind="glass" size={44} style={RING} label="Next month" onPress={() => step(1)}>{(col) => <Glyph name="chevronRight" color={col} size={18} />}</RoundButton>
                </View>
              </View>
              <View style={{ flexDirection: 'row', marginTop: space[2] }}>
                {HEADS.map((h, i) => <Text key={i} variant="caption" center style={{ flex: 1, color: SOFT }} accessibilityLabel={HEAD_NAMES[i]}>{h}</Text>)}
              </View>
              {grid.map((week, wi) => (
                <View key={wi} style={{ flexDirection: 'row' }}>
                  {week.map((cell, ci) => {
                    const on = cell.day === selected, isToday = cell.day === today, has = busy.has(cell.day), trip = trips.has(cell.day);
                    const joinsBefore = trip && ci > 0 && trips.has(addDays(cell.day, -1));
                    const joinsAfter = trip && ci < 6 && trips.has(addDays(cell.day, 1));
                    return (
                      <Pressable key={cell.day} accessibilityRole="button" accessibilityState={{ selected: on }}
                        accessibilityLabel={`${dayHeading(cell.day, today)}${has ? (trip ? ', trip or multi-day event' : ', has events') : ''}`} onPress={() => { setSelected(cell.day); if (!cell.inMonth) { const [y, m] = parts(cell.day); setMonth([y, m]); } }}
                        style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                        {trip ? <View style={{ position: 'absolute', left: joinsBefore ? 0 : 2, right: joinsAfter ? 0 : 2, top: 5, bottom: 5, backgroundColor: 'rgba(244,184,197,0.24)', borderTopLeftRadius: joinsBefore ? 0 : 17, borderBottomLeftRadius: joinsBefore ? 0 : 17, borderTopRightRadius: joinsAfter ? 0 : 17, borderBottomRightRadius: joinsAfter ? 0 : 17 }} /> : null}
                        <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? CREAM : 'transparent', borderWidth: isToday && !on ? 1.5 : 0, borderColor: c.roseFill }}>
                          <Text variant="small" style={[{ color: cell.inMonth ? CREAM : 'rgba(246,237,231,0.32)' }, on ? { color: '#17151C' } : null, on || isToday ? { fontFamily: 'DMSans_700Bold' } : null]}>{parts(cell.day)[2]}</Text>
                        </View>
                        {has && !trip ? <View style={{ position: 'absolute', bottom: 3, width: 5, height: 5, backgroundColor: c.terracottaFill }} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Cell>

            <View style={{ gap: space[3] }}>
              <Display size={20}>{dayHeading(selected, today)}</Display>
              {q.isPending ? <ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading the calendar" />
                : selectedOccs.length === 0 ? (
                  <View style={{ gap: space[3], paddingVertical: space[2] }}>
                    <Text tone="textSecondary">Nothing planned.</Text>
                    <View style={{ alignItems: 'flex-start' }}><Button label="Add something for this day" kind="quiet" onPress={() => add(selected)} /></View>
                  </View>
                ) : selectedOccs.map((o) => <EventRow key={`${o.event.id}-${o.on}`} occ={o} meId={meId} onPress={() => open(o)} />)}
            </View>
          </>
        ) : q.isPending ? (
          <ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading the calendar" />
        ) : occs.length === 0 ? (
          <View style={{ gap: space[3] }}>
            <Text variant="title2">Nothing coming up</Text>
            <View style={{ alignItems: 'flex-start' }}><Button label="Add the first one" onPress={() => add(today)} /></View>
          </View>
        ) : (
          <View style={{ gap: space[5] }}>
            {groupByDay(occs, today).map((g) => (
              <View key={g.day} style={{ gap: space[3] }}>
                <Display size={20}>{dayHeading(g.day, today)}</Display>
                {g.items.map((o) => <EventRow key={`${o.event.id}-${o.on}`} occ={o} meId={meId} onPress={() => open(o)} />)}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </PageSafe>
  );
}
