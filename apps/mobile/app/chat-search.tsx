import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { excerpt, lineText, parts, searchProblem, whoWhen, type Hit } from '@/features/chat/search';
import { useChatSearch, useContext } from '@/features/chat/useSearch';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

/** Looks through your own chat for a word or a name. Tap a result to read the lines around it. */
export default function ChatSearch() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const [text, setText] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const { q, query, active, hits } = useChatSearch(mySpace?.id, text);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chat'));
  const problem = text.trim().length > 0 ? searchProblem(text) : null;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      </View>
      <View style={{ gap: space[2] }}>
        <Display size={44}>Search</Display>
        <Text tone="textSecondary">Looks through your chat with {partner}. Only the two of you can see what it finds.</Text>
      </View>
      <Field label="Search the chat" value={text} onChangeText={setText} autoFocus autoCorrect={false} returnKeyType="search" placeholder="A word or a name" />
      {problem ? <Text variant="small" tone="textSecondary">{problem}</Text> : null}
      {q.isError ? <Notice>The search did not work. Check your connection and try again.</Notice> : null}
      {active && q.isPending ? <ActivityIndicator color={c.textSecondary} accessibilityLabel="Searching" /> : null}
      {active && q.isSuccess && hits.length === 0 ? (
        <Card padding={20} label="Nothing found"><Text variant="title3">Nothing found</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>No message mentions “{query}”. Photos and videos are not searched. Try a shorter word.</Text></Card>
      ) : null}
      {active ? hits.map((h) => (
        <Result key={h.id} hit={h} query={query} meId={meId} partner={partner} open={open === h.id} onToggle={() => setOpen(open === h.id ? null : h.id)} />
      )) : null}
      {active && q.hasNextPage ? <Button label="Show older" kind="secondary" busy={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
    </Screen>
  );
}

function Result({ hit, query, meId, partner, open, onToggle }: { hit: Hit; query: string; meId: string; partner: string; open: boolean; onToggle: () => void }) {
  const { c, space } = useTheme();
  const ctx = useContext(open ? hit.id : null);
  const line = excerpt(hit.body, query);
  const who = whoWhen(hit, meId, partner);
  return (
    <Card padding={16} onPress={onToggle} label={`${who}: ${line}`} hint={open ? 'Hides the lines around it' : 'Shows the lines around it'} style={{ gap: space[2] }}>
      <Text variant="caption" tone="textSecondary">{who}</Text>
      <Text>{parts(line, query).map((p, i) => <Text key={i} style={p.hit ? { fontFamily: 'DMSans_700Bold' } : undefined}>{p.text}</Text>)}</Text>
      {open ? (
        <View style={{ gap: space[2], marginTop: space[2], paddingTop: space[3], borderTopWidth: 1, borderTopColor: c.borderSubtle }}>
          {ctx.isPending ? <ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading" /> : null}
          {ctx.isError ? <Text variant="small" tone="textSecondary">Those lines could not load.</Text> : null}
          {(ctx.data ?? []).map((m) => (
            <View key={m.id} style={{ gap: 2 }}>
              <Text variant="caption" tone="textSecondary">{m.sender_id === meId ? 'You' : partner}</Text>
              <Text style={m.id === hit.id ? { fontFamily: 'DMSans_700Bold' } : undefined} tone={m.id === hit.id ? 'textPrimary' : 'textSecondary'}>{lineText(m)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
