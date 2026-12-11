import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import { textStyle, useTheme } from '@/lib/theme';
import { Glyph } from './Glyph';
import { Text } from './Text';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  kind?: 'primary' | 'secondary' | 'quiet' | 'danger';
  busy?: boolean;
  /** Primary only: the label with a small round arrow at the end, for the main step of a screen. */
  arrow?: boolean;
};

/** A full pill. Primary is Ink with Cream text. 52 point tall, so well over the 44 point minimum. */
export function Button({ label, kind = 'primary', busy, disabled, arrow, style, ...rest }: Props) {
  const { c, radius, space } = useTheme();
  const off = disabled || busy;
  const palette = {
    primary: { bg: c.actionPrimaryBg, fg: c.actionPrimaryText, border: 'transparent', pressed: c.actionPrimaryPressed },
    secondary: { bg: c.bgRaised, fg: c.actionSecondaryText, border: c.actionSecondaryBorder, pressed: c.actionSecondaryPressed },
    quiet: { bg: 'transparent', fg: c.textPrimary, border: 'transparent', pressed: c.actionSecondaryPressed },
    danger: { bg: 'transparent', fg: c.statusErrorText, border: c.statusErrorText, pressed: c.statusErrorBg },
  }[kind];
  const showArrow = arrow && kind === 'primary' && !busy;
  const fg = off ? c.actionDisabledText : palette.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      {...rest}
      style={(s) => [
        {
          minHeight: 52, borderRadius: radius.pill, paddingLeft: space[6], paddingRight: showArrow ? space[2] : space[6], alignItems: 'center', justifyContent: showArrow ? 'space-between' : 'center', flexDirection: 'row', gap: space[3],
          backgroundColor: off ? (kind === 'primary' ? c.actionDisabledBg : 'transparent') : s.pressed ? palette.pressed : palette.bg,
          borderWidth: kind === 'primary' || kind === 'quiet' ? 0 : 1, borderColor: off ? c.borderSubtle : palette.border,
        },
        typeof style === 'function' ? style(s) : style,
      ]}
    >
      {busy ? <ActivityIndicator color={palette.fg} style={{ marginRight: space[2] }} /> : null}
      <View><Text style={[textStyle('bodyStrong'), { color: fg }]}>{label}</Text></View>
      {showArrow ? (
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: off ? c.borderSubtle : c.bgCanvas, alignItems: 'center', justifyContent: 'center' }}>
          <Glyph name="arrowRight" color={off ? c.actionDisabledText : c.actionPrimaryBg} size={20} />
        </View>
      ) : null}
    </Pressable>
  );
}
