import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { choicesFor, parseWhen, sealPromise, type Choice } from './state';

type Pick = Choice['key'] | 'custom';

/**
 * Choosing when a letter arrives. The quick choices cover most of it; "Pick a day" opens a date and a time. Always says plainly what will happen
 * and that the other person will not know it is coming, before anything is sent.
 */
export function SendSheet({ visible, partner, startedOn, busy, error, onClose, onSend }: {
  visible: boolean; partner: string; startedOn: string | null; busy: boolean; error: string | null; onClose: () => void; onSend: (at: Date | null) => void;
}) {
  const { c, space, radius } = useTheme();
  const [now, setNow] = useState(() => new Date());
  const [pick, setPick] = useState<Pick>('now');
  const [d, setD] = useState(''), [m, setM] = useState(''), [y, setY] = useState(''), [h, setH] = useState('9'), [mi, setMi] = useState('00');
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (visible) { setNow(new Date()); setPick('now'); setProblem(null); } }, [visible]);

  const choices = choicesFor(now, startedOn);
  const custom = pick === 'custom' ? parseWhen(d, m, y, h, mi, now) : null;
  const chosen: Date | null | undefined = pick === 'custom' ? (custom && custom.ok ? custom.at : undefined) : choices.find((x) => x.key === pick)?.at;
  const go = () => {
    if (pick === 'custom') {
      const r = parseWhen(d, m, y, h, mi, new Date());
      if (!r.ok) return setProblem(r.message);
      return onSend(r.at);
    }
    onSend(chosen ?? null);
  };

  const row = (key: Pick, label: string) => {
    const on = pick === key;
    return (
      <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { setProblem(null); setPick(key); }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingHorizontal: space[4], borderRadius: radius.lg, borderWidth: 1.5, borderColor: on ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: c.bgRaised, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.actionPrimaryBg : c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.actionPrimaryBg }} /> : null}
        </View>
        <Text style={{ flex: 1 }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(23,21,28,0.5)' }} />
      <View style={{ backgroundColor: c.bgCanvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%' }}>
        <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ padding: space[5], gap: space[4], paddingBottom: space[7] }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title2" accessibilityRole="header">When should it arrive?</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Glyph name="close" color={c.textPrimary} size={20} /></Pressable>
          </View>
          <View accessibilityRole="radiogroup" style={{ gap: space[2] }}>
            {choices.map((x) => row(x.key, x.label))}
            {row('custom', 'Pick a day and time')}
          </View>

          {pick === 'custom' ? (
            <View style={{ gap: space[3] }}>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={(v) => { setProblem(null); setD(v); }} keyboardType="number-pad" maxLength={2} placeholder="14" /></View>
                <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={(v) => { setProblem(null); setM(v); }} keyboardType="number-pad" maxLength={2} placeholder="02" /></View>
                <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={(v) => { setProblem(null); setY(v); }} keyboardType="number-pad" maxLength={4} placeholder="2027" /></View>
              </View>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <View style={{ flex: 1 }}><Field label="Hour" value={h} onChangeText={(v) => { setProblem(null); setH(v); }} keyboardType="number-pad" maxLength={2} placeholder="9" /></View>
                <View style={{ flex: 1 }}><Field label="Minute" value={mi} onChangeText={(v) => { setProblem(null); setMi(v); }} keyboardType="number-pad" maxLength={2} placeholder="00" /></View>
                <View style={{ flex: 1.4 }} />
              </View>
              <Text variant="small" tone="textSecondary">24-hour time, in your phone’s time zone.</Text>
            </View>
          ) : null}

          {problem ?? error ? <Notice>{problem ?? error ?? ''}</Notice> : null}
          {chosen !== undefined ? <Text variant="small" tone="textSecondary">{sealPromise(partner, chosen)}</Text> : null}
          <Button label={chosen === null || (pick === 'now') ? 'Send now' : 'Seal it'} arrow onPress={go} busy={busy} />
          <Button label="Not yet" kind="quiet" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
