import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { preview, timeLabel, type Msg, type ReactionChip } from './list';
import { isMediaKind, mediaWord } from './media';
import { MediaTile } from './MediaTile';
import { fraction, voiceClock, voiceLabel } from './voice';
import { useVoice } from './voice-store';
import { Glyph, Heart } from '@/components/Glyph';

const MINE_BG = '#1E1B24';
const MINE_FG = '#F6EDE7';

type Props = {
  message: Msg;
  mine: boolean;
  groupStart: boolean;
  groupEnd: boolean;
  senderName: string;
  quoted: Msg | undefined;
  quotedName: string;
  chips: ReactionChip[];
  seen: boolean;
  onActions: () => void;
  onOpen: () => void;
  onRetry: () => void;
  onChip: (emoji: string) => void;
};

/**
 * One message. Yours are Ink, your partner's sit on a raised white surface with a hairline. Corners that touch the
 * next message in a group are squared off so a run of messages reads as one block.
 */
export function Bubble({ message: m, mine, groupStart, groupEnd, senderName, quoted, quotedName, chips, seen, onActions, onOpen, onRetry, onChip }: Props) {
  const { c, radius, space } = useTheme();
  const thanks = m.kind === 'appreciation';
  const bg = thanks ? c.terracottaFill : mine ? MINE_BG : c.bgRaised;
  const ink = thanks ? { color: '#17151C' } : mine ? { color: MINE_FG } : undefined;   // Ink bubbles for you, white for them, solid terracotta for a thank you
  const tomb = !!m.deleted_at;
  const failed = m.local === 'failed';
  const tight = 6, round = radius.card;
  const corners = mine
    ? { borderTopLeftRadius: round, borderBottomLeftRadius: round, borderTopRightRadius: groupStart ? round : tight, borderBottomRightRadius: groupEnd ? round : tight }
    : { borderTopRightRadius: round, borderBottomRightRadius: round, borderTopLeftRadius: groupStart ? round : tight, borderBottomLeftRadius: groupEnd ? round : tight };
  const time = timeLabel(m.created_at);
  const media = isMediaKind(m.kind) && !tomb;
  const voice = m.kind === 'voice' && !tomb;
  const voiceMs = m.message_attachments?.[0]?.duration_ms ?? m.localVoice?.durationMs ?? null;
  const label = tomb ? `${senderName}, ${time}: message deleted`
    : voice ? voiceLabel(senderName, time, voiceMs)
    : media ? `${senderName}, ${time}: ${mediaWord(m.kind as 'image' | 'video').toLowerCase()}`
    : thanks ? `${senderName}, ${time}: thank you. ${m.body ?? ''}`
    : `${senderName}, ${time}: ${m.body ?? ''}${m.edited_at ? ', edited' : ''}`;
  const meta = m.local === 'sending' ? 'Sending' : failed ? null : seen ? `${time}, seen` : time;

  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: groupStart ? space[3] : 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={failed ? 'Double tap to try sending again' : voice ? 'Double tap to play or pause. Double tap and hold for options' : media ? 'Double tap to open. Double tap and hold for options' : 'Double tap and hold for options'}
        onPress={failed ? onRetry : (media || voice) && !m.local ? onOpen : undefined}
        onLongPress={failed ? onRetry : onActions}
        delayLongPress={300}
        style={[media
          ? { maxWidth: '82%', gap: space[1] }
          : { maxWidth: '82%', backgroundColor: tomb ? 'transparent' : bg, borderWidth: tomb || !mine ? 1 : 0, borderColor: c.borderSubtle, paddingVertical: space[3], paddingHorizontal: space[4], gap: space[2] }, media ? undefined : corners]}
      >
        {quoted !== undefined || m.reply_to_id ? (
          <View style={{ flexDirection: 'row', gap: space[2], paddingVertical: space[1] + 2, paddingLeft: space[2], paddingRight: space[3], borderRadius: radius.lg, backgroundColor: mine && !media ? 'rgba(246,237,231,0.14)' : c.bgSunken }}>
            <View style={{ width: 3, borderRadius: 2, backgroundColor: mine && !media ? c.roseFill : c.terracottaFill }} />
            <View style={{ flexShrink: 1 }}>
            <Text variant="caption" tone={tomb ? 'textSecondary' : 'textPrimary'} style={tomb || media ? undefined : ink}>{quotedName}</Text>
            <Text variant="small" tone={tomb ? 'textTertiary' : 'textPrimary'} style={tomb || media ? undefined : ink} numberOfLines={2}>{preview(quoted)}</Text>
            </View>
          </View>
        ) : null}
        {tomb
          ? <Text tone="textTertiary">Message deleted</Text>
          : media ? <MediaTile message={m} />
          : voice ? <VoiceLine id={m.id} durationMs={voiceMs} mine={mine} sending={!!m.local} />
          : thanks ? (<View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}><Heart color="#17151C" size={16} /><Text style={[ink, { flexShrink: 1 }]}>{m.body || 'Thank you'}</Text></View>)
          : <Text style={ink}>{m.body}</Text>}
        {m.edited_at && !tomb && !media ? <Text variant="caption" tone="textTertiary" style={mine ? { color: MINE_FG, opacity: 0.7 } : undefined}>Edited</Text> : null}
      </Pressable>

      {chips.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1], marginTop: space[1] }}>
          {chips.map((ch) => (
            <Pressable key={ch.emoji} accessibilityRole="button" accessibilityLabel={`${ch.emoji} ${ch.count}${ch.mine ? ', yours. Double tap to remove' : ''}`} onPress={() => onChip(ch.emoji)}
              style={{ minHeight: 28, paddingHorizontal: space[3], flexDirection: 'row', alignItems: 'center', gap: space[1], borderRadius: radius.pill, borderWidth: ch.mine ? 2 : 1, borderColor: ch.mine ? c.borderFocus : c.borderSubtle, backgroundColor: c.bgRaised }}>
              <Text variant="small">{ch.emoji}</Text>
              {ch.count > 1 ? <Text variant="caption" tone="textSecondary">{ch.count}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      {failed ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={{ minHeight: 28, justifyContent: 'center' }}>
          <Text variant="caption" tone="statusErrorText">Not sent. Tap to try again.</Text>
        </Pressable>
      ) : groupEnd && meta ? (
        <Text variant="caption" tone="textTertiary" style={{ marginTop: space[1] }}>{meta}</Text>
      ) : null}
    </View>
  );
}

/** The play mark, a thin progress line and the time. What is playing lives in one store, so starting another note stops this one. */
function VoiceLine({ id, durationMs, mine, sending }: { id: string; durationMs: number | null; mine: boolean; sending: boolean }) {
  const { c, space } = useTheme();
  const current = useVoice((s) => (s.id === id ? s : null));
  const playing = !!current?.playing;
  const ink = mine ? MINE_FG : c.textPrimary;
  const length = current?.durationMs ?? durationMs;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minWidth: 190 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? 'rgba(246,237,231,0.16)' : c.bgSunken, opacity: sending ? 0.5 : 1 }}>
        <Glyph name={playing ? 'pause' : 'play'} color={ink} size={16} />
      </View>
      <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: mine ? 'rgba(246,237,231,0.25)' : c.borderSubtle }}>
        <View style={{ width: `${Math.round(fraction(current?.positionMs ?? 0, length) * 100)}%`, height: 3, borderRadius: 2, backgroundColor: ink }} />
      </View>
      <Text variant="small" style={{ color: ink, minWidth: 34, textAlign: 'right' }}>{voiceClock(playing, current?.positionMs ?? 0, length)}</Text>
    </View>
  );
}
