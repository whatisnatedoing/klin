import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Display } from './Display';
import { Glyph } from './Glyph';
import { RoundButton } from './RoundButton';
import { Text } from './Text';
import { Hero } from '@/features/home/Hero';

/** A small cream outlined pill for the dark band: a sideways move like "Timeline" beside "Milestones". 44 points tall. */
export function BandLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: 'rgba(246,237,231,0.14)', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
      <Text variant="small" style={{ color: '#F6EDE7', fontFamily: 'DMSans_500Medium' }}>{label}</Text>
    </Pressable>
  );
}

/**
 * The Ink top of an inner screen: back on the left, up to two actions on the right, the title in Cream, and one short line under it if it is needed.
 * The same family as Home, Chat and sign-in.
 */
export function Band({ title, lead, onBack, right }: { title: string; lead?: string | null; onBack?: () => void; right?: ReactNode }) {
  const router = useRouter();
  const focused = useIsFocused();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/home')));
  return (
    <Hero>
      {focused ? <StatusBar style="light" /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <RoundButton label="Back" kind="glass" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
      </View>
      <View style={{ marginTop: 18, gap: 6 }}>
        <Display size={40} accessibilityRole="header" style={{ color: '#F6EDE7' }}>{title}</Display>
        {lead ? <Text style={{ color: 'rgba(246,237,231,0.72)' }}>{lead}</Text> : null}
      </View>
    </Hero>
  );
}
