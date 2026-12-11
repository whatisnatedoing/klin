import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/lib/theme';

/** The big title in Outfit. Tight, and meant to be the loudest thing on the screen. `soft` is the lighter weight, for the quieter line beside it. */
export function Display({ size = 52, soft, style, ...rest }: TextProps & { size?: number; soft?: boolean }) {
  const { c } = useTheme();
  return (
    <RNText accessibilityRole="header" {...rest}
      style={[{ fontFamily: soft ? 'Outfit_400Regular' : 'Outfit_600SemiBold', fontSize: size, lineHeight: Math.round(size * 1.04), letterSpacing: -size * 0.025, color: c.textPrimary}, style]} />
  );
}
