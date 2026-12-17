import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CutCorner } from '@/components/Cut';
import { Glyph } from '@/components/Glyph';
import { usePage } from '@/components/Page';
import { Text } from '@/components/Text';
import { AnimatedPressable, usePress } from '@/lib/press';
import { useTheme } from '@/lib/theme';

/** Small line icons for the Profile rows, drawn like the tab icons: square joins and caps. */
export function RowIcon({ name, color, size = 20 }: { name: 'bell' | 'spark' | 'bubble'; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="miter" strokeLinecap="square" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === 'bell' ? <Path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4" /> : name === 'bubble' ? <Path d="M4 5h16v11H10l-4 4v-4H4zM9 10.5h6" /> : <Path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z" />}
    </Svg>
  );
}

/** One setting as a soft row: a chamfered tile with an icon, the title and its current value, and a chevron. */
export function Row({ tile, icon, title, value, onPress, label, hint }: { tile: string; icon: ReactNode; title: string; value?: string | null; onPress: () => void; label?: string; hint?: string }) {
  const { c } = useTheme();
  const page = usePage();
  const press = usePress(0.985);
  return (
    <AnimatedPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      style={[{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: page.ring }, press.scale]}>
      <View style={{ width: 40, height: 40, borderRadius: 12, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: tile, alignItems: 'center', justifyContent: 'center' }}>
        {icon}
        <CutCorner size={10} color={c.bgRaised} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontFamily: 'DMSans_700Bold' }}>{title}</Text>
        {value ? <Text variant="small" tone="textSecondary" numberOfLines={2}>{value}</Text> : null}
      </View>
      <Glyph name="chevronRight" color={c.textPrimary} size={18} />
    </AnimatedPressable>
  );
}
