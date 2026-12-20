import type { ReactNode } from 'react';

export function PageHeader({ title, lede, children }: { title: string; lede?: string; children?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.875rem] leading-tight sm:text-[2.125rem]">{title}</h1>
        {lede ? <p className="mt-1.5 max-w-xl text-text-secondary">{lede}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** A plain state: an empty list, an error, a page the role may not open. One sentence, optionally one action. */
export function Notice({ tone = 'note', title, children }: { tone?: 'note' | 'error'; title: string; children?: ReactNode }) {
  return (
    <div className={`callout ${tone === 'error' ? 'callout-error' : 'callout-note'}`} role={tone === 'error' ? 'alert' : undefined}>
      <p className="font-medium">{title}</p>
      {children ? <div className="mt-1 text-[0.9375rem]">{children}</div> : null}
    </div>
  );
}
