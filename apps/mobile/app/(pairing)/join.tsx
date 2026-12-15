import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { extractInviteCode } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { StepBand } from '@/features/onboarding/StepBand';

export default function Join() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const next = (raw = value) => {
    const code = extractInviteCode(raw);
    if (!code) return setError('That does not look like a Klin code. It has 10 letters and numbers, like K7M2P 9XQTA.');
    router.push({ pathname: '/review', params: { code } });
  };
  const paste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text) { setValue(text.slice(0, 80)); next(text); }
  };

  return (
    <Screen
      band={<StepBand title="Enter your partner's code" lead={'They can find it in Klin under "Invite my partner". You can paste the whole message they sent.'} />}
      footer={<Button label="Continue" arrow onPress={() => next()} />}
    >
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Code" value={value} onChangeText={(v) => { setValue(v); setError(null); }} autoCapitalize="characters" autoCorrect={false} autoFocus placeholder="K7M2P 9XQTA" returnKeyType="go" onSubmitEditing={() => next()} />
      <Button label="Paste from clipboard" kind="secondary" onPress={paste} />
    </Screen>
  );
}
