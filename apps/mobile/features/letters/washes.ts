import type { Wash } from '@/components/Cell';
import { useTheme } from '@/lib/theme';

/** The soft brand-colour patches for a wash cell, in this mode's stops. `soft` quietens it for rows in a list. */
export function useWashes(soft = false): { fill: string; washes: Wash[] } {
  const { glow, dark } = useTheme();
  const k = soft ? 0.55 : 1;
  const night = dark ? 0.9 : 1;
  return {
    fill: glow.base,
    washes: [
      { x: 0.22, y: 0.28, rx: 0.62, ry: 0.72, color: glow.rose, opacity: night * k },
      { x: 0.86, y: 0.82, rx: 0.58, ry: 0.7, color: glow.terracotta, opacity: night * k },
      { x: 0.58, y: 0.42, rx: 0.46, ry: 0.52, color: glow.core, opacity: (dark ? 0.6 : 1) * k },
    ],
  };
}
