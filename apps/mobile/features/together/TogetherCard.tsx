import type { ReactNode } from 'react';
import { View } from 'react-native';
import { CellMeter } from '@/components/CellMeter';
import { GlowCell } from '@/components/GlowCell';
import { Text } from '@/components/Text';
import { anniversaryOf, ordinal, yearProgress } from '@/features/anniversary/state';
import { diffDays, todayIso } from '@/features/calendar/schedule';
import { breakdown, grouped, togetherLabel } from '@/features/home/together';
import { useTheme } from '@/lib/theme';

/**
 * How long you have been together: the days as one number that always fits, a row of cells filling toward the next anniversary,
 * and the years and months in a line. `onDark` for use on the Ink hero; otherwise it takes the page's ink.
 */
export function TogetherBlock({ startedOn, onDark, size = 60 }: { startedOn: string; onDark?: boolean; size?: number }) {
  const { c, space } = useTheme();
  const today = todayIso();
  const span = breakdown(startedOn);
  if (!span) return null;
  const total = diffDays(today, startedOn);
  const prog = yearProgress(startedOn, today);
  const a = anniversaryOf(startedOn, today);
  const main = onDark ? '#F6EDE7' : c.textPrimary;
  const soft = onDark ? '#D9D0D3' : c.textOnGlow;
  const near = a ? (a.isToday ? 'Happy anniversary' : `${a.inDays} ${a.inDays === 1 ? 'day' : 'days'} to your ${ordinal(a.years)}`) : null;
  return (
    <View accessible accessibilityLabel={`Together ${togetherLabel(span)}. ${grouped(total)} days in all.${near ? ` ${near}.` : ''}`} style={{ gap: space[3] }}>
      <View accessibilityElementsHidden style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2] }}>
        {total === 0 ? (
          <Text variant="numeral" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: size, lineHeight: size + 4, color: main }}>Day one</Text>
        ) : (
          <>
            <Text variant="numeral" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontSize: size, lineHeight: size + 4, letterSpacing: -2, color: main, flexShrink: 1 }}>{grouped(total)}</Text>
            <Text variant="bodyStrong" style={{ color: soft }}>{total === 1 ? 'day' : 'days'}</Text>
          </>
        )}
      </View>
      {prog ? <CellMeter done={prog.done} total={prog.total} cells={14} height={12} gap={4} filled={onDark ? c.roseFill : c.textPrimary} empty={onDark ? 'rgba(246,237,231,0.16)' : 'rgba(23,21,28,0.12)'} /> : null}
      <View accessibilityElementsHidden style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
        <Text variant="small" style={{ color: soft, flexShrink: 1 }} numberOfLines={1}>{total === 0 ? '' : togetherLabel(span)}</Text>
        {near ? <Text variant="small" style={{ color: soft }} numberOfLines={1}>{near}</Text> : null}
      </View>
    </View>
  );
}

/** The same, on the glow, for the anniversary screen. */
export function TogetherCard({ startedOn, action }: { startedOn: string; action?: ReactNode }) {
  return (
    <GlowCell padding={22}>
      <TogetherBlock startedOn={startedOn} />
      {action}
    </GlowCell>
  );
}
