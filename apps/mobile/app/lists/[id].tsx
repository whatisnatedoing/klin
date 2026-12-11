import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CellMeter } from '@/components/CellMeter';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Monogram } from '@/components/Monogram';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Tick } from '@/features/bucket/Parts';
import { useListActions, useListItems, useLists, useListsLive } from '@/features/lists/hooks';
import { ITEM_MAX, ITEMS_PER_LIST, canDeleteList, sortItems, splitItems, summary, tickedBy, titleProblem, LIST_TITLE_MAX, type ListItem } from '@/features/lists/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function ListScreen() {
  const router = useRouter();
  const { space, c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space: mySpace, session, profile } = useSession();
  const me = session?.user.id ?? null;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  useListsLive(mySpace?.id);
  const lists = useLists(!!session);
  const itemsQ = useListItems(id);
  const actions = useListActions(id);
  const [text, setText] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = lists.data?.find((l) => l.id === id) ?? null;
  const items = sortItems(itemsQ.data ?? []);
  const open = items.filter((i) => i.checked_at === null).length;
  const ticked = items.length - open;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/lists'));
  const run = async (f: () => Promise<unknown>, after?: () => void) => { setError(null); try { await f(); after?.(); } catch (e) { setError(dbMessage(e as never)); } };

  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {list ? <RoundButton label="More" kind="paper" size={44} onPress={() => menu()}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton> : null}
    </View>
  );
  const menu = () => {
    if (!list) return;
    const canDelete = canDeleteList(list, me);
    const buttons: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [{ text: 'Rename the list', onPress: () => setRenaming(list.title) }];
    if (ticked > 0) buttons.push({ text: `Clear the ${ticked} ticked`, onPress: () => Alert.alert('Clear ticked items?', 'They are removed for both of you.', [{ text: 'Keep them', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: () => { void run(() => actions.clear.mutateAsync(list.id)); } }]) });
    if (canDelete) buttons.push({ text: 'Delete the list', style: 'destructive', onPress: () => Alert.alert('Delete this list?', 'The list and everything on it is removed for both of you.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(() => actions.remove.mutateAsync(list.id), back); } }]) });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('This list', canDelete ? undefined : `Only the person who made it can delete it.`, buttons);
  };

  const add = async () => {
    if (!mySpace || !session || !list) return;
    const bodies = splitItems(text);
    if (bodies.length === 0) return;
    if (items.length + bodies.length > ITEMS_PER_LIST) return setError(`A list holds ${ITEMS_PER_LIST} items. Clear some first.`);
    await run(() => actions.add.mutateAsync({ listId: list.id, relationshipId: mySpace.id, userId: session.user.id, bodies }), () => setText(''));
  };
  const rename = async () => {
    if (!list || renaming === null) return;
    const problem = titleProblem(renaming);
    if (problem) return setError(problem);
    await run(() => actions.rename.mutateAsync({ id: list.id, title: renaming }), () => setRenaming(null));
  };
  const saveEdit = async () => {
    if (!editing) return;
    const body = editing.body.trim();
    if (body.length === 0 || body.length > ITEM_MAX) return setError(body.length === 0 ? 'An item needs some words.' : `That is ${body.length - ITEM_MAX} characters too long. The limit is ${ITEM_MAX}.`);
    await run(() => actions.edit.mutateAsync({ id: editing.id, body }), () => setEditing(null));
  };

  if (lists.isPending || itemsQ.isPending) return <Screen>{top}</Screen>;
  if (lists.isError || itemsQ.isError || !list) {
    return <Screen footer={<Button label="Back to the lists" kind="secondary" onPress={back} />}>{top}<Notice kind="info">{lists.isError || itemsQ.isError ? 'This could not load. Check your connection and try again.' : 'This list could not be found. It may have been deleted.'}</Notice></Screen>;
  }

  const now = Date.now();
  const row = (i: ListItem, n: number) => {
    const by = tickedBy(i, me, partner);
    const isDone = i.checked_at !== null;
    const top1 = { borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.borderSubtle } as const;
    if (editing?.id === i.id) {
      return (
        <View key={i.id} accessibilityLabel="Change this item" style={{ padding: 14, ...top1 }}>
          <View style={{ gap: space[3] }}>
            <Field label="Change the item" value={editing.body} onChangeText={(v) => { setError(null); setEditing({ id: i.id, body: v }); }} autoFocus maxLength={ITEM_MAX + 20} returnKeyType="done" onSubmitEditing={() => { void saveEdit(); }} />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <Button label="Save" onPress={() => { void saveEdit(); }} busy={actions.edit.isPending} />
              <Button label="Cancel" kind="quiet" onPress={() => { setEditing(null); setError(null); }} />
            </View>
          </View>
        </View>
      );
    }
    const fresh = isDone && by !== null && by !== 'You' && i.checked_at !== null && now - new Date(i.checked_at).getTime() < 60_000;
    return (
      <View key={i.id} accessible accessibilityLabel={`${i.body}.${isDone ? ' Ticked.' : ''}${by ? ` By ${by}.` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], padding: 4, paddingLeft: 8, backgroundColor: fresh ? c.roseSubtle : 'transparent', ...top1 }}>
        <Tick done={isDone} label={isDone ? `Untick “${i.body}”` : `Tick “${i.body}”`} onPress={() => { if (me) void run(() => actions.tick.mutateAsync({ id: i.id, ticked: !isDone, me })); }} />
        <View style={{ flex: 1, paddingVertical: 8 }}>
          <Text variant="body" numberOfLines={3} tone={isDone ? 'textSecondary' : 'textPrimary'} style={isDone ? { textDecorationLine: 'line-through' } : undefined} onPress={() => setEditing({ id: i.id, body: i.body })} accessibilityHint="Opens it to change the words">{i.body}</Text>
          {by ? <Text variant="caption" style={{ color: fresh ? c.roseText : c.textTertiary }}>{by === 'You' ? 'You ticked this' : `${by} ticked this${fresh ? ', just now' : ''}`}</Text> : null}
        </View>
        {by ? <Monogram name={by === 'You' ? (profile?.first_name ?? 'You') : by} tone={by === 'You' ? 'rose' : 'terracotta'} size={26} /> : null}
        <RoundButton label={`Remove “${i.body}”`} kind="quiet" size={44} onPress={() => { void run(() => actions.drop.mutateAsync(i.id)); }}>{(col) => <Glyph name="close" color={col} size={16} />}</RoundButton>
      </View>
    );
  };

  return (
    <Screen>
      {top}
      {renaming !== null ? (
        <Card padding={16} label="Rename the list">
          <View style={{ gap: space[3] }}>
            <Field label="Name of the list" value={renaming} onChangeText={(v) => { setError(null); setRenaming(v); }} autoFocus maxLength={LIST_TITLE_MAX + 20} returnKeyType="done" onSubmitEditing={() => { void rename(); }} />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <Button label="Save the name" onPress={() => { void rename(); }} busy={actions.rename.isPending} />
              <Button label="Cancel" kind="quiet" onPress={() => { setRenaming(null); setError(null); }} />
            </View>
          </View>
        </Card>
      ) : (
        <View style={{ gap: space[2] }}>
          <Display size={list.title.length > 18 ? 40 : 52} style={{ marginLeft: -2 }}>{list.title}</Display>
          {items.length > 0 ? (
            <View accessible accessibilityLabel={summary({ open, done: ticked })} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[2] }}>
              <View><CellMeter done={ticked} total={items.length} cells={Math.min(4, items.length)} width={26} height={18} gap={4} filled={c.roseFill} empty={c.bgSunken} /></View>
              <Display size={19} soft accessibilityRole="text">{summary({ open, done: ticked })}</Display>
            </View>
          ) : <Text tone="textSecondary">{summary({ open, done: ticked })}</Text>}
        </View>
      )}
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ gap: space[3] }}>
        <Field label="Add to the list" value={text} onChangeText={(v) => { setError(null); setText(v); }} multiline autoCapitalize="sentences" maxLength={ITEM_MAX * 10} placeholder="Charger, rain jackets" style={{ minHeight: 56, maxHeight: 140, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Button label={splitItems(text).length > 1 ? `Add ${splitItems(text).length} items` : 'Add'} onPress={() => { void add(); }} busy={actions.add.isPending} disabled={splitItems(text).length === 0} />
          <Text variant="caption" tone="textTertiary" style={{ flex: 1, color: c.textTertiary }}>One per line adds several at once.</Text>
        </View>
      </View>
      {items.length === 0 ? (
        <Card padding={24} label="Nothing on the list yet">
          <Text variant="title3">Nothing here yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Add the first thing above. Whatever {partner} adds shows up here too.</Text>
        </Card>
      ) : <Card padding={0}>{items.map((i, n) => row(i, n))}</Card>}
    </Screen>
  );
}
