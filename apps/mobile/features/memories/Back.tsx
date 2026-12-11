import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';

/** A round Back button for screens that sit above the tabs, with room on the right for one more action. */
export function BackRow({ right }: { right?: React.ReactNode }) {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
      <RoundButton kind="paper" size={44} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/memories'))}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {right}
    </View>
  );
}
