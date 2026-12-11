import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { Cell } from '@/components/Cell';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Monogram } from '@/components/Monogram';
import { Text } from '@/components/Text';
import { timeLabel } from '@/features/chat/list';
import { useTheme } from '@/lib/theme';

/** Whether the phone asks for less motion. Everything that moves here has a still version. */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setReduce(v); }, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { live = false; sub.remove(); };
  }, []);
  return reduce;
}

/** One person's answer, set like a note in the display face so it reads as something said, not as a form field. */
export function Note({ name, tone, body, at, you }: { name: string | null; tone: 'rose' | 'terracotta'; body: string; at?: string; you?: boolean }) {
  const { space } = useTheme();
  return (
    <View accessible accessibilityLabel={`${you ? 'You' : name ?? 'Your partner'} wrote: ${body}`}>
      <Cell cut={30} radius={26} padding={space[5]} style={{ gap: space[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Monogram name={name} tone={tone} size={32} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>{you ? 'You' : name ?? 'Your partner'}</Text>
          {at ? <Text variant="caption" tone="textSecondary" style={{ marginRight: 14 }}>{timeLabel(at)}</Text> : null}
        </View>
        <Text variant="letter" selectable>{body}</Text>
      </Cell>
    </View>
  );
}

/** Your partner's answer before you can read it. Quiet while you write; breathes slowly while you wait. */
export function SealedNote({ name, answered, breathing }: { name: string; answered: boolean; breathing?: boolean }) {
  const { c, radius, space } = useTheme();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!breathing || reduce) { pulse.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.45, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathing, reduce, pulse]);
  return (
    <View accessible accessibilityLabel={answered ? `${name} has answered. You can read it once you have answered too.` : `${name} has not answered yet.`}
      style={{ borderRadius: radius.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, padding: space[5], flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: 96 }}>
      <Animated.View style={{ opacity: pulse }}>
        <Pip w={44} fill={answered ? c.terracottaFill : c.bgSunken} cut={14} r={10}>
          <Glyph name="lock" color={answered ? c.terracottaOnFill : c.textTertiary} size={20} />
        </Pip>
      </Animated.View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{answered ? `${name} has answered` : `${name} has not answered yet`}</Text>
        <Text variant="small" tone="textSecondary">{answered ? 'Yours unlocks theirs.' : 'You will see it here once you both have.'}</Text>
      </View>
    </View>
  );
}

/**
 * The moment both answers are in. On the first look the sealed note lifts and the words arrive; after that it is simply there.
 * With reduced motion it is simply there the first time too.
 */
export function RevealNote({ name, body, at, play, onDone }: { name: string; body: string; at?: string; play: boolean; onDone: () => void }) {
  const reduce = useReduceMotion();
  const go = play && !reduce;
  const p = useRef(new Animated.Value(go ? 0 : 1)).current;
  useEffect(() => {
    if (!play) return;
    if (reduce) { onDone(); return; }
    const a = Animated.timing(p, { toValue: 1, duration: 760, delay: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start(({ finished }) => { if (finished) onDone(); });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, reduce]);
  return (
    <View>
      <Animated.View style={{ opacity: p, transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }}>
        <Note name={name} tone="terracotta" body={body} at={at} />
      </Animated.View>
      {go ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: p.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
          <SealedNote name={name} answered />
        </Animated.View>
      ) : null}
    </View>
  );
}
