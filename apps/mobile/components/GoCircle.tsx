import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Glyph } from './Glyph';

/** The small Ink circle with an arrow that says "this opens". Decorative: the whole tile is the button. */
export function GoCircle({ onDark }: { onDark?: boolean }) {
  const { c } = useTheme();
  return (
    <View aria-hidden style={{ position: 'absolute', right: 14, bottom: 14, width: 36, height: 36, borderRadius: 18, backgroundColor: onDark ? '#F6EDE7' : '#17151C', alignItems: 'center', justifyContent: 'center' }}>
      <Glyph name="arrowUpRight" color={onDark ? '#17151C' : '#F6EDE7'} size={18} />
    </View>
  );
}
