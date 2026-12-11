import type { ReactNode } from 'react';
import { Rings } from './Rings';

/** Shared frame for the simple editorial pages: a serif title, an optional lede and a readable column. */
export function PageShell({ title, lede, children, wide = false }: { title: string; lede?: string; children: ReactNode; wide?: boolean }) {
  return (
    <article>
      <header className="white white-head relative overflow-hidden pb-14 md:pb-20">
        <Rings rings={7} step={42} opacity={0.5} className="text-rose-fill" />
        <div className="wrap relative pt-6 md:pt-12">
          <h1 className="t-display max-w-[16ch] !text-[clamp(2.75rem,1.4rem+5vw,5.25rem)]">{title}</h1>
          {lede && <p className="t-lede mt-6 max-w-prose">{lede}</p>}
        </div>
      </header>
      <div className={`wrap pb-8 pt-14 md:pt-20 ${wide ? '' : ''}`}><div className={wide ? '' : 'max-w-prose'}>{children}</div></div>
    </article>
  );
}

export function Draft({ children }: { children: ReactNode }) {
  return (
    <aside role="note" className="mb-10 rounded-card border border-status-warning-text bg-status-warning-bg px-5 py-4 text-status-warning-text">
      <p className="t-small font-medium">{children}</p>
    </aside>
  );
}
