import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAssistantSwitch, useAssistantToday, useConversations, useDeleteAllChats } from '@/features/assistant/hooks';
import { ABOUT_LINES, DELETE_CHATS_BODY, DELETE_CHATS_TITLE, SWITCH_OFF_BODY, SWITCH_OFF_TITLE, todayLabel } from '@/features/assistant/view';
import { SwitchRow } from '@/features/notifications/Rows';
import { useTheme } from '@/lib/theme';

/** Turning the assistant off (withdrawing agreement) and deleting every chat. Reached from the assistant's menu and from Profile. */
export default function AssistantSettings() {
  const router = useRouter();
  const { space } = useTheme();
  const today = useAssistantToday();
  const convs = useConversations(today.status !== 'loading');
  const sw = useAssistantSwitch();
  const wipe = useDeleteAllChats();
  const on = today.status === 'ready' || today.status === 'used_up';
  const has = (convs.data?.length ?? 0) > 0;

  const change = (v: boolean) => {
    if (v) return sw.mutate(true);
    Alert.alert(SWITCH_OFF_TITLE, SWITCH_OFF_BODY, [{ text: 'Cancel', style: 'cancel' }, { text: 'Turn off', style: 'destructive', onPress: () => sw.mutate(false) }]);
  };
  const del = () => Alert.alert(DELETE_CHATS_TITLE, DELETE_CHATS_BODY, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete all', style: 'destructive', onPress: () => wipe.mutate() }]);

  return (
    <Screen band={<Band title="Assistant" lead="Yours to switch off or delete." onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />}>
      {today.isError ? <Notice>This could not load. Check your connection and try again.</Notice> : null}
      {sw.isError ? <Notice>That did not save. Check your connection and try again.</Notice> : null}
      {wipe.isError ? <Notice>The chats could not be deleted. Check your connection and try again.</Notice> : null}
      {wipe.isSuccess && !has ? <Notice kind="success">All your assistant chats are deleted.</Notice> : null}
      <Card padding={0} style={{ borderRadius: 22 }}>
        <SwitchRow label="The assistant" hint={on ? `On. ${todayLabel(today.data)}.` : 'Off until you turn it on. Turning it on records your agreement.'} value={on} disabled={today.status === 'loading' || sw.isPending} onChange={change} />
      </Card>
      <View style={{ gap: space[2] }}>{ABOUT_LINES.map((l) => <Text key={l} variant="small" tone="textSecondary">{l}</Text>)}</View>
      {on ? <Button label="Open the assistant" kind="secondary" onPress={() => router.push('/assistant')} /> : null}
      <View style={{ gap: space[2] }}>
        <Button label="Delete all my assistant chats" kind="danger" busy={wipe.isPending} disabled={!has} onPress={del} />
        <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center' }}>{has ? 'Deleted for good, straight away. Turning the assistant off keeps your chats until you do this.' : 'You have no assistant chats.'}</Text>
      </View>
    </Screen>
  );
}
