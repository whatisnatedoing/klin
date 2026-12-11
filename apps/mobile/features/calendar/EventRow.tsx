import { View } from 'react-native';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { answerOf, canAnswer, timeBlock, whenLabel, type Occurrence } from './schedule';

/** One event in a list, as a paper card: the time in the display face, a bar in terracotta (grey when private), the title, when and where, and anything that needs you. */
export function EventRow({ occ, meId, onPress }: { occ: Occurrence; meId: string; onPress: () => void }) {
  const { c, space } = useTheme();
  const e = occ.event;
  const when = whenLabel(occ);
  const priv = e.visibility === 'private';
  const waiting = !priv && canAnswer(e, meId) && !answerOf(e, meId);
  const t = timeBlock(occ);
  return (
    <Card onPress={onPress} label={`${e.title}. ${when}.${e.location ? ` ${e.location}.` : ''}${priv ? ' Only you can see this.' : waiting ? ' Waiting for your answer.' : ''}`} style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ width: 56 }}>
        <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 28, lineHeight: 30, letterSpacing: -0.3 }}>{t.big}</Text>
        <Text variant="caption" tone="textSecondary">{t.small}</Text>
      </View>
      <View style={{ width: 4, borderRadius: 2, backgroundColor: priv ? c.borderStrong : c.terracottaFill }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontFamily: 'DMSans_700Bold' }}>{e.title}</Text>
        <Text variant="small" tone="textSecondary">{e.location ? `${when}, ${e.location}` : when}</Text>
        {priv ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space[1] }}>
            <Glyph name="lock" color={c.textSecondary} size={14} />
            <Text variant="small" tone="textSecondary">Only you can see this</Text>
          </View>
        ) : waiting ? (
          <View style={{ alignSelf: 'flex-start', marginTop: space[1], paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: c.terracottaSubtle }}>
            <Text variant="caption" style={{ color: c.terracottaText }}>Waiting for your answer</Text>
          </View>
        ) : null}
      </View>
    </Card>
  );
}
