import { Modal, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';

export const QUICK_REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🙏'];

export type SheetAction = { label: string; onPress: () => void; danger?: boolean };

/** What you can do with a message, in a sheet from the bottom: react, then a short list. Tapping outside closes it. */
export function ActionSheet({ visible, onClose, onReact, mine, actions }: { visible: boolean; onClose: () => void; onReact: (emoji: string) => void; mine: Record<string, boolean>; actions: SheetAction[] }) {
  const { c, radius, space } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(23,21,28,0.45)', justifyContent: 'flex-end' }}>
        <Pressable accessible={false} style={{ backgroundColor: c.bgElevated, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, padding: space[5], paddingBottom: space[7], gap: space[3] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {QUICK_REACTIONS.map((e) => (
              <Pressable key={e} accessibilityRole="button" accessibilityLabel={`React with ${e}`} accessibilityState={{ selected: !!mine[e] }} onPress={() => { onReact(e); onClose(); }}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: mine[e] ? 2 : 1, borderColor: mine[e] ? c.borderFocus : c.borderSubtle, backgroundColor: mine[e] ? c.roseSubtle : 'transparent' }}>
                <Text variant="title3">{e}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ borderTopWidth: 1, borderTopColor: c.borderSubtle }}>
            {actions.map((a) => (
              <Pressable key={a.label} accessibilityRole="button" onPress={() => { onClose(); a.onPress(); }} style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.borderSubtle }}>
                <Text variant="bodyStrong" tone={a.danger ? 'statusErrorText' : 'textPrimary'}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
