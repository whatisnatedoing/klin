import type { Metadata } from 'next';
import { requireArea } from '@/lib/session';
import { canAccess } from '@/lib/nav';
import { PageHeader } from '@/components/PageHeader';
import { Forbidden } from '@/components/Placeholder';
import { UserLookup } from './UserLookup';

export const metadata: Metadata = { title: 'Users' };

export default async function UsersPage() {
  const { admin, allowed } = await requireArea('users');
  if (!allowed) return <Forbidden />;
  return (
    <>
      <PageHeader title="Users" lede="Look up one account by its exact email address or id. You see account facts only: nothing a person has written or shared." />
      <UserLookup canSeeSubscriptions={canAccess(admin.role, 'subscriptions')} />
    </>
  );
}
