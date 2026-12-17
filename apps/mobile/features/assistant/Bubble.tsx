import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Glyph } from '@/components/Glyph';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { attachedCount, type ChatRow } from './view';

const MINE_BG = '#1E1B24';
const MINE_FG = '#F6EDE7';

/** One line of the chat. Yours are Ink with a rose chip for anything you attached; the assistant's sit on the raised surface. Long press copies the text. */
export function AssistantBubble({ row }: { row: ChatRow }) {
  const { c, radius, space } = useTheme();
  const mine = row.role === 'user';
  const n = row.attached_context?.length ?? 0;
  const round = radius.card;
  const corners = mine ? { borderTopLeftRadius: round, borderTopRightRadius: round, borderBottomLeftRadius: round, borderBottomRightRadius: 6 } : { borderTopLeftRadius: round, borderTopRightRadius: round, borderBottomRightRadius: round, borderBottomLeftRadius: 6 };
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: space[3], opacity: row.pending ? 0.7 : 1 }}>
      <Pressable
        accessibilityRole="text"
        accessibilityLabel={`${mine ? 'You' : 'Assistant'}: ${row.body}${n ? `. ${attachedCount(n)}` : ''}${row.pending ? '. Sending' : ''}`}
        accessibilityHint="Double tap and hold to copy"
        onLongPress={() => void Clipboard.setStringAsync(row.body)}
        delayLongPress={300}
        style={[{ maxWidth: '84%', backgroundColor: mine ? MINE_BG : c.bgRaised, borderWidth: mine ? 0 : 1, borderColor: c.borderSubtle, paddingVertical: space[3], paddingHorizontal: space[4], gap: space[2] }, corners]}
      >
        <Text selectable style={mine ? { color: MINE_FG } : undefined}>{row.body}</Text>
        {n > 0 ? (
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space[1], paddingVertical: 4, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: c.roseFill }}>
            <Glyph name="lock" color="#17151C" size={14} />
            <Text variant="caption" style={{ color: '#17151C', fontFamily: 'DMSans_500Medium' }}>{attachedCount(n)}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/** Shown while the reply is being written. */
export function Thinking() {
  const { c, radius, space } = useTheme();
  return (
    <View accessible accessibilityLabel="The assistant is writing a reply" accessibilityLiveRegion="polite" style={{ alignItems: 'flex-start', marginTop: space[3] }}>
      <View style={{ paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: radius.card, borderBottomLeftRadius: 6, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle }}>
        <Text tone="textSecondary">Thinking…</Text>
      </View>
    </View>
  );
}
