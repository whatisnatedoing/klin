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

/** A time you can move in half-hour steps, round the clock. Plain buttons, so it works with a screen reader and needs no picker. */
export function TimeStepper({ label, minutes, text, onStep, disabled }: { label: string; minutes: number; text: string; onStep: (dir: 1 | -1) => void; disabled?: boolean }) {
  const { c, space, radius } = useTheme();
  const btn = (dir: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${dir === 1 ? 'Later' : 'Earlier'}, ${label}`} disabled={disabled} onPress={() => onStep(dir)} hitSlop={4}
      style={{ width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bgSunken, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 22, lineHeight: 26 }}>{dir === 1 ? '+' : '−'}</Text>
    </Pressable>
  );
  return (
    <View accessible={false} style={{ minHeight: 60, paddingHorizontal: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <Text style={{ flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 16 }}>{label}</Text>
      {btn(-1)}
      <Text accessibilityLabel={`${label} ${text}`} accessibilityLiveRegion="polite" style={{ minWidth: 84, textAlign: 'center', fontFamily: 'DMSans_500Medium', fontSize: 16 }}>{text}</Text>
      {btn(1)}
    </View>
  );
}
