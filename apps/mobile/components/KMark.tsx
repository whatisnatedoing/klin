import Svg, { Polygon } from 'react-native-svg';
import { useTheme } from '@/lib/theme';
import { K_CELLS, K_CHAMFER, K_SIZE } from '@/lib/brand-cells';

const pts = (x: number, y: number, w: number, h: number, k: number) =>
  [[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k], [x, y + k]].map(([a, b]) => `${a},${b}`).join(' ');

/** The k from the logo in the two brand colours: stem in rose, arms in terracotta. Decorative; the screen carries the words. */
export function KMark({ height = 96 }: { height?: number }) {
  const { c } = useTheme();
  const width = (height * K_SIZE.width) / K_SIZE.height;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${K_SIZE.width} ${K_SIZE.height}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {K_CELLS.map((cell) => (
        <Polygon key={`${cell.col}-${cell.row}`} points={pts(cell.x, cell.y, cell.w, cell.h, K_CHAMFER)} fill={cell.group === 0 ? c.roseFill : c.terracottaFill} />
      ))}
    </Svg>
  );
}
