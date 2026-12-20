'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/lib/nav';

export function NavLinks({ items, orientation }: { items: NavItem[]; orientation: 'side' | 'top' }) {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  return (
    <ul className={orientation === 'side' ? 'flex flex-col gap-1' : 'flex gap-1 overflow-x-auto px-3 pb-2'}>
      {items.map((i) => (
        <li key={i.key} className="shrink-0">
          <Link href={i.href} className="nav-link" aria-current={active(i.href) ? 'page' : undefined}>
            <span className="nav-dot" aria-hidden="true" />
            {i.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
