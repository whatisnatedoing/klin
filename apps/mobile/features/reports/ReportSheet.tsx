import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { useCreateReport } from './hooks';
import { LIMIT_TEXT, noteProblem, previewOf, REPORT_NOTE_MAX, REPORT_REASONS, type Outcome, type ReportReasonKey, type ReportTarget } from './state';

/**
 * Reporting one thing your partner sent or wrote. Choose a reason, add a note if you want, see exactly what will be sent, then send.
 * Says plainly that it is private and that the other person is not told. Nothing is sent until the button is pressed.
 */
export function ReportSheet({ target, partner, onClose }: { target: ReportTarget | null; partner: string; onClose: () => void }) {
  const { c, space, radius } = useTheme();
  const send = useCreateReport();
  const [reason, setReason] = useState<ReportReasonKey | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Outcome | null>(null);
  const id = target ? `${target.kind}:${target.targetId}` : null;
  useEffect(() => { setReason(null); setNote(''); setError(null); setDone(null); send.reset(); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const preview = useMemo(() => (target ? previewOf(target) : null), [target]);
  const sendable = !!preview && !preview.empty;
  const tooLong = noteProblem(note);

  const submit = async () => {
    if (!target || !reason || send.isPending) return;
    if (tooLong) return setError(tooLong);
    setError(null);
    try {
      const outcome = await send.mutateAsync({ target, reason, note });
      if (outcome.state === 'limit') return setError(LIMIT_TEXT);
      if (outcome.state === 'failed') return setError(dbMessage(null));
      setDone(outcome);
    } catch (e) { setError(dbMessage(e as never)); }
  };

  const row = (key: ReportReasonKey, label: string, hint: string) => {
    const on = reason === key;
    return (
      <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} accessibilityHint={hint} onPress={() => { setError(null); setReason(key); }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingVertical: space[2], paddingHorizontal: space[4], borderRadius: radius.lg, borderWidth: 1.5, borderColor: on ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: c.bgRaised, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.actionPrimaryBg : c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.actionPrimaryBg }} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text>{label}</Text>
          <Text variant="caption" tone="textSecondary">{hint}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(23,21,28,0.5)' }} />
      <View style={{ backgroundColor: c.bgCanvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%' }}>
        <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ padding: space[5], gap: space[4], paddingBottom: space[7] }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title2" accessibilityRole="header" style={{ flex: 1 }}>{done ? (done.state === 'already' ? 'Already with us' : 'Report sent') : 'Report this'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Glyph name="close" color={c.textPrimary} size={20} /></Pressable>
          </View>

          {done ? (
            <View style={{ gap: space[4] }}>
              <Notice kind="success">{done.state === 'already'
                ? 'You have already sent a report like this, and it is still open. There is no need to send it again.'
                : 'Thank you. Your report has been sent to the Klin team.'}</Notice>
              <Text>It is private. {partner} is not told, and cannot see that you reported anything.</Text>
              <Text variant="small" tone="textSecondary">The team sees only what was shown to you as “What will be sent”, nothing else from your space. If you or someone else is in immediate danger, please contact your local emergency services.</Text>
              <Button label="Done" onPress={onClose} />
            </View>
          ) : target && preview ? (
            <>
              <Text tone="textSecondary">You are reporting {target.what}. Private: {partner} is not told, and cannot see that you did.</Text>

              <View accessibilityRole="radiogroup" style={{ gap: space[2] }}>
                <Text variant="bodyStrong">What is the problem?</Text>
                {REPORT_REASONS.map((r) => row(r.key, r.label, r.hint))}
              </View>

              <Field label="Add a note (optional)" value={note} onChangeText={(v) => { setError(null); setNote(v); }} multiline autoCapitalize="sentences" maxLength={REPORT_NOTE_MAX + 50}
                placeholder="Anything that would help us understand" style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12, paddingBottom: 12 }} />
              {tooLong ? <Text variant="small" tone="statusErrorText">{tooLong}</Text> : null}

              <View accessible accessibilityLabel="What will be sent" style={{ gap: space[2], padding: space[4], borderRadius: radius.xl, backgroundColor: c.bgSunken }}>
                <Text variant="bodyStrong" accessibilityRole="header">What will be sent</Text>
                <Text variant="small" tone="textSecondary">Only this, and the reason and note above. Nothing else from your chat or space.</Text>
                {preview.excerpt ? (
                  <View style={{ borderLeftWidth: 3, borderLeftColor: c.borderStrong, paddingLeft: space[3], marginTop: space[1] }}>
                    <Text selectable numberOfLines={8}>{preview.excerpt}</Text>
                  </View>
                ) : null}
                {preview.cut ? <Text variant="caption" tone="textSecondary">The words are cut to fit. The first part is sent.</Text> : null}
                {preview.mediaLine ? <Text>{`${preview.mediaLine}: a link to the file, opened by the team only to review this report.`}</Text> : null}
                {!sendable ? <Text variant="small" tone="statusErrorText">There is nothing here to send in a report.</Text> : null}
              </View>

              {error ? <Notice>{error}</Notice> : null}
              <Button label="Send report" busy={send.isPending} disabled={!reason || !sendable || !!tooLong} onPress={() => { void submit(); }} />
              <Button label="Cancel" kind="quiet" onPress={onClose} />
              {!reason ? <Text variant="small" tone="textSecondary" center>Choose a reason to send.</Text> : null}
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
