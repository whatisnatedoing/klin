import { Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { useKeyboardOpen } from '@/components/TabBar';
import { textStyle, useTheme } from '@/lib/theme';
import { MAX_MESSAGE_CHARS } from './state';
import type { AttachableItem } from './types';
import { KIND_LABEL } from './view';

type Props = {
  value: string; onChange: (v: string) => void; onSend: () => void; onAttach: () => void; onRemove: (i: AttachableItem) => void;
  attached: AttachableItem[]; canSend: boolean; disabled: boolean; note: string; placeholder?: string;
};

/** The message pill: attach on the left, send on the right, what is attached shown above it as removable chips, and one plain line of note below. */
export function AssistantComposer({ value, onChange, onSend, onAttach, onRemove, attached, canSend, disabled, note, placeholder = 'Ask anything' }: Props) {
  const { c, float, radius, space } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  return (
    <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: typing ? space[2] : Math.max(bottom, space[3]), gap: space[2] }}>
      {attached.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {attached.map((a) => (
            <Pressable key={`${a.kind}-${a.id}`} accessibilityRole="button" accessibilityLabel={`Remove ${KIND_LABEL[a.kind].toLowerCase()}: ${a.label}`} onPress={() => onRemove(a)}
              style={{ minHeight: 36, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: space[3], paddingRight: space[2], borderRadius: radius.pill, backgroundColor: c.roseFill }}>
              <Text variant="small" numberOfLines={1} style={{ color: '#17151C', flexShrink: 1 }}>{a.label}</Text>
              <Glyph name="close" color="#17151C" size={16} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 6, paddingRight: 6, paddingVertical: 6, borderRadius: 28, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle, opacity: disabled ? 0.6 : 1, ...float }}>
        <RoundButton label="Attach one of your own items" kind="quiet" size={44} disabled={disabled} onPress={onAttach}>{(col) => <Glyph name="plus" color={col} size={22} />}</RoundButton>
        <TextInput
          accessibilityLabel="Message to the assistant"
          editable={!disabled}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={c.textTertiary}
          selectionColor={c.roseText}
          multiline
          maxLength={MAX_MESSAGE_CHARS}
          style={[textStyle('body'), { flex: 1, color: c.textPrimary, minHeight: 44, maxHeight: 132, paddingTop: 10, paddingBottom: 10, marginLeft: space[1], marginRight: space[2] }]}
        />
        <RoundButton label="Send" size={44} disabled={!canSend} onPress={onSend}>{(col) => <Glyph name="arrowUp" color={col} size={20} />}</RoundButton>
      </View>
      {note ? <Text variant="caption" tone="textSecondary" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{note}</Text> : null}
    </View>
  );
}
