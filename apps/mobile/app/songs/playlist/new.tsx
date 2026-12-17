import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAddPlaylist, usePlaylists } from '@/features/playlists/hooks';
import { PLAYLIST_LIMIT, PROVIDER_NAME, TITLE_MAX, parsePlaylistLink, titleProblem } from '@/features/playlists/parse';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';

export default function AddPlaylist() {
  const router = useRouter();
  const { space: mySpace, session, writable } = useSession();
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'your partner';
  const existing = usePlaylists(!!session);
  const add = useAddPlaylist();
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/songs'));

  const parsed = link.trim() === '' ? null : parsePlaylistLink(link);
  const linkError = touched && parsed && !parsed.ok ? parsed.message : undefined;
  const full = (existing.data?.length ?? 0) >= PLAYLIST_LIMIT;
  const band = <Band title="Add a playlist" lead="Make it in Spotify, Apple Music or YouTube Music, then paste the link here." onBack={leave} />;

  if (!writable || !mySpace) {
    return <Screen band={band} footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice kind="info">This space has ended, so nothing can be added to it now.</Notice></Screen>;
  }

  const paste = async () => {
    setError(null);
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (text === '') return setError('Nothing to paste yet. Copy the link in your music app first.');
      setLink(text); setTouched(true);
    } catch { setError('Klin could not read what you copied. Paste the link into the box yourself.'); }
  };
  const save = async () => {
    setTouched(true);
    const r = parsePlaylistLink(link);
    if (!r.ok) return setError(r.message);
    const tp = titleProblem(title);
    if (tp) return setError(tp);
    if (full) return setError(`You have ${PLAYLIST_LIMIT} playlists, which is the most a space holds. Remove one first.`);
    setError(null);
    try {
      await add.mutateAsync({ relationshipId: mySpace.id, url: r.link.url, title });
      leave();
    } catch (e) { setError(dbMessage(e as never)); }
  };

  return (
    <Screen band={band} footer={<><Button label={`Add it for you and ${partner}`} arrow onPress={() => { void save(); }} busy={add.isPending} disabled={link.trim() === '' || full} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={add.isPending} /></>}>
      {error ? <Notice>{error}</Notice> : null}
      {full ? <Notice kind="info">{`You have ${PLAYLIST_LIMIT} playlists, which is the most a space holds. Remove one to add another.`}</Notice> : null}
      <Field label="Link" value={link} onChangeText={(v) => { setError(null); setLink(v); }} onBlur={() => setTouched(true)} error={linkError} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" maxLength={2100} />
      <View style={{ alignItems: 'flex-start' }}><Button label="Paste what I copied" kind="secondary" onPress={() => { void paste(); }} /></View>
      {parsed?.ok ? <Notice kind="success">{`${PROVIDER_NAME[parsed.link.provider]} ${parsed.link.kind}. ${parsed.link.embedUrl ? 'You can play it in Klin.' : 'It opens in the app.'}`}</Notice> : null}
      <Field label="A name, if you want" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={TITLE_MAX + 20} placeholder="Our drive home" />
      <Text variant="small" tone="textSecondary">Klin keeps the link and the name, nothing else. It does not log in to any music service or look at what you listen to, and the link is not opened until someone taps it. Spotify, Apple Music and YouTube Music links work.</Text>
    </Screen>
  );
}
