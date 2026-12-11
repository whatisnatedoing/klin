import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';

/**
 * Paints gradients over the whole box it sits in. It measures itself and gives the drawing exact pixel sizes,
 * so a box that grows after its first layout (text wrapping, safe areas, fonts loading) is always covered edge to edge.
 * Percentage sizes inside Svg were measured once and went stale on device, leaving the far corners bare.
 */
export function Paint({ render, style }: { render: (w: number, h: number) => ReactNode; style?: ViewStyle }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}>{render(size.w, size.h)}</Svg>
      ) : null}
    </View>
  );
}
