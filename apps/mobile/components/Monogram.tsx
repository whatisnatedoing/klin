import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { initial } from '@/features/home/together';
import { Text } from './Text';

/** A person's initial in a circle of brand colour. Used until profile photos exist. */
export function Monogram({ name, tone, size = 64 }: { name: string | null | undefined; tone: 'rose' | 'terracotta'; size?: number }) {
  const { c } = useTheme();
  const bg = tone === 'rose' ? c.roseFill : c.terracottaFill;
  const fg = tone === 'rose' ? c.roseOnFill : c.terracottaOnFill;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="body" style={{ color: fg, fontFamily: 'DMSans_700Bold', fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.5) }}>{initial(name)}</Text>
    </View>
  );
}
