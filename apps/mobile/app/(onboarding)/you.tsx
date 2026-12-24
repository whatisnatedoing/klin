import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { firstName as firstNameSchema } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Monogram } from '@/components/Monogram';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { pickAvatar } from '@/features/profile/api';
import { useTheme } from '@/lib/theme';
import { StepBand } from '@/features/onboarding/StepBand';
import { useDraft } from '@/features/onboarding/store';

export default function You() {
  const router = useRouter();
  const draft = useDraft();
  const [name, setName] = useState(draft.firstName);
  const [error, setError] = useState<string | undefined>();
  const { c, space } = useTheme();
  const [photoError, setPhotoError] = useState(false);

  const choosePhoto = async () => {
    setPhotoError(false);
    const r = await pickAvatar();
    if (r.ok) draft.set({ photoUri: r.uri });
    else if (r.reason === 'failed') setPhotoError(true);
  };

  const next = () => {
    const parsed = firstNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    draft.set({ firstName: parsed.data });
    router.push('/birthday');
  };

  return (
    <Screen band={<StepBand title="What should we call you?" step={1} />} footer={<Button label="Continue" arrow onPress={next} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
        <Pressable accessibilityRole="button" accessibilityLabel={draft.photoUri ? 'Change your photo' : 'Add a photo'} onPress={() => { void choosePhoto(); }}>
          {draft.photoUri
            ? <Image source={{ uri: draft.photoUri }} accessibilityIgnoresInvertColors style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.bgSunken }} />
            : <Monogram name={name || null} tone="rose" size={64} />}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">A photo is optional</Text>
          <View style={{ flexDirection: 'row', gap: space[4] }}>
            <Pressable accessibilityRole="button" onPress={() => { void choosePhoto(); }} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text variant="small" style={{ textDecorationLine: 'underline' }}>{draft.photoUri ? 'Choose another' : 'Add a photo'}</Text>
            </Pressable>
            {draft.photoUri ? (
              <Pressable accessibilityRole="button" onPress={() => draft.set({ photoUri: null })} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text variant="small" style={{ textDecorationLine: 'underline' }}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
          {photoError ? <Text variant="small" tone="statusErrorText">That photo could not be used. Try another one.</Text> : null}
        </View>
      </View>
      <Field label="Your name" hint="Your partner will see this name. A first name or a nickname is fine." value={name} onChangeText={(v) => { setName(v); setError(undefined); }} error={error} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={50} autoFocus returnKeyType="next" onSubmitEditing={next} />
    </Screen>
  );
}
