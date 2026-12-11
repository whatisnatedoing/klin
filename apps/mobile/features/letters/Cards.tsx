import { View } from 'react-native';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { arrival, kindOf, occasionLabel, previewOf, titleOf, type Letter } from './state';
import { useWashes } from './washes';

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

/**
 * One letter in a list, as a cell. A letter waiting for you is the loud one, with no words from it. One that has arrived is a quieter wash with its
 * opening line in the softer weight. A sealed or draft letter is plain paper, because nothing has happened to it yet.
 */
export function LetterCard({ letter, meId, partner, now, unread, onPress }: { letter: Letter; meId: string; partner: string; now: Date; unread: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const k = kindOf(letter, now);
  const mine = letter.author_id === meId;
  const who = mine ? `To ${partner}` : `From ${partner}`;
  const occ = occasionLabel(letter.occasion);
  const loud = useWashes();
  const quiet = useWashes(true);
  const delivered = k === 'delivered';
  const wash = delivered ? (unread ? loud : quiet) : null;
  const sub = !unread && letter.subject?.trim() ? previewOf(letter) : null;
  return (
    <Cell fill={wash?.fill} washes={wash?.washes} ring={!delivered} cut={28} radius={24} padding={16} onPress={onPress}
      label={`${who}. ${titleOf(letter)}. ${arrival(letter, now)}.${unread ? ' New.' : ''}`} hint="Opens the letter">
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', paddingRight: 8 }}>
        <Envelope state={unread ? 'new' : k === 'draft' ? 'draft' : k === 'scheduled' ? 'sealed' : 'opened'} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="caption" tone={delivered ? 'textOnGlow' : 'textSecondary'} style={{ flexShrink: 1 }} numberOfLines={1}>{who}{occ ? ` · ${occ}` : ''}</Text>
            {unread ? <Text variant="caption" style={{ color: c.roseText, fontFamily: 'DMSans_700Bold' }}>New</Text> : null}
          </View>
          {/* A letter waiting to be opened shows no words at all: the opening is the point. */}
          {unread ? <Display size={24} accessibilityRole="text">A letter for you</Display> : <Display size={22} accessibilityRole="text" numberOfLines={1}>{titleOf(letter)}</Display>}
          {sub ? <Display size={15} soft accessibilityRole="text" numberOfLines={1} style={{ lineHeight: 21, letterSpacing: 0 }}>{sub}</Display> : null}
          <Text variant="caption" tone={delivered ? 'textOnGlow' : 'textTertiary'}>{arrival(letter, now)}</Text>
        </View>
      </View>
    </Cell>
  );
}
