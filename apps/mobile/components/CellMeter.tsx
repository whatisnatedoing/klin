import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { filledCells, METER_CELLS } from '@/features/plan/cells';
import { Pip } from './Pip';

/** Progress as a row of small cells. The words that say what it means go beside it, so this is hidden from screen readers. */
export function CellMeter({ done, total, cells = METER_CELLS, height = 26, gap = 5, filled, empty, width }: {
  done: number; total: number; cells?: number; height?: number; gap?: number; filled: string; empty: string;
  /** Fixed width of each cell. Leave out to share the row evenly. */
  width?: number;
}) {
  const [row, setRow] = useState(0);
  const n = total <= 0 ? 0 : Math.min(cells, Math.max(total, 1) > cells ? cells : Math.max(total, 1));
  const on = filledCells(done, total, n);
  if (n === 0) return null;
  const w = width ?? (row > 0 ? Math.floor((row - gap * (n - 1)) / n) : 0);
  const onLayout = (e: LayoutChangeEvent) => setRow(Math.round(e.nativeEvent.layout.width));
  return (
    <View onLayout={width ? undefined : onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap, height }}>
      {w > 0 ? Array.from({ length: n }, (_, i) => <Pip key={i} w={w} h={height} fill={i < on ? filled : empty} cut={Math.round(height * 0.34)} r={Math.round(height * 0.26)} />) : null}
    </View>
  );
}
