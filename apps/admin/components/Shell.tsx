import type { ReactNode } from 'react';
import type { Admin } from '@/lib/session';
import { navFor, ROLE_LABEL } from '@/lib/nav';
import { Wordmark } from './Logo';
import { NavLinks } from './NavLinks';
import { SignOutButton } from './SignOutButton';

/** Ink sidebar on desktop, an Ink top bar with a scrolling row of links on a phone. The links are only the areas this role may open. */
export function Shell({ admin, children }: { admin: Admin; children: ReactNode }) {
  const items = navFor(admin.role);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <header className="sticky top-0 z-30 bg-bg-inverse text-text-inverse lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Wordmark className="h-7 w-auto" />
          <SignOutButton className="btn btn-sm border-[#4A4550] text-text-inverse hover:bg-[#fff]/5" />
        </div>
        <nav aria-label="Main"><NavLinks items={items} orientation="top" /></nav>
      </header>

      <aside className="hidden bg-bg-inverse text-text-inverse lg:flex lg:flex-col">
        <div className="sticky top-0 flex h-dvh flex-col px-4 py-6">
          <div className="px-3">
            <Wordmark className="h-9 w-auto" />
            <p className="t-eyebrow mt-2" style={{ color: 'var(--rose-fill)' }}>Admin</p>
          </div>
          <nav aria-label="Main" className="mt-9 flex-1"><NavLinks items={items} orientation="side" /></nav>
          <div className="border-t px-3 pt-4" style={{ borderColor: 'var(--ink-line)' }}>
            <p className="truncate text-sm font-medium text-text-inverse" title={admin.email}>{admin.email}</p>
            <p className="mb-3 text-xs" style={{ color: '#BDB4B8' }}>{ROLE_LABEL[admin.role]}</p>
            <SignOutButton className="btn btn-sm w-full border-[#4A4550] text-text-inverse hover:bg-[#fff]/5" />
          </div>
        </div>
      </aside>

      <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
