import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Cells inside cells: nested cut-corner outlines coming out of a corner, as a quiet pattern on a colour block.
 * Draw it as the first child of a cell with `overflow: hidden`, so the outer rings are cropped by the cell.
 */
export function Rings({ color, corner = 'br', rings = 5, step = 30, opacity = 0.16 }: { color: string; corner?: 'br' | 'bl'; rings?: number; step?: number; opacity?: number }) {
  const size = step * (rings + 1);
  const paths = Array.from({ length: rings }, (_, i) => {
    const s = step * (i + 1), c = s * 0.28, a = size - s;
    // A square with its top right cut, growing from the bottom right corner of the box.
    return `M${a},${a} L${size - c},${a} L${size},${a + c} L${size},${size} L${a},${size} Z`;
  });
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Svg width={size} height={size} style={{ position: 'absolute', bottom: -step * 0.6, ...(corner === 'br' ? { right: -step * 0.6 } : { left: -step * 0.6, transform: [{ scaleX: -1 }] }) }}>
        {paths.map((d, i) => <Path key={i} d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={1.5} strokeLinejoin="round" />)}
      </Svg>
    </View>
  );
}
