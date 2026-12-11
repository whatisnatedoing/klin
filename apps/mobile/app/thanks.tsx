import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { APPRECIATION_MAX } from '@klin/types';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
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

  return (
    <Screen footer={<><Button label="Send" onPress={() => void send()} busy={busy} disabled={!body} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Say thank you to {partner}</Text>
        <Text tone="textSecondary">It goes into your chat, so it stays there. A sentence is plenty.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="What do you want to say?" value={text} onChangeText={(v) => { setError(null); setText(v); }} multiline maxLength={APPRECIATION_MAX} autoCapitalize="sentences" autoFocus
        hint={left <= 40 ? `${left} left` : undefined} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: space[3] }} />
      {text.trim().length === 0 ? (
        <View style={{ gap: space[2] }}>
          {STARTERS.map((s) => (
            <Pressable key={s} accessibilityRole="button" accessibilityLabel={`Use: ${s}`} onPress={() => setText(s)}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space[4], borderRadius: radius.xl, borderWidth: 1, borderColor: c.borderSubtle, backgroundColor: c.bgRaised }}>
              <Text>{s}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
