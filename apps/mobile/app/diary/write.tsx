import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { fullDay, todayIso } from '@/features/calendar/schedule';
import { useEntry, useSaveEntry } from '@/features/diary/hooks';
import { BODY_MAX, TITLE_MAX, entryProblem, isVisibility, stepDay, visibilityChoices, wordsLabel, type Visibility } from '@/features/diary/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { textStyle, useTheme } from '@/lib/theme';

export default function Write() {
  const router = useRouter();
  const { c, space } = useTheme();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';
  const today = todayIso();
  const existing = useEntry(editingId ?? undefined);
  const save = useSaveEntry();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [day, setDay] = useState(today);
  const [visibility, setVisibility] = useState<Visibility>(isVisibility(params.kind) ? params.kind : 'private');
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  const start = useRef({ title: '', body: '', day: today, visibility: 'private' as Visibility });

  // When editing, fill the page once with what is saved. After that the person's typing is never overwritten.
  useEffect(() => {
    const e = existing.data;
    if (!editingId || !e || loaded.current) return;
    loaded.current = true;
    setTitle(e.title ?? ''); setBody(e.body); setDay(e.entry_on); setVisibility(e.visibility);
    start.current = { title: e.title ?? '', body: e.body, day: e.entry_on, visibility: e.visibility };
  }, [existing.data, editingId]);

  const dirty = title !== start.current.title || body !== start.current.body || day !== start.current.day || visibility !== start.current.visibility;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/diary'));
  const back = () => {
    if (!dirty || body.trim().length === 0 && title.trim().length === 0) return leave();
    Alert.alert('Leave without saving?', 'What you wrote here will be lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  };

  const send = async () => {
    if (!mySpace || !meId) return;
    const problem = entryProblem(title, body);
    if (problem) return setError(problem);
    setError(null);
    try {
      const id = await save.mutateAsync({ id: editingId, relationshipId: mySpace.id, userId: meId, title, body, day, visibility });
      if (editingId || !id) leave(); else router.replace({ pathname: '/diary/[id]', params: { id } });
    } catch (e) { setError(dbMessage(e as never)); }
  };

  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Close without saving" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="close" color={col} size={20} />}</RoundButton>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <RoundButton label="Earlier day" kind="quiet" size={44} onPress={() => setDay((d) => stepDay(d, -1, today))}>{(col) => <Glyph name="chevronLeft" color={col} size={20} />}</RoundButton>
        <Text variant="small" accessibilityLiveRegion="polite" style={{ minWidth: 150, textAlign: 'center' }}>{day === today ? 'Today' : fullDay(day)}</Text>
        <RoundButton label="Later day" kind="quiet" size={44} disabled={day >= today} onPress={() => setDay((d) => stepDay(d, 1, today))}>{(col) => <Glyph name="chevronRight" color={col} size={20} />}</RoundButton>
      </View>
    </View>
  );

  if (editingId && existing.isPending) return <Screen>{top}</Screen>;
  if (editingId && !existing.data) {
    return (
      <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}>
        {top}
        <Notice>This entry could not be found. It may have been deleted.</Notice>
      </Screen>
    );
  }
  if (editingId && existing.data && existing.data.author_id !== meId) {
    return (
      <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}>
        {top}
        <Notice kind="info">Only the person who wrote an entry can change it. You can leave a comment on it instead.</Notice>
      </Screen>
    );
  }

  const choices = visibilityChoices(partner);
  return (
    <Screen footer={<Button label={editingId ? 'Save the change' : 'Save entry'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={body.trim().length === 0} />}>
      {top}
      {error ? <Notice>{error}</Notice> : null}

      <Field label="Title, if you want one" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={TITLE_MAX + 20} returnKeyType="next"
        placeholder="Or leave it, and the first line becomes the title" style={{ ...textStyle('title2'), fontFamily: 'Outfit_600SemiBold' }} />

      <View style={{ gap: space[2] }}>
        <Field label="What happened, or what is on your mind" value={body} onChangeText={(v) => { setError(null); setBody(v); }} multiline autoCapitalize="sentences" maxLength={BODY_MAX + 100}
          placeholder="Write it the way you would say it" style={{ ...textStyle('letter'), minHeight: 280, textAlignVertical: 'top', paddingTop: 16, paddingBottom: 16 }} />
        <Text variant="caption" tone={body.trim().length > BODY_MAX ? 'statusErrorText' : 'textTertiary'} style={{ textAlign: 'right' }}>{wordsLabel(body)}</Text>
      </View>

      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">Who can read this</Text>
        <Segmented label="Who can read this" value={visibility} onChange={setVisibility} options={choices.map((o) => ({ value: o.value, label: o.label }))} />
        <Text variant="small" tone="textSecondary">{choices.find((o) => o.value === visibility)?.hint}</Text>
        {visibility === 'shared' && start.current.visibility !== 'shared' ? (
          <Text variant="small" style={{ color: c.roseText }}>{partner} will be told you shared an entry, but not what it says.</Text>
        ) : null}
      </View>
    </Screen>
  );
}
