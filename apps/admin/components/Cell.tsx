import type { ReactNode } from 'react';

/** A chamfered card: hairline frame, paper body. `tone` swaps in a brand tint. */
export function Cell({ children, tone, className = '', bodyClassName = 'p-5' }: { children: ReactNode; tone?: 'rose' | 'terracotta' | 'sage'; className?: string; bodyClassName?: string }) {
  return (
    <div className={`cell-frame ${className}`} data-tone={tone}>
      <div className={`cell-body ${bodyClassName}`}>{children}</div>
    </div>
  );
}
