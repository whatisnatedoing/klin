'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Wordmark } from './Logo';
import { ArrowDot } from './ArrowDot';
import { ThemeToggle } from './ThemeToggle';
import { nav, primaryCta } from '@/lib/site';

const CTA = { label: primaryCta().label, href: '/#download' };

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const path = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="site-header" data-scrolled={scrolled || open}>
      <div className="header-pill flex h-[3.75rem] items-center justify-between pl-6 pr-2 md:h-16">
        <Link href="/" aria-label="Klin, home" className="block text-text-primary">
          <Wordmark className="h-9 w-auto md:h-10" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="nav-link" aria-current={path === n.href ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
          <ThemeToggle />
          <Link href={CTA.href} className="btn btn-primary btn-go min-h-12">
            {CTA.label}<ArrowDot />
          </Link>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            ref={btn}
            type="button"
            className="btn btn-secondary min-h-11 px-5"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Main" className="card absolute inset-x-4 top-full mt-2 !rounded-hero md:hidden">
          <ul className="flex flex-col px-5 py-2">
            {nav.map((n) => (
              <li key={n.href} className="border-b border-border-subtle last:border-0">
                <Link href={n.href} onClick={() => setOpen(false)} className="block py-4 text-xl no-underline">
                  {n.label}
                </Link>
              </li>
            ))}
            <li className="py-4">
              <Link href={CTA.href} onClick={() => setOpen(false)} className="btn btn-primary btn-go w-full !bg-action-primary-bg !text-action-primary-text">
                {CTA.label}<ArrowDot />
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
