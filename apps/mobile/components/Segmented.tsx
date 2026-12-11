import { Pressable, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

/** Two or three views of the same thing, in one pill. The chosen segment is a filled Ink pill. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { c, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ height: 48, padding: 4, flexDirection: 'row', gap: 4, borderRadius: radius.pill, backgroundColor: c.bgSunken }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} hitSlop={{ top: 0, bottom: 0 }}
            style={{ flex: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.actionPrimaryBg : 'transparent' }}>
            <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
