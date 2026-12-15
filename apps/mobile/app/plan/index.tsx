import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Cell } from '@/components/Cell';
import { Rings } from '@/components/Rings';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useIdeas, useItems } from '@/features/bucket/hooks';
import { progress } from '@/features/bucket/state';
import { useCounts, useLists } from '@/features/lists/hooks';
import { summary } from '@/features/lists/state';
import { usePlaces } from '@/features/places/hooks';
import { todayIso } from '@/features/calendar/schedule';
import { useMilestones } from '@/features/milestones/hooks';
import { arrange, countdown, withTogether } from '@/features/milestones/state';
import { useSongs } from '@/features/songs/hooks';
import { orderSongs } from '@/features/songs/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';
import { PlanIcon, type PlanIconName } from '@/features/plan/Icons';
import { ideaOfTheDay } from '@/features/plan/state';

const INK = '#17151C';
const CREAM = '#F6EDE7';

type Tone = 'rose' | 'terracotta' | 'sage' | 'paper' | 'ink';
type Entry = { key: string; tone: Tone; icon: PlanIconName; title: string; line: string; label: string; hint: string; to: Route };
type Route = '/bucket' | '/ideas' | '/lists' | '/places' | '/songs' | '/milestones' | '/timeline' | '/recap' | '/anniversary' | '/surprises' | '/distance';

/** Where the things you do together live: one grid of cells, each with a line from the real thing behind it. */
export default function Plan() {
  const router = useRouter();
  const { c, dark } = useTheme();
  const { session, space: mySpace } = useSession();
  const on = !!session;
  const items = useItems(on);
  const ideas = useIdeas();
  const lists = useLists(on);
  const counts = useCounts(on);
  const places = usePlaces(on);
  const songs = useSongs(on);
  const dates = useMilestones(on);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const all = items.data ?? [];
  const p = progress(all);
  const idea = ideaOfTheDay(ideas.data ?? [], new Date());
  const firstList = lists.data?.[0];
  const listLine = firstList ? summary(counts.data?.get(firstList.id)) : null;
  const toGo = (places.data ?? []).filter((x) => x.status === 'want').length;
  const song = orderSongs(songs.data ?? [])[0];
  const coming = arrange(withTogether(dates.data ?? [], mySpace?.startedOn), todayIso()).upcoming[0];
  const comingCd = coming ? countdown(coming.days) : null;

  const fills: Record<Tone, string> = { rose: c.roseFill, terracotta: c.terracottaFill, sage: c.sageFill, paper: c.bgRaised, ink: '#1E1B24' };
  const entries: Entry[] = [
    { key: 'bucket', tone: 'rose', icon: 'flag', title: 'Bucket list', line: p.total === 0 ? 'Nothing here yet' : `${p.done} of ${p.total} done`, label: `Bucket list. ${p.total === 0 ? 'Nothing here yet.' : p.line}`, hint: 'Opens your bucket list', to: '/bucket' },
    { key: 'places', tone: 'sage', icon: 'pin', title: 'Places', line: toGo === 0 ? 'Been and want to go' : `${toGo} to go`, label: `Places. ${toGo} to go`, hint: 'Opens your places', to: '/places' },
    { key: 'songs', tone: 'terracotta', icon: 'music', title: 'Our songs', line: song ? song.title : 'Played on repeat', label: `Songs. ${song ? `${song.ours ? 'Ours' : 'Latest'}: ${song.title}` : 'None shared yet'}`, hint: 'Opens your songs', to: '/songs' },
    { key: 'lists', tone: 'paper', icon: 'list', title: 'Lists', line: firstList ? firstList.title : 'Shopping and more', label: `Lists. ${firstList ? `${firstList.title}, ${listLine}` : 'None yet'}`, hint: 'Opens your lists', to: '/lists' },
    { key: 'milestones', tone: 'ink', icon: 'star', title: 'Milestones', line: coming && comingCd ? `${coming.m.title}: ${comingCd.big}${comingCd.small ? ` ${comingCd.small}` : ''}` : 'The big days', label: `Milestones. ${coming && comingCd ? `${coming.m.title}, ${comingCd.big} ${comingCd.small}` : 'None yet'}`, hint: 'Opens your milestones', to: '/milestones' },
    { key: 'surprises', tone: 'paper', icon: 'gift', title: 'Surprises', line: 'Opens on the day', label: 'Little surprises. Notes that arrive later, and reminders', hint: 'Opens little surprises', to: '/surprises' },
    ...(mySpace?.longDistance ? [{ key: 'distance', tone: 'rose' as const, icon: 'globe' as const, title: 'Long distance', line: 'Two clocks', label: "Long distance. Each other's local time and the next visit", hint: 'Opens long distance', to: '/distance' as const }] : []),
    { key: 'anniversary', tone: 'terracotta', icon: 'heart', title: 'Anniversary', line: 'The day you got together', label: 'Our anniversary. The day you got together, and what you made on it', hint: 'Opens your anniversary', to: '/anniversary' },
    { key: 'ideas', tone: 'rose', icon: 'spark', title: 'Date ideas', line: idea ? idea.title : 'Something for today', label: `Date ideas.${idea ? ` Idea for today: ${idea.title}.` : ''}`, hint: 'Opens date ideas', to: '/ideas' },
    { key: 'timeline', tone: 'paper', icon: 'clock', title: 'Timeline', line: 'What you share, in order', label: 'Timeline. What you share, in order', hint: 'Opens your timeline', to: '/timeline' },
    { key: 'recap', tone: 'sage', icon: 'back', title: 'Looking back', line: 'By month or year', label: 'Looking back. What you kept and did, by month or year', hint: 'Opens your recap', to: '/recap' },
  ];
  const rows: Entry[][] = [];
  for (let i = 0; i < entries.length; i += 2) rows.push(entries.slice(i, i + 2));

  const tile = (e: Entry) => {
    const fg = e.tone === 'ink' ? CREAM : e.tone === 'paper' ? c.textPrimary : INK;
    const ringColor = e.tone === 'ink' ? CREAM : e.tone === 'paper' ? c.textPrimary : INK;
    return (
      <Cell key={e.key} fill={fills[e.tone]} ring={e.tone === 'paper' || (e.tone === 'ink' && dark)} cut={30} radius={26} padding={16} onPress={() => router.push(e.to)} label={e.label} hint={e.hint} style={{ flex: 1, height: 118, justifyContent: 'space-between' }}>
        <Rings color={ringColor} opacity={e.tone === 'paper' ? 0.08 : 0.14} step={34} rings={5} />
        <PlanIcon name={e.icon} color={fg} size={28} />
        <View style={{ gap: 2 }}>
          <Text accessibilityRole="text" numberOfLines={1} style={{ color: fg, fontFamily: 'DMSans_700Bold', fontSize: 18, lineHeight: 20 }}>{e.title}</Text>
          <Text accessibilityRole="text" numberOfLines={1} style={{ color: fg, opacity: 0.75, fontSize: 13, lineHeight: 18 }}>{e.line}</Text>
        </View>
      </Cell>
    );
  };

  return (
    <Screen band={<Band title="Plan together" lead="Things to look forward to." onBack={back} />}>
      <View style={{ gap: 12 }}>
        {rows.map((r) => (
          <View key={r[0]?.key} style={{ flexDirection: 'row', gap: 12 }}>
            {r.map(tile)}
            {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}
