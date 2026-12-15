import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Rings } from '@/components/Rings';
import { RoundButton } from '@/components/RoundButton';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useOnThisDay } from '@/features/anniversary/hooks';
import { anniversaryOf, ordinal, yearsWords } from '@/features/anniversary/state';
import { fullDay, todayIso } from '@/features/calendar/schedule';
import { MemoryCard } from '@/features/memories/MemoryCard';
import { useMyPlan } from '@/features/plus/hooks';
import { TogetherCard } from '@/features/together/TogetherCard';
import { useRecap } from '@/features/recap/hooks';
import { RecapBody } from '@/features/recap/RecapBody';
import { spanOf } from '@/features/recap/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

/** The day you got together: how far off it is, what you made on this day before, and, with Plus, your last year in numbers. */
export default function AnniversaryScreen() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { session, space: mine } = useSession();
  const today = todayIso();
  const a = anniversaryOf(mine?.startedOn, today);
  const meId = session?.user.id ?? '';
  const onDay = useOnThisDay(mine?.id, a?.next);
  const plan = useMyPlan(mine?.id);
  const year = spanOf('our_year', today, mine?.startedOn);
  const isPlus = plan.data?.plan === 'plus';
  const recap = useRecap(mine?.id, isPlus ? year : null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const rows = onDay.data?.rows ?? [];
  const open = (id: string) => () => router.push({ pathname: '/memory/[id]', params: { id } });

  return (
    <Screen band={<Band title="Our anniversary" lead={a ? (a.isToday ? yearsWords(a.years) : `Next up: ${yearsWords(a.years).toLowerCase()}`) : null} onBack={back} />}>

      {!a ? (
        <Card padding={24} onPress={() => router.push('/together-since')} label="Add the day you got together" hint="Opens the date">
          <Text variant="title3">When did you get together?</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Add the day and Klin will count the years, and remind you both on the morning.</Text>
        </Card>
      ) : (
        <>
          <Cell fill={c.roseFill} ring={false} cut={34} radius={28} padding={18} label={a.isToday ? `Happy anniversary. ${fullDay(a.next)}.` : `${a.inDays} ${a.inDays === 1 ? 'day' : 'days'} to your ${ordinal(a.years)} anniversary. ${fullDay(a.next)}.`} style={{ minHeight: 200, justifyContent: 'space-between' }}>
            <Rings color={c.roseOnFill} opacity={0.1} step={44} rings={5} />
            <View style={{ alignSelf: 'flex-start', height: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center', backgroundColor: '#17151C' }}>
              <Text variant="small" style={{ color: '#F6EDE7', fontFamily: 'DMSans_500Medium' }}>{fullDay(a.next)}</Text>
            </View>
            {a.isToday ? (
              <Display size={44} accessibilityRole="text" style={{ color: c.roseOnFill }}>Happy anniversary</Display>
            ) : (
              <View>
                <Display size={80} accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: c.roseOnFill }}>{String(a.inDays)}</Display>
                <Text style={{ color: c.roseOnFill, fontSize: 20, lineHeight: 26 }}>{a.inDays === 1 ? 'day to go' : 'days to go'}</Text>
              </View>
            )}
          </Cell>

          <TogetherCard startedOn={mine!.startedOn!} action={<View style={{ alignItems: 'flex-end', marginTop: space[2] }}><RoundButton label="Change the date you got together" size={44} onPress={() => router.push('/together-since')}>{(col) => <Glyph name="pencil" color={col} size={20} />}</RoundButton></View>} />

          <View style={{ gap: space[3] }}>
            <Text variant="title3">On this day</Text>
            {onDay.isError ? <Notice>This could not load. Check your connection and try again.</Notice> : null}
            {onDay.isPending ? null : rows.length === 0 ? (
              <Text tone="textSecondary">Nothing saved on this day in an earlier year. Keep a memory on the day and it will be here next time.</Text>
            ) : Array.from({ length: Math.ceil(rows.length / 2) }, (_, n) => rows.slice(n * 2, n * 2 + 2)).map((pair) => (
              <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: space[3] }}>
                {pair.map((m) => <MemoryCard key={m.id} size="small" memory={m} meId={meId} urls={onDay.data?.urls ?? {}} onPress={open(m.id)} />)}
                {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>

          <View style={{ gap: space[3] }}>
            <Text variant="title3">Your year</Text>
            {!year ? (
              <Text tone="textSecondary">Your first year appears here on your first anniversary.</Text>
            ) : plan.isPending ? null : !isPlus ? (
              <Card padding={20} onPress={() => router.push('/plus')} label="Your year in numbers is part of Klin Plus" hint="Opens Klin Plus">
                <Text>Your year in numbers is part of Klin Plus. The last two months are free in Looking back.</Text>
              </Card>
            ) : recap.isError ? (
              <Notice>This could not load. Check your connection and try again.</Notice>
            ) : recap.data ? (
              <>
                <Text variant="small" tone="textSecondary">{year.label}</Text>
                <RecapBody recap={recap.data} />
              </>
            ) : null}
          </View>
          <Button label="Looking back" kind="secondary" onPress={() => router.push('/recap')} />
        </>
      )}
    </Screen>
  );
}
