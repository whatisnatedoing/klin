import type { Wash } from '@/components/Cell';
import { useTheme } from '@/lib/theme';

/** The fill for a letter cell: flat Soft Rose, or its dark tint at night. Same as the cells on the design canvas. `soft` is kept so callers need no change. */
export function useWashes(_soft = false): { fill: string; washes: Wash[] } {
  const { glow, dark } = useTheme();
  return { fill: dark ? '#3A2733' : glow.rose, washes: [] };
}
