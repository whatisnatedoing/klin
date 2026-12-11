import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAlbum, useAlbumActions } from '@/features/albums/hooks';
import { ALBUM_TITLE_MAX, albumProblem } from '@/features/albums/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

/** One screen to name a new album or rename one. */
export default function EditAlbum() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { session, space: mine } = useSession();
  const { album } = useAlbum(editingId ?? undefined, mine?.id);
  const actions = useAlbumActions();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  useEffect(() => { if (album && !loaded.current) { loaded.current = true; setTitle(album.title); } }, [album]);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/albums'));
  const busy = actions.create.isPending || actions.rename.isPending;

  const save = async () => {
    if (!mine || !session) return;
    const problem = albumProblem(title);
    if (problem) return setError(problem);
    setError(null);
    try {
      if (editingId) { await actions.rename.mutateAsync({ id: editingId, title }); leave(); return; }
      const id = await actions.create.mutateAsync({ relationshipId: mine.id, userId: session.user.id, title });
      router.replace({ pathname: '/albums/[id]', params: { id } });
    } catch (e) { setError(dbMessage(e as never)); }
  };

  return (
    <Screen footer={<><Button label={editingId ? 'Save the name' : 'Make the album'} arrow onPress={() => { void save(); }} busy={busy} disabled={title.trim().length === 0} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{editingId ? 'Rename the album' : 'A new album'}</Display>
        <Text tone="textSecondary">Either of you can add to it and rename it.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Name" value={title} onChangeText={(v) => { setError(null); setTitle(v); }} autoCapitalize="sentences" maxLength={ALBUM_TITLE_MAX + 20} placeholder="Jos, December" />
    </Screen>
  );
}
