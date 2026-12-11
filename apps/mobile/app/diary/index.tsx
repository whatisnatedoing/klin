import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Glyph, Heart } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { EntryCard } from '@/features/diary/Cards';
import { useEntries } from '@/features/diary/hooks';
import { byMonth, inScope, lastWritten, type Scope } from '@/features/diary/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Diary() {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const today = todayIso();
  const [scope, setScope] = useState<Scope>('mine');
  const [faves, setFaves] = useState(false);
  const q = useEntries(!!meId);
  const all = q.data ?? [];
  const rows = inScope(all, scope, meId, scope === 'mine' && faves);
  const months = byMonth(rows, today);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const write = () => router.push({ pathname: '/diary/write', params: { kind: scope === 'ours' ? 'shared' : 'private' } });
  const open = (id: string) => router.push({ pathname: '/diary/[id]', params: { id } });

  return (
    <Screen band={<Band title="Diary" lead={scope === 'mine' ? 'Private unless you share an entry.' : `${partner} can read and comment.`} onBack={back} right={<RoundButton label="Search the diary" kind="glass" size={44} onPress={() => router.push('/diary/search')}>{(col) => <Glyph name="search" color={col} size={20} />}</RoundButton>} />} footer={<Button label={scope === 'ours' ? 'Write for both of you' : 'Write'} arrow onPress={write} />}>
      <Segmented label="Which diary" value={scope} onChange={setScope} options={[{ value: 'mine', label: 'Mine' }, { value: 'ours', label: 'Ours' }]} />

      {scope === 'mine' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
          <Text variant="small" tone="textSecondary" style={{ flex: 1 }}>{q.isSuccess ? lastWritten(all, meId, today) : ''}</Text>
          <Pressable accessibilityRole="switch" accessibilityLabel="Show favourites only" accessibilityState={{ checked: faves }} onPress={() => setFaves((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1.5, borderColor: faves ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: faves ? c.actionPrimaryBg : c.bgRaised }}>
            <Heart color={faves ? c.actionPrimaryText : c.roseText} size={14} />
            <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: faves ? c.actionPrimaryText : c.textPrimary }}>Favourites</Text>
          </Pressable>
        </View>
      ) : null}

      {q.isError ? <Notice>Your diary could not load. Check your connection and open it again.</Notice> : null}

      {q.isPending ? null : rows.length === 0 && !q.isError ? (
        <Card padding={24} label="Nothing here yet">
          <Text variant="title3">{faves ? 'No favourites yet' : scope === 'mine' ? 'Nothing written yet' : 'Nothing shared yet'}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>
            {faves ? 'Open an entry and mark it as a favourite to find it here.'
              : scope === 'mine' ? 'Write a few lines about today. Nobody sees it unless you share it.'
              : `Write something for both of you, or share one of your entries. ${partner} will be told, not shown the words in the notification.`}
          </Text>
        </Card>
      ) : (
        months.map((m) => (
          <View key={m.key} style={{ gap: space[3] }}>
            <Display size={24}>{m.label}</Display>
            {m.entries.map((e) => <EntryCard key={e.id} entry={e} meId={meId} partnerName={partner} onPress={() => open(e.id)} />)}
          </View>
        ))
      )}
    </Screen>
  );
}
