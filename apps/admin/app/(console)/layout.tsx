import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/session';
import { Shell } from '@/components/Shell';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return <Shell admin={admin}>{children}</Shell>;
}
