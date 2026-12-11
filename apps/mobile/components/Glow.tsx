import { useId, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

/**
 * The one soft light on a screen: brand colours only, built from radial gradients, perfectly still.
 * `cut` clips the top-right corner at 45 degrees, like the cells of the logo. Text on it uses textOnGlow or textPrimary.
 */
export function Glow({ children, radius = 28, cut = 40, tone, style, padding = 20 }: {
  children?: ReactNode; radius?: number; cut?: number; tone?: 'auto' | 'light' | 'dark'; style?: StyleProp<ViewStyle>; padding?: number;
}) {
  const { glow, dark } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 0.5 || Math.abs(height - box.h) > 0.5) setBox({ w: width, h: height });
  };
  const night = tone ? tone === 'dark' : dark;
  const { w, h } = box;
  const r = radius;
  const shape = `M${r} 0L${w - cut} 0L${w} ${cut}L${w} ${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}L${r} ${h}A${r} ${r} 0 0 1 0 ${h - r}L0 ${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  const blob = (name: string, cx: number, cy: number, rx: number, ry: number, color: string, opacity = 1) => (
    <RadialGradient key={name} id={`${id}${name}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy} gradientUnits="objectBoundingBox">
      <Stop offset="0" stopColor={color} stopOpacity={opacity} />
      <Stop offset="0.72" stopColor={color} stopOpacity={0} />
    </RadialGradient>
  );
  return (
    <View onLayout={onLayout} style={[{ overflow: 'hidden', borderRadius: radius, borderTopRightRadius: cut > 0 ? 0 : radius }, style]}>
      {w > 0 ? (
        <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Defs>
            <ClipPath id={`${id}clip`}><Path d={shape} /></ClipPath>
            {blob('a', 0.22, 0.28, 0.62, 0.72, glow.rose, night ? 0.9 : 1)}
            {blob('b', 0.86, 0.82, 0.58, 0.7, glow.terracotta, night ? 0.85 : 1)}
            {blob('c', 0.58, 0.42, 0.46, 0.52, glow.core, night ? 0.9 : 1)}
            {night ? blob('d', 0.08, 0.96, 0.6, 0.6, glow.sage, 0.75) : null}
          </Defs>
          <G clipPath={`url(#${id}clip)`}>
            <Rect x={0} y={0} width={w} height={h} fill={glow.base} />
            {night ? <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}d)`} /> : null}
            <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}a)`} />
            <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}b)`} />
            <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}c)`} opacity={night ? 0.7 : 1} />
          </G>
        </Svg>
      ) : null}
      <View style={{ padding }}>{children}</View>
    </View>
  );
}
