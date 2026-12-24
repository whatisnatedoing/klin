import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Cell } from './Cell';

/**
 * A flat Soft Rose cell with rings, the same as GlowCell and the coloured cells on the design canvas.
 * `cut` is the size of the cut corner at the top right. Text on it uses textOnGlow or textPrimary.
 */
export function Glow({ children, radius = 28, cut = 40, tone, style, padding = 20 }: {
  children?: ReactNode; radius?: number; cut?: number; tone?: 'auto' | 'light' | 'dark'; style?: StyleProp<ViewStyle>; padding?: number;
}) {
  const { glow, dark } = useTheme();
  const night = tone && tone !== 'auto' ? tone === 'dark' : dark;
  return <Cell fill={night ? '#3A2733' : glow.rose} ring={false} rings cut={cut} radius={radius} padding={padding} style={style}>{children}</Cell>;
}
