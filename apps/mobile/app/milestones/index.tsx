import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Rings } from '@/components/Rings';
import { RoundButton } from '@/components/RoundButton';
import { Band, BandLink } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { PlanIcon } from '@/features/plan/Icons';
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

  const row = (p: Placed, i: number) => {
    const cd = countdown(p.days);
    const yrs = yearsLine(p.m, p.falls);
    const line = [dateLine(p.falls, today), yrs].filter(Boolean).join(' · ');
    const label = `${p.m.title}. ${kindLabel(p.m.kind)}. ${line}. ${cd.small ? `${cd.big} ${cd.small}` : cd.big}.`;
    return (
      <Card key={p.m.id} padding={0} label={label} hint={isDerived(p.m) ? 'Opens the day you got together' : 'Opens it to change'} onPress={() => open(p)} style={{ borderRadius: 22 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Pip w={40} fill={[c.sageFill, c.terracottaFill, c.roseFill][i % 3] ?? c.roseFill} cut={10} r={12}><PlanIcon name="star" color={INK} size={20} /></Pip>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text accessibilityRole="text" numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{p.m.title}</Text>
            <Text variant="small" tone="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{line}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="small" accessibilityRole="text" style={{ fontFamily: 'DMSans_700Bold' }}>{cd.big}</Text>
            {cd.small ? <Text variant="caption" tone="textSecondary">{cd.small}</Text> : null}
          </View>
        </View>
      </Card>
    );
  };

  const when = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);

  return (
    <Screen band={<Band title="Milestones" onBack={back} right={<><BandLink label="Timeline" onPress={() => router.push('/timeline')} /><RoundButton label="Add a date" kind="glass" size={44} onPress={() => router.push('/milestones/edit')}>{(col) => <Glyph name="plus" color={col} size={20} />}</RoundButton></>} />}>
      {q.isError ? <Notice>This could not load. Check your connection and open it again.</Notice> : null}

      <View style={{ gap: space[2] }}>
      {next ? (
        <Cell fill={c.roseFill} ring={false} cut={34} radius={28} padding={18} onPress={() => open(next)} label={`Coming up: ${next.m.title}. ${when(next.days)}, ${dateLine(next.falls, today)}`} hint="Opens it" style={{ minHeight: 140, justifyContent: 'center' }}>
          <Rings color="#17151C" opacity={0.1} step={44} rings={5} />
          <Text style={{ color: INK }}>Coming up</Text>
          <Display size={32} accessibilityRole="text" numberOfLines={2} style={{ color: INK, marginTop: 6, lineHeight: 36 }}>{next.m.title}</Display>
          <Text style={{ color: INK, marginTop: 4 }}>{next.days <= 1 ? when(next.days) : `${when(next.days)}, ${dateLine(next.falls, today)}`}{yearsLine(next.m, next.falls) ? ` · ${yearsLine(next.m, next.falls)}` : ''}</Text>
        </Cell>
      ) : q.isPending ? null : (
        <Card shape="tile" padding={22}>
          <Display size={26} accessibilityRole="text">Nothing here yet</Display>
          <Text tone="textSecondary" style={{ marginTop: space[2] }}>Add the day you met, an anniversary, a birthday. Klin works out how long to go.</Text>
        </Card>
      )}

      {rest.map((p, i) => row(p, i))}
      </View>

      {past.length > 0 ? (
        <View style={{ gap: space[3] }}>
          <Display size={26} accessibilityRole="header">Behind us</Display>
          <View style={{ gap: space[2] }}>{past.map((p, i) => row(p, i + rest.length))}</View>
        </View>
      ) : null}

      <Text variant="small" tone="textSecondary">Either of you can add a date or change one. Only the person who added it can delete it. There are no reminders yet.</Text>
    </Screen>
  );
}
