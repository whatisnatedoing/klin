import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { PreviewInvitationResult } from '@klin/types';
import { Button } from '@/components/Button';
import { Glow } from '@/components/Glow';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { acceptInvitation, previewInvitation } from '@/features/pairing/api';
import { retryText } from '@/features/pairing/copy';
import { useSession } from '@/features/session/SessionProvider';
import { track } from '@/lib/analytics';
import { dbMessage } from '@/lib/errors';
import { usePendingInvite } from '@/lib/pending-invite';
import { useTheme } from '@/lib/theme';

export default function Review() {
  const { code = '' } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { space, c } = useTheme();
  const { refresh } = useSession();
  const clearPending = usePendingInvite((s) => s.set);
  const [preview, setPreview] = useState<PreviewInvitationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    previewInvitation(code).then(({ data, error: err }) => {
      if (!live) return;
      if (err) setError(dbMessage(err)); else setPreview(data);
    });
    return () => { live = false; };
  }, [code]);

  const accept = async () => {
    setBusy(true); setError(null);
    const { data, error: err } = await acceptInvitation(code);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    if (!data?.ok) {
      setBusy(false);
      return setError(data?.reason === 'rate_limited' ? retryText(data.retry_after_seconds) : 'That code did not work. It may have been used, replaced or expired. Ask for a new one.');
    }
    track({ name: 'invite_accepted' });
    clearPending(null);
    await refresh();                    // the database now says paired, and the app moves on by itself
  };

  const ok = preview?.ok ? preview : null;
  const refused = preview && !preview.ok ? preview : null;

  return (
    <Screen
      footer={
        <>
          {ok ? <Button label={`Join ${ok.inviter_first_name}`} arrow onPress={accept} busy={busy} /> : null}
          <Button label={ok ? 'Not now' : 'Back'} kind={ok ? 'quiet' : 'secondary'} onPress={() => { clearPending(null); router.replace('/'); }} />
        </>
      }
    >
      {!preview && !error ? <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={c.textPrimary} /></View> : null}
      {ok ? (
        <>
          <Glow padding={space[6]} style={{ borderRadius: 28, minHeight: 200, justifyContent: 'flex-end' }}>
            <View style={{ minHeight: 152, justifyContent: 'flex-end', gap: space[2] }}>
              <Text variant="title1" accessibilityRole="header">{ok.inviter_first_name} invited you</Text>
              <Text tone="textOnGlow">If you join, the two of you get a private space together. Only you two can open what is in it.</Text>
            </View>
          </Glow>
          {ok.replaces_pending_space ? <Notice kind="info">You had started a space of your own that nobody has joined. Joining replaces it.</Notice> : null}
        </>
      ) : null}
      {refused ? (
        <>
          <Text variant="title1">{refused.reason === 'own_code' ? 'That is your own code' : refused.reason === 'rate_limited' ? 'Too many tries' : 'We could not use that code'}</Text>
          <Text tone="textSecondary">
            {refused.reason === 'own_code' ? 'Send it to your partner. They enter it on their phone.'
              : refused.reason === 'rate_limited' ? retryText(refused.retry_after_seconds)
              : 'It may have been used, replaced by a newer one, or expired after 7 days. Ask your partner for a new code.'}
          </Text>
        </>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
