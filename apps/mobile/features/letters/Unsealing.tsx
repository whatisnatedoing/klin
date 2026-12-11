import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Monogram } from '@/components/Monogram';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { useReduceMotion } from '@/features/daily/Notes';
import { useTheme } from '@/lib/theme';
import { useWashes } from './washes';

/**
 * A letter that has arrived and not been opened. It shows who it is from and when, never a word of it. Opening it is one slow moment:
 * the seal lets go and the paper settles. With reduced motion it simply opens.
 */
export function Sealed({ from, when, onOpen }: { from: string; when: string; onOpen: () => void }) {
  const { c, space } = useTheme();
  const wash = useWashes();
  return (
    <View style={{ gap: space[5] }}>
      <Cell fill={wash.fill} washes={wash.washes} ring={false} cut={40} radius={28} padding={space[6]} style={{ minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: space[4] }}>
        <View accessible accessibilityLabel={`A letter from ${from}. ${when}.`} style={{ alignItems: 'center', gap: space[4] }}>
          <Pip w={104} h={82} fill={c.roseFill} ring={c.terracottaFill} cut={28} r={16} ringWidth={2}>
            <Monogram name={from} tone="terracotta" size={48} />
          </Pip>
          <Display size={30} accessibilityRole="text" style={{ textAlign: 'center' }}>A letter from {from}</Display>
          <Text variant="small" tone="textOnGlow" style={{ textAlign: 'center' }}>{when}</Text>
        </View>
      </Cell>
      <Button label="Open the letter" arrow onPress={onOpen} />
    </View>
  );
}

/** The words, arriving: a slow fade and a small settle, once, the first time. Still when `play` is false or motion is reduced. */
export function Arriving({ play, onDone, children }: { play: boolean; onDone: () => void; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const go = play && !reduce;
  const p = useRef(new Animated.Value(go ? 0 : 1)).current;
  useEffect(() => {
    if (!play) return;
    if (reduce) { onDone(); return; }
    const a = Animated.timing(p, { toValue: 1, duration: 900, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start(({ finished }) => { if (finished) onDone(); });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, reduce]);
  return <Animated.View style={{ opacity: p, transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}
