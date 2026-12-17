import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { Row } from '@/features/profile/Row';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';
import { useLocationStatus } from './hooks';
import { deriveState, entryLine } from './state';

/** The state, for an entry point that only needs the words. Empty until it is known, and for someone with no active space. */
export function useEntryLine(): string | null {
  const { space } = useSession();
  const active = space?.status === 'active';
  const q = useLocationStatus(active);
  if (!active || !q.data) return null;
  return entryLine(deriveState(q.data), space?.partnerNickname ?? space?.partnerName ?? 'your partner');
}

/** A card for the Distance screen: the way into "Where we are". Never shows a position. */
export function WhereWeAreCard() {
  const router = useRouter();
  const { c } = useTheme();
  const { space } = useSession();
  const line = useEntryLine();
  if (space?.status !== 'active') return null;
  return (
    <Card padding={0} label={`Where we are. ${line ?? 'Share where you are, only with each other'}`} hint="Opens the map" onPress={() => router.push('/location')} style={{ borderRadius: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
        <Pip w={40} fill={c.sageFill} cut={10} r={12}><PinIcon color={'#17151C'} /></Pip>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="text" style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>Where we are</Text>
          <Text variant="small" tone="textSecondary" numberOfLines={2}>{line ?? 'Share where you are, only with each other'}</Text>
        </View>
        <Glyph name="chevronRight" color={c.textPrimary} size={18} />
      </View>
    </Card>
  );
}

export function PinIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="miter" strokeLinecap="square" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
    </Svg>
  );
}

/** The Profile settings row. Says only whether sharing is on, never where anyone is. */
export function WhereWeAreRow() {
  const router = useRouter();
  const { c } = useTheme();
  const { space } = useSession();
  const line = useEntryLine();
  if (space?.status !== 'active') return null;
  return <Row tile={c.sageFill} icon={<PinIcon color="#17151C" />} title="Where we are" value={line ?? 'Share where you are, only with each other'} label={`Where we are. ${line ?? 'Location sharing'}`} hint="Opens the map and the sharing switch" onPress={() => router.push('/location')} />;
}
