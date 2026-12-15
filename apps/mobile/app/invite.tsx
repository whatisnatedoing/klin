import { useState } from 'react';
import { Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatInviteCode } from '@klin/validation';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { usePage } from '@/components/Page';
import { Rings } from '@/components/Rings';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { StepBand } from '@/features/onboarding/StepBand';
import { shareMessage } from '@/features/pairing/copy';
import { track } from '@/lib/analytics';
import { useTheme } from '@/lib/theme';

const CARD = '#1E1B24';
const CREAM = '#F6EDE7';

export default function Invite() {
  const { code = '', expires } = useLocalSearchParams<{ code?: string; expires?: string }>();
  const router = useRouter();
  const { space } = useTheme();
  const page = usePage();
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const result = await Share.share({ message: shareMessage(code) }).catch(() => null);
    if (result?.action === Share.sharedAction) track({ name: 'invite_shared', via: 'share_sheet' });
  };
  const copy = async () => {
    await Clipboard.setStringAsync(formatInviteCode(code));
    track({ name: 'invite_shared', via: 'copy' });
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  const days = expires ? Math.max(1, Math.round((new Date(expires).getTime() - Date.now()) / 86_400_000)) : 7;

  const shown = formatInviteCode(code);

  return (
    <Screen
      band={<StepBand title="Your invitation" lead={`Send this code to your partner. It works once and expires in ${days} days.`} />}
      footer={<Button label="Done" arrow onPress={() => router.replace('/')} />}
    >
      <Cell fill={CARD} padding={20} cut={30} behind={page.color} style={{ minHeight: 150, justifyContent: 'space-between' }}>
        <Rings color={CREAM} opacity={0.12} step={34} rings={5} />
        <View accessible accessibilityLabel={`Invitation code ${shown.split('').join(' ')}`} style={{ gap: space[2] }}>
          <Text variant="small" style={{ color: 'rgba(246,237,231,0.7)' }}>Your code</Text>
          <Display size={44} selectable numberOfLines={1} adjustsFontSizeToFit style={{ color: CREAM, letterSpacing: 2 }}>{shown}</Display>
        </View>
      </Cell>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <Button label={copied ? 'Copied' : 'Copy the code'} kind="secondary" onPress={copy} style={{ flex: 1, paddingLeft: space[3], paddingRight: space[3] }} />
        <Button label="Share the code" kind="secondary" onPress={share} style={{ flex: 1, paddingLeft: space[3], paddingRight: space[3] }} />
      </View>
      <Notice kind="info">They download Klin, create an account and enter it. Your partner looks over the invitation and chooses to join. Nobody is added to your space without saying yes. Lost the code? Create a new one, and the old one stops working.</Notice>
    </Screen>
  );
}
