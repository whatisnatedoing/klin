/** Nested cut-corner outlines growing out of the bottom-right corner. Decorative; draw it inside an element with overflow hidden. */
export function Rings({ stroke = '#F6EDE7', opacity = 0.12, rings = 6, step = 44, className = '' }: { stroke?: string; opacity?: number; rings?: number; step?: number; className?: string }) {
  const size = step * (rings + 1);
  const paths = Array.from({ length: rings }, (_, i) => {
    const s = step * (i + 1), c = s * 0.28, a = size - s;
    return `M${a},${a} L${size - c},${a} L${size},${a + c} L${size},${size} L${a},${size} Z`;
  });
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={`pointer-events-none absolute ${className}`} style={{ right: -step * 0.5, bottom: -step * 0.5 }}>
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke={stroke} strokeOpacity={opacity} strokeWidth={1.5} strokeLinejoin="round" />)}
    </svg>
  );
}
