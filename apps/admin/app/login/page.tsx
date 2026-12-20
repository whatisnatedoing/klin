import type { Metadata } from 'next';
import { AuthShell } from '@/components/AuthShell';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <AuthShell title="Sign in" lede="Use the email and password for your admin account. You will be asked for your authenticator code next.">
      <LoginForm />
    </AuthShell>
  );
}
