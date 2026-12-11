import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

/** A message that stays on the page: what happened and what to do. Errors are never vague and never apologise. */
export function Notice({ kind = 'error', children }: { kind?: 'error' | 'info' | 'success'; children: string }) {
  const { c, radius, space } = useTheme();
  const bg = kind === 'error' ? c.statusErrorBg : kind === 'success' ? c.statusSuccessBg : c.bgSunken;
  const fg = kind === 'error' ? 'statusErrorText' : kind === 'success' ? 'statusSuccessText' : 'textPrimary';
  return (
    <View accessibilityRole={kind === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ backgroundColor: bg, borderRadius: radius.xl, padding: space[4] }}>
      <Text variant="small" tone={fg}>{children}</Text>
    </View>
  );
}
