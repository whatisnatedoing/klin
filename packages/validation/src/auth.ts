import { z } from 'zod';

// These mirror supabase/config.toml: minimum_password_length = 10, password_requirements = lower_upper_letters_digits.
// 72 is the longest password Supabase's bcrypt accepts. If config.toml changes, change this and its test together.
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72;

export const email = z.string().trim().toLowerCase().min(1, 'Enter your email.').max(254, 'That email is too long.').pipe(z.email('Enter a valid email address.'));

export const password = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`)
  .regex(/[a-z]/, 'Add a lowercase letter.')
  .regex(/[A-Z]/, 'Add a capital letter.')
  .regex(/[0-9]/, 'Add a number.');

/** Which of the password rules are met, for the checklist under the field. Never blocks on its own. */
export function passwordChecks(value: string) {
  return [
    { id: 'length', label: `${PASSWORD_MIN} or more characters`, met: value.length >= PASSWORD_MIN },
    { id: 'lower', label: 'A lowercase letter', met: /[a-z]/.test(value) },
    { id: 'upper', label: 'A capital letter', met: /[A-Z]/.test(value) },
    { id: 'digit', label: 'A number', met: /[0-9]/.test(value) },
  ] as const;
}

export const registerSchema = z.object({ email, password });
export type RegisterInput = z.infer<typeof registerSchema>;

/** Signing in never explains password rules: an old password may predate them. It only needs something to send. */
export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password.').max(PASSWORD_MAX) });
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotSchema = z.object({ email });

/** The six digit code in the confirmation and recovery emails (supabase/templates). */
export const otpCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code from the email.');

export const resetSchema = z
  .object({ code: otpCode, password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords do not match.' });
