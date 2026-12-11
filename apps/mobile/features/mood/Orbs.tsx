import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { brand } from '@klin/config/theme';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { MOODS, moodLabel, type MoodKey } from './state';

// Each feeling is one flat disc in a brand colour: warm and bright for the good days, quiet and dark for the heavy ones.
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

/** One feeling as a flat round disc. Decorative: the name next to it carries the meaning. */
export function MoodOrb({ mood, size, ring }: { mood: MoodKey; size: number; ring?: boolean }) {
  const { c, dark } = useTheme();
  const r = size / 2;
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={r} cy={r} r={r - (ring ? 3 : 0.5)} fill={MOOD_FILL[mood]} stroke={ring ? c.actionPrimaryBg : dark ? c.borderStrong : c.borderSubtle} strokeWidth={ring ? 3 : 1} />
      </Svg>
    </View>
  );
}

/** The eight feelings, four to a row. Choosing one shows an Ink ring round it; the name stays underneath. */
export function MoodPicker({ value, onChange }: { value: MoodKey | null; onChange: (m: MoodKey) => void }) {
  const { space } = useTheme();
  const rows = [MOODS.slice(0, 4), MOODS.slice(4)];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="How are you feeling" style={{ gap: space[4] }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space[2] }}>
          {row.map((m) => {
            const on = value === m.key;
            return (
              <Pressable key={m.key} accessibilityRole="radio" accessibilityLabel={`${m.label}. ${m.line}`} accessibilityState={{ selected: on }} onPress={() => onChange(m.key)}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: space[2], paddingVertical: space[2], opacity: pressed ? 0.8 : 1 })}>
                <MoodOrb mood={m.key} size={64} ring={on} />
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
