import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useId } from 'react';
import { useTheme } from '@/lib/theme';
import { AnimatedPressable, usePress } from '@/lib/press';
import { CutCorner } from './Cut';
import { Rings } from './Rings';
import { Paint } from './Paint';
import { usePage } from './Page';

/** Each wash reaches this much further than the size it is given, so the colour carries across the whole cell and no corner is left bare. */
const REACH = 1.8;

/** One soft patch of colour on a cell, in fractions of the cell's own size. Brand colours only; never animated. */
export type Wash = { x: number; y: number; rx: number; ry: number; color: string; opacity?: number };

type Props = {
  children?: ReactNode;
  /** The flat colour of the cell. */
  fill?: string;
  /** A hairline ring in the border colour. On by default for paper cells, off for coloured ones. */
  ring?: boolean;
  /** Size of the cut corner. */
  cut?: number;
  radius?: number;
  padding?: number;
  washes?: Wash[];
  /** A diagonal gradient that covers the whole cell, top left to bottom right. Washes sit on top of it. */
  gradient?: [string, string] | [string, string, string];
  /** The quiet nested outlines from the bottom right corner, as on the coloured cells of the design. */
  rings?: boolean;
  /** The colour behind the cell, which the cut corner is painted in. Defaults to the page. */
  behind?: string;
  onPress?: () => void;
  label?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The unit of the design: a surface with one chamfered corner, like the cells of the logo.
 * Flat. A hairline ring at most, and colour washes when it is meant to be the loud one on a screen.
 */
export function Cell({ children, fill, ring, cut = 34, radius = 26, padding = 20, washes, gradient, rings, behind, onPress, label, hint, style }: Props) {
  const { c, dark } = useTheme();
  const page = usePage();
  const press = usePress(0.975);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paper = fill === undefined;
  const showRing = ring ?? paper;
  const back = behind ?? page.color;
  const base: ViewStyle = {
    backgroundColor: fill ?? c.bgRaised, borderRadius: radius, borderTopRightRadius: 0, overflow: 'hidden', padding,
  };
  const inner = (
    <>
      {rings ? <Rings color={dark ? '#F6EDE7' : '#17151C'} opacity={dark ? 0.1 : 0.12} step={34} rings={5} /> : null}
      {(washes && washes.length > 0) || gradient ? (
        <Paint render={(w, h) => (
          <>
            <Defs>
              {gradient ? (
                <LinearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
                  {gradient.map((col, i) => <Stop key={i} offset={i / (gradient.length - 1)} stopColor={col} stopOpacity={1} />)}
                </LinearGradient>
              ) : null}
              {(washes ?? []).map((wash, i) => (
                <RadialGradient key={i} id={`${id}w${i}`} cx={wash.x} cy={wash.y} rx={wash.rx * REACH} ry={wash.ry * REACH} fx={wash.x} fy={wash.y} gradientUnits="objectBoundingBox">
                  <Stop offset="0" stopColor={wash.color} stopOpacity={wash.opacity ?? 1} />
                  <Stop offset="1" stopColor={wash.color} stopOpacity={0} />
                </RadialGradient>
              ))}
            </Defs>
            {gradient ? <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} /> : null}
            {(washes ?? []).map((_, i) => <Rect key={i} x={0} y={0} width={w} height={h} fill={`url(#${id}w${i})`} />)}
          </>
        )} />
      ) : null}
      {children}
      <CutCorner size={cut} color={back} radius={radius} ring={showRing ? page.ring : undefined} />
    </>
  );
  if (!onPress) return <View accessible={label ? true : undefined} accessibilityLabel={label} style={[base, style]}>{inner}</View>;
  return (
    <AnimatedPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[base, style, press.scale]}>
      {inner}
    </AnimatedPressable>
  );
}
