import { useState } from 'react';
import { Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatInviteCode } from '@klin/validation';
import { Button } from '@/components/Button';
import { Glow } from '@/components/Glow';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { shareMessage } from '@/features/pairing/copy';
import { track } from '@/lib/analytics';
import { useTheme } from '@/lib/theme';

export default function Invite() {
  const { code = '', expires } = useLocalSearchParams<{ code?: string; expires?: string }>();
  const router = useRouter();
  const { c, space, radius } = useTheme();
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

  return (
    <Screen
      footer={
        <>
          <Button label="Share the code" arrow onPress={share} />
          <Button label={copied ? 'Copied' : 'Copy the code'} kind="secondary" onPress={copy} />
          <Button label="Done" kind="quiet" onPress={() => router.replace('/')} />
        </>
      }
    >
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Your invitation</Text>
        <Text tone="textSecondary">Send this code to your partner. They download Klin, create an account and enter it. It works once and expires in {days} days.</Text>
      </View>
      <Glow padding={space[7]} style={{ borderRadius: radius.hero }}>
        <View accessible accessibilityLabel={`Invitation code ${formatInviteCode(code).split('').join(' ')}`} style={{ alignItems: 'center', gap: space[2] }}>
          <Text variant="small" tone="textOnGlow">Your code</Text>
          <Text variant="display" selectable>{formatInviteCode(code)}</Text>
        </View>
      </Glow>
      <Notice kind="info">Your partner looks over the invitation and chooses to join. Nobody is added to your space without saying yes. Lost the code? Create a new one, and the old one stops working.</Notice>
    </Screen>
  );
}
