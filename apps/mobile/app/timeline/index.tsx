import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Pip } from '@/components/Pip';
import { Band, BandLink } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useTimeline } from '@/features/milestones/hooks';
import { byYear, routeFor, shortDay, timelineDetail, withStart, type TimelineKind, type TimelineRow } from '@/features/milestones/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';

/** What you share, in the order it happened. Read from memories, milestones, things you did off the bucket list and shared events. */
export default function Timeline() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace } = useSession();
  const q = useTimeline(mySpace?.id);
  const fill: Record<TimelineKind, string> = { memory: c.roseFill, milestone: c.terracottaFill, together: c.terracottaFill, bucket: c.sageFill, event: c.bgSunken };
  const loaded = (q.data?.pages ?? []).flat();
  const complete = !q.hasNextPage && !q.isPending;
  const rows = withStart(loaded, mySpace?.startedOn, complete);
  const groups = byYear(rows);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));

  const line = (r: TimelineRow, last: boolean) => {
    const d = shortDay(r.on_date);
    return (
      <Pressable key={`${r.kind}-${r.ref_id}`} accessibilityRole="button" accessibilityLabel={`${r.title}. ${timelineDetail(r)}. ${d.day} ${d.month} ${r.on_date.slice(0, 4)}.`} accessibilityHint="Opens it" onPress={() => router.push(routeFor(r) as never)}
        style={({ pressed }) => ({ minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: space[3], paddingHorizontal: space[4], opacity: pressed ? 0.85 : 1, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.borderSubtle })}>
        <Pip w={52} h={56} fill={fill[r.kind]} cut={16} r={12}>
          <Display size={22} accessibilityRole="text" style={{ color: INK, letterSpacing: 0, lineHeight: 24 }}>{d.day}</Display>
          <Text variant="caption" style={{ color: INK, lineHeight: 14 }}>{d.month}</Text>
        </Pip>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={2}>{r.title}</Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>{timelineDetail(r)}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <Screen band={<Band title="Timeline" lead="Diary, mood, letters and private events never appear here." onBack={back} right={<><BandLink label="Milestones" onPress={() => router.push('/milestones')} /></>} />}>
      {q.isError ? <Notice>This could not load. Check your connection and open it again.</Notice> : null}
      {!q.isPending && !q.isError && rows.length === 0 ? (
        <Card shape="tile" padding={22}>
          <Display size={26} accessibilityRole="text">Nothing yet</Display>
          <Text tone="textSecondary" style={{ marginTop: space[2] }}>Save a memory, add a milestone or finish something on the bucket list, and it lands here.</Text>
        </Card>
      ) : null}
      {groups.map((g) => (
        <View key={g.year} style={{ gap: space[3] }}>
          <Display size={34} accessibilityRole="header">{g.year}</Display>
          <Card padding={0}>{g.rows.map((r, i) => line(r, i === g.rows.length - 1))}</Card>
        </View>
      ))}
      {q.hasNextPage ? <Button label="Show earlier" kind="secondary" busy={q.isFetchingNextPage} onPress={() => { void q.fetchNextPage(); }} /> : null}
    </Screen>
  );
}
