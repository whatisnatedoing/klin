import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { clockIn, dayPart, hourIn, nextVisit, offsetLine, offsetMinutes, placeOf, theirDay, validZone } from '@/features/distance/state';
import { setLongDistance } from '@/features/home/api';
import { useMilestones } from '@/features/milestones/hooks';
import { fullDay } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';

/** Both clocks, and the next time you will be in the same place. Only for spaces that have switched long-distance mode on. */
export default function Distance() {
  const router = useRouter();
  const { c, space } = useTheme();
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
    <Screen band={<Band title="Long distance" onBack={back} />}>
      {error ? <Notice>{error}</Notice> : null}

      {!mySpace?.longDistance ? (
        <View style={{ gap: space[3] }}>
          <Text tone="textSecondary">Turn this on to see each other's local time and count down to your next visit. Either of you can switch it off again in Profile.</Text>
          <Button label="Turn on long distance" arrow onPress={() => { void turnOn(); }} disabled={mySpace?.status !== 'active'} />
        </View>
      ) : (
        <View style={{ gap: space[3] }}>
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <Cell fill="#F4B8C5" ring={false} cut={32} radius={26} padding={16} label={`You. ${clockIn(now, here)}, ${dayPart(hourIn(now, here)).toLowerCase()}`} style={{ flex: 1, minHeight: 148, justifyContent: 'space-between' }}>
              <Text variant="caption" style={{ color: INK }}>You, {placeOf(here)}</Text>
              <View>
                <Display size={44} accessibilityRole="text" style={{ color: INK }}>{clockIn(now, here)}</Display>
                <Text variant="caption" style={{ color: INK }}>{dayPart(hourIn(now, here))}</Text>
              </View>
            </Cell>
            <Cell fill="#E9A77E" ring={false} cut={32} radius={26} padding={16}
              label={there ? `${partner}. ${clockIn(now, there)}, ${dayPart(hourIn(now, there)).toLowerCase()}. ${offsetLine(offsetMinutes(now, here, there))}` : `${partner}. Time not known yet`} style={{ flex: 1, minHeight: 148, justifyContent: 'space-between' }}>
              <Text variant="caption" style={{ color: INK }} numberOfLines={1}>{partner}{there ? `, ${placeOf(there)}` : ''}</Text>
              {there ? (
                <View>
                  <Display size={44} accessibilityRole="text" style={{ color: INK }}>{clockIn(now, there)}</Display>
                  <Text variant="caption" style={{ color: INK }}>{dayPart(hourIn(now, there))}{theirDay(now, here, there) === 'Today' ? '' : `, ${theirDay(now, here, there).toLowerCase()}`}</Text>
                </View>
              ) : <Text variant="caption" style={{ color: INK }}>Shows once {partner} opens Klin.</Text>}
            </Cell>
          </View>
          {there ? <Text variant="small" tone="textSecondary">{offsetMinutes(now, here, there) === 0 ? `${partner} is on your time.` : `${partner} is ${offsetLine(offsetMinutes(now, here, there))}.`}</Text> : null}

          <Cell cut={36} radius={28} padding={20} label={visit ? `Next visit. ${visit.m.title}, ${visit.big} ${visit.small}` : 'No visit planned'}
            onPress={() => router.push(visit ? { pathname: '/milestones/edit', params: { id: visit.m.id } } : { pathname: '/milestones/edit', params: { kind: 'visit' } })} hint={visit ? 'Opens the visit' : 'Adds the next visit'} style={{ minHeight: 132, justifyContent: 'space-between' }}>
            <Text variant="caption" tone="textSecondary">Next visit</Text>
            {visit ? (
              <View style={{ gap: 2 }}>
                <Display size={visit.small ? 56 : 40} accessibilityRole="text">{visit.big}</Display>
                <Text tone="textSecondary">{visit.small ? `${visit.small}, ` : ''}{fullDay(visit.falls)}</Text>
              </View>
            ) : <Text variant="title3">Add the next time you will be together</Text>}
          </Cell>

          <Button label="Date ideas that work apart" kind="secondary" onPress={() => router.push('/ideas')} />
        </View>
      )}
    </Screen>
  );
}
