import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { cleanNickname, NICKNAME_MAX } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { setNickname } from '@/features/profile/api';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Nickname() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mySpace, session, refresh } = useSession();
  const [value, setValue] = useState(mySpace?.partnerNickname ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = mySpace?.partnerName ?? 'your partner';

  const save = async () => {
    const parsed = cleanNickname(value);
    if (!parsed.ok) return setError(parsed.message);
    if (!session || !mySpace) return;
    setBusy(true); setError(null);
    const { error: err } = await setNickname(session.user.id, mySpace.id, parsed.value);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await refresh();
    setBusy(false);
    router.back();
  };
  const submit = () => { void save(); };

  return (
    <Screen footer={<><Button label="Save" onPress={submit} busy={busy} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">What do you call {who}?</Text>
        <Text tone="textSecondary">Only you see this. {who === 'your partner' ? 'Your partner' : who} still sees their own name. Leave it blank to go back to their name.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Nickname" value={value} onChangeText={(v) => { setError(null); setValue(v); }} autoCapitalize="sentences" returnKeyType="done" onSubmitEditing={submit} maxLength={NICKNAME_MAX} />
    </Screen>
  );
}
