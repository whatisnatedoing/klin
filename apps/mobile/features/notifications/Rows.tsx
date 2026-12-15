import { Pressable, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';

/** A labelled on/off row. The whole row is the button, the switch is for show. */
export function SwitchRow({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c, space } = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked: value, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(!value)}
      style={{ minHeight: 64, paddingVertical: space[4], paddingHorizontal: space[4], flexDirection: 'row', alignItems: 'center', gap: space[4], opacity: disabled ? 0.5 : 1 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{label}</Text>
        {hint ? <Text variant="small" tone="textSecondary">{hint}</Text> : null}
      </View>
      <Switch value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: c.actionPrimaryBg, false: c.borderStrong }} thumbColor={value ? c.actionPrimaryText : '#FFFFFF'} accessibilityElementsHidden importantForAccessibility="no" />
    </Pressable>
  );
}
