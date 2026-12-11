import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { firstName as firstNameSchema } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useDraft } from '@/features/onboarding/store';
import { useTheme } from '@/lib/theme';

export default function You() {
  const router = useRouter();
  const { space } = useTheme();
  const draft = useDraft();
  const [name, setName] = useState(draft.firstName);
  const [error, setError] = useState<string | undefined>();

  const next = () => {
    const parsed = firstNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    draft.set({ firstName: parsed.data });
    router.push('/birthday');
  };

  return (
    <Screen footer={<Button label="Continue" arrow onPress={next} />}>
      <View style={{ gap: space[2] }}>
        <Text variant="caption" tone="textSecondary">Step 1 of 3</Text>
        <Text variant="title1">What should we call you?</Text>
        <Text tone="textSecondary">Your partner will see this name. A first name or a nickname is fine.</Text>
      </View>
      <Field label="Your name" value={name} onChangeText={(v) => { setName(v); setError(undefined); }} error={error} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={50} autoFocus returnKeyType="next" onSubmitEditing={next} />
    </Screen>
  );
}
