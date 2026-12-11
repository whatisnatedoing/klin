import { Field } from '@/components/Field';

/** The password box on the screens that cannot be undone. The database only accepts them after a sign-in in the last 10 minutes. */
export function ConfirmPassword({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return <Field label="Confirm with your password" secure value={value} onChangeText={onChange} error={error} autoComplete="current-password" textContentType="password" />;
}
