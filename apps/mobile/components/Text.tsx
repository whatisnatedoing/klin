import { Text as RNText, type TextProps } from 'react-native';
import { textStyle, useTheme } from '@/lib/theme';
import type { Colors } from '@klin/config/theme';

type Props = TextProps & {
  variant?: Parameters<typeof textStyle>[0];
  tone?: keyof Pick<Colors, 'textPrimary' | 'textSecondary' | 'textTertiary' | 'textInverse' | 'textOnGlow' | 'roseText' | 'statusErrorText' | 'statusSuccessText'>;
  center?: boolean;
};

export function Text({ variant = 'body', tone = 'textPrimary', center, style, ...rest }: Props) {
  const { c } = useTheme();
  return <RNText {...rest} style={[textStyle(variant), { color: c[tone] }, center && { textAlign: 'center' }, style]} />;
}
