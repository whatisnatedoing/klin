import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { APPRECIATION_MAX } from '@klin/types';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { sendThanks } from '@/features/appreciation/api';
import { charsLeft, cleanThanks, STARTERS } from '@/features/appreciation/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { uuidv4 } from '@/lib/uuid';

/** A few words of thanks, sent into your chat as a message of its own. The same id is kept while the screen is open, so trying again never sends it twice. */
export default function Thanks() {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, space, radius } = useTheme();
  const { space: mySpace } = useSession();
  const id = useRef(uuidv4());
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';
  const [text, setText] = useState('');
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = cleanThanks(text);
  const left = charsLeft(text);

  const send = async () => {
    if (!body || !mySpace) return;
    setBusy(true); setError(null);
    const { error: err } = await sendThanks(id.current, mySpace.id, body);
    setBusy(false);
    if (err) return setError(dbMessage(err));
    void qc.invalidateQueries({ queryKey: ['home', 'last-message'] });
    router.back();
  };

  const chip = { minHeight: 44, paddingHorizontal: 18, borderRadius: radius.pill, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6 };
  const composing = writing || text.trim().length > 0;

  return (
    <Screen band={<Band title="Little thank-yous" lead="It goes into your chat, so it stays there." />}
      footer={composing ? <><Button label="Send" onPress={() => void send()} busy={busy} disabled={!body} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></> : undefined}>
      <View style={{ gap: space[3] }}>
        <Text variant="title2">Say thank you to {partner}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {STARTERS.map((s) => {
            const on = text === s;
            return (
              <Pressable key={s} accessibilityRole="button" accessibilityLabel={`Use: ${s}`} accessibilityState={{ selected: on }} onPress={() => { setError(null); setText(s); setWriting(true); }}
                style={{ ...chip, backgroundColor: on ? c.actionPrimaryBg : c.bgRaised, borderWidth: on ? 0 : 1, borderColor: c.borderSubtle }}>
                <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{s}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Write my own" accessibilityState={{ selected: composing && !STARTERS.some((s) => s === text) }} onPress={() => setWriting(true)}
            style={{ ...chip, backgroundColor: c.actionPrimaryBg }}>
            <Glyph name="plus" color={c.actionPrimaryText} size={18} />
            <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: c.actionPrimaryText }}>Write my own</Text>
          </Pressable>
        </View>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {composing ? (
        <Field label="What do you want to say?" value={text} onChangeText={(v) => { setError(null); setText(v); }} multiline maxLength={APPRECIATION_MAX} autoCapitalize="sentences" autoFocus
          hint={left <= 40 ? `${left} left` : 'A sentence is plenty.'} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: space[3] }} />
      ) : null}
    </Screen>
  );
}
