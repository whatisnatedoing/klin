import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { setAnalyticsConsent } from '@/features/account/api';
import { signOut } from '@/features/auth/api';
import { useMyPlan } from '@/features/plus/hooks';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { LEGAL_VERSION, legalLinks, openLegal } from '@/lib/legal';
import { useTheme } from '@/lib/theme';

/** Everything someone can do with their own account. Shared by the Profile tab and the Account screen. */
export function AccountPanel({ header = true }: { header?: boolean }) {
  const router = useRouter();
  const { c, space } = useTheme();
  const { profile, session, space: mySpace, analyticsOn, refresh } = useSession();
  const [error, setError] = useState<string | null>(null);
  const plan = useMyPlan(mySpace && mySpace.status !== 'ended' ? mySpace.id : undefined);

  const toggleAnalytics = async (on: boolean) => {
    setError(null);
    const { error: err } = await setAnalyticsConsent(on, LEGAL_VERSION);
    if (err) setError(dbMessage(err));
    await refresh();
  };

  return (
    <View style={{ gap: space[5] }}>
      {header ? (
        <View style={{ gap: space[1] }}>
          <Text variant="title1">{profile?.first_name ?? 'Your account'}</Text>
          <Text tone="textSecondary">{session?.user.email}</Text>
        </View>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}

      {mySpace && mySpace.status === 'active' ? (
        <Card onPress={() => router.push('/plus')} label={`Klin Plus. ${plan.data?.plan === 'plus' ? 'You have Plus.' : 'You are on Free.'}`} hint="Opens Klin Plus">
          <Text variant="bodyStrong">Klin Plus</Text>
          <Text variant="small" tone="textSecondary">{plan.data?.plan === 'plus' ? 'You have Plus, for both of you.' : 'You are on Free. See what Plus adds.'}</Text>
        </Card>
      ) : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text variant="bodyStrong">Share anonymous usage</Text>
          <Text variant="small" tone="textSecondary">Which screens get used, never what you write or share. Off unless you turn it on.</Text>
        </View>
        <Switch accessibilityLabel="Share anonymous usage" value={analyticsOn} onValueChange={toggleAnalytics} trackColor={{ true: c.roseFill, false: c.borderSubtle }} thumbColor={analyticsOn ? c.actionPrimaryBg : c.bgRaised} />
      </Card>

      <View style={{ gap: space[3] }}>
        {legalLinks ? (
          <>
            <Button label="Terms of Use" kind="quiet" onPress={() => openLegal('terms')} style={{ alignSelf: 'flex-start' }} />
            <Button label="Privacy Policy" kind="quiet" onPress={() => openLegal('privacy')} style={{ alignSelf: 'flex-start' }} />
          </>
        ) : null}
        {mySpace && mySpace.status !== 'ended' ? <Button label={mySpace.status === 'pending' ? 'Cancel your invitation' : 'Leave your space'} kind="secondary" onPress={() => router.push('/account/leave')} /> : null}
        <Button label="Sign out" kind="secondary" onPress={() => void signOut()} />
        <Button label="Delete my account" kind="danger" onPress={() => router.push('/account/delete')} />
      </View>
    </View>
  );
}
