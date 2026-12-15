import { View } from 'react-native';
import { CutCorner } from '@/components/Cut';
import { Glyph } from '@/components/Glyph';
import { usePage } from '@/components/Page';
import { TabIcon } from '@/components/TabIcon';
import { AnimatedPressable, usePress } from '@/lib/press';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { ANSWER_LABEL, answerOf, canAnswer, whenLabel, type Occurrence } from './schedule';

const INK = '#17151C';

/**
 * One event in a list, as a soft row: a chamfered tile (terracotta, Ink for a trip, plain for a private event), the title,
 * when and where, and on the right whatever needs you (or what you answered).
 */
export function EventRow({ occ, meId, onPress }: { occ: Occurrence; meId: string; onPress: () => void }) {
  const { c, radius } = useTheme();
  const page = usePage();
  const press = usePress(0.985);
  const e = occ.event;
  const when = whenLabel(occ);
  const priv = e.visibility === 'private';
  const trip = e.all_day && occ.endsOn !== occ.on;
  const ask = !priv && canAnswer(e, meId);
  const mine = ask ? answerOf(e, meId) : null;
  const waiting = ask && !mine;
  const rowBg = trip && !priv ? c.terracottaSubtle : c.bgRaised;
  const tileBg = priv ? c.bgSunken : trip ? INK : c.terracottaFill;
  const tileFg = priv ? c.textSecondary : trip ? '#F6EDE7' : INK;
  return (
    <AnimatedPressable accessibilityRole="button" onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      accessibilityLabel={`${e.title}. ${when}.${e.location ? ` ${e.location}.` : ''}${priv ? ' Only you can see this.' : waiting ? ' Waiting for your answer.' : mine ? ` You said: ${ANSWER_LABEL[mine]}.` : ''}`}
      style={[{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, backgroundColor: rowBg, borderWidth: trip && !priv ? 0 : 1, borderColor: page.ring }, press.scale]}>
      <View style={{ width: 40, height: 40, borderRadius: 12, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: tileBg, alignItems: 'center', justifyContent: 'center' }}>
        {priv ? <Glyph name="lock" color={tileFg} size={20} /> : <TabIcon name="calendar" color={tileFg} size={20} />}
        <CutCorner size={10} color={rowBg} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontFamily: 'DMSans_700Bold' }} numberOfLines={2}>{e.title}</Text>
        <Text variant="small" tone="textSecondary" numberOfLines={2}>{e.location ? `${when}, ${e.location}` : when}</Text>
        {priv ? <Text variant="small" tone="textSecondary">Only you can see this</Text> : null}
      </View>
      {waiting ? (
        <View style={{ maxWidth: 120, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.terracottaSubtle }}>
          <Text variant="caption" style={{ color: c.terracottaText }}>Waiting for your answer</Text>
        </View>
      ) : mine ? (
        <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.sageSubtle }}>
          <Text variant="caption" style={{ color: c.sageText }}>{ANSWER_LABEL[mine]}</Text>
        </View>
      ) : null}
    </AnimatedPressable>
  );
}
