import { useState } from 'react';
import { useRouter } from 'expo-router';
import { firstName as firstNameSchema } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { StepBand } from '@/features/onboarding/StepBand';
import { useDraft } from '@/features/onboarding/store';

export default function You() {
  const router = useRouter();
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
    <Screen band={<StepBand title="What should we call you?" step={1} />} footer={<Button label="Continue" arrow onPress={next} />}>
      <Field label="Your name" hint="Your partner will see this name. A first name or a nickname is fine." value={name} onChangeText={(v) => { setName(v); setError(undefined); }} error={error} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={50} autoFocus returnKeyType="next" onSubmitEditing={next} />
    </Screen>
  );
}
