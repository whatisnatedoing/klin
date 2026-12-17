import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { PageSafe } from '@/components/Screen';
import { Text } from '@/components/Text';
import { AssistantError } from '@/features/assistant/api';
import { useAttachStore } from '@/features/assistant/attach-store';
import { AssistantBubble, Thinking } from '@/features/assistant/Bubble';
import { AssistantComposer } from '@/features/assistant/Composer';
import { useAssistantSwitch, useAssistantToday, useConversations, useDeleteAllChats, useMessages, useSendMessage } from '@/features/assistant/hooks';
import { errorText } from '@/features/assistant/state';
import { ABOUT_LINES, canSend, chatRows, composerNote, DELETE_CHATS_BODY, DELETE_CHATS_TITLE, todayLabel, todayPill, type LocalReply } from '@/features/assistant/view';
import { useTheme } from '@/lib/theme';

const STARTERS = ['Help me say sorry properly', 'Help me write a short note to say thank you', 'I want to say something difficult kindly'];

export default function Assistant() {
  const router = useRouter();
  const { c, space } = useTheme();
  const today = useAssistantToday();
  const status = today.status;
  const convs = useConversations(status === 'ready' || status === 'used_up');
  const [picked, setPicked] = useState<string | null | undefined>(undefined);   // undefined: the latest chat; null: a new one
  const current = picked === undefined ? convs.data?.[0]?.id ?? null : picked;
  const msgs = useMessages(current);
  const sender = useSendMessage();
  const sw = useAssistantSwitch();
  const wipe = useDeleteAllChats();
  const attached = useAttachStore();
  const [draft, setDraft] = useState('');
  const [local, setLocal] = useState<LocalReply[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const rows = chatRows(msgs.data ?? [], local, sender.pending, current);
  const listData = [...rows].reverse();           // the list is inverted so it opens at the newest message

  const send = async () => {
    const text = draft.trim();
    if (!canSend(text, { sending: sender.isSending, status })) return;
    setProblem(null); setDraft('');
    try {
      const r = await sender.send({ conversationId: current, message: text, attachments: attached.items });
      attached.clear();
      setPicked(r.conversation_id);
      if (!r.stored) setLocal((l) => [...l, { id: `local-${Date.now()}`, conversationId: r.conversation_id, body: r.reply.body, at: Date.now(), asked: text }]);
    } catch (e) {
      setDraft(text);                              // nothing was lost: it is back in the box to try again
      setProblem(errorText(e instanceof AssistantError ? e.code : 'failed'));
    }
  };

  const confirmDelete = () => Alert.alert(DELETE_CHATS_TITLE, DELETE_CHATS_BODY, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete all', style: 'destructive', onPress: () => wipe.mutate(undefined, { onSuccess: () => { setPicked(null); setLocal([]); setProblem(null); }, onError: () => setProblem('The chats could not be deleted. Check your connection and try again.') }) },
  ]);
  const menu = () => Alert.alert('Assistant', undefined, [
    { text: 'New chat', onPress: () => { setPicked(null); setProblem(null); } },
    { text: 'Settings', onPress: () => router.push('/assistant/settings') },
    { text: 'Delete all chats', style: 'destructive', onPress: confirmDelete },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const pill = todayPill(today.data);
  const band = (
    <Band title="Assistant" lead="Private to you. It only sees what you type or attach."
      right={<>
        {pill ? <View accessible accessibilityLabel={todayLabel(today.data)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(246,237,231,0.14)', justifyContent: 'center' }}><Text variant="small" style={{ color: '#F6EDE7' }}>{pill}</Text></View> : null}
        <RoundButton label="Assistant menu" kind="glass" size={44} onPress={menu}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton>
      </>} />
  );

  if (status === 'loading' || status === 'off') {
    return (
      <PageSafe edges={['left', 'right', 'bottom']}>
        {band}
        {status === 'loading' && !today.isError ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading" /></View>
        ) : today.isError ? (
          <View style={{ padding: space[5], gap: space[3] }}>
            <Notice>The assistant could not load. Check your connection and try again.</Notice>
            <Button label="Try again" kind="secondary" onPress={() => void today.refetch()} />
          </View>
        ) : (
          <FirstRun busy={sw.isPending} failed={sw.isError} onOn={() => sw.mutate(true)} />
        )}
      </PageSafe>
    );
  }

  const used = status === 'used_up';
  return (
    <PageSafe edges={['left', 'right']}>
      {band}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {msgs.isError ? <View style={{ padding: space[5] }}><Notice>Your chat could not load. Check your connection and try again.</Notice></View> : null}
        {rows.length === 0 && !sender.isSending && !msgs.isLoading ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: space[5], gap: space[3] }}>
            <Display size={30} style={{ textAlign: 'center' }}>{'What would you like\nhelp with?'}</Display>
            <Text tone="textSecondary" style={{ textAlign: 'center', marginBottom: space[2] }}>Write it in your own words, or start with one of these.</Text>
            {STARTERS.map((s) => (
              <Pressable key={s} accessibilityRole="button" accessibilityLabel={`Use: ${s}`} onPress={() => setDraft(s)}
                style={{ minHeight: 48, paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: 24, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle, justifyContent: 'center' }}>
                <Text variant="small">{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : msgs.isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading your chat" /></View>
        ) : (
          <FlatList
            style={{ flex: 1 }} inverted data={listData} keyExtractor={(r) => r.id}
            ListHeaderComponent={sender.isSending ? <Thinking /> : undefined}
            ListFooterComponent={<Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginVertical: space[3] }}>An AI wrote these replies. It can be wrong, and it is not a therapist.</Text>}
            contentContainerStyle={{ paddingHorizontal: space[5], paddingVertical: space[3] }}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
            renderItem={({ item }) => <AssistantBubble row={item} />}
          />
        )}
        {problem ? <View style={{ paddingHorizontal: space[5], paddingBottom: space[2] }}><Notice>{problem}</Notice></View> : null}
        <AssistantComposer
          value={draft} onChange={setDraft} onSend={() => void send()} onAttach={() => router.push('/assistant/attach')} onRemove={attached.remove}
          attached={attached.items} canSend={canSend(draft, { sending: sender.isSending, status })} disabled={used}
          note={composerNote(status, today.data) || 'Only this chat and what you attach is shared. Not a therapist.'}
          placeholder={used ? 'Back tomorrow' : 'Ask anything'} />
      </KeyboardAvoidingView>
    </PageSafe>
  );
}

function FirstRun({ onOn, busy, failed }: { onOn: () => void; busy: boolean; failed: boolean }) {
  const { space } = useTheme();
  return (
    <View style={{ flex: 1, padding: space[5], gap: space[4], justifyContent: 'space-between' }}>
      <View style={{ gap: space[4] }}>
        <Display size={28} accessibilityRole="header">Help finding the words</Display>
        <Card style={{ gap: space[3] }}>
          {ABOUT_LINES.map((l) => <Text key={l}>{l}</Text>)}
        </Card>
        <Text variant="small" tone="textSecondary">Turning it on records your agreement. What you send is processed by OpenAI to write the reply, and we ask OpenAI not to store it. You can turn it off, and delete your chats, whenever you like.</Text>
        {failed ? <Notice>That did not work. Check your connection and try again.</Notice> : null}
      </View>
      <Button label="Turn on the assistant" arrow busy={busy} onPress={onOn} />
    </View>
  );
}
