import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/AuthShell';
import { SignOutButton } from '@/components/SignOutButton';
import { createSupabaseServer } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Not an admin' };

export default async function NotAdminPage() {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return (
    <AuthShell title="This account isn't an admin">
      <p className="text-text-secondary">
        {user.email ? <>You are signed in as <strong className="font-medium text-text-primary">{user.email}</strong>, but that</> : <>That</>} account has no active admin role. If you should have access, ask a super admin.
      </p>
      <div className="mt-6"><SignOutButton className="btn btn-primary" /></div>
    </AuthShell>
  );
}
