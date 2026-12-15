import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { setAnalyticsConsent } from '@/features/account/api';
import { signOut } from '@/features/auth/api';
import { SwitchRow } from '@/features/notifications/Rows';
import { useMyPlan } from '@/features/plus/hooks';
import { Row, RowIcon } from '@/features/profile/Row';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { LEGAL_VERSION, legalLinks, openLegal } from '@/lib/legal';
import { useTheme } from '@/lib/theme';

/** Everything someone can do with their own account. Shared by the Profile tab and the Account screen. */
const INK = '#17151C';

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
    <View style={{ gap: space[2] }}>
      {header ? (
        <View style={{ gap: space[1], marginBottom: space[3] }}>
          <Text variant="title1">{profile?.first_name ?? 'Your account'}</Text>
          <Text tone="textSecondary">{session?.user.email}</Text>
        </View>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}

      {mySpace && mySpace.status === 'active' ? (
        <Row tile={c.roseFill} icon={<RowIcon name="spark" color={INK} />} title="Klin Plus" value={plan.data?.plan === 'plus' ? 'You have Plus, for both of you.' : 'You are on Free. See what Plus adds.'}
          label={`Klin Plus. ${plan.data?.plan === 'plus' ? 'You have Plus.' : 'You are on Free.'}`} hint="Opens Klin Plus" onPress={() => router.push('/plus')} />
      ) : null}

      <Card padding={0} style={{ borderRadius: 22 }}>
        <SwitchRow label="Share anonymous usage" hint="Which screens get used, never what you write or share. Off unless you turn it on." value={analyticsOn} onChange={(v) => { void toggleAnalytics(v); }} />
      </Card>

      {legalLinks ? (
        <>
          <Row tile={c.bgSunken} icon={<Glyph name="arrowUpRight" color={c.textPrimary} size={20} />} title="Terms of Use" onPress={() => openLegal('terms')} />
          <Row tile={c.bgSunken} icon={<Glyph name="lock" color={c.textPrimary} size={20} />} title="Privacy Policy" onPress={() => openLegal('privacy')} />
        </>
      ) : null}
      {mySpace && mySpace.status !== 'ended' ? (
        <Row tile={c.bgSunken} icon={<Glyph name="back" color={c.textPrimary} size={20} />} title={mySpace.status === 'pending' ? 'Cancel your invitation' : 'Leave your space'} onPress={() => router.push('/account/leave')} />
      ) : null}
      <Row tile={c.bgSunken} icon={<Glyph name="arrowRight" color={c.textPrimary} size={20} />} title="Sign out" onPress={() => void signOut()} />
      <Pressable accessibilityRole="button" accessibilityLabel="Delete my account" onPress={() => router.push('/account/delete')} hitSlop={8}
        style={({ pressed }) => ({ minHeight: 48, marginTop: space[2], alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ color: c.statusErrorText, fontFamily: 'DMSans_500Medium' }}>Delete my account</Text>
      </Pressable>
    </View>
  );
}
