import { PageSafe } from '@/components/Screen';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { Avatar } from '@/components/Avatar';
import { Display } from '@/components/Display';
import { Hero } from '@/features/home/Hero';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { ActionSheet, type SheetAction } from '@/features/chat/ActionSheet';
import { Bubble } from '@/features/chat/Bubble';
import { Composer, type ComposerMode } from '@/features/chat/Composer';
import { MediaViewer } from '@/features/chat/MediaViewer';
import { VoiceHost } from '@/features/chat/VoiceHost';
import { useVoice } from '@/features/chat/voice-store';
import { signedUrl } from '@/features/chat/api';
import { isMediaKind, MediaProblem, problemText } from '@/features/chat/media';
import { pick } from '@/features/chat/upload';
import { startCall } from '@/features/calls/api';
import { callsSupported } from '@/features/calls/engine';
import { NEEDS_BUILD, type CallKind } from '@/features/calls/state';
import { canEdit, reactionChips, type Msg } from '@/features/chat/list';
import { useChat } from '@/features/chat/useChat';
import { useSession } from '@/features/session/SessionProvider';
import { useStreak } from '@/features/streaks/hooks';
import { chatChip } from '@/features/streaks/state';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { canReportMessage, messageTarget, type ReportTarget } from '@/features/reports/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const GLASS_RING = { borderWidth: 1, borderColor: 'rgba(246,237,231,0.3)' } as const;

export default function Chat() {
  const { session, space: mySpace } = useSession();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => { const s = AppState.addEventListener('change', (st) => setForeground(st === 'active')); return () => s.remove(); }, []);

  if (!session || !mySpace || mySpace.status !== 'active' && mySpace.status !== 'ended') return null;
  return <ChatBody meId={session.user.id} relationshipId={mySpace.id} partner={mySpace.partnerNickname || mySpace.partnerName || 'Your partner'} partnerRealName={mySpace.partnerName} partnerAvatar={mySpace.partnerAvatarPath} active={focused && foreground} />;
}

