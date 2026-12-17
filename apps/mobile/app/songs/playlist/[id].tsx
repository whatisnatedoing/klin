import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useRemovePlaylist, usePlaylists } from '@/features/playlists/hooks';
import { openPlaylist } from '@/features/playlists/open';
import { PROVIDER_NAME, openLabel, safeLink } from '@/features/playlists/parse';
import { SpotifyPlayer } from '@/features/playlists/SpotifyPlayer';
import { displayName, plainName } from '@/features/playlists/state';
import { useSession } from '@/features/session/SessionProvider';
import { fromLine } from '@/features/songs/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function PlaylistScreen() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session, writable } = useSession();
  const q = usePlaylists(!!session);
  const remove = useRemovePlaylist();
  const [error, setError] = useState<string | null>(null);
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/songs'));
  const row = q.data?.find((p) => p.id === id) ?? null;
  const link = row ? safeLink(row.url) : null;

  if (!row || !link) {
    return (
      <Screen band={<Band title="Playlist" onBack={back} />} footer={<Button label="Back" kind="secondary" onPress={back} />}>
        {q.isPending ? <View /> : <Notice kind="info">That playlist could not be found. It may have been removed.</Notice>}
      </Screen>
    );
  }
  const open = async () => { setError(null); if (!(await openPlaylist(row.url))) setError('That link could not be opened.'); };
  const confirmRemove = () => Alert.alert('Remove this playlist?', 'It is removed for both of you. The playlist itself stays in your music app.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { setError(null); remove.mutateAsync(row.id).then(back, (e: unknown) => setError(dbMessage(e as never))); } },
  ]);
  const from = fromLine({ author_id: row.added_by }, session?.user.id ?? null, partner);
  const service = PROVIDER_NAME[row.provider];

  return (
    <Screen
      band={<Band title={displayName(row)} lead={[plainName(row), from].filter(Boolean).join(' · ')} onBack={back} right={writable ? <RoundButton label="Remove this playlist" kind="glass" size={44} onPress={confirmRemove}>{(col) => <Glyph name="trash" color={col} size={20} />}</RoundButton> : undefined} />}
      footer={<Button label={openLabel(row.provider)} arrow onPress={() => { void open(); }} />}
    >
      {error ? <Notice>{error}</Notice> : null}
      {link.embedUrl ? <SpotifyPlayer embedUrl={link.embedUrl} kind={link.kind} /> : (
        <Card padding={20} label={`${service} opens in the app`}>
          <Text variant="title3">{`Open it in ${service}`}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{`${service} does not have a player Klin can show, so this opens in the app or site.`}</Text>
        </Card>
      )}
      <View style={{ gap: space[2] }}>
        <Text variant="small" tone="textSecondary">Playing here plays whatever your Spotify allows, which can be a short preview. Open in Spotify is best for full tracks.</Text>
        <Text variant="small" tone="textSecondary">Each of you listens on your own. Klin does not play it together or keep you in time.</Text>
      </View>
    </Screen>
  );
}
