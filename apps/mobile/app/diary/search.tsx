import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { EntryCard } from '@/features/diary/Cards';
import { useDiarySearch } from '@/features/diary/hooks';
import { searchProblem, snippet } from '@/features/diary/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Search() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const [text, setText] = useState('');
  const { q, query, active } = useDiarySearch(mySpace?.id, text);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/diary'));
  const rows = q.data ?? [];

  return (
    <Screen footer={<Button label="Back" kind="quiet" onPress={back} />}>
      <View style={{ gap: space[2] }}>
        <Display size={44}>Search</Display>
        <Text tone="textSecondary">Looks through your own entries and the ones you share. Private entries stay private.</Text>
      </View>
      <Field label="Search the diary" value={text} onChangeText={setText} autoFocus autoCorrect={false} returnKeyType="search" placeholder="A word or a name" />
      {text.trim().length > 0 && searchProblem(text) ? <Text variant="small" tone="textSecondary">{searchProblem(text)}</Text> : null}
      {q.isError ? <Notice>The search did not work. Check your connection and try again.</Notice> : null}
      {active && q.isSuccess && rows.length === 0 ? (
        <Card padding={20} label="Nothing found"><Text variant="title3">Nothing found</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>No entry mentions “{query}”. Try a shorter word.</Text></Card>
      ) : null}
      {active ? rows.map((e) => (
        <EntryCard key={e.id} entry={e} meId={meId} partnerName={partner} line={snippet(e.body, query)} onPress={() => router.push({ pathname: '/diary/[id]', params: { id: e.id } })} />
      )) : null}
    </Screen>
  );
}
