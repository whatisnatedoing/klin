import { Pressable, ScrollView, View } from 'react-native';
import { CellMeter } from '@/components/CellMeter';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';

/** A row of single-choice chips that scrolls sideways. `all` adds a first chip that clears the choice. */
export function Chips<T extends string>({ label, options, value, onChange, all }: { label: string; options: { value: T; label: string }[]; value: T | 'all'; onChange: (v: T | 'all') => void; all?: string }) {
  const { c, space, radius } = useTheme();
  const items: { value: T | 'all'; label: string }[] = all ? [{ value: 'all', label: all }, ...options] : options;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} contentContainerStyle={{ gap: space[2], paddingRight: space[5] }} style={{ marginHorizontal: -space[5], paddingLeft: space[5] }}>
      {items.map((o) => {
        const on = value === o.value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.label} onPress={() => onChange(o.value)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{ height: 32, paddingHorizontal: 14, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: on ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: on ? c.actionPrimaryBg : c.bgRaised }}>
            <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Progress as eight small cells, with the words beside it, never a percentage. */
export function Meter({ done, total, line, onGlow }: { done: number; total: number; line: string; onGlow?: boolean }) {
  const { c, space } = useTheme();
  return (
    <View accessible accessibilityLabel={line} style={{ gap: space[2] }}>
      <CellMeter done={done} total={total} filled={c.roseFill} empty={onGlow ? 'rgba(23,21,28,0.12)' : c.bgSunken} />
      <Text variant="small" tone={onGlow ? 'textOnGlow' : 'textSecondary'}>{line}</Text>
    </View>
  );
}

/** The tick box beside an item: a small cell, big to hit, and it says what it will do. */
export function Tick({ done, label, onPress, disabled }: { done: boolean; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: done, disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={6}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Pip w={32} fill={done ? c.sageFill : c.bgRaised} ring={done ? undefined : c.borderStrong} cut={10} r={7}>
        {done ? <Glyph name="check" color={c.sageOnFill} size={16} /> : null}
      </Pip>
    </Pressable>
  );
}
