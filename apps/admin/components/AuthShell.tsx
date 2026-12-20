import type { ReactNode } from 'react';
import { Wordmark } from './Logo';
import { Rings } from './Rings';

/** The sign-in surface: an Ink panel with the brand on one side, the form on cream on the other. Stacks on a phone. */
export function AuthShell({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="ink-band flex flex-col justify-between px-6 py-8 sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12">
        <Rings className="hidden sm:block" rings={7} step={56} opacity={0.11} />
        <div className="relative">
          <Wordmark className="h-9 w-auto text-text-inverse" />
          <p className="t-eyebrow mt-3" style={{ color: 'var(--rose-fill)' }}>Admin</p>
        </div>
        <div className="relative mt-10 max-w-md lg:mt-0">
          <p className="font-display text-[1.75rem] leading-[1.15] sm:text-4xl" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '-0.015em' }}>
            Looking after the place, not the people in it.
          </p>
          <p className="mt-4 text-[0.9375rem]" style={{ color: '#BDB4B8' }}>
            Reports, accounts and content. Nothing a couple has written or shared is ever shown here, and every action is recorded.
          </p>
        </div>
      </section>
      <section className="flex items-center px-6 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-[1.75rem] leading-tight">{title}</h1>
          {lede ? <p className="mt-2 text-text-secondary">{lede}</p> : null}
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
