import { useId } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { brand } from '@klin/config/theme';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { MOODS, moodLabel, type MoodKey } from './state';

// Each feeling is one orb in a brand colour: warm and bright for the good days, quiet and dark for the heavy ones.
// Colour is never the only signal: every disc is shown with its name, and the heavy ones are the dark ones in both modes.
export const MOOD_FILL: Record<MoodKey, string> = {
  joyful: brand.terracotta,
  loved: brand.rose,
  calm: '#B9C4B1',
  okay: '#EFE3DA',
  tired: '#C9BBB6',
  stressed: '#B8643A',
  low: '#2B2832',
  overwhelmed: '#6B3A4C',
};

/** The fill lifted towards white, for the soft highlight on an orb. */
function lift(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v + (255 - v) * by);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, '0')).join('')}`;
}

/** One feeling as a round orb: its colour with a soft highlight, high on the left. Decorative: the name next to it carries the meaning. */
export function MoodOrb({ mood, size }: { mood: MoodKey; size: number }) {
  const { c, dark } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const r = size / 2;
  const fill = MOOD_FILL[mood];
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`${id}o`} cx="0.35" cy="0.3" rx="0.75" ry="0.75" fx="0.35" fy="0.3" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={lift(fill, mood === 'low' || mood === 'overwhelmed' ? 0.4 : 0.55)} stopOpacity={1} />
            <Stop offset="1" stopColor={fill} stopOpacity={1} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r - 0.5} fill={`url(#${id}o)`} stroke={dark ? c.borderStrong : c.borderSubtle} strokeWidth={1} />
      </Svg>
    </View>
  );
}

/** The eight feelings, four to a row. Choosing one rings it in Ink, a small gap out from the orb; the name goes bold underneath. */
export function MoodPicker({ value, onChange }: { value: MoodKey | null; onChange: (m: MoodKey) => void }) {
  const { c, space } = useTheme();
  const rows = [MOODS.slice(0, 4), MOODS.slice(4)];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="How are you feeling" style={{ gap: space[4] }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space[2] }}>
          {row.map((m) => {
            const on = value === m.key;
            return (
              <Pressable key={m.key} accessibilityRole="radio" accessibilityLabel={`${m.label}. ${m.line}`} accessibilityState={{ selected: on }} onPress={() => onChange(m.key)}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: space[1], opacity: pressed ? 0.8 : 1 })}>
                <View style={{ width: 62, height: 62, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ position: 'absolute', width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: c.actionPrimaryBg }} /> : null}
                  <MoodOrb mood={m.key} size={52} />
                </View>
                <Text variant="small" style={{ fontFamily: on ? 'DMSans_700Bold' : 'DMSans_400Regular' }} numberOfLines={1} adjustsFontSizeToFit>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** A small cell for a day in the history grid: the feeling's colour, or an empty outlined cell when nothing was written down. */
export function DayDot({ mood, size = 36 }: { mood: MoodKey | null; size?: number }) {
  const { c } = useTheme();
  if (!mood) return <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Pip w={size} fill={c.bgCanvas} ring={c.borderSubtle} ringWidth={1.5} /></View>;
  return <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Pip w={size} fill={MOOD_FILL[mood]} ring={c.borderSubtle} ringWidth={1} /></View>;
}

export const moodSpoken = (mood: MoodKey | null) => (mood ? moodLabel(mood) : 'No check-in');
