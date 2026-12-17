import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Rings } from '@/components/Rings';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { WhereWeAreCard } from '@/features/location/Entry';
import { PlanIcon } from '@/features/plan/Icons';
import { todayIso } from '@/features/calendar/schedule';
import { clockIn, dayPart, hourIn, nextVisit, offsetLine, offsetMinutes, placeOf, theirDay, validZone } from '@/features/distance/state';
import { setLongDistance } from '@/features/home/api';
import { useMilestones } from '@/features/milestones/hooks';
import { fullDay } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';
const CREAM = '#F6EDE7';
const MUTED = '#BDB4B8';

/** Both clocks, and the next time you will be in the same place. Only for spaces that have switched long-distance mode on. */
export default function Distance() {
  const router = useRouter();
  const { c, space, dark } = useTheme();
  const { session, space: mySpace, refresh } = useSession();
  const dates = useMilestones(!!session);
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);

  const partner = mySpace?.partnerNickname ?? mySpace?.partnerName ?? 'Your partner';
  const here = validZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? 'UTC';
  const there = validZone(mySpace?.partnerTimezone);
  const visit = nextVisit(dates.data ?? [], todayIso(now));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const turnOn = async () => {
    if (!mySpace) return;
    setError(null);
    const { error: err } = await setLongDistance(mySpace.id, true);
    if (err) return setError(dbMessage(err));
    await refresh();
  };

  return (
    <Screen band={<Band title="Apart for now" lead="Two clocks, one countdown." onBack={back} />}>
      {error ? <Notice>{error}</Notice> : null}

      {!mySpace?.longDistance ? (
        <View style={{ gap: space[3] }}>
          <Text tone="textSecondary">Turn this on to see each other's local time and count down to your next visit. Either of you can switch it off again in Profile.</Text>
          <Button label="Turn on long distance" arrow onPress={() => { void turnOn(); }} disabled={mySpace?.status !== 'active'} />
        </View>
      ) : (
        <View style={{ gap: space[2] }}>
          <Cell fill={dark ? '#221F28' : '#1E1B24'} ring={dark} cut={34} radius={28} padding={18}
            label={`You. ${clockIn(now, here)}, ${dayPart(hourIn(now, here)).toLowerCase()}. ${there ? `${partner}. ${clockIn(now, there)}, ${dayPart(hourIn(now, there)).toLowerCase()}. ${offsetLine(offsetMinutes(now, here, there))}` : `${partner}. Time not known yet`}`}
            style={{ minHeight: 130, justifyContent: 'center' }}>
            <Rings color={CREAM} opacity={0.1} step={44} rings={5} />
            <View style={{ flexDirection: 'row', gap: space[3], paddingVertical: space[3] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="caption" style={{ color: MUTED }} numberOfLines={1}>You, {placeOf(here)}</Text>
                <Display size={42} accessibilityRole="text" style={{ color: CREAM }}>{clockIn(now, here)}</Display>
                <Text variant="caption" style={{ color: MUTED }}>{dayPart(hourIn(now, here))}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="caption" style={{ color: MUTED }} numberOfLines={1}>{partner}{there ? `, ${placeOf(there)}` : ''}</Text>
                {there ? (
                  <>
                    <Display size={42} accessibilityRole="text" style={{ color: CREAM }}>{clockIn(now, there)}</Display>
                    <Text variant="caption" style={{ color: MUTED }}>{dayPart(hourIn(now, there))}{theirDay(now, here, there) === 'Today' ? '' : `, ${theirDay(now, here, there).toLowerCase()}`}</Text>
                  </>
                ) : <Text variant="caption" style={{ color: MUTED, marginTop: space[2] }}>Shows once {partner} opens Klin.</Text>}
              </View>
            </View>
          </Cell>
          {there ? <Text variant="small" tone="textSecondary" style={{ paddingHorizontal: space[1] }}>{offsetMinutes(now, here, there) === 0 ? `${partner} is on your time.` : `${partner} is ${offsetLine(offsetMinutes(now, here, there))}.`}</Text> : null}

          <Cell fill={c.roseFill} ring={false} cut={34} radius={28} padding={18} label={visit ? `Next visit. ${visit.m.title}, ${visit.big} ${visit.small}` : 'No visit planned'}
            onPress={() => router.push(visit ? { pathname: '/milestones/edit', params: { id: visit.m.id } } : { pathname: '/milestones/edit', params: { kind: 'visit' } })} hint={visit ? 'Opens the visit' : 'Adds the next visit'} style={{ minHeight: 140, justifyContent: 'space-between' }}>
            <Rings color={INK} opacity={0.1} step={44} rings={5} />
            <Text style={{ color: INK }}>Next visit</Text>
            {visit ? (
              <View style={{ marginTop: space[4] }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2] }}>
                  <Display size={visit.small ? 64 : 44} accessibilityRole="text" style={{ color: INK }}>{visit.big}</Display>
                  {visit.small ? <Text style={{ color: INK }}>{visit.small}</Text> : null}
                </View>
                <Text variant="small" style={{ color: INK }}>{fullDay(visit.falls)}</Text>
              </View>
            ) : <Display size={24} accessibilityRole="text" style={{ color: INK, marginTop: space[4], lineHeight: 30 }}>Add the next time you will be together</Display>}
          </Cell>

          <WhereWeAreCard />

          <Display size={24} accessibilityRole="header" style={{ marginTop: space[3], marginBottom: space[1] }}>Ideas for tonight</Display>
          <Card padding={0} label="Date ideas that work apart" hint="Opens the ideas" onPress={() => router.push('/ideas')} style={{ borderRadius: 22 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
              <Pip w={40} fill={c.terracottaFill} cut={10} r={12}><PlanIcon name="spark" color={c.roseOnFill} size={20} /></Pip>
              <Text accessibilityRole="text" numberOfLines={2} style={{ flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>Date ideas that work apart</Text>
              <Glyph name="chevronRight" color={c.textPrimary} size={18} />
            </View>
          </Card>
        </View>
      )}
    </Screen>
  );
}
