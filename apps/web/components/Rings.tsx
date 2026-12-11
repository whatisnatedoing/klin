/**
 * Nested chamfered outlines growing out of one corner: a quiet pattern for colour blocks and the dark hero.
 * Decorative only. The colour is the current text colour at a low opacity, so it works on every block.
 */
export function Rings({ corner = 'br', rings = 6, step = 34, opacity = 0.12, className = '' }: { corner?: 'br' | 'bl'; rings?: number; step?: number; opacity?: number; className?: string }) {
  const S = rings * step * 2;
  const paths = Array.from({ length: rings }, (_, i) => {
    const s = (i + 1) * step * 2;
    const c = s * 0.26;
    const x0 = S - s, y0 = S - s;
    // Open on the two edges that sit against the corner, so the rings read as growing out of it.
    return `M${x0} ${S} V${y0} H${S - c} L${S} ${y0 + c} V${S}`;
  });
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={S}
      height={S}
      viewBox={`0 0 ${S} ${S}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      className={`pointer-events-none absolute bottom-0 ${corner === 'br' ? 'right-0' : 'left-0 -scale-x-100'} ${className}`}
      style={{ opacity }}
    >
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
