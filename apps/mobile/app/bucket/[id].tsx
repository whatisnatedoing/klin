import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { PhotoStrip } from '@/features/photos/Strip';
import { removeAllPhotos } from '@/features/photos/api';
import { useItem, useItemActions, useMemoryTitle } from '@/features/bucket/hooks';
import { categoryLabel, doneLine, targetLine } from '@/features/bucket/state';
import { todayIso } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function BucketItem() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, space: mySpace } = useSession();
  const item = useItem(id);
  const actions = useItemActions();
  const [error, setError] = useState<string | null>(null);
  const it = item.data ?? null;
  const memTitle = useMemoryTitle(it?.completion_memory_id ?? null);
  const today = todayIso();
  const canDelete = !!it && (it.author_id === null || it.author_id === session?.user.id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/bucket'));
  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {it ? <RoundButton label="More" kind="paper" size={44} onPress={() => menu()}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton> : null}
    </View>
  );
  const run = async (f: () => Promise<unknown>, after?: () => void) => { setError(null); try { await f(); after?.(); } catch (e) { setError(dbMessage(e as never)); } };
  const menu = () => {
    if (!it) return;
    const list: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [{ text: 'Change it', onPress: () => router.push({ pathname: '/bucket/edit', params: { id: it.id } }) }];
    if (canDelete) list.push({ text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete this?', 'It is removed from the list for both of you.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(async () => { await removeAllPhotos('bucket', it.id); await actions.remove.mutateAsync(it.id); }, back); } }]) });
    list.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('This item', canDelete ? undefined : 'Only the person who added it can delete it.', list);
  };

  if (item.isPending) return <Screen>{top}</Screen>;
  if (item.isError || !it) return <Screen footer={<Button label="Back to the list" kind="secondary" onPress={back} />}>{top}<Notice kind="info">{item.isError ? 'This could not load. Check your connection and try again.' : 'This item is not here any more. It may have been deleted.'}</Notice></Screen>;

  const done = it.completed_at !== null;
  const when = done ? doneLine(it.completed_at, today) : targetLine(it, today);
  return (
    <Screen footer={<Button label={done ? 'Not done after all' : 'We did it'} arrow={!done} kind={done ? 'secondary' : 'primary'} onPress={() => { void run(() => actions.done.mutateAsync({ id: it.id, done: !done })); }} busy={actions.done.isPending} />}>
      {top}
      <Cell fill="#FBEFE8" ring={false} cut={36} radius={28} padding={22} washes={[{ x: 0.16, y: 0.14, rx: 0.7, ry: 0.8, color: '#F4B8C5' }, { x: 0.94, y: 1, rx: 0.6, ry: 0.8, color: '#E9A77E' }]} style={{ minHeight: 280, justifyContent: 'space-between', gap: space[5] }}>
        <Text variant="small" style={{ color: '#3B363E' }}>{categoryLabel(it.category)}{!done && when ? ` · ${when}` : ''}</Text>
        <Display size={it.title.length > 28 ? 36 : 44} style={{ color: '#17151C' }}>{it.title}</Display>
      </Cell>
      {done ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 2 }}>
          <Pip w={40} fill={c.roseFill} cut={12} r={9}><Glyph name="check" color={c.roseOnFill} size={20} /></Pip>
          <View>
            <Text variant="bodyStrong">We did it</Text>
            {when ? <Text variant="small" tone="textSecondary">{when}</Text> : null}
          </View>
        </View>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {it.description ? <Text variant="letter" selectable>{it.description}</Text> : null}

      {mySpace ? <PhotoStrip kind="bucket" parentId={it.id} relationshipId={mySpace.id} canAdd /> : null}

      {done ? (
        <View style={{ gap: space[3] }}>
          <Text variant="title3" accessibilityRole="header">The memory</Text>
          {it.completion_memory_id ? (
            <Card padding={16} onPress={() => router.push({ pathname: '/memory/[id]', params: { id: it.completion_memory_id as string } })} label={`Memory: ${memTitle.data ?? 'Untitled'}. Opens the memory.`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
                <View style={{ flex: 1 }}>
                  <Display size={22} accessibilityRole="text" numberOfLines={2}>{memTitle.data ?? 'A memory'}</Display>
                  <Text variant="small" tone="textSecondary">Opens the memory you attached.</Text>
                </View>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.actionPrimaryBg, alignItems: 'center', justifyContent: 'center' }}><Glyph name="arrowUpRight" color={c.actionPrimaryText} size={16} /></View>
              </View>
            </Card>
          ) : <Text variant="small" tone="textSecondary">Attach a memory of it, if you saved one. You can make a new memory first and come back.</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
            <Button label={it.completion_memory_id ? 'Choose another memory' : 'Attach a memory'} kind="secondary" onPress={() => router.push({ pathname: '/bucket/attach', params: { id: it.id } })} />
            {it.completion_memory_id ? <Button label="Detach it" kind="quiet" onPress={() => { void run(() => actions.memory.mutateAsync({ id: it.id, memoryId: null })); }} /> : <Button label="Make a new memory" kind="quiet" onPress={() => router.push('/memory/new')} />}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
