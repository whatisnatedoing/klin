import { useState } from 'react';
import { View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { loginSchema, type LoginInput } from '@klin/validation';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { AuthShell } from '@/components/AuthShell';
import { resendSignupCode, signIn } from '@/features/auth/api';
import { authMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Login() {
  const router = useRouter();
  const { space } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const res = await signIn(email, password);
    if (res.ok) return;
    if (res.error.code === 'email_not_confirmed') {
      await resendSignupCode(email);
      return router.push({ pathname: '/verify', params: { email, kind: 'signup' } });
    }
    setError(authMessage(res.error));
  });
  const submit = () => { void onSubmit(); };

  return (
    <AuthShell
      title="Welcome back"
      back={false}
      footer={
        <>
          <Button label="Sign in" arrow onPress={submit} busy={isSubmitting} />
          <Button label="Create an account" kind="quiet" onPress={() => router.replace('/register')} />
        </>
      }
    >
      {error ? <Notice>{error}</Notice> : null}
      <Controller control={control} name="email" render={({ field }) => (
        <Field label="Email" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.email?.message} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCorrect={false} icon="mail" />
      )} />
      <View style={{ gap: space[2] }}>
        <Controller control={control} name="password" render={({ field }) => (
          <Field label="Password" secure icon="lock" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.password?.message} autoComplete="current-password" textContentType="password" returnKeyType="done" onSubmitEditing={submit} />
        )} />
        <Button label="Forgot your password?" kind="quiet" onPress={() => router.push('/forgot')} style={{ alignSelf: 'flex-start', paddingLeft: 4 }} />
      </View>
    </AuthShell>
  );
}
