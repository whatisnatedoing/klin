import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { AnimatedPressable, usePress } from '@/lib/press';
import { Cell } from './Cell';
import { usePage } from './Page';

type Props = {
  children: ReactNode; onPress?: () => void; label?: string; hint?: string;
  /** list = a paper surface with soft corners; tile and hero are cells, with the cut corner. */
  shape?: 'list' | 'tile' | 'hero'; tint?: string; padding?: number; style?: StyleProp<ViewStyle>;
};

/** A flat surface held by a hairline. No shadow: shadow is for things that float. Tiles and heroes carry the logo's cut corner. */
export function Card({ children, onPress, label, hint, shape = 'list', tint, padding = 16, style }: Props) {
  const { c, radius } = useTheme();
  const page = usePage();
  const press = usePress(0.985);
  if (shape !== 'list') {
    return <Cell fill={tint ?? c.bgRaised} ring={tint === undefined} cut={shape === 'hero' ? 36 : 30} radius={shape === 'hero' ? 28 : 26} padding={padding} onPress={onPress} label={label} hint={hint} style={style}>{children}</Cell>;
  }
  const base: ViewStyle = { backgroundColor: tint ?? c.bgRaised, borderRadius: radius.card + 4, borderWidth: tint === undefined ? 1 : 0, borderColor: page.ring, padding, overflow: 'hidden' };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <AnimatedPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[base, style, press.scale]}>
      {children}
    </AnimatedPressable>
  );
}
