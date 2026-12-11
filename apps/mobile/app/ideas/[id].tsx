import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useIdeas, useItems, useSaveItem } from '@/features/bucket/hooks';
import { categoryLabel, fromIdea, savedIdeaIds, surprise } from '@/features/bucket/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Idea() {
  const router = useRouter();
  const { space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space: mySpace, session } = useSession();
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';
  const ideas = useIdeas();
  const items = useItems(!!session);
  const save = useSaveItem();
  const [error, setError] = useState<string | null>(null);
  const idea = ideas.data?.find((i) => i.id === id) ?? null;
  const onList = (items.data ?? []).find((i) => i.date_idea_id === id) ?? null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/ideas'));
  const top = <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton></View>;

  if (ideas.isPending) return <Screen>{top}</Screen>;
  if (!idea) return <Screen footer={<Button label="Back to ideas" kind="secondary" onPress={back} />}>{top}<Notice kind="info">That idea is not on the shelf any more.</Notice></Screen>;

  const add = async () => {
    if (!mySpace || !session) return;
    setError(null);
    try {
      const d = fromIdea(idea);
      const newId = await save.mutateAsync({ id: null, relationshipId: mySpace.id, userId: session.user.id, title: d.title, description: d.description, category: d.category, target_on: null, date_idea_id: d.date_idea_id });
      if (newId) router.replace({ pathname: '/bucket/[id]', params: { id: newId } });
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const another = () => { const one = surprise(ideas.data ?? [], savedIdeaIds(items.data ?? []), idea.id); if (one) router.replace({ pathname: '/ideas/[id]', params: { id: one.id } }); };

  return (
    <Screen footer={
      <View style={{ gap: space[3] }}>
        {onList ? <Button label="See it on your list" arrow onPress={() => router.push({ pathname: '/bucket/[id]', params: { id: onList.id } })} /> : <Button label="Save to our bucket list" arrow onPress={() => { void add(); }} busy={save.isPending} />}
        <Button label="Put it in the calendar" kind="secondary" onPress={() => router.push({ pathname: '/event/new', params: { title: idea.title } })} />
        <Button label="Show me another" kind="quiet" onPress={another} />
      </View>
    }>
      {top}
      <Cell fill="#FBEFE8" ring={false} cut={36} radius={28} padding={22} washes={[{ x: 0.16, y: 0.14, rx: 0.7, ry: 0.8, color: '#F4B8C5' }, { x: 0.94, y: 1, rx: 0.6, ry: 0.8, color: '#E9A77E' }]} style={{ minHeight: 260, justifyContent: 'space-between', gap: space[5] }}>
        <Text variant="small" style={{ color: '#3B363E' }}>{categoryLabel(idea.category)}</Text>
        <Display size={idea.title.length > 28 ? 36 : 44} style={{ color: '#17151C' }}>{idea.title}</Display>
      </Cell>
      {error ? <Notice>{error}</Notice> : null}
      <Text variant="letter">{idea.description}</Text>
      {idea.long_distance_friendly ? <Text variant="small" tone="textSecondary">This one works across a distance too.</Text> : null}
      {onList ? <Text variant="small" tone="textSecondary">{`It is already on your list${onList.completed_at ? ', and you have done it' : ''}.`}</Text> : <Text variant="small" tone="textSecondary">{`Saving it adds it to your shared bucket list. ${partner} will be told something was added, not what.`}</Text>}
    </Screen>
  );
}
