import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Pip } from '@/components/Pip';
import { Band, BandLink } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { useMilestones } from '@/features/milestones/hooks';
import { arrange, countdown, dateLine, isDerived, kindLabel, withTogether, yearsLine, type Placed } from '@/features/milestones/state';
import { useSession } from '@/features/session/SessionProvider';
import { Notice } from '@/components/Notice';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';

/** Dates that matter to the two of you, with the next one first and how long until it. */
export default function Milestones() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  const q = useMilestones(!!session);
  const today = todayIso();
  const { upcoming, past } = arrange(withTogether(q.data ?? [], mySpace?.startedOn), today);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const open = (p: Placed) => (isDerived(p.m) ? router.push('/together-since') : router.push({ pathname: '/milestones/edit', params: { id: p.m.id } }));
  const [next, ...rest] = upcoming;

  const row = (p: Placed, i: number, last: boolean) => {
    const cd = countdown(p.days);
    const yrs = yearsLine(p.m, p.falls);
    const line = [dateLine(p.falls, today), yrs].filter(Boolean).join(' · ');
    const label = `${p.m.title}. ${kindLabel(p.m.kind)}. ${line}. ${cd.small ? `${cd.big} ${cd.small}` : cd.big}.`;
    return (
      <Pressable key={p.m.id} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={isDerived(p.m) ? 'Opens the day you got together' : 'Opens it to change'} onPress={() => open(p)}
        style={({ pressed }) => ({ minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: space[3], paddingHorizontal: space[4], opacity: pressed ? 0.85 : 1, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.borderSubtle })}>
        <Pip w={44} fill={[c.roseFill, c.terracottaFill, c.sageFill][i % 3] ?? c.roseFill}><Display size={22} accessibilityRole="text" style={{ color: INK, letterSpacing: 0 }}>{p.m.title.trim().charAt(0).toUpperCase()}</Display></Pip>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={2}>{p.m.title}</Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>{line}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Display size={22} accessibilityRole="text" style={{ letterSpacing: 0 }}>{cd.big}</Display>
          {cd.small ? <Text variant="caption" tone="textSecondary">{cd.small}</Text> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <Screen band={<Band title="Milestones" onBack={back} right={<><BandLink label="Timeline" onPress={() => router.push('/timeline')} /></>} />} footer={<Button label="Add a date" arrow onPress={() => router.push('/milestones/edit')} />}>
      {q.isError ? <Notice>This could not load. Check your connection and open it again.</Notice> : null}

      {next ? (
        <Cell fill="#FBEFE8" ring={false} cut={40} radius={30} padding={22} onPress={() => open(next)} label={`Next: ${next.m.title}. ${countdown(next.days).big} ${countdown(next.days).small}`} hint="Opens it"
          washes={[{ x: 0.12, y: 0.06, rx: 0.7, ry: 0.9, color: '#F4B8C5' }, { x: 0.96, y: 1, rx: 0.6, ry: 0.9, color: '#E9A77E' }]} style={{ minHeight: 210, justifyContent: 'space-between' }}>
          <Text variant="small" style={{ color: '#3B363E' }}>Next · {dateLine(next.falls, today)}</Text>
          <View>
            <Display size={next.days > 1 ? 72 : 48} accessibilityRole="text" style={{ color: INK }}>{countdown(next.days).big}</Display>
            {countdown(next.days).small ? <Text variant="body" style={{ color: '#3B363E', marginTop: 2 }}>{countdown(next.days).small}</Text> : null}
            <Display size={26} accessibilityRole="text" numberOfLines={2} style={{ color: INK, marginTop: space[3] }}>{next.m.title}</Display>
            {yearsLine(next.m, next.falls) ? <Text variant="small" style={{ color: '#3B363E', marginTop: 4 }}>{yearsLine(next.m, next.falls)}</Text> : null}
          </View>
        </Cell>
      ) : q.isPending ? null : (
        <Card shape="tile" padding={22}>
          <Display size={26} accessibilityRole="text">Nothing here yet</Display>
          <Text tone="textSecondary" style={{ marginTop: space[2] }}>Add the day you met, an anniversary, a birthday. Klin works out how long to go.</Text>
        </Card>
      )}

      {rest.length > 0 ? <Card padding={0}>{rest.map((p, i) => row(p, i, i === rest.length - 1))}</Card> : null}

      {past.length > 0 ? (
        <View style={{ gap: space[3] }}>
          <Display size={26} accessibilityRole="header">Behind us</Display>
          <Card padding={0}>{past.map((p, i) => row(p, i + 1, i === past.length - 1))}</Card>
        </View>
      ) : null}

      <Text variant="small" tone="textSecondary">Either of you can add a date or change one. Only the person who added it can delete it. There are no reminders yet.</Text>
    </Screen>
  );
}
