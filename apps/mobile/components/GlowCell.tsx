import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Cell, type Wash } from './Cell';

/**
 * The one loud cell on a screen: the brand glow (rose, terracotta, a warm core) as flat washes inside a cut-corner cell.
 * Text on it is textOnGlow or textPrimary.
 */
export function GlowCell({ children, padding = 22, cut = 40, radius = 30, style, onPress, label, hint }: {
  children?: ReactNode; padding?: number; cut?: number; radius?: number; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; hint?: string;
}) {
  const { glow, dark } = useTheme();
  // One gradient across the whole cell, so no corner is left bare; a soft highlight sits on it.
  const gradient: [string, string, string] = dark ? ['#3A2733', '#2A2230', '#2D2428'] : [glow.rose, '#F2BDB5', '#EDB28F'];
  const washes: Wash[] = [{ x: 0.7, y: 0.3, rx: 0.7, ry: 0.7, color: glow.core, opacity: dark ? 0.12 : 0.6 }];
  return <Cell fill={glow.base} gradient={gradient} ring={!dark} cut={cut} radius={radius} padding={padding} washes={washes} onPress={onPress} label={label} hint={hint} style={style}>{children}</Cell>;
}

