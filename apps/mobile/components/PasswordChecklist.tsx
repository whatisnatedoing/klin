import { View } from 'react-native';
import { passwordChecks } from '@klin/validation';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

/** Shows which password rules are met as the person types. Words as well as a mark, so it never relies on colour alone. */
export function PasswordChecklist({ value }: { value: string }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[1] }} accessibilityLiveRegion="polite">
      {passwordChecks(value).map((c) => (
        <Text key={c.id} variant="small" tone={c.met ? 'statusSuccessText' : 'textSecondary'}>
          {c.met ? 'Done: ' : 'Needs: '}{c.label}
        </Text>
      ))}
    </View>
  );
}
