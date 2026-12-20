import { useEffect, useRef, useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { fullDay, todayIso } from '@/features/calendar/schedule';
import { useEntry, useSaveEntry } from '@/features/diary/hooks';
import type { PickedPhoto } from '@/features/photos/api';
import { useAttachWaiting } from '@/features/photos/hooks';
import { PendingPhotos } from '@/features/photos/Pending';
import { stillWaiting, uploadNotice } from '@/features/photos/state';
import { BODY_MAX, TITLE_MAX, entryProblem, isVisibility, stepDay, visibilityChoices, wordsLabel, type Visibility } from '@/features/diary/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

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
  const attach = useAttachWaiting('diary');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [day, setDay] = useState(today);
  const [visibility, setVisibility] = useState<Visibility>(isVisibility(params.kind) ? params.kind : 'private');
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<PickedPhoto[]>([]);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const savedId = useRef<string | null>(editingId);   // set by the first save, so a retry never writes the entry twice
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
    if (savedId.current && !editingId) {
      if (waiting.length === 0) return goToEntry(savedId.current);
      return Alert.alert('Leave without the photos?', 'Your entry is saved. The photos have not been added, and you can add them from the entry.', [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', onPress: () => goToEntry(savedId.current as string) },
      ]);
    }
    if ((!dirty && waiting.length === 0) || body.trim().length === 0 && title.trim().length === 0) return leave();
    Alert.alert('Leave without saving?', 'What you wrote here will be lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  };
  const goToEntry = (id: string) => router.replace({ pathname: '/diary/[id]', params: { id } });

  /** Sends the photos still waiting to the saved entry. True when none are left; otherwise says how many did not go in. */
  const sendPhotos = async (id: string, list: PickedPhoto[]): Promise<boolean> => {
    if (!mySpace || !meId || list.length === 0) return true;
    setUploading(true);
    const total = list.length;
    const r = await attach({ parentId: id, relationshipId: mySpace.id, userId: meId, taken: [], picked: list });
    setUploading(false);
    const rest = stillWaiting(list, r.added);
    setWaiting(rest);
    setPhotoNotice(uploadNotice('diary', total, r.added));
    return rest.length === 0;
  };

  const send = async () => {
    if (!mySpace || !meId) return;
    const problem = entryProblem(title, body);
    if (problem) return setError(problem);
    setError(null); setPhotoNotice(null);
    try {
      const id = await save.mutateAsync({ id: savedId.current, relationshipId: mySpace.id, userId: meId, title, body, day, visibility });
      if (!editingId && id) savedId.current = id;
      start.current = { title, body, day, visibility };
      if (editingId || !id) return leave();
      if (await sendPhotos(id, waiting)) goToEntry(id);
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const retryPhotos = async () => {
    const id = savedId.current;
    if (!id) return;
    setPhotoNotice(null);
    if (await sendPhotos(id, waiting)) goToEntry(id);
  };

  const chip = (
    <View accessible accessibilityLabel={visibility === 'shared' ? `Shared with ${partner}` : 'Only you can read this'} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(246,237,231,0.14)', justifyContent: 'center' }}>
      <Text variant="small" style={{ color: '#F6EDE7', fontFamily: 'DMSans_500Medium' }}>{visibility === 'shared' ? 'Shared' : 'Only you'}</Text>
    </View>
  );
  const band = <Band title={editingId ? 'Edit entry' : 'New entry'} onBack={back} right={chip} />;

  if (editingId && existing.isPending) return <Screen band={band}>{null}</Screen>;
  if (editingId && !existing.data) {
    return (
      <Screen band={band} footer={<Button label="Back" kind="secondary" onPress={leave} />}>
        <Notice>This entry could not be found. It may have been deleted.</Notice>
      </Screen>
    );
  }
  if (editingId && existing.data && existing.data.author_id !== meId) {
    return (
      <Screen band={band} footer={<Button label="Back" kind="secondary" onPress={leave} />}>
        <Notice kind="info">Only the person who wrote an entry can change it. You can leave a comment on it instead.</Notice>
      </Screen>
    );
  }

  const choices = visibilityChoices(partner);
  const shared = visibility === 'shared';
  return (
    <Screen band={band} footer={<Button label={editingId ? 'Save the change' : 'Save entry'} arrow onPress={() => { void send(); }} busy={save.isPending || uploading} disabled={body.trim().length === 0} />}>
      {error ? <Notice>{error}</Notice> : null}

      <View style={{ gap: space[4] }}>
        <Field label="Title, if you want one" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={TITLE_MAX + 20} returnKeyType="next"
          placeholder="Or leave it, and the first line becomes the title" />

        <View style={{ gap: space[2] }}>
          <Field label="What happened, or what is on your mind" value={body} onChangeText={(v) => { setError(null); setBody(v); }} multiline autoCapitalize="sentences" maxLength={BODY_MAX + 100}
            placeholder="Write it the way you would say it" style={{ minHeight: 230, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
          <Text variant="caption" tone={body.trim().length > BODY_MAX ? 'statusErrorText' : 'textTertiary'} style={{ textAlign: 'right' }}>{wordsLabel(body)}</Text>
        </View>

        <Card padding={14} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 64 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{`Share with ${partner}`}</Text>
            <Text variant="small" tone="textSecondary">{choices.find((o) => o.value === 'shared')?.hint}</Text>
          </View>
          <Switch accessibilityLabel={`Share with ${partner}`} value={shared} onValueChange={(on) => setVisibility(on ? 'shared' : 'private')}
            trackColor={{ false: '#DCCDC2', true: c.actionPrimaryBg }} thumbColor={shared ? c.actionPrimaryText : '#FFFBF8'} ios_backgroundColor="#DCCDC2" />
        </Card>
        {shared && start.current.visibility !== 'shared' ? (
          <Text variant="small" style={{ color: c.roseText }}>{partner} will be told you shared an entry, but not what it says.</Text>
        ) : null}

        <Card padding={10} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
          <RoundButton label="Earlier day" kind="quiet" size={44} onPress={() => setDay((d) => stepDay(d, -1, today))}>{(col) => <Glyph name="chevronLeft" color={col} size={20} />}</RoundButton>
          <Text variant="small" accessibilityLiveRegion="polite" style={{ textAlign: 'center', fontFamily: 'DMSans_500Medium' }}>{day === today ? 'Today' : fullDay(day)}</Text>
          <RoundButton label="Later day" kind="quiet" size={44} disabled={day >= today} onPress={() => setDay((d) => stepDay(d, 1, today))}>{(col) => <Glyph name="chevronRight" color={col} size={20} />}</RoundButton>
        </Card>

        {!editingId ? (
          <View style={{ gap: space[2] }}>
            <Text style={{ fontFamily: 'DMSans_500Medium' }}>Photos <Text variant="small" tone="textSecondary">Optional, up to four</Text></Text>
            <PendingPhotos waiting={waiting} saved={0} onChange={(next) => { setPhotoNotice(null); setWaiting(next); }} busy={uploading} notice={photoNotice} onRetry={() => { void retryPhotos(); }} />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
