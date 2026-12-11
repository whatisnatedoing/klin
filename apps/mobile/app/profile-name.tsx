import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { firstName } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { updateName } from '@/features/profile/api';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function ProfileName() {
  const router = useRouter();
  const { space } = useTheme();
  const { profile, session, refresh } = useSession();
  const [name, setName] = useState(profile?.first_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const parsed = firstName.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter the name you go by.');
    if (!session) return;
    setBusy(true); setError(null);
    const { error: err } = await updateName(session.user.id, parsed.data);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await refresh();
    setBusy(false);
    router.back();
  };
  const submit = () => { void save(); };

  return (
    <Screen footer={<><Button label="Save" onPress={submit} busy={busy} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Your name</Text>
        <Text tone="textSecondary">Your partner sees this name. A first name or a nickname is fine.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Name" value={name} onChangeText={(v) => { setError(null); setName(v); }} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" returnKeyType="done" onSubmitEditing={submit} maxLength={50} />
    </Screen>
  );
}
