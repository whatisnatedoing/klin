import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Paint } from '@/components/Paint';
import { Rings } from '@/components/Rings';

const INK = '#1E1B24';

/** The dark top of Home: Ink with the brand's rose and terracotta glowing through it, rounded at the bottom. Goes up under the status bar. */
export function Hero({ children, compact }: { children: ReactNode; compact?: boolean }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: INK, borderBottomLeftRadius: compact ? 30 : 36, borderBottomRightRadius: compact ? 30 : 36, overflow: 'hidden', paddingTop: top + (compact ? 8 : 14), paddingHorizontal: 20, paddingBottom: compact ? 16 : 26 }}>
      <Paint render={(w, h) => (
        <>
          <Defs>
            <LinearGradient id="hg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#35242F" />
              <Stop offset="0.55" stopColor={INK} />
              <Stop offset="1" stopColor="#2A2023" />
            </LinearGradient>
            <RadialGradient id="hr" cx="0.95" cy="0.05" rx="1" ry="0.8" fx="0.95" fy="0.05"><Stop offset="0" stopColor="#F4B8C5" stopOpacity={0.3} /><Stop offset="1" stopColor="#F4B8C5" stopOpacity={0} /></RadialGradient>
            <RadialGradient id="ht" cx="0.05" cy="1" rx="0.9" ry="0.8" fx="0.05" fy="1"><Stop offset="0" stopColor="#E9A77E" stopOpacity={0.3} /><Stop offset="1" stopColor="#E9A77E" stopOpacity={0} /></RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#hg)" />
          <Rect x={0} y={0} width={w} height={h} fill="url(#hr)" />
          <Rect x={0} y={0} width={w} height={h} fill="url(#ht)" />
        </>
      )} />
      {compact ? null : <Rings color="#F6EDE7" opacity={0.07} step={34} rings={6} />}
      {children}
    </View>
  );
}
