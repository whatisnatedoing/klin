import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Rings } from '@/components/Rings';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { GoCircle } from '@/features/home/Tiles';
import { useToday } from './hooks';
import { kindWord, phaseOf, questionSize, statusLine } from './state';

/**
 * Today's question on Home. The one dark cell on the page, so it is the thing you notice and the thing you open every day.
 * It always shows the real question; the pill says whose turn it is.
 */
export function DailyTile({ relationshipId, partnerName }: { relationshipId: string; partnerName: string }) {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const q = useToday(relationshipId);
  const t = q.data;
  if (q.isPending) return <View style={{ height: 176, borderRadius: 30, borderTopRightRadius: 0, backgroundColor: c.bgSunken }} />;
  if (q.isError || !t) {
    return (
      <Card shape="hero" padding={20} onPress={() => { void q.refetch(); }} label="Today's question could not load. Tap to try again." style={{ minHeight: 112, justifyContent: 'center' }}>
        <Text variant="title3">Today&apos;s question could not load</Text>
        <Text variant="small" tone="textSecondary">Tap to try again</Text>
      </Card>
    );
  }
  const phase = phaseOf(t);
  const line = statusLine(phase, partnerName, t.partner_answered);
  const hot = phase === 'yours';                              // it is your turn: the pill is rose, the only coloured thing on the card
  const size = questionSize(t.body);
  return (
    <Cell fill={c.roseFill} ring={false} cut={40} radius={30} padding={0} onPress={() => router.push('/daily')} label={`${kindWord(t.kind)}. ${t.body}. ${line}.`} hint="Opens today's question">
      <Rings color="#17151C" opacity={0.13} />
      <View style={{ padding: 22, paddingBottom: 26, gap: space[4], minHeight: 188, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
          <Text variant="small" style={{ color: '#3B2F30' }} numberOfLines={1}>{kindWord(t.kind)}</Text>
          <View style={{ backgroundColor: hot ? '#17151C' : 'transparent', borderColor: '#17151C', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text variant="caption" style={{ color: hot ? '#F6EDE7' : '#17151C' }}>{line}</Text>
          </View>
        </View>
        <Display size={Math.min(size.fontSize, 32)} accessibilityRole="text" numberOfLines={4} style={{ color: '#17151C', paddingRight: 36 }}>{t.body}</Display>
      </View>
      <GoCircle />
    </Cell>
  );
}
