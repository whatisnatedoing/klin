import { Pressable } from 'react-native';
import { Text } from './Text';
import { useTheme } from '@/lib/theme';

/** A small outlined pill for a sideways move, like "Timeline" beside "Milestones". 44 points tall, so it is easy to hit. */
export function PillLink({ label, onPress, hint }: { label: string; onPress: () => void; hint?: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress}
      style={({ pressed }) => ({ height: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: c.textPrimary, backgroundColor: c.bgRaised, justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
      <Text variant="small" style={{ fontFamily: 'DMSans_500Medium' }}>{label}</Text>
    </Pressable>
  );
}
