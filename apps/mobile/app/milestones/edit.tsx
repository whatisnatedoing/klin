import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { parts } from '@/features/calendar/schedule';
import { Chips } from '@/features/bucket/Parts';
import { useDeleteMilestone, useMilestone, useSaveMilestone } from '@/features/milestones/hooks';
import { MILESTONE_KINDS, NOTE_MAX, TITLE_MAX, isMilestoneKind, kindLabel, milestoneProblem, parseDate, repeatsByDefault, type MilestoneKind } from '@/features/milestones/state';
import { SwitchRow } from '@/features/notifications/Rows';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EditMilestone() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const existing = useMilestone(editingId ?? undefined);
  const save = useSaveMilestone();
  const del = useDeleteMilestone();
  const start: MilestoneKind = isMilestoneKind(params.kind) ? params.kind : 'anniversary';
  const [kind, setKind] = useState<MilestoneKind>(start);
  const [title, setTitle] = useState(!editingId && start === 'visit' ? 'Next visit' : '');
  const [note, setNote] = useState('');
  const [d, setD] = useState(''), [m, setM] = useState(''), [y, setY] = useState('');
  const [repeats, setRepeats] = useState(repeatsByDefault(start));
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const it = existing.data;
    if (!editingId || !it || loaded.current) return;
    loaded.current = true;
    setKind(it.kind); setTitle(it.title); setNote(it.note ?? ''); setRepeats(it.repeats_yearly);
    const [yy, mm, dd] = parts(it.on_date); setD(String(dd)); setM(String(mm)); setY(String(yy));
  }, [existing.data, editingId]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/milestones'));
  const pickKind = (k: MilestoneKind) => {
    setError(null);
    // A new date follows the kind's usual habit; an existing one keeps what was chosen.
    if (!editingId) setRepeats(repeatsByDefault(k));
    if (!editingId && title.trim().length === 0) setTitle('');
    setKind(k);
  };
  const send = async () => {
    if (!mySpace || !session) return;
    const problem = milestoneProblem(title, note);
    if (problem) return setError(problem);
    const date = parseDate(d, m, y);
    if (!date.ok) return setError(date.message);
    setError(null);
    try {
      await save.mutateAsync({ id: editingId, relationshipId: mySpace.id, userId: session.user.id, kind, title, note, on_date: date.value, repeats_yearly: repeats });
      leave();
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const canDelete = !!existing.data && (existing.data.author_id === null || existing.data.author_id === session?.user.id);
  const remove = () => Alert.alert('Delete this date?', 'It is removed for both of you.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { void (async () => { try { await del.mutateAsync(editingId as string); leave(); } catch (e) { setError(dbMessage(e as never)); } })(); } },
  ]);

  if (editingId && existing.isPending) return <Screen><View /></Screen>;
  if (editingId && !existing.data) return <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice kind="info">This date could not be found. It may have been deleted.</Notice></Screen>;

  return (
    <Screen footer={<><Button label={editingId ? 'Save the change' : 'Add the date'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={title.trim().length === 0} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={save.isPending} /></>}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{editingId ? 'Change this date' : 'A date that matters'}</Display>
        <Text tone="textSecondary">Either of you can change it later.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">What kind of date is it?</Text>
        <Chips label="Kind" options={MILESTONE_KINDS} value={kind} onChange={(v) => pickKind(v === 'all' ? 'custom' : v)} />
      </View>
      <Field label="What do you call it?" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={TITLE_MAX + 20} placeholder={kind === 'anniversary' ? 'The day we met' : kindLabel(kind)} />
      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">The date</Text>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={(v) => { setError(null); setD(v); }} keyboardType="number-pad" maxLength={2} placeholder="20" /></View>
          <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={(v) => { setError(null); setM(v); }} keyboardType="number-pad" maxLength={2} placeholder="03" /></View>
          <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={(v) => { setError(null); setY(v); }} keyboardType="number-pad" maxLength={4} placeholder="2021" /></View>
        </View>
        <Text variant="small" tone="textSecondary">For something in the past, use the day it happened. Dates in the future work too.</Text>
      </View>
      <Card padding={0}><SwitchRow label="Comes round every year" hint="Klin counts down to the next one and says how many years on." value={repeats} onChange={(v) => { setError(null); setRepeats(v); }} /></Card>
      <Field label="A few words about it, if you want" value={note} onChangeText={(v) => { setError(null); setNote(v); }} multiline autoCapitalize="sentences" maxLength={NOTE_MAX + 30} style={{ minHeight: 88, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
      {editingId && canDelete ? <Button label="Delete this date" kind="quiet" onPress={remove} disabled={del.isPending || save.isPending} /> : null}
      {editingId && !canDelete ? <Text variant="small" tone="textSecondary">Only the person who added it can delete it.</Text> : null}
    </Screen>
  );
}
