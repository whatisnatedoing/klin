import { useState } from 'react';
import { View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { resetSchema } from '@klin/validation';
import { z } from 'zod';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { PasswordChecklist } from '@/components/PasswordChecklist';
import { AuthShell } from '@/components/AuthShell';
import { resetPassword } from '@/features/auth/api';
import { authMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

type Form = z.input<typeof resetSchema>;

export default function Reset() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const { space } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(resetSchema), defaultValues: { code: '', password: '', confirm: '' } });

  const onSubmit = handleSubmit(async ({ code, password }) => {
    setError(null);
    const res = await resetPassword(email, code, password);
    if (!res.ok) setError(authMessage(res.error));
    // On success they are signed in with the new password and the app moves on by itself.
  });
  const submit = () => { void onSubmit(); };

  return (
    <AuthShell title="Choose a new password" lead={`Enter the code we sent to ${email}, then your new password.`} footer={<Button label="Save new password" arrow onPress={submit} busy={isSubmitting} />}>
      {error ? <Notice>{error}</Notice> : null}
      <Controller control={control} name="code" render={({ field }) => (
        <Field label="Code" value={field.value} onChangeText={(v) => field.onChange(v.replace(/\D/g, '').slice(0, 6))} error={errors.code?.message} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
      )} />
      <Controller control={control} name="password" render={({ field }) => (
        <View style={{ gap: space[3] }}>
          <Field label="New password" secure icon="lock" value={field.value} onChangeText={field.onChange} error={errors.password?.message} autoComplete="new-password" textContentType="newPassword" />
          <PasswordChecklist value={watch('password')} />
        </View>
      )} />
      <Controller control={control} name="confirm" render={({ field }) => (
        <Field label="Repeat the new password" secure icon="lock" value={field.value} onChangeText={field.onChange} error={errors.confirm?.message} autoComplete="new-password" textContentType="newPassword" />
      )} />
    </AuthShell>
  );
}
