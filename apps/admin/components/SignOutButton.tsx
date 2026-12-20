import { signOut } from '@/app/actions/auth';

export function SignOutButton({ className = 'btn btn-secondary btn-sm' }: { className?: string }) {
  return (
    <form action={signOut}>
      <button type="submit" className={className}>Sign out</button>
    </form>
  );
}
