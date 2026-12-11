import { View, Pressable } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

/** A row of single-choice pills that wraps. The chosen one gets a thicker border and a tint, so it never rests on colour alone. */
export function Choice<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; disabled?: boolean }) {
  const { c, radius, space } = useTheme();
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="small" tone="textSecondary">{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(o.value)}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space[5], borderRadius: radius.pill, borderWidth: on ? 2 : 1, borderColor: on ? c.borderFocus : c.borderStrong, backgroundColor: on ? c.roseSubtle : c.bgRaised, opacity: disabled ? 0.5 : 1 }}>
              <Text variant="small" style={{ fontFamily: on ? 'DMSans_500Medium' : 'DMSans_400Regular' }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