function ChatBody({ meId, relationshipId, partner, partnerRealName, partnerAvatar, active }: { meId: string; relationshipId: string; partner: string; partnerRealName: string | null; partnerAvatar: string | null; active: boolean }) {
  const { c, space } = useTheme();
  const router = useRouter();
  const { writable } = useSession();
  const chat = useChat({ relationshipId, meId, active, readOnly: !writable });
  const streak = useStreak(relationshipId, active);
  const chip = chatChip(streak.data, partner);
  const [viewing, setViewing] = useState<Msg | null>(null);
  const [mode, setMode] = useState<ComposerMode>(null);
  const [sheetFor, setSheetFor] = useState<Msg | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  // A moment's wait so the sheet or viewer that sent us here has finished closing; two modals changing at once can fail on iPhone.
  const reportMessage = (m: Msg) => { const t = messageTarget(chat.messages[m.id] ?? m, relationshipId, nameOf(m)); setTimeout(() => setReporting(t), 400); };

  const nameOf = (m: Msg | undefined) => (!m ? partner : m.sender_id === meId ? 'You' : partner);

  const onSubmit = async (text: string, current: ComposerMode): Promise<boolean> => {
    setActionError(null);
    if (current?.kind === 'edit') {
      const { error } = await chat.edit(current.message.id, text);
      if (error) { setActionError(dbMessage(error)); return false; }
      setMode(null);
      return true;
    }
    const ok = chat.send(text, current?.kind === 'reply' ? current.message.id : null);
    if (ok) setMode(null);
    return ok;
  };

  const toggleVoice = async (m: Msg) => {
    const file = m.message_attachments?.[0];
    if (!file) return;
    const cur = useVoice.getState();
    if (cur.id === m.id) return cur.toggle(m.id, cur.url ?? '', file.duration_ms ?? null);
    const url = await signedUrl(file.storage_path);
    if (!url) return setActionError('That voice note could not be loaded. Check your connection and try again.');
    useVoice.getState().toggle(m.id, url, file.duration_ms ?? null);
  };

  const attach = () => {
    const go = async (source: 'camera' | 'library') => {
      setActionError(null);
      try {
        const picked = await pick(source);
        if (!picked) return;
        chat.sendMedia(picked, mode?.kind === 'reply' ? mode.message.id : null);
        setMode(null);
      } catch (e) {
        setActionError(e instanceof MediaProblem ? problemText(e.reason) : problemText('unreadable'));
      }
    };
    Alert.alert('Send a photo or video', 'It is saved in your chat. Only the two of you can see it.', [
      { text: 'Take a photo or video', onPress: () => void go('camera') },
      { text: 'Choose from your library', onPress: () => void go('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const actionsFor = (m: Msg): SheetAction[] => {
    const list: SheetAction[] = [];
    if (!m.deleted_at) {
      list.push({ label: 'Reply', onPress: () => setMode({ kind: 'reply', message: m, name: nameOf(m) }) });
      if (m.body) list.push({ label: 'Copy text', onPress: () => void Clipboard.setStringAsync(m.body ?? '') });
      if (canEdit(m, meId)) list.push({ label: 'Edit', onPress: () => setMode({ kind: 'edit', message: m }) });
      if (m.sender_id === meId) list.push({
        label: 'Delete', danger: true,
        onPress: () => Alert.alert('Delete this message?', 'It is removed for both of you and cannot be brought back.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: async () => { const { error } = await chat.remove(m.id); if (error) setActionError(dbMessage(error)); } },
        ]),
      });
    }
    if (canReportMessage(m, meId)) list.push({ label: 'Report', danger: true, onPress: () => reportMessage(m) });
    list.push({ label: 'Close', onPress: () => {} });
    return list;
  };

  const ring = async (kind: CallKind) => {
    const { id, error } = await startCall(relationshipId, kind);
    if (error) { setActionError(dbMessage(error)); return; }
    router.push({ pathname: '/call/[id]', params: { id } });
  };
  const callMenu = () => {
    if (!writable) { router.push('/calls'); return; }
    if (!callsSupported()) { Alert.alert('Calls', `${NEEDS_BUILD} You can still see the call history.`, [{ text: 'Call history', onPress: () => router.push('/calls') }, { text: 'OK', style: 'cancel' }]); return; }
    Alert.alert(`Call ${partner}`, undefined, [
      { text: 'Voice call', onPress: () => { void ring('audio'); } },
      { text: 'Video call', onPress: () => { void ring('video'); } },
      { text: 'Call history', onPress: () => router.push('/calls') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const retryOrDiscard = (m: Msg) => Alert.alert('This message was not sent', undefined, [
    { text: 'Try again', onPress: () => chat.retry(m.id) },
    { text: 'Delete', style: 'destructive', onPress: () => chat.discard(m.id) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const react = async (m: Msg, emoji: string) => { const { error } = await chat.react(m.id, emoji); if (error) setActionError(dbMessage(error)); };

  const mineEmoji: Record<string, boolean> = {};
  if (sheetFor) for (const r of chat.reactions) if (r.message_id === sheetFor.id && r.user_id === meId) mineEmoji[r.emoji] = true;

  return (
    <PageSafe edges={['left', 'right']}>
      {active ? <StatusBar style="light" /> : null}
      <Hero compact>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar name={partnerRealName} path={partnerAvatar} tone="terracotta" size={56} />
          <View style={{ flex: 1 }}>
            <Display size={24} accessibilityRole="header" numberOfLines={1} style={{ color: '#F6EDE7' }}>{partner}</Display>
            <Text variant="small" accessibilityLiveRegion="polite" style={{ color: c.roseFill }}>{chat.partnerTyping ? 'Typing…' : ' '}</Text>
          </View>
          {chip ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Streak. ${chip.run}. ${chip.note}`} accessibilityHint="Opens streaks" onPress={() => router.push('/streaks')}
              style={{ maxWidth: 120, paddingVertical: space[1], paddingHorizontal: space[3], borderRadius: 16, backgroundColor: 'rgba(246,237,231,0.14)' }}>
              <Text variant="caption" style={{ color: '#F6EDE7', fontFamily: 'DMSans_700Bold' }}>{chip.run}</Text>
            </Pressable>
          ) : null}
          <RoundButton label="Call" kind="glass" size={44} style={GLASS_RING} onPress={callMenu}>{(col) => <Glyph name="video" color={col} size={20} />}</RoundButton>
          <RoundButton label="Search the chat" kind="glass" size={44} style={GLASS_RING} onPress={() => router.push('/chat-search')}>{(col) => <Glyph name="search" color={col} size={20} />}</RoundButton>
        </View>
      </Hero>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {chat.loadError ? (
          <View style={{ padding: space[5], gap: space[3] }}>
            <Notice>Messages could not load. Check your connection and try again.</Notice>
            <Button label="Try again" kind="secondary" onPress={chat.reload} />
          </View>
        ) : null}
        {actionError || chat.mediaProblem ? <View style={{ paddingHorizontal: space[5], paddingTop: space[3] }}><Notice>{actionError ?? (chat.mediaProblem ? problemText(chat.mediaProblem) : '')}</Notice></View> : null}

        {!chat.loaded && !chat.loadError ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading messages" /></View>
        ) : chat.loaded && chat.rows.length === 0 ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: space[6], gap: space[2] }}>
            <Display size={34} style={{ textAlign: 'center' }}>{`Say hello\nto ${partner}`}</Display>
          </View>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            bounces={false}
            overScrollMode="never"
            inverted
            data={chat.rows}
            keyExtractor={(r) => r.key}
            extraData={[chat.reactions, chat.seenId]}
            contentContainerStyle={{ paddingHorizontal: space[5], paddingVertical: space[3] }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onEndReachedThreshold={0.4}
            onEndReached={() => void chat.loadOlder()}
            ListFooterComponent={chat.loadingOlder ? <ActivityIndicator style={{ margin: space[4] }} color={c.textSecondary} accessibilityLabel="Loading earlier messages" /> : undefined}
            renderItem={({ item }) => item.type === 'day'
              ? <View style={{ alignSelf: 'center', marginVertical: space[3] }}><Text variant="caption" tone="textSecondary">{item.label}</Text></View>
              : (
                <Bubble
                  message={item.message}
                  mine={item.mine}
                  groupStart={item.groupStart}
                  groupEnd={item.groupEnd}
                  senderName={nameOf(item.message)}
                  quoted={item.message.reply_to_id ? chat.messages[item.message.reply_to_id] : undefined}
                  quotedName={nameOf(item.message.reply_to_id ? chat.messages[item.message.reply_to_id] : undefined)}
                  chips={reactionChips(chat.reactions, item.message.id, meId)}
                  seen={chat.seenId === item.message.id}
                  onActions={() => { if (writable) setSheetFor(item.message); }}
                  onOpen={() => { if (isMediaKind(item.message.kind)) setViewing(item.message); else if (item.message.kind === 'voice') void toggleVoice(item.message); }}
                  onRetry={() => retryOrDiscard(item.message)}
                  onChip={(e) => { if (writable) void react(item.message, e); }}
                />
              )}
          />
        )}

        {writable
          ? <Composer mode={mode} onCancelMode={() => setMode(null)} onSubmit={onSubmit} onTyping={chat.notifyTyping} onAttach={attach} onVoice={(r) => { chat.sendVoice(r, mode?.kind === 'reply' ? mode.message.id : null); setMode(null); }} onProblem={setActionError} />
          : <View style={{ padding: space[5] }}><Text variant="small" tone="textSecondary">This space has ended, so the chat can be read but not added to.</Text></View>}
      <VoiceHost />
      <MediaViewer message={viewing ? chat.messages[viewing.id] ?? viewing : null} who={viewing ? nameOf(viewing) : ''} onClose={() => setViewing(null)}
        onReport={viewing && canReportMessage(viewing, meId) ? () => { const m = viewing; setViewing(null); reportMessage(m); } : undefined} />
      <ReportSheet target={reporting} partner={partner} onClose={() => setReporting(null)} />
      </KeyboardAvoidingView>

      <ActionSheet visible={!!sheetFor} onClose={() => setSheetFor(null)} mine={mineEmoji} onReact={(e) => sheetFor && void react(sheetFor, e)} actions={sheetFor ? actionsFor(sheetFor) : []} />
    </PageSafe>
  );
}
