import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Pressable } from 'react-native';

let reduce = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce = v; }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { reduce = v; });

/** A soft press: the surface dips a little under the finger and springs back. Nothing moves for people who turned motion off. */
export function usePress(to = 0.97) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => () => v.stopAnimation(), [v]);
  const go = (n: number) => { if (!reduce) Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 38, bounciness: 7 }).start(); };
  return { scale: { transform: [{ scale: v }] }, onPressIn: () => go(to), onPressOut: () => go(1) };
}

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
