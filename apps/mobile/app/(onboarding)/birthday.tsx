import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { isAdult, toIsoDate } from '@klin/validation';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { StepBand } from '@/features/onboarding/StepBand';
import { useDraft } from '@/features/onboarding/store';
import { useTheme } from '@/lib/theme';

export default function Birthday() {
  const router = useRouter();
  const { c, space } = useTheme();
  const draft = useDraft();
  const [d, setD] = useState('');
  const [m, setM] = useState('');
  const [y, setY] = useState('');
  const [error, setError] = useState<string | null>(null);

  const next = () => {
    const iso = toIsoDate({ day: Number(d), month: Number(m), year: Number(y) });
    if (!iso) return setError('Enter a real date, like 14 / 02 / 1996.');
    if (!isAdult(iso)) return router.replace('/age-gate');
    draft.set({ birthday: iso });
    router.push('/consent');
  };
  const digits = (set: (v: string) => void, max: number) => (v: string) => { setError(null); set(v.replace(/\D/g, '').slice(0, max)); };

  return (
    <Screen band={<StepBand title="When is your birthday?" step={2} />} footer={<Button label="Continue" arrow onPress={next} />}>
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={digits(setD, 2)} keyboardType="number-pad" maxLength={2} placeholder="DD" autoComplete="birthdate-day" /></View>
        <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={digits(setM, 2)} keyboardType="number-pad" maxLength={2} placeholder="MM" autoComplete="birthdate-month" /></View>
        <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={digits(setY, 4)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" autoComplete="birthdate-year" /></View>
      </View>
      <Card tint={c.terracottaSubtle}>
        <Text>Klin is for people aged 18 and over, so we need to check. Only you can see your date of birth. Your partner cannot, and it cannot be changed later.</Text>
      </Card>
    </Screen>
  );
}
