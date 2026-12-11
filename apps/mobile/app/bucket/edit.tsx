import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useItem, useSaveItem } from '@/features/bucket/hooks';
import { Chips } from '@/features/bucket/Parts';
import { CATEGORIES, DESC_MAX, TITLE_MAX, itemProblem, parseTarget, type Category } from '@/features/bucket/state';
import { parts } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EditItem() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const existing = useItem(editingId ?? undefined);
  const save = useSaveItem();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('other');
  const [d, setD] = useState(''), [m, setM] = useState(''), [y, setY] = useState('');
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const it = existing.data;
    if (!editingId || !it || loaded.current) return;
    loaded.current = true;
    setTitle(it.title); setDescription(it.description ?? ''); setCategory(it.category);
    if (it.target_on) { const [yy, mm, dd] = parts(it.target_on); setD(String(dd)); setM(String(mm)); setY(String(yy)); }
  }, [existing.data, editingId]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/bucket'));
  const send = async () => {
    if (!mySpace || !session) return;
    const problem = itemProblem(title, description);
    if (problem) return setError(problem);
    const target = parseTarget(d, m, y);
    if (!target.ok) return setError(target.message);
    setError(null);
    try {
      await save.mutateAsync({ id: editingId, relationshipId: mySpace.id, userId: session.user.id, title, description, category, target_on: target.value });
      leave();
    } catch (e) { setError(dbMessage(e as never)); }
  };

  if (editingId && existing.isPending) return <Screen><View /></Screen>;
  if (editingId && !existing.data) return <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice kind="info">This item could not be found. It may have been deleted.</Notice></Screen>;

  return (
    <Screen footer={<><Button label={editingId ? 'Save the change' : 'Add to the list'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={title.trim().length === 0} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={save.isPending} /></>}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{editingId ? 'Change this' : 'Something to do together'}</Display>
        <Text tone="textSecondary">Either of you can add, change or tick off anything on the list.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="What is it?" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={TITLE_MAX + 20} placeholder="Watch the sun come up from a hill" />
      <Field label="A few words about it, if you want" value={description} onChangeText={(v) => { setError(null); setDescription(v); }} multiline autoCapitalize="sentences" maxLength={DESC_MAX + 50} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">What kind of thing is it?</Text>
        <Chips label="Category" options={CATEGORIES} value={category} onChange={(v) => setCategory(v === 'all' ? 'other' : v)} />
      </View>
      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">A date to aim for <Text variant="small" tone="textSecondary">Optional</Text></Text>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={(v) => { setError(null); setD(v); }} keyboardType="number-pad" maxLength={2} placeholder="14" /></View>
          <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={(v) => { setError(null); setM(v); }} keyboardType="number-pad" maxLength={2} placeholder="02" /></View>
          <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={(v) => { setError(null); setY(v); }} keyboardType="number-pad" maxLength={4} placeholder="2027" /></View>
        </View>
        <Text variant="small" tone="textSecondary">Leave all three empty for no date. A date that passes is not a failure; it just stays as the one you aimed for.</Text>
      </View>
    </Screen>
  );
}
