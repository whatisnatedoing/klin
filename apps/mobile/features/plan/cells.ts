/** The most cells a meter ever shows. A long list is shown as the same eight, filled in proportion. */
export const METER_CELLS = 8;

/** How many of the cells are filled: at least one once anything is done, never all of them until everything is. */
export function filledCells(done: number, total: number, cells = METER_CELLS): number {
  if (total <= 0 || done <= 0) return 0;
  if (done >= total) return cells;
  return Math.min(cells - 1, Math.max(1, Math.round((done / total) * cells)));
}
