import { useState } from 'react';
import { Pressable, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import Svg, { Path } from 'react-native-svg';
import { Glyph } from '@/components/Glyph';
import { Orb } from '@/components/Orb';
import { Rings } from '@/components/Rings';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { ForceDark, useTheme } from '@/lib/theme';

const INK = '#17151C';
const CREAM = '#F6EDE7';
const ROSE = '#F4B8C5';
const TERRACOTTA = '#E9A77E';
const SAGE = '#8D9B85';

/** Always Deep Ink, in light mode too: the first thing anyone sees is a lamp left on in a dark room. */
export default function Welcome() {
  return <ForceDark><Body /></ForceDark>;
}

function Body() {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [h, setH] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height);
  return (
    <SafeAreaView onLayout={onLayout} style={{ flex: 1, backgroundColor: c.bgCanvas }} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      {h > 0 ? <Orb width={width} height={h} /> : null}
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 20 }}>
        <Wordmark width={104} color={CREAM} />

        {/* Four cells, in the brand's colours. Nothing to tap: it is only the first look of the app. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1, flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, gap: 10 }}>
            <Cell fill={ROSE} behind={c.bgCanvas} padding={0} style={{ flex: 1.7 }}>
              <Rings color={INK} opacity={0.14} step={28} rings={5} />
              <View style={{ flex: 1, padding: 18, justifyContent: 'flex-end' }}><Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round">
                <Path d="M12 20.5s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.5c0 5.8-7.5 10.4-7.5 10.4z" />
              </Svg></View>
            </Cell>
            <Cell fill={SAGE} behind={c.bgCanvas} padding={0} style={{ flex: 1 }}>
              <Rings color={INK} opacity={0.16} step={22} rings={4} corner="bl" />
            </Cell>
          </View>
          <View style={{ flex: 1, gap: 10, paddingTop: 28 }}>
            <Cell fill={TERRACOTTA} behind={c.bgCanvas} padding={0} style={{ flex: 1 }}>
              <Rings color={INK} opacity={0.14} step={22} rings={4} />
            </Cell>
            <Cell fill={CREAM} behind={c.bgCanvas} padding={0} style={{ flex: 1.7 }}>
              <View style={{ flex: 1, padding: 18, justifyContent: 'flex-end' }}>
                <View style={{ flexDirection: 'row' }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ROSE }} />
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: TERRACOTTA, marginLeft: -14 }} />
                </View>
              </View>
            </Cell>
          </View>
        </View>

        <Display size={44} accessibilityRole="header" style={{ color: CREAM }}>Love, in all the little things.</Display>

        <View style={{ gap: 4 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/register')}
            style={({ pressed }) => ({ minHeight: 60, borderRadius: 30, paddingLeft: 28, paddingRight: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: ROSE, opacity: pressed ? 0.88 : 1 })}
          >
            <Text style={{ color: INK, fontFamily: 'DMSans_700Bold', fontSize: 17 }}>Get started</Text>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="arrowRight" color={CREAM} size={20} />
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/login')} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: CREAM, fontFamily: 'DMSans_500Medium' }}>I already have an account</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
