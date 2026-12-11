import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

const shape = (w: number, h: number, r: number, cut: number) =>
  `M${r} 0L${w - cut} 0L${w} ${cut}L${w} ${h}L0 ${h}L0 ${r}A${r} ${r} 0 0 1 ${r} 0Z`;

/**
 * A small cell: a chamfered square for ticks, meters and plates. Drawn as a path so it works on any colour.
 * With `ring` the outline is a stroke of that colour and the inside is `fill`.
 */
export function Pip({ w, h = w, fill, ring, cut, r, ringWidth = 1.5, children }: {
  w: number; h?: number; fill: string; ring?: string; cut?: number; r?: number; ringWidth?: number; children?: ReactNode;
}) {
  const m = Math.min(w, h);
  const cu = cut ?? Math.round(m * 0.3);
  const ra = r ?? Math.round(m * 0.22);
  const t = ringWidth;
  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ring ? (
          <>
            <Path d={shape(w, h, ra, cu)} fill={ring} />
            <G transform={`translate(${t} ${t})`}><Path d={shape(w - 2 * t, h - 2 * t, Math.max(0, ra - t), Math.max(0, cu - t))} fill={fill} /></G>
          </>
        ) : <Path d={shape(w, h, ra, cu)} fill={fill} />}
      </Svg>
      {children}
    </View>
  );
}
