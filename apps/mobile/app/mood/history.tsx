import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Display } from '@/components/Display';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { dayHeading, todayIso } from '@/features/calendar/schedule';
import { useMine, useShared } from '@/features/mood/hooks';
import { DayDot, MOOD_FILL, moodSpoken } from '@/features/mood/Orbs';
import { byDay, lastDays, moodLabel, summarise, type MoodKey } from '@/features/mood/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

type Who = 'me' | 'them';
type Row = { entry_on: string; mood_key: MoodKey; note: string | null };

export default function MoodHistory() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const today = todayIso();
  const mine = useMine(session?.user.id);
  const theirs = useShared(mySpace?.id);
  const [who, setWho] = useState<Who>('me');
  const q = who === 'me' ? mine : theirs;
  const rows: Row[] = q.data ?? [];
  const days30 = lastDays(today, 30);
  const week = lastDays(today, 7);
  const cells = byDay(rows, days30);
  const strip = byDay(rows, week);
  const summary = summarise(rows, today, who === 'me' ? 'You' : partner);
  const recent = rows.filter((r) => r.entry_on <= today).slice(0, 14);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/mood'));

  return (
    <Screen footer={<Button label="Back" kind="quiet" onPress={back} />}>
      <View style={{ gap: space[2] }}>
        <Display size={44} style={{ marginLeft: -1 }}>{'The last few\nweeks'}</Display>
        <Text tone="textSecondary">{who === 'me' ? 'Only you can see this page.' : `Only the days ${partner} chose to share with you.`}</Text>
      </View>

      <Segmented label="Whose check-ins" value={who} onChange={setWho} options={[{ value: 'me', label: 'You' }, { value: 'them', label: partner }]} />

      {q.isError ? <Notice>Those check-ins could not load. Check your connection and open this again.</Notice> : null}

      {q.isPending ? null : rows.length === 0 ? (
        <Card padding={24} label="Nothing here yet">
          <Text variant="title3">{who === 'me' ? 'No check-ins yet' : `Nothing shared yet`}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>
            {who === 'me' ? 'Check in once and this fills in, one dot a day. A missed day stays empty. That is fine.' : `When ${partner} shares how they are feeling, it will show up here.`}
          </Text>
        </Card>
      ) : (
        <>
          <Card padding={20} label={`This week. ${week.map((d, i) => `${dayHeading(d, today)}: ${moodSpoken(strip[i]?.mood_key ?? null)}`).join('. ')}`}>
            <Text variant="small" tone="textSecondary" style={{ marginBottom: space[3] }}>This week</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {week.map((d, i) => (
                <View key={d} style={{ alignItems: 'center', gap: space[2] }}>
                  <DayDot mood={strip[i]?.mood_key ?? null} size={36} />
                  <Text variant="caption" tone={d === today ? 'textPrimary' : 'textTertiary'} style={{ fontFamily: d === today ? 'DMSans_700Bold' : 'DMSans_400Regular' }}>{weekday(d)}</Text>
                </View>
              ))}
            </View>
          </Card>

          <Card padding={20} label="The last thirty days">
            <Text variant="small" tone="textSecondary" style={{ marginBottom: space[3] }}>Thirty days</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {days30.map((d, i) => <DayDot key={d} mood={cells[i]?.mood_key ?? null} size={26} />)}
            </View>
          </Card>

          {summary.lines.length ? (
            <View style={{ gap: space[2] }}>
              {summary.lines.map((l) => <Text key={l} variant="body">{l}</Text>)}
              {who === 'me' && summary.heavyWeek ? (
                <Text variant="small" tone="textSecondary">It has been a heavy week. If you want, tell {partner} how it has been, or share today’s check-in with them.</Text>
              ) : null}
            </View>
          ) : null}

          <View style={{ gap: space[3] }}>
            <Text variant="title3">Recent days</Text>
            <View style={{ backgroundColor: c.bgRaised, borderRadius: 26, borderWidth: 1, borderColor: c.borderSubtle, overflow: 'hidden' }}>
              {recent.map((r, i) => (
                <View key={r.entry_on} accessible accessibilityLabel={`${dayHeading(r.entry_on, today)}. ${moodLabel(r.mood_key)}.${r.note ? ` ${r.note}` : ''}`} style={{ padding: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borderSubtle }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                    <Pip w={40} fill={MOOD_FILL[r.mood_key]} ring={c.borderSubtle} ringWidth={1} />
                    <View style={{ flex: 1 }}>
                      <Display size={22} accessibilityRole="text">{moodLabel(r.mood_key)}</Display>
                      <Text variant="small" tone="textSecondary">{dayHeading(r.entry_on, today)}</Text>
                    </View>
                  </View>
                  {r.note ? <Text variant="letter" selectable style={{ marginTop: space[3], color: c.textPrimary }}>{r.note}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
function weekday(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay()] ?? '';
}
