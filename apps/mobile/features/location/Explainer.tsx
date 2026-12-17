import { View } from 'react-native';
import { Cell } from '@/components/Cell';
import { Rings } from '@/components/Rings';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';

const CREAM = '#F6EDE7';
const MUTED = '#BDB4B8';

/** What sharing means, in the words the consent is given against. Keep in step with the privacy policy and LOCATION_CONSENT_VERSION. */
export const FACTS = [
  'Only the two of you can see it, and only while you are both sharing.',
  'Klin keeps your latest position and nothing else. No history, no trail.',
  'It updates while Klin is open, and never in the background.',
  'A position with no update for 12 hours is hidden, then deleted.',
  'Stop sharing and it is deleted at once. It is also deleted if you leave the space or delete your account.',
  'The map picture comes from Apple Maps or Google Maps, which can see the area on screen.',
];

export function Explainer() {
  const { space, dark } = useTheme();
  return (
    <Cell fill={dark ? '#221F28' : '#1E1B24'} ring={dark} cut={34} radius={28} padding={18} label={`How sharing works. ${FACTS.join(' ')}`}>
      <Rings color={CREAM} opacity={0.08} step={44} rings={5} />
      <View style={{ gap: space[3], paddingVertical: space[2] }}>
        <Text variant="caption" style={{ color: MUTED }}>How it works</Text>
        {FACTS.map((f) => (
          <View key={f} style={{ flexDirection: 'row', gap: space[3] }}>
            <Text style={{ color: CREAM }} accessibilityElementsHidden importantForAccessibility="no">{'•'}</Text>
            <Text variant="small" style={{ color: CREAM, flex: 1 }}>{f}</Text>
          </View>
        ))}
      </View>
    </Cell>
  );
}
