import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import { glow } from '@klin/config/theme';

/**
 * The welcome screen's light: a halo and a soft orb, like a lamp left on in a dark room. Brand colours only, perfectly still.
 * Always the dark-mode glow, because the welcome screen is always Deep Ink.
 */
export function Orb({ width, height }: { width: number; height: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = glow.dark;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id={`${id}h`} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={g.rose} stopOpacity={0.28} />
            <Stop offset="0.55" stopColor={g.terracotta} stopOpacity={0.1} />
            <Stop offset="1" stopColor={g.base} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}o`} cx="50%" cy="68%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={g.core} stopOpacity={1} />
            <Stop offset="0.34" stopColor={g.rose} stopOpacity={1} />
            <Stop offset="0.6" stopColor={g.terracotta} stopOpacity={1} />
            <Stop offset="0.84" stopColor={g.sage} stopOpacity={0.9} />
            <Stop offset="1" stopColor={g.base} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={height * 0.37} rx={width * 0.54} ry={height * 0.31} fill={`url(#${id}h)`} />
        <Ellipse cx={width / 2} cy={height * 0.34} rx={width * 0.34} ry={height * 0.19} fill={`url(#${id}o)`} />
      </Svg>
    </View>
  );
}
