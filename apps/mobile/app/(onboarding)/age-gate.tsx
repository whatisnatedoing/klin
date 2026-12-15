import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { signOut } from '@/features/auth/api';
import { requestDeletion } from '@/features/account/api';
import { StepBand } from '@/features/onboarding/StepBand';
import { useDraft } from '@/features/onboarding/store';
import { GENERIC } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function AgeGate() {
  const { space } = useTheme();
  const reset = useDraft((s) => s.reset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true); setError(null);
    const res = await requestDeletion();
    setBusy(false);
    if (!res.ok) setError(GENERIC);
    else reset();
  };

  return (
    <Screen
      band={<StepBand title="Klin is for people aged 18 and over" back={false} />}
      footer={
        <>
          <Button label="Delete this sign-up" onPress={remove} busy={busy} />
          <Button label="Sign out" kind="quiet" onPress={() => { reset(); void signOut(); }} />
        </>
      }
    >
      <View style={{ gap: space[2] }}>
        <Text tone="textSecondary">We cannot set up an account for you. We have not saved your date of birth. If you would like, we will delete this sign-up and the email address you used.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
