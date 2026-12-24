import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Cell } from './Cell';

/**
 * The one loud cell on a screen: a flat Soft Rose cell with its rings, exactly as on the design canvas.
 * In dark mode it is the dark rose tint. Text on it is textOnGlow or textPrimary.
 */
export function GlowCell({ children, padding = 22, cut = 40, radius = 30, style, onPress, label, hint }: {
  children?: ReactNode; padding?: number; cut?: number; radius?: number; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; hint?: string;
}) {
  const { glow, dark } = useTheme();
  return <Cell fill={dark ? '#3A2733' : glow.rose} ring={false} rings cut={cut} radius={radius} padding={padding} onPress={onPress} label={label} hint={hint} style={style}>{children}</Cell>;
}
