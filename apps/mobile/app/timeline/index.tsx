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

  const longDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

  const line = (r: TimelineRow, last: boolean) => {
    const d = shortDay(r.on_date);
    const detail = timelineDetail(r);
    return (
      <Pressable key={`${r.kind}-${r.ref_id}`} accessibilityRole="button" accessibilityLabel={`${r.title}. ${detail}. ${d.day} ${d.month} ${r.on_date.slice(0, 4)}.`} accessibilityHint="Opens it" onPress={() => router.push(routeFor(r) as never)}
        style={({ pressed }) => ({ flexDirection: 'row', gap: space[3], opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 28, alignItems: 'center', paddingTop: 5 }}>
          <Pip w={16} fill={fill[r.kind]} cut={5} r={5} />
          {last ? null : <View style={{ flex: 1, width: 2, marginTop: 6, borderRadius: 1, backgroundColor: c.borderStrong, opacity: 0.6 }} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : space[4], minHeight: 56 }}>
          <Text variant="small" tone="textSecondary">{longDay(r.on_date)}</Text>
          <Text numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 18, lineHeight: 24 }}>{r.title}</Text>
          {detail ? <Text variant="caption" tone="textSecondary" numberOfLines={1}>{detail}</Text> : null}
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
          <Display size={26} accessibilityRole="header">{g.year}</Display>
          <View>{g.rows.map((r, i) => line(r, i === g.rows.length - 1))}</View>
        </View>
      ))}
      {q.hasNextPage ? <Button label="Show earlier" kind="secondary" busy={q.isFetchingNextPage} onPress={() => { void q.fetchNextPage(); }} /> : null}
    </Screen>
  );
}
