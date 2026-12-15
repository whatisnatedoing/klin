import { View } from 'react-native';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Rings } from '@/components/Rings';
import { Text } from '@/components/Text';
import { fullDay, todayIso } from '@/features/calendar/schedule';
import { useTheme } from '@/lib/theme';
import { arrival, kindOf, occasionLabel, previewOf, titleOf, type Letter } from './state';

/** A small envelope: a cut-corner cell. Rose while it is waiting to be opened, plain once opened, with a lock while it is sealed for later and a pencil while it is a draft. */
export function Envelope({ state, size = 56 }: { state: 'new' | 'opened' | 'sealed' | 'draft'; size?: number }) {
  const { c } = useTheme();
  const h = Math.round(size * 0.8);
  const fill = state === 'new' ? c.roseFill : state === 'opened' ? c.bgSunken : c.bgRaised;
  const ring = state === 'new' ? c.terracottaFill : c.borderStrong;
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Pip w={size} h={h} fill={fill} ring={ring} cut={Math.round(h * 0.32)} r={Math.round(h * 0.2)}>
        {state === 'draft' ? <Glyph name="pencil" color={c.textSecondary} size={20} /> : state === 'sealed' ? <Glyph name="lock" color={c.textPrimary} size={18} /> : state === 'new' ? <Pip w={18} fill={c.terracottaFill} cut={5} r={4} /> : <Pip w={18} fill={c.borderStrong} cut={5} r={4} />}
      </Pip>
    </View>
  );
}

/** "2 December": the day of a date, without the weekday. */
const shortDay = (d: Date) => fullDay(todayIso(d)).split(' ').slice(1).join(' ');

/**
 * One letter in a list. A letter waiting for you is the loud one: a rose cell with no words from it. Every other letter is a plain row, with a small
 * cut square for its state (an envelope once it has arrived, a lock while it is sealed, a pencil while it is a draft).
 */
export function LetterCard({ letter, meId, partner, now, unread, onPress }: { letter: Letter; meId: string; partner: string; now: Date; unread: boolean; onPress: () => void }) {
  const { c, space } = useTheme();
  const k = kindOf(letter, now);
  const mine = letter.author_id === meId;
  const who = mine ? `To ${partner}` : `From ${partner}`;
  const occ = occasionLabel(letter.occasion);
  const label = `${who}. ${titleOf(letter)}. ${arrival(letter, now)}.${unread ? ' New.' : ''}`;

  if (unread) {
    return (
      <Cell fill={c.roseFill} ring={false} cut={36} radius={26} padding={20} onPress={onPress} label={label} hint="Opens the letter" style={{ minHeight: 130, justifyContent: 'space-between' }}>
        <Rings color="#17151C" opacity={0.12} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 30 }}>
          <Glyph name="mail" color={c.roseOnFill} size={20} />
          <Text style={{ color: c.roseOnFill, fontFamily: 'DMSans_500Medium', fontSize: 15, lineHeight: 21, flexShrink: 1 }} numberOfLines={1}>{who}{occ ? ` · ${occ}` : ''}</Text>
        </View>
        <View style={{ gap: 2 }}>
          <Display size={24} accessibilityRole="text" style={{ color: c.roseOnFill, lineHeight: 28 }}>A letter for you</Display>
          <Text variant="caption" style={{ color: '#3B2F30' }}>{arrival(letter, now)}</Text>
        </View>
      </Cell>
    );
  }

  const delivered = k === 'delivered';
  const icon = k === 'draft' ? { fill: c.bgSunken, ink: c.textSecondary, glyph: 'pencil' as const }
    : k === 'scheduled' ? { fill: c.sageFill, ink: c.sageOnFill, glyph: 'lock' as const }
    : mine ? { fill: c.sageFill, ink: c.sageOnFill, glyph: 'mail' as const }
    : { fill: c.terracottaFill, ink: c.terracottaOnFill, glyph: 'mail' as const };
  const title = k === 'draft' ? who : `${who}, ${shortDay(new Date(letter.deliver_at as string))}`;
  const note = [delivered ? null : arrival(letter, now), occ].filter(Boolean).join(' · ');
  return (
    <Card padding={12} onPress={onPress} label={label} hint="Opens the letter" style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, minHeight: 40 }}>
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Pip w={40} fill={icon.fill} cut={10} r={12}><Glyph name={icon.glyph} color={icon.ink} size={20} /></Pip>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }} numberOfLines={1}>{title}</Text>
          <Text variant="small" tone="textSecondary" numberOfLines={2}>{letter.subject?.trim() ? `${titleOf(letter)}. ${previewOf(letter)}` : previewOf(letter)}</Text>
          {note ? <Text variant="caption" tone="textTertiary" style={{ marginTop: space[1] }}>{note}</Text> : null}
        </View>
      </View>
    </Card>
  );
}
