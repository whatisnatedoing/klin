import type { CSSProperties } from 'react';

/** The full stop of the headline: it settles in after the words. */
export function SettlingDot({ delay = 0.5 }: { delay?: number }) {
  return (
    <span
      aria-hidden="true"
      className="settle ml-[0.04em] inline-block h-[0.17em] w-[0.17em] rounded-full bg-rose-fill align-baseline"
      style={{ '--rise-delay': `${delay}s` } as CSSProperties}
    />
  );
}
