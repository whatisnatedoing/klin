import { useId } from 'react';
import { View } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Paint } from '@/components/Paint';

/** A dark fade from the bottom of a photo, so a caption in Cream is always readable on it. Ink at 86%, 40%, then clear. */
export function Scrim({ height = '62%' }: { height?: number | `${number}%` }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
      <Paint render={(w, h) => (
        <>
          <Defs>
            <LinearGradient id={id} x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor="#17151C" stopOpacity={0.86} />
              <Stop offset="0.55" stopColor="#17151C" stopOpacity={0.4} />
              <Stop offset="1" stopColor="#17151C" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id})`} />
        </>
      )} />
    </View>
  );
}
