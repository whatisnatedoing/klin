import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { Hero } from '@/features/home/Hero';

const CREAM = '#F6EDE7';
const ROSE = '#F4B8C5';

/** One segment of the progress meter: a small cell with its top right corner cut. */
function Segment({ filled }: { filled: boolean }) {
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flex: 1, height: 14 }}>
      {w > 0 ? (
        <Svg width={w} height={14}>
          <Path d={`M5 0H${w - 5}L${w} 5V14H0V5Q0 0 5 0Z`} fill={filled ? ROSE : 'rgba(246,237,231,0.18)'} />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * The Ink top of the sign-up and pairing steps: a back button when there is somewhere to go back to, an optional "Step 1 of 3" chip,
 * the title in Cream, one short line under it, and for sign-up a three part meter.
 */
export function StepBand({ title, lead, step, of = 3, back = true }: { title: string; lead?: string | null; step?: number; of?: number; back?: boolean }) {
  const router = useRouter();
  const focused = useIsFocused();
  const canBack = back && router.canGoBack();
  return (
    <Hero>
      {focused ? <StatusBar style="light" /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        {canBack ? (
          <RoundButton label="Back" kind="glass" size={44} onPress={() => router.back()}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
        ) : <View />}
        {step ? (
          <View accessible accessibilityLabel={`Step ${step} of ${of}`} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(246,237,231,0.14)', justifyContent: 'center' }}>
            <Text variant="small" style={{ color: CREAM, fontFamily: 'DMSans_500Medium' }}>{`Step ${step} of ${of}`}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 14, gap: 6 }}>
        <Display size={34} accessibilityRole="header" style={{ color: CREAM }}>{title}</Display>
        {lead ? <Text style={{ color: 'rgba(246,237,231,0.72)' }}>{lead}</Text> : null}
      </View>
      {step ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 6, marginTop: 16 }}>
          {Array.from({ length: of }, (_, i) => <Segment key={i} filled={i < step} />)}
        </View>
      ) : null}
    </Hero>
  );
}
