import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Field } from '@/components/Field';
import { Monogram } from '@/components/Monogram';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { fullDay, todayIso } from '@/features/calendar/schedule';
import { useDefaultShare, useMine, useRemoveMood, useSaveMood, useShared } from '@/features/mood/hooks';
import { MoodOrb, MoodPicker } from '@/features/mood/Orbs';
import { NOTE_MAX, flagsFor, moodLabel, moodLine, noteProblem, shareChoices, shareOf, shareSummary, type MoodKey, type Share } from '@/features/mood/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Mood() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const today = todayIso();
  const mine = useMine(meId);
  const shared = useShared(mySpace?.id);
  const fallback = useDefaultShare(meId);
  const save = useSaveMood();
  const remove = useRemoveMood();
  const entry = mine.data?.find((e) => e.entry_on === today) ?? null;
  const theirs = shared.data?.find((e) => e.entry_on === today) ?? null;

  const [mood, setMood] = useState<MoodKey | null>(null);
  const [note, setNote] = useState('');
  const [share, setShare] = useState<Share>('private');
  const [touched, setTouched] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start from today's check-in if there is one, otherwise from the person's usual sharing choice.
  useEffect(() => { if (entry && !editing) { setMood(entry.mood_key); setNote(entry.note ?? ''); setShare(shareOf(entry)); } }, [entry, editing]);
  useEffect(() => { if (!entry && !touched && fallback.loaded) setShare(fallback.share); }, [entry, touched, fallback.loaded, fallback.share]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const writing = !entry || editing;
  const choices = shareChoices(partner);
  const hasNote = note.trim().length > 0;

  const send = async () => {
    if (!mood || !mySpace || !meId) return;
    const problem = noteProblem(note);
    if (problem) return setError(problem);
    setError(null);
    try {
      await save.mutateAsync({ relationshipId: mySpace.id, userId: meId, day: today, mood, note, ...flagsFor(share, note), exists: !!entry });
      setEditing(false); setTouched(false);
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const forget = () => Alert.alert('Remove today’s check-in?', 'It is deleted from Klin. If you shared it, it disappears for your partner too.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { if (meId) remove.mutate({ userId: meId, day: today }, { onSuccess: () => { setMood(null); setNote(''); setEditing(false); setTouched(false); }, onError: (e) => setError(dbMessage(e as never)) }); } },
  ]);

  const top = <Band title="Mood" lead={fullDay(today)} onBack={back} />;

  if (mine.isPending && !!meId) return <Screen tone="sage" band={top}>{null}</Screen>;
  if (mine.isError) {
    return (
      <Screen tone="sage" band={top} footer={<Button label="Try again" onPress={() => { void mine.refetch(); }} />}>
        <Notice>Your check-ins could not load. Check your connection and try again.</Notice>
      </Screen>
    );
  }

  const footer = writing
    ? <Button label={entry ? 'Save the change' : 'Save my check-in'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={!mood} />
    : <Button label="See the last few weeks" kind="secondary" onPress={() => router.push('/mood/history')} />;

  // The partner's check-in, as one plain row: their initial, what they shared, and its orb.
  const partnerRow = theirs ? (
    <Card padding={12} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 40 }}>
        <Monogram name={partner} tone="terracotta" size={28} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{`${partner} today`}</Text>
          <Text variant="small" tone="textSecondary">{moodLabel(theirs.mood_key)}</Text>
        </View>
        <MoodOrb mood={theirs.mood_key} size={28} />
      </View>
      {theirs.note ? <Text variant="letter" selectable style={{ paddingHorizontal: 4, paddingBottom: 4 }}>{theirs.note}</Text> : null}
    </Card>
  ) : (
    <View style={{ borderRadius: 26, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, padding: space[4], minHeight: 64, justifyContent: 'center' }}>
      <Text variant="small" tone="textSecondary">{shared.isError ? `${partner}’s check-in could not load.` : `Nothing from ${partner} today. What they share is up to them.`}</Text>
    </View>
  );

  return (
    <Screen tone="sage" band={top} footer={footer}>
      {error ? <Notice>{error}</Notice> : null}

      {writing ? (
        <View style={{ gap: space[5] }}>
          <View style={{ gap: space[1] }}>
            <Text style={{ fontSize: 20, lineHeight: 26 }} accessibilityRole="header">How are you today?</Text>
            <Text variant="small" tone="textSecondary">{mood ? moodLine(mood) : 'Pick the one closest. It can change tomorrow.'}</Text>
          </View>
          <MoodPicker value={mood} onChange={(m) => { setError(null); setMood(m); }} />
          <View style={{ gap: space[2] }}>
            <Field label="A note, if you like" value={note} onChangeText={(v) => { setError(null); setNote(v); }} multiline autoCapitalize="sentences" maxLength={NOTE_MAX + 50}
              placeholder="Only add what you want to" style={{ minHeight: 84, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
            {note.length > NOTE_MAX - 80 ? <Text variant="caption" tone={note.length > NOTE_MAX ? 'statusErrorText' : 'textTertiary'} style={{ textAlign: 'right' }}>{note.length} / {NOTE_MAX}</Text> : null}
          </View>
          <View style={{ gap: space[3] }}>
            <Text variant="bodyStrong">Who sees this</Text>
            <Segmented label="Who sees this" value={share} onChange={(v) => { setTouched(true); setShare(v); }} options={choices.map((o) => ({ value: o.value, label: o.label }))} />
            <Text variant="small" tone="textSecondary">
              {share === 'mood_and_note' && !hasNote ? `${partner} sees the feeling. There is no note to share yet.` : choices.find((o) => o.value === share)?.hint}
            </Text>
          </View>
          {entry ? <View style={{ alignItems: 'flex-start' }}><Button label="Remove this check-in" kind="quiet" onPress={forget} /></View> : null}
          <DefaultShare />
        </View>
      ) : entry ? (
        <View style={{ gap: space[4] }}>
          <Text style={{ fontSize: 20, lineHeight: 26 }} accessibilityRole="header">Checked in</Text>
          <Card padding={12} label={`${moodLabel(entry.mood_key)}. ${moodLine(entry.mood_key)}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 }}>
              <MoodOrb mood={entry.mood_key} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{moodLabel(entry.mood_key)}</Text>
                <Text variant="small" tone="textSecondary">{moodLine(entry.mood_key)}</Text>
              </View>
            </View>
          </Card>
          {entry.note ? (
            <Card padding={20} label={`Your note: ${entry.note}`}><Text variant="letter" selectable>{entry.note}</Text></Card>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Glyph name={entry.share_mood ? 'check' : 'lock'} color={c.textSecondary} size={18} />
            <Text variant="small" tone="textSecondary" style={{ flex: 1 }}>{shareSummary(shareOf(entry), partner)}</Text>
          </View>
          <View style={{ alignItems: 'flex-start' }}><Button label="Change it" kind="secondary" onPress={() => setEditing(true)} /></View>
        </View>
      ) : null}

      {!writing ? partnerRow : null}
    </Screen>
  );
}

/** The usual choice for new check-ins. Kept apart from today's, so changing it never changes a day already written. */
function DefaultShare() {
  const { session } = useSession();
  const { space } = useTheme();
  const { share, set } = useDefaultShare(session?.user.id);
  const [saved, setSaved] = useState<'idle' | 'ok' | 'failed'>('idle');
  const partner = 'your partner';
  const options = shareChoices(partner);
  return (
    <View style={{ gap: space[3] }}>
      <Text variant="bodyStrong">Your usual choice</Text>
      <Segmented label="Your usual choice for new check-ins" value={share} onChange={(v) => { setSaved('idle'); void set(v).then((ok) => setSaved(ok ? 'ok' : 'failed')); }} options={options.map((o) => ({ value: o.value, label: o.label }))} />
      <Text variant="small" tone={saved === 'failed' ? 'statusErrorText' : 'textSecondary'}>
        {saved === 'failed' ? 'That did not save. Check your connection and try again.' : saved === 'ok' ? 'Saved. New check-ins start like this.' : 'New check-ins start like this. You can still change each one.'}
      </Text>
    </View>
  );
}
