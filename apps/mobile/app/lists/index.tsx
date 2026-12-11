import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CellMeter } from '@/components/CellMeter';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useCounts, useListActions, useLists, useListsLive } from '@/features/lists/hooks';
import { LIST_TITLE_MAX, LISTS_PER_SPACE, summary, titleProblem } from '@/features/lists/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Lists() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  useListsLive(mySpace?.id);
  const lists = useLists(!!session);
  const counts = useCounts(!!session);
  const actions = useListActions();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rows = lists.data ?? [];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));

  const make = async () => {
    if (!mySpace || !session) return;
    const problem = titleProblem(title);
    if (problem) return setError(problem);
    setError(null);
    try {
      const id = await actions.create.mutateAsync({ relationshipId: mySpace.id, userId: session.user.id, title });
      setTitle(''); setAdding(false);
      if (id) router.push({ pathname: '/lists/[id]', params: { id } });
    } catch (e) { setError(dbMessage(e as never)); }
  };

  return (
    <Screen band={<Band title="Lists" onBack={back} />} footer={adding ? undefined : <Button label="New list" arrow onPress={() => setAdding(true)} disabled={rows.length >= LISTS_PER_SPACE} />}>
      {lists.isError ? <Notice>The lists could not load. Check your connection and open this again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}
      {adding ? (
        <Card padding={16} label="New list">
          <View style={{ gap: space[3] }}>
            <Field label="What is the list for?" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" autoFocus maxLength={LIST_TITLE_MAX + 20} placeholder="Things for the weekend away" returnKeyType="done" onSubmitEditing={() => { void make(); }} />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <Button label="Make the list" onPress={() => { void make(); }} busy={actions.create.isPending} disabled={title.trim().length === 0} />
              <Button label="Cancel" kind="quiet" onPress={() => { setAdding(false); setTitle(''); setError(null); }} disabled={actions.create.isPending} />
            </View>
          </View>
        </Card>
      ) : null}
      {lists.isPending ? null : rows.length === 0 && !lists.isError && !adding ? (
        <Card padding={24} label="No lists yet">
          <Text variant="title3">No lists yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Make one for the shopping, a trip, or the things you keep forgetting. You can both add to it and tick things off.</Text>
        </Card>
      ) : (
        <View style={{ gap: space[3] }}>
          {rows.map((l) => {
            const line = counts.isSuccess ? summary(counts.data.get(l.id)) : '';
            return (
              <Card key={l.id} padding={18} onPress={() => router.push({ pathname: '/lists/[id]', params: { id: l.id } })} label={`${l.title}. ${line}`} hint="Opens the list">
                <Display size={26} accessibilityRole="text" numberOfLines={2}>{l.title}</Display>
                {counts.isSuccess ? <View style={{ marginTop: space[3] }}><CellMeter done={counts.data.get(l.id)?.done ?? 0} total={(counts.data.get(l.id)?.open ?? 0) + (counts.data.get(l.id)?.done ?? 0)} cells={6} height={16} gap={4} filled={c.roseFill} empty={c.bgSunken} /></View> : null}
                {line ? <Text variant="small" tone="textSecondary" style={{ marginTop: space[2] }}>{line}</Text> : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
