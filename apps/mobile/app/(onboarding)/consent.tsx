import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { finishOnboarding } from '@/features/onboarding/api';
import { useDraft } from '@/features/onboarding/store';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { legalLinks, openLegal } from '@/lib/legal';
import { useTheme } from '@/lib/theme';
import { errorCode } from '@klin/types';

export default function Consent() {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const { refresh } = useSession();
  const draft = useDraft();
  const [agreed, setAgreed] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!draft.birthday || !draft.firstName) return router.replace('/you');
    setBusy(true); setError(null);
    const { error: err } = await finishOnboarding({ firstName: draft.firstName, birthday: draft.birthday, analytics });
    if (err) {
      setBusy(false);
      if (errorCode(err) === 'under_age') return router.replace('/age-gate');
      return setError(dbMessage(err));
    }
    draft.reset();
    await refresh();                  // the app moves on by itself once the database says setup is done
    setBusy(false);
  };

  return (
    <Screen footer={<Button label="Agree and continue" arrow onPress={submit} busy={busy} disabled={!agreed} />}>
      <View style={{ gap: space[2] }}>
        <Text variant="caption" tone="textSecondary">Step 3 of 3</Text>
        <Text variant="title1">Before you start</Text>
        <Text tone="textSecondary">Klin keeps what the two of you share in one private space. Only the two of you can open it. Klin is not end-to-end encrypted, so our servers process your content to run the app. The Privacy Policy explains exactly how.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {legalLinks ? (
        <View style={{ gap: space[2] }}>
          <Button label="Read the Terms of Use" kind="secondary" onPress={() => openLegal('terms')} />
          <Button label="Read the Privacy Policy" kind="secondary" onPress={() => openLegal('privacy')} />
        </View>
      ) : null}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start', minHeight: 44 }}>
        <View style={{ width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: c.borderStrong, backgroundColor: agreed ? c.actionPrimaryBg : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
          {agreed ? <Text variant="small" tone="textInverse">✓</Text> : null}
        </View>
        <Text style={{ flex: 1 }}>I am 18 or over, and I agree to the Terms of Use and the Privacy Policy.</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingTop: space[3], borderTopWidth: 1, borderTopColor: c.borderSubtle }}>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text variant="bodyStrong">Help us improve Klin</Text>
          <Text variant="small" tone="textSecondary">Share anonymous usage, like which screens get used. Never your messages, photos or names. Off unless you turn it on, and you can change it any time in Profile.</Text>
        </View>
        <Switch accessibilityLabel="Share anonymous usage" value={analytics} onValueChange={setAnalytics} trackColor={{ true: c.roseFill, false: c.borderSubtle }} thumbColor={analytics ? c.actionPrimaryBg : c.bgRaised} />
      </View>
    </Screen>
  );
}
