import { Pressable } from 'react-native';
import { Text } from '@/components/Text';

/** A quiet "Report" line for the foot of a detail screen. */
export function ReportLink({ label = 'Report', onPress }: { label?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
      <Text variant="small" tone="textSecondary" style={{ textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
}
