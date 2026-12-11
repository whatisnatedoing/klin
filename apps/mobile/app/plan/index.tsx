import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Cell } from '@/components/Cell';
import { CellMeter } from '@/components/CellMeter';
import { Display } from '@/components/Display';
import { Pip } from '@/components/Pip';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useIdeas, useItems } from '@/features/bucket/hooks';
import { progress, isDone } from '@/features/bucket/state';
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
import { ideaOfTheDay, nextUp } from '@/features/plan/state';

const INK = '#17151C';
const CREAM = '#F6EDE7';

/** Where the things you do together live. Five cells, each showing the real thing behind it. */
export default function Plan() {
  const router = useRouter();
  const { c } = useTheme();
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
  const next = nextUp(all);
  const idea = ideaOfTheDay(ideas.data ?? [], new Date());
  const firstList = lists.data?.[0];
  const listLine = firstList ? summary(counts.data?.get(firstList.id)) : null;
  const toGo = (places.data ?? []).filter((x) => x.status === 'want').length;
  const song = orderSongs(songs.data ?? [])[0];
  const coming = arrange(withTogether(dates.data ?? [], mySpace?.startedOn), todayIso()).upcoming[0];
  const comingCd = coming ? countdown(coming.days) : null;

  const open = (to: '/bucket' | '/ideas' | '/lists' | '/places' | '/songs' | '/milestones' | '/timeline' | '/recap' | '/anniversary' | '/surprises' | '/distance') => () => router.push(to);
  const todo = all.filter((i) => !isDone(i)).length;

  return (
    <Screen band={<Band title="Plan together" onBack={back} />}>

      <View style={{ gap: 12 }}>
        <Cell fill="#F7DDD3" ring={false} cut={40} radius={30} padding={22} washes={[{ x: 0.1, y: 0, rx: 0.7, ry: 0.9, color: '#F9C9D3' }, { x: 1, y: 1, rx: 0.6, ry: 0.9, color: '#EDAE87' }]}
          onPress={open('/bucket')} label={`Bucket list. ${p.total === 0 ? 'Nothing here yet.' : p.line}`} hint="Opens your bucket list" style={{ height: 188, justifyContent: 'space-between' }}>
          <Display size={32} accessibilityRole="text" style={{ color: INK }}>Bucket list</Display>
          <View style={{ gap: 14 }}>
            {p.total > 0 ? <CellMeter done={p.done} total={p.total} height={36} filled="#F4B8C5" empty="rgba(23,21,28,0.10)" /> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <Display size={20} soft accessibilityRole="text" style={{ color: INK }}>{p.total === 0 ? 'Nothing here yet' : `${p.done} of ${p.total} done`}</Display>
              <Text variant="caption" style={{ color: '#3B2F30', flexShrink: 1 }} numberOfLines={1}>{next ? `Next: ${next.title}` : todo === 0 && p.total > 0 ? 'All done' : 'Start one'}</Text>
            </View>
          </View>
        </Cell>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Cell fill="#F4B8C5" ring={false} cut={40} radius={30} padding={18} onPress={open('/ideas')} label={`Date ideas.${idea ? ` Idea for today: ${idea.title}.` : ''}`} hint="Opens date ideas" style={{ flex: 1.05, height: 236 }}>
            <Display size={28} accessibilityRole="text" style={{ color: INK }}>{'Date\nideas'}</Display>
            {idea ? (
              <>
                <View style={{ position: 'absolute', left: 34, right: -34, bottom: -14, height: 136, borderRadius: 22, backgroundColor: '#E69DB0', transform: [{ rotate: '8deg' }] }} />
                <View style={{ position: 'absolute', left: -6, right: 12, bottom: -26, height: 132, borderRadius: 22, backgroundColor: '#FFFBF8', padding: 16, transform: [{ rotate: '-4deg' }] }}>
                  <Text variant="caption" style={{ color: '#655E67' }}>Idea for today</Text>
                  <Display size={21} accessibilityRole="text" numberOfLines={3} style={{ color: INK, marginTop: 4 }}>{idea.title}</Display>
                </View>
              </>
            ) : null}
          </Cell>
          <View style={{ flex: 1, gap: 12 }}>
            <Cell fill={c.sageFill} ring={false} cut={32} radius={26} padding={16} onPress={open('/lists')} label={`Lists. ${firstList ? `${firstList.title}, ${listLine}` : 'None yet'}`} hint="Opens your lists" style={{ height: 112, justifyContent: 'space-between' }}>
              <Display size={26} accessibilityRole="text" style={{ color: INK }}>Lists</Display>
              <View style={{ gap: 2 }}>
                <Text variant="caption" style={{ color: INK, fontFamily: 'DMSans_500Medium' }} numberOfLines={1}>{firstList ? firstList.title : 'None yet'}</Text>
                {listLine ? <Text variant="caption" style={{ color: INK }} numberOfLines={1}>{listLine}</Text> : null}
              </View>
            </Cell>
            <Cell fill={c.terracottaFill} ring={false} cut={32} radius={26} padding={16} onPress={open('/places')} label={`Places. ${toGo} to go`} hint="Opens your places" style={{ height: 112, justifyContent: 'space-between' }}>
              <Display size={26} accessibilityRole="text" style={{ color: INK }}>Places</Display>
              <Text aria-hidden style={{ position: 'absolute', right: 8, bottom: -22, fontFamily: 'Outfit_600SemiBold', fontSize: 120, lineHeight: 130, color: 'rgba(23,21,28,0.14)' }}>{toGo}</Text>
              <Text variant="caption" style={{ color: INK, fontFamily: 'DMSans_500Medium' }}>{toGo === 0 ? 'None saved' : `${toGo} to go`}</Text>
            </Cell>
          </View>
        </View>

        <Cell fill="#1E1B24" ring={false} cut={40} radius={30} padding={22} onPress={open('/songs')} label={`Songs. ${song ? `${song.ours ? 'Ours' : 'Latest'}: ${song.title}` : 'None shared yet'}`} hint="Opens your songs"
          washes={[{ x: 1, y: 0, rx: 0.7, ry: 1.2, color: '#F4B8C5', opacity: 0.38 }, { x: 0, y: 1, rx: 0.6, ry: 1, color: '#E9A77E', opacity: 0.22 }]}
          style={{ height: 132, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, justifyContent: 'flex-end' }}>
            <Text variant="caption" style={{ color: '#D9D0D3', marginBottom: 6 }}>{song ? (song.ours ? 'Ours' : 'Latest') : 'Songs'}</Text>
            <Display size={27} accessibilityRole="text" numberOfLines={2} style={{ color: CREAM }}>{song ? song.title : 'Share the first one'}</Display>
          </View>
          {song ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 64 }}>
              {[24, 42, 32, 62, 38, 20].map((h, i) => <Pip key={i} w={12} h={h} fill={i === 2 || i === 4 ? '#E9A77E' : '#F4B8C5'} cut={4} r={3} />)}
            </View>
          ) : null}
        </Cell>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Cell cut={30} radius={26} padding={16} onPress={open('/milestones')} label={`Milestones. ${coming && comingCd ? `${coming.m.title}, ${comingCd.big} ${comingCd.small}` : 'None yet'}`} hint="Opens your milestones" style={{ flex: 1, height: 112, justifyContent: 'space-between' }}>
            <Display size={24} accessibilityRole="text">Milestones</Display>
            <Text variant="caption" tone="textSecondary" numberOfLines={2}>{coming && comingCd ? `${coming.m.title}: ${comingCd.big}${comingCd.small ? ` ${comingCd.small}` : ''}` : 'Add the days that matter'}</Text>
          </Cell>
          <Cell cut={30} radius={26} padding={16} onPress={open('/timeline')} label="Timeline. What you share, in order" hint="Opens your timeline" style={{ flex: 1, height: 112, justifyContent: 'space-between' }}>
            <Display size={24} accessibilityRole="text">Timeline</Display>
          </Cell>
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Cell cut={30} radius={26} padding={16} onPress={open('/recap')} label="Looking back. What you kept and did, by month or year" hint="Opens your recap" style={{ flex: 1, height: 112, justifyContent: 'space-between' }}>
            <Display size={24} accessibilityRole="text">Looking back</Display>
          </Cell>
          <Cell cut={30} radius={26} padding={16} onPress={open('/anniversary')} label="Our anniversary. The day you got together, and what you made on it" hint="Opens your anniversary" style={{ flex: 1, height: 112, justifyContent: 'space-between' }}>
            <Display size={24} accessibilityRole="text">Our anniversary</Display>
          </Cell>
        </View>

        {mySpace?.longDistance ? (
          <Cell cut={30} radius={26} padding={16} onPress={open('/distance')} label="Long distance. Each other's local time and the next visit" hint="Opens long distance" style={{ height: 96, justifyContent: 'space-between' }}>
            <Display size={24} accessibilityRole="text">Long distance</Display>
          </Cell>
        ) : null}

        <Cell cut={30} radius={26} padding={16} onPress={open('/surprises')} label="Little surprises. Notes that arrive later, and reminders" hint="Opens little surprises" style={{ height: 96, justifyContent: 'space-between' }}>
          <Display size={24} accessibilityRole="text">Little surprises</Display>
        </Cell>
      </View>
    </Screen>
  );
}
