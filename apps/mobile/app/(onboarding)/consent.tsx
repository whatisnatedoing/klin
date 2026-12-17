import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { finishOnboarding } from '@/features/onboarding/api';
import { StepBand } from '@/features/onboarding/StepBand';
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
  const [assistant, setAssistant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!draft.birthday || !draft.firstName) return router.replace('/you');
    setBusy(true); setError(null);
    const { error: err } = await finishOnboarding({ firstName: draft.firstName, birthday: draft.birthday, analytics, assistant });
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
    <Screen band={<StepBand title="Before you start" step={3} />} footer={<Button label="Agree and continue" arrow onPress={submit} busy={busy} disabled={!agreed} />}>
      <Text tone="textSecondary">Klin keeps what the two of you share in one private space. Only the two of you can open it. Klin is not end-to-end encrypted, so our servers process your content to run the app. The Privacy Policy explains exactly how.</Text>
      {error ? <Notice>{error}</Notice> : null}
      <Card style={{ gap: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
          <Text variant="bodyStrong" style={{ flex: 1 }}>Terms and Privacy Policy</Text>
          <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: agreed ? c.statusSuccessBg : c.bgSunken }}>
            <Text variant="caption" tone={agreed ? 'statusSuccessText' : 'textSecondary'}>{agreed ? 'Agreed' : 'Needed'}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start', minHeight: 44 }}>
          <View style={{ width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: c.borderStrong, backgroundColor: agreed ? c.actionPrimaryBg : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
            {agreed ? <Text variant="small" tone="textInverse">✓</Text> : null}
          </View>
          <Text style={{ flex: 1 }}>I am 18 or over, and I agree to the Terms of Use and the Privacy Policy.</Text>
        </Pressable>
        {legalLinks ? (
          <View style={{ gap: space[2] }}>
            <Button label="Read the Terms of Use" kind="secondary" onPress={() => openLegal('terms')} />
            <Button label="Read the Privacy Policy" kind="secondary" onPress={() => openLegal('privacy')} />
          </View>
        ) : null}
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: space[1] }}>
            <Text variant="bodyStrong">The assistant</Text>
            <Text variant="small" tone="textSecondary">Help finding the words. Off until you turn it on. Only you see it, and it only sees what you type or choose to attach. It is not a therapist. Turning it on records your agreement, and what you send is processed by OpenAI to write the reply.</Text>
          </View>
          <Switch accessibilityLabel="The assistant" value={assistant} onValueChange={setAssistant} trackColor={{ true: c.roseFill, false: c.borderSubtle }} thumbColor={assistant ? c.actionPrimaryBg : c.bgRaised} />
        </View>
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: space[1] }}>
            <Text variant="bodyStrong">Help us improve Klin</Text>
            <Text variant="small" tone="textSecondary">Share anonymous usage, like which screens get used. Never your messages, photos or names. Off unless you turn it on, and you can change it any time in Profile.</Text>
          </View>
          <Switch accessibilityLabel="Share anonymous usage" value={analytics} onValueChange={setAnalytics} trackColor={{ true: c.roseFill, false: c.borderSubtle }} thumbColor={analytics ? c.actionPrimaryBg : c.bgRaised} />
        </View>
      </Card>
    </Screen>
  );
}
