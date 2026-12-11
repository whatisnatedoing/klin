import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';

/** A circular icon button. 48 is the default and the primary action on a screen (Ink); 36 to 44 for quiet ones. Always needs a label. */
export function RoundButton({ label, onPress, children, size = 48, kind = 'ink', disabled, style }: {
  label: string; onPress: () => void; children: (color: string) => ReactNode; size?: number; kind?: 'ink' | 'paper' | 'quiet' | 'glass'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = kind === 'ink' ? c.actionPrimaryBg : kind === 'paper' ? c.bgRaised : kind === 'glass' ? 'rgba(246,237,231,0.14)' : 'transparent';
  const fg = kind === 'ink' ? c.actionPrimaryText : kind === 'glass' ? '#F6EDE7' : c.textPrimary;
  const hit = Math.max(0, 44 - size) / 2;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      hitSlop={{ top: hit, bottom: hit, left: hit, right: hit }}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: kind === 'paper' ? 1 : 0, borderColor: c.borderSubtle, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}
    >
      {children(fg)}
    </Pressable>
  );
}
