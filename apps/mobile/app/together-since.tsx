import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { toIsoDate } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { setTogetherSince } from '@/features/home/api';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function TogetherSince() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mySpace, refresh } = useSession();
  const [y0, m0, d0] = (mySpace?.startedOn ?? '').split('-');
  const [d, setD] = useState(d0 ? String(Number(d0)) : '');
  const [m, setM] = useState(m0 ? String(Number(m0)) : '');
  const [y, setY] = useState(y0 ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digits = (set: (v: string) => void, max: number) => (v: string) => { setError(null); set(v.replace(/\D/g, '').slice(0, max)); };

  const save = async (iso: string | null) => {
    if (!mySpace) return;
    setBusy(true); setError(null);
    const { error: err } = await setTogetherSince(mySpace.id, iso);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await refresh();
    setBusy(false);
    router.back();
  };

  const submit = () => {
    const iso = toIsoDate({ day: Number(d), month: Number(m), year: Number(y) });
    if (!iso) return setError('Enter a real date that has already happened, like 14 / 02 / 2022.');
    void save(iso);
  };

  return (
    <Screen footer={<><Button label="Save" onPress={submit} busy={busy} />{mySpace?.startedOn ? <Button label="Remove the date" kind="quiet" onPress={() => void save(null)} disabled={busy} /> : null}<Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">When did you get together?</Text>
        <Text tone="textSecondary">Either of you can change this, and you will both see the same date.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={digits(setD, 2)} keyboardType="number-pad" maxLength={2} placeholder="DD" /></View>
        <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={digits(setM, 2)} keyboardType="number-pad" maxLength={2} placeholder="MM" /></View>
        <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={digits(setY, 4)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" /></View>
      </View>
    </Screen>
  );
}
