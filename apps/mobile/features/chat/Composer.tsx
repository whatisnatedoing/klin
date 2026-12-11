import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { useKeyboardOpen, useTabInset } from '@/components/TabBar';
import { textStyle, useTheme } from '@/lib/theme';
import { cleanBody, preview, type Msg } from './list';
import { clock } from './media';
import { nearLimit, VOICE_MAX_MS, voiceProblemText } from './voice';
import { useVoiceRecorder, type Recorded } from './useVoiceRecorder';

export type ComposerMode = { kind: 'reply'; message: Msg; name: string } | { kind: 'edit'; message: Msg } | null;

/**
 * The message pill, floating just above the tab bar (or just above the keyboard, when it is open and the bar is hidden).
 * Replying or editing shows a small bar above it that can be dismissed. Drafts stay in memory only.
 */
export function Composer({ mode, onCancelMode, onSubmit, onTyping, onAttach, onVoice, onProblem }: { mode: ComposerMode; onCancelMode: () => void; onSubmit: (text: string, mode: ComposerMode) => boolean | Promise<boolean>; onTyping: () => void; onAttach: () => void; onVoice: (r: Recorded) => void; onProblem: (text: string) => void }) {
  const { c, float, radius, space, size } = useTheme();
  const inset = useTabInset();
  const typing = useKeyboardOpen();
  const [text, setText] = useState('');
  const editing = mode?.kind === 'edit';
  useEffect(() => { if (mode?.kind === 'edit') setText(mode.message.body ?? ''); }, [mode]);

  const rec = useVoiceRecorder();
  const ready = cleanBody(text) !== null;
  const record = async () => { const p = await rec.start(); if (p) onProblem(voiceProblemText(p)); };
  const sendRecording = async () => {
    const r = await rec.finish();
    if ('problem' in r) return onProblem(voiceProblemText(r.problem));
    onVoice(r.recorded);
  };
  useEffect(() => { if (rec.active && rec.elapsedMs >= VOICE_MAX_MS) void sendRecording(); }, [rec.active, rec.elapsedMs]);   // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    if (!ready) return;
    const ok = await onSubmit(text, mode);
    if (ok) setText('');
  };

  return (
    <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: typing ? space[2] : inset - 4, gap: space[2] }}>
      {mode ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[4], paddingRight: space[1], borderRadius: radius.xl, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle }}>
          <View style={{ width: 3, alignSelf: 'stretch', marginVertical: space[3], borderRadius: 2, backgroundColor: c.terracottaFill }} />
          <View style={{ flex: 1, paddingVertical: space[2] }}>
            <Text variant="caption" tone="textSecondary">{mode.kind === 'reply' ? `Replying to ${mode.name}` : 'Editing message'}</Text>
            <Text variant="small" tone="textTertiary" numberOfLines={1}>{preview(mode.message)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={mode.kind === 'reply' ? 'Cancel reply' : 'Cancel edit'} onPress={() => { if (mode.kind === 'edit') setText(''); onCancelMode(); }} style={{ minWidth: size.touchMin, minHeight: size.touchMin, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name="close" color={c.textPrimary} size={20} />
          </Pressable>
        </View>
      ) : null}
      {rec.active ? (
        <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 6, borderRadius: 28, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle, ...float }}>
          <RoundButton label="Throw away this recording" kind="quiet" size={44} onPress={() => void rec.cancel()}>{(col) => <Glyph name="trash" color={col} size={20} />}</RoundButton>
          <View accessible accessibilityLabel={`Recording, ${clock(rec.elapsedMs)}`} accessibilityLiveRegion="none" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.terracottaFill }} />
            <Text variant="bodyStrong">{clock(rec.elapsedMs)}</Text>
            {nearLimit(rec.elapsedMs) ? <Text variant="small" tone="textSecondary">of 5:00</Text> : null}
          </View>
          <RoundButton label="Send voice note" size={44} onPress={() => void sendRecording()}>{(col) => <Glyph name="arrowUp" color={col} size={20} />}</RoundButton>
        </View>
      ) : null}
      <View style={{ display: rec.active ? 'none' : 'flex', minHeight: 56, flexDirection: 'row', alignItems: 'flex-end', paddingLeft: editing ? 22 : 6, paddingRight: 6, paddingVertical: 6, borderRadius: 28, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle, ...float }}>
        {editing ? null : (
          <RoundButton label="Send a photo or video" kind="quiet" size={44} onPress={onAttach}>{(col) => <Glyph name="camera" color={col} size={22} />}</RoundButton>
        )}
        <TextInput
          accessibilityLabel="Message"
          value={text}
          onChangeText={(v) => { setText(v); if (v.length > 0 && !editing) onTyping(); }}
          placeholder="Message"
          placeholderTextColor={c.textTertiary}
          selectionColor={c.roseText}
          multiline
          maxLength={4000}
          style={[textStyle('body'), { flex: 1, color: c.textPrimary, minHeight: 44, maxHeight: 132, paddingTop: 10, paddingBottom: 10, marginLeft: editing ? 0 : space[1], marginRight: space[2] }]}
        />
        {ready || editing
          ? <RoundButton label={editing ? 'Save changes' : 'Send'} size={44} onPress={() => void submit()} disabled={!ready}>{(col) => <Glyph name={editing ? 'check' : 'arrowUp'} color={col} size={20} />}</RoundButton>
          : <RoundButton label="Record a voice note" size={44} onPress={() => void record()}>{(col) => <Glyph name="mic" color={col} size={20} />}</RoundButton>}
      </View>
    </View>
  );
}
