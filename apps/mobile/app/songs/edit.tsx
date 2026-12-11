import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useSession } from '@/features/session/SessionProvider';
import { useSaveSong, useSong } from '@/features/songs/hooks';
import { ARTIST_MAX, LINK_MAX, NOTE_MAX, TITLE_MAX, songProblem } from '@/features/songs/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EditSong() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const existing = useSong(editingId ?? undefined);
  const save = useSaveSong();
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';

  useEffect(() => {
    const s = existing.data;
    if (!editingId || !s || loaded.current) return;
    loaded.current = true;
    setTitle(s.title); setArtist(s.artist ?? ''); setLink(s.link ?? ''); setNote(s.note ?? '');
  }, [existing.data, editingId]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/songs'));
  const send = async () => {
    if (!mySpace || !session) return;
    const problem = songProblem(title, artist, link, note);
    if (problem) return setError(problem);
    setError(null);
    try {
      await save.mutateAsync({ id: editingId, relationshipId: mySpace.id, userId: session.user.id, title, artist, link, note });
      leave();
    } catch (e) { setError(dbMessage(e as never)); }
  };

  if (editingId && existing.isPending) return <Screen><View /></Screen>;
  if (editingId && !existing.data) return <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice kind="info">This song could not be found. It may have been deleted.</Notice></Screen>;

  return (
    <Screen footer={<><Button label={editingId ? 'Save the change' : `Share it with ${partner}`} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={title.trim().length === 0} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={save.isPending} /></>}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{editingId ? 'Change this song' : 'A song for the two of you'}</Display>
        <Text tone="textSecondary">Paste a link from any music app, or just the name.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Song" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="words" maxLength={TITLE_MAX + 20} />
      <Field label="Artist, if you want" value={artist} onChangeText={(v) => { setError(null); setArtist(v); }} autoCapitalize="words" maxLength={ARTIST_MAX + 20} />
      <Field label="Link, if you have one" value={link} onChangeText={(v) => { setError(null); setLink(v); }} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={LINK_MAX + 20} placeholder="https://" />
      <Field label={`What do you want ${partner} to know?`} value={note} onChangeText={(v) => { setError(null); setNote(v); }} multiline autoCapitalize="sentences" maxLength={NOTE_MAX + 20} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
      <Text variant="small" tone="textSecondary">Klin does not look the link up, so the music service learns nothing until someone taps it. {editingId ? '' : `${partner[0]?.toUpperCase()}${partner.slice(1)} is told a song is waiting, not which one.`}</Text>
    </Screen>
  );
}
