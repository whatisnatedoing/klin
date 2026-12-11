import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

const K = 0.7071;

/**
 * The cut corner, drawn over a surface: a triangle in the colour behind it, so photos and glows are cut too.
 * With a ring it also draws the whole outline in one stroke, so the hairline turns along the diagonal exactly and stays one pixel all the way round.
 * `radius` is the surface's own corner radius (the top right has none; it is the cut).
 */
export function CutCorner({ size, color, ring, radius = 26 }: { size: number; color: string; ring?: string; radius?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  if (!ring) {
    return (
      <Svg width={size} height={size} style={{ position: 'absolute', top: 0, right: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Polygon points={`0,0 ${size},0 ${size},${size}`} fill={color} />
      </Svg>
    );
  }
  const w = box?.w ?? 0, h = box?.h ?? 0, r = radius, q = r - 0.5, d = 0.5 / K - 0.5;
  // Centre line of a one pixel stroke, half a pixel inside the edge; the diagonal is offset the same half pixel.
  const outline = `M${r},0.5 L${w - size - d},0.5 L${w - 0.5},${size + d} L${w - 0.5},${h - r} A${q},${q} 0 0 1 ${w - r},${h - 0.5} L${r},${h - 0.5} A${q},${q} 0 0 1 0.5,${h - r} L0.5,${r} A${q},${q} 0 0 1 ${r},0.5 Z`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((b) => (b && b.w === width && b.h === height ? b : { w: width, h: height })); }}>
      {box ? (
        <Svg width={w} height={h} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Polygon points={`${w - size},0 ${w},0 ${w},${size}`} fill={color} />
          <Path d={outline} fill="none" stroke={ring} strokeWidth={1} strokeLinejoin="miter" />
        </Svg>
      ) : null}
    </View>
  );
}
