import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { LetterCard } from '@/features/letters/Cards';
import { useLetters, useMarks } from '@/features/letters/hooks';
import { inView, isUnread, unreadCount, type View as ListView } from '@/features/letters/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

const EMPTY: Record<ListView, { title: string; body: (p: string) => string }> = {
  received: { title: 'No letters yet', body: (p) => `When ${p} sends you one, it will wait here for you to open.` },
  sent: { title: 'Nothing sent yet', body: (p) => `Write ${p} a letter now, or seal one to arrive on a day you choose.` },
  drafts: { title: 'No drafts', body: () => 'A letter you start and are not ready to send is kept here, only for you.' },
};

export default function Letters() {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const [view, setView] = useState<ListView>('received');
  const [archived, setArchived] = useState(false);
  const letters = useLetters(!!meId);
  const marks = useMarks(!!meId);
  const now = new Date();
  const all = letters.data ?? [];
  const mk = marks.data ?? [];
  const rows = inView(all, mk, view, meId, now, archived);
  const waiting = unreadCount(all, mk, meId, now);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <Screen band={<Band title="Letters" lead={waiting > 0 ? (waiting === 1 ? `A letter from ${partner} is waiting for you.` : `${waiting} letters from ${partner} are waiting for you.`) : null} onBack={back} />} footer={<Button label="Write a letter" arrow onPress={() => router.push('/letters/write')} />}>

      <Segmented label="Which letters" value={view} onChange={(v) => { setView(v); setArchived(false); }} options={[{ value: 'received', label: 'Received' }, { value: 'sent', label: 'Sent' }, { value: 'drafts', label: 'Drafts' }]} />

      {view !== 'drafts' ? (
        <Pressable accessibilityRole="switch" accessibilityLabel="Show archived letters" accessibilityState={{ checked: archived }} onPress={() => setArchived((v) => !v)}
          style={{ alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1.5, borderColor: archived ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: archived ? c.actionPrimaryBg : c.bgRaised }}>
          <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: archived ? c.actionPrimaryText : c.textPrimary }}>Archived</Text>
        </Pressable>
      ) : null}

      {letters.isError ? <Notice>Your letters could not load. Check your connection and open this again.</Notice> : null}

      {letters.isPending ? null : rows.length === 0 && !letters.isError ? (
        <Cell padding={24} cut={30} radius={26}>
          <Display size={24} accessibilityRole="text">{archived ? 'Nothing archived' : EMPTY[view].title}</Display>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{archived ? 'A letter you archive leaves this list but is never deleted. Find it here.' : EMPTY[view].body(partner)}</Text>
        </Cell>
      ) : (
        <View style={{ gap: space[3] }}>
          {rows.map((l) => (
            <LetterCard key={l.id} letter={l} meId={meId} partner={partner} now={now} unread={isUnread(l, mk, meId, now)}
              onPress={() => router.push({ pathname: l.deliver_at === null ? '/letters/write' : '/letters/[id]', params: { id: l.id } })} />
          ))}
        </View>
      )}
    </Screen>
  );
}
