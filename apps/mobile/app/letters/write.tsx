import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useLetter, useLetterActions, useSaveLetter } from '@/features/letters/hooks';
import { SendSheet } from '@/features/letters/SendSheet';
import type { PickedPhoto } from '@/features/photos/api';
import { useAttachWaiting, usePhotos } from '@/features/photos/hooks';
import { PendingPhotos } from '@/features/photos/Pending';
import { PhotoStrip } from '@/features/photos/Strip';
import { stillWaiting, uploadNotice } from '@/features/photos/state';
import { BODY_MAX, OCCASIONS, SUBJECT_MAX, kindOf, letterProblem, type Occasion } from '@/features/letters/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { textStyle, useTheme } from '@/lib/theme';

export default function WriteLetter() {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';
  const existing = useLetter(editingId ?? undefined);
  const save = useSaveLetter();
  const actions = useLetterActions(meId);
  const attach = useAttachWaiting('letter');

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const loaded = useRef(false);
  const start = useRef({ subject: '', body: '', occasion: null as Occasion | null });
  const savedId = useRef<string | null>(editingId);
  const [letterId, setLetterId] = useState<string | null>(editingId);   // the same id, for the screen to show its photos once it exists
  const [waiting, setWaiting] = useState<PickedPhoto[]>([]);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const savedPhotos = usePhotos('letter', letterId ?? undefined);

  useEffect(() => {
    const l = existing.data;
    if (!editingId || !l || loaded.current) return;
    loaded.current = true;
    setSubject(l.subject ?? ''); setBody(l.body); setOccasion(l.occasion);
    start.current = { subject: l.subject ?? '', body: l.body, occasion: l.occasion };
  }, [existing.data, editingId]);

  const dirty = subject !== start.current.subject || body !== start.current.body || occasion !== start.current.occasion;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/letters'));
  const back = () => {
    if ((!dirty && waiting.length === 0) || (body.trim().length === 0 && subject.trim().length === 0)) return leave();
    Alert.alert('Leave without saving?', 'You can keep it as a draft instead. If you leave now, what you wrote here is lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Save as a draft', onPress: () => { void draft(); } },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  };

  /** Saves what is on the page and returns the letter's id, or null with the reason shown. */
  const persist = async (): Promise<string | null> => {
    if (!mySpace || !meId || !mySpace.partnerId) { setError('Your partner needs to join your space before you can write to them.'); return null; }
    const problem = letterProblem(subject, body);
    if (problem) { setError(problem); return null; }
    setError(null);
    try {
      const id = await save.mutateAsync({ id: savedId.current, relationshipId: mySpace.id, userId: meId, recipientId: mySpace.partnerId, subject, body, occasion });
      savedId.current = id;
      setLetterId(id);
      start.current = { subject, body, occasion };
      return id;
    } catch (e) { setError(dbMessage(e as never)); return null; }
  };

  /** Sends the photos still waiting to the saved letter. True when none are left; otherwise says how many did not go in. */
  const sendPhotos = async (id: string, list: PickedPhoto[]): Promise<boolean> => {
    if (!mySpace || !meId || list.length === 0) return true;
    setUploading(true);
    const total = list.length;
    const r = await attach({ parentId: id, relationshipId: mySpace.id, userId: meId, taken: (savedPhotos.data?.rows ?? []).map((x) => x.position), picked: list });
    setUploading(false);
    const rest = stillWaiting(list, r.added);
    setWaiting(rest);
    setPhotoNotice(uploadNotice('letter', total, r.added));
    return rest.length === 0;
  };
  /** The words first, then the photos. The letter stays saved if a photo fails; the person stays here to try again rather than send it without them. */
  const persistAll = async (): Promise<string | null> => {
    setPhotoNotice(null);
    const id = await persist();
    if (!id) return null;
    return (await sendPhotos(id, waiting)) ? id : null;
  };
  const retryPhotos = async () => { const id = savedId.current; if (id) { setPhotoNotice(null); await sendPhotos(id, waiting); } };

  const draft = async () => { const id = await persistAll(); if (id) leave(); };
  const openSheet = async () => { const id = await persistAll(); if (id) { setSheetError(null); setSheet(true); } };
  const send = async (at: Date | null) => {
    const id = savedId.current;
    if (!id) return;
    setSheetError(null);
    try {
      await actions.seal.mutateAsync({ id, at });
      setSheet(false);
      router.replace({ pathname: '/letters/[id]', params: { id } });
    } catch (e) { setSheetError(dbMessage(e as never)); }
  };

  const band = <Band title="Write a letter" lead={`To ${partner}`} onBack={back} />;

  if (editingId && existing.isPending) return <Screen band={band}>{null}</Screen>;
  if (editingId && !existing.data) return <Screen band={band} footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice>This letter could not be found. It may have been deleted.</Notice></Screen>;
  const l = existing.data;
  if (l && (l.author_id !== meId || kindOf(l, new Date()) === 'delivered')) {
    return (
      <Screen band={band} footer={<Button label="Back" kind="secondary" onPress={leave} />}>
        <Notice kind="info">{l.author_id !== meId ? 'Only the person who wrote a letter can change it.' : 'This letter has already arrived, so it can no longer be changed.'}</Notice>
      </Screen>
    );
  }
  const sealed = !!l && l.deliver_at !== null;

  return (
    <>
      <Screen band={band} footer={
        <View style={{ gap: space[3] }}>
          {sealed ? (
            <>
              <Button label="Save the change" arrow onPress={() => { void draft(); }} busy={save.isPending || uploading} disabled={body.trim().length === 0} />
              <Button label="Change the day" kind="secondary" onPress={() => { void openSheet(); }} disabled={body.trim().length === 0} />
            </>
          ) : (
            <>
              <Button label="Seal and send" arrow onPress={() => { void openSheet(); }} busy={save.isPending || uploading} disabled={body.trim().length === 0} />
              <Button label="Save as a draft" kind="secondary" onPress={() => { void draft(); }} disabled={body.trim().length === 0} />
            </>
          )}
        </View>
      }>
        {error ? <Notice>{error}</Notice> : null}
        {sealed ? <Notice kind="info">{`This letter is sealed. ${partner} cannot see it yet, and you can still change it.`}</Notice> : null}

        <Field label="Subject, if you want one" value={subject} onChangeText={(v) => { setError(null); setSubject(v); }} autoCapitalize="sentences" maxLength={SUBJECT_MAX + 20} returnKeyType="next"
          placeholder="Dear you," />

        <View style={{ gap: space[2] }}>
          <Text variant="bodyStrong">Your letter</Text>
          <Cell cut={36} radius={26} padding={20}>
            <TextInput accessibilityLabel="Your letter" value={body} onChangeText={(v) => { setError(null); setBody(v); }} multiline autoCapitalize="sentences" maxLength={BODY_MAX + 100}
              placeholder={`Take your time. Say it the way you would if ${partner} were here.`} placeholderTextColor={c.textTertiary} selectionColor={c.roseText} textAlignVertical="top"
              style={{ ...textStyle('letter'), color: c.textPrimary, minHeight: 210, padding: 0 }} />
          </Cell>
          <Text variant="caption" tone={body.trim().length > BODY_MAX ? 'statusErrorText' : 'textTertiary'} style={{ textAlign: 'right' }}>{body.trim() ? `${body.trim().split(/\s+/).length} words` : ''}</Text>
        </View>

        <View style={{ gap: space[3] }}>
          <Text style={{ fontFamily: 'DMSans_500Medium' }}>Photos <Text variant="small" tone="textSecondary">Optional, up to four</Text></Text>
          <Text variant="small" tone="textSecondary">{`${partner} sees them only when the letter arrives.`}</Text>
          {letterId && mySpace ? <PhotoStrip kind="letter" parentId={letterId} relationshipId={mySpace.id} canAdd={waiting.length === 0 && !photoNotice} /> : null}
          {!letterId || waiting.length > 0 ? <PendingPhotos waiting={waiting} saved={savedPhotos.data?.rows.length ?? 0} onChange={(next) => { setPhotoNotice(null); setWaiting(next); }} busy={uploading} notice={photoNotice} onRetry={() => { void retryPhotos(); }} /> : null}
        </View>

        <View style={{ gap: space[3] }}>
          <Text style={{ fontFamily: 'DMSans_500Medium' }}>What is it for? <Text variant="small" tone="textSecondary">Optional</Text></Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {OCCASIONS.map((o) => {
              const on = occasion === o.value;
              return (
                <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.label} onPress={() => setOccasion(on ? null : o.value)}
                  style={{ height: 40, paddingHorizontal: 16, justifyContent: 'center', borderRadius: radius.pill, borderWidth: on ? 0 : 1, borderColor: c.borderSubtle, backgroundColor: on ? c.actionPrimaryBg : c.bgRaised }}>
                  <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Screen>
      <SendSheet visible={sheet} partner={partner} startedOn={mySpace?.startedOn ?? null} busy={actions.seal.isPending} error={sheetError} onClose={() => setSheet(false)} onSend={(at) => { void send(at); }} />
    </>
  );
}
