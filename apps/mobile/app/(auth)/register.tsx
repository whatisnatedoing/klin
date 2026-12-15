import { useState } from 'react';
import { View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { registerSchema, type RegisterInput } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { AuthShell } from '@/components/AuthShell';
import { Text } from '@/components/Text';
import { signUp } from '@/features/auth/api';
import { authMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Register() {
  const router = useRouter();
  const { space } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const res = await signUp(email, password);
    if (!res.ok) return setError(authMessage(res.error));
    if (res.needsCode) router.push({ pathname: '/verify', params: { email, kind: 'signup' } });
  });
  const submit = () => { void onSubmit(); };

  return (
    <AuthShell
      title="Create your account"
      footer={
        <>
          <Button label="Create account" arrow onPress={submit} busy={isSubmitting} />
          <Button label="I already have an account" kind="quiet" onPress={() => router.replace('/login')} />
        </>
      }
    >
      {error ? <Notice>{error}</Notice> : null}
      <Controller control={control} name="email" render={({ field }) => (
        <Field label="Email" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.email?.message} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCorrect={false} returnKeyType="next" icon="mail" />
      )} />
      <Controller control={control} name="password" render={({ field }) => (
        <View style={{ gap: space[3] }}>
          <Field label="Password" secure icon="lock" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} autoComplete="new-password" textContentType="newPassword" returnKeyType="done" onSubmitEditing={submit} />
          <PasswordChecklist value={watch('password')} />
          {errors.password ? <Text variant="small" tone="statusErrorText">{errors.password.message}</Text> : null}
        </View>
      )} />
      <Text variant="small" tone="textSecondary">You need to be 18 or over to use Klin.</Text>
    </AuthShell>
  );
}
