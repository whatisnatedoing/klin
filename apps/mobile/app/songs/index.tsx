import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Pip } from '@/components/Pip';
import { Rings } from '@/components/Rings';
import { RoundButton } from '@/components/RoundButton';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { PlanIcon } from '@/features/plan/Icons';
import { usePlaylists } from '@/features/playlists/hooks';
import { openPlaylist } from '@/features/playlists/open';
import { PLAYLIST_LIMIT } from '@/features/playlists/parse';
import { PlaylistRows } from '@/features/playlists/PlaylistRows';
import { useSession } from '@/features/session/SessionProvider';
import { useSongActions, useSongs } from '@/features/songs/hooks';
import { byLine, canEditSong, fromLine, hostOf, orderSongs, type Song } from '@/features/songs/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Songs() {
  const router = useRouter();
  const { space, c, dark } = useTheme();
  const { space: mySpace, session, writable } = useSession();
  const me = session?.user.id ?? null;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const q = useSongs(!!session);
  const actions = useSongActions();
  const lists = usePlaylists(!!session);
  const playlists = lists.data ?? [];
  const [error, setError] = useState<string | null>(null);
  const rows = orderSongs(q.data ?? []);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); } catch (e) { setError(dbMessage(e as never)); } };
  const listen = async (link: string) => { setError(null); try { await Linking.openURL(link); } catch { setError('That link could not be opened.'); } };
  const menu = (s: Song) => Alert.alert(s.title, undefined, [
    { text: s.ours ? 'Not ours after all' : 'Make it ours', onPress: () => { void run(() => actions.ours.mutateAsync({ id: s.id, ours: !s.ours })); } },
    ...(canEditSong(s, me) ? [
      { text: 'Change it', onPress: () => router.push({ pathname: '/songs/edit', params: { id: s.id } }) },
      { text: 'Delete', style: 'destructive' as const, onPress: () => Alert.alert('Delete this song?', 'It is removed for both of you.', [{ text: 'Keep it', style: 'cancel' as const }, { text: 'Delete', style: 'destructive' as const, onPress: () => { void run(() => actions.remove.mutateAsync(s.id)); } }]) },
    ] : []),
    { text: 'Cancel', style: 'cancel' as const },
  ]);

  const plates = [c.terracottaFill, c.roseFill, c.sageFill];
  const add = () => router.push('/songs/edit');
  const addPlaylist = () => router.push('/songs/playlist/new');
  const playlistsSection = (
    <View style={{ gap: space[3], marginBottom: space[4] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
        <Text variant="title3" accessibilityRole="header">Playlists</Text>
        {writable && playlists.length > 0 && playlists.length < PLAYLIST_LIMIT ? <Button label="Add a playlist" kind="secondary" onPress={addPlaylist} /> : null}
      </View>
      {lists.isError ? <Notice>The playlists could not load. Check your connection and open this again.</Notice> : null}
      {lists.isPending ? null : playlists.length === 0 && !lists.isError ? (
        <Card padding={24} label="No playlists yet">
          <Text variant="title3">No playlists yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Make a playlist together in Spotify, Apple Music or YouTube Music, then paste its link here so you both have it. Klin never logs in to your music account.</Text>
          {writable ? <View style={{ alignItems: 'flex-start', marginTop: space[4] }}><Button label="Add a playlist" arrow onPress={addPlaylist} /></View> : null}
        </Card>
      ) : (
        <PlaylistRows rows={playlists} me={me} partner={partner}
          onOpen={(p) => router.push({ pathname: '/songs/playlist/[id]', params: { id: p.id } })}
          onOpenOutside={(p) => { setError(null); void openPlaylist(p.url).then((ok) => { if (!ok) setError('That link could not be opened.'); }); }} />
      )}
      {playlists.length > 0 ? <Text variant="caption" tone="textSecondary">Playing in Klin plays whatever your Spotify allows. Open in Spotify is best for full tracks.</Text> : null}
    </View>
  );

  return (
    <Screen band={<Band title="Our songs" lead="Klin keeps the link and your words, nothing else." onBack={back} right={<RoundButton label="Share a song" kind="glass" size={44} onPress={add}>{(col) => <Glyph name="plus" color={col} size={20} />}</RoundButton>} />}>
      {q.isError ? <Notice>The songs could not load. Check your connection and open this again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}
      {playlistsSection}
      <Text variant="title3" accessibilityRole="header" style={{ marginBottom: space[1] }}>Songs</Text>
      {q.isPending ? null : rows.length === 0 && !q.isError ? (
        <Card padding={24} label="No songs yet">
          <Text variant="title3">No songs yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Share a song with a few words, from any music app. {partner} gets one notification, and no more than that it is there.</Text>
          <View style={{ alignItems: 'flex-start', marginTop: space[4] }}><Button label="Share a song" arrow onPress={add} /></View>
        </Card>
      ) : (
        <View style={{ gap: space[2] }}>
          {rows.map((s, n) => {
            const host = s.link ? hostOf(s.link) : null;
            const from = fromLine(s, me, partner);
            const hero = n === 0;
            const by = byLine(s);
            const label = `${s.title}${by ? ` by ${by}` : ''}.${s.ours ? ' Your song.' : ''}${from ? ` ${from}.` : ''}`;
            const openLabel = host ? `Open on ${host}` : 'Open the link';
            if (hero) {
              return (
                <Cell key={s.id} fill={dark ? '#221F28' : '#1E1B24'} ring={dark} cut={34} radius={28} padding={18} style={{ marginBottom: space[1] }}>
                  <Rings color="#F6EDE7" opacity={0.12} step={44} rings={5} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
                    <Pressable accessibilityRole="switch" accessibilityState={{ checked: s.ours, disabled: actions.ours.isPending }} accessibilityLabel={s.ours ? 'Ours. Tap to say it is not' : 'Make ours'} disabled={actions.ours.isPending}
                      onPress={() => { void run(() => actions.ours.mutateAsync({ id: s.id, ours: !s.ours })); }} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      style={{ height: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center', backgroundColor: s.ours ? c.roseFill : 'rgba(246,237,231,0.14)' }}>
                      <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: s.ours ? c.roseOnFill : '#F6EDE7' }}>{s.ours ? 'Our song' : 'Make ours'}</Text>
                    </Pressable>
                    {canEditSong(s, me) ? <RoundButton label={`More for ${s.title}`} kind="quiet" size={44} onPress={() => menu(s)} style={{ marginRight: -8 }}>{() => <Glyph name="more" color="#F6EDE7" size={20} />}</RoundButton> : null}
                  </View>
                  <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[3], marginTop: space[5] }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Display size={28} soft accessibilityRole="text" numberOfLines={3} style={{ color: '#F6EDE7' }}>{s.title}</Display>
                      {by ? <Text variant="small" style={{ color: '#BDB4B8', marginTop: 2 }} numberOfLines={1}>{by}</Text> : null}
                      {s.note ? <Display size={19} soft accessibilityRole="text" selectable style={{ color: '#F6EDE7', lineHeight: 28, marginTop: space[3] }}>{s.note}</Display> : null}
                      {from ? <Text variant="caption" style={{ color: '#BDB4B8', marginTop: 4 }}>{from}</Text> : null}
                    </View>
                    {s.link ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={openLabel} onPress={() => { void listen(s.link as string); }} hitSlop={4}
                        style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6EDE7', opacity: pressed ? 0.85 : 1 })}>
                        <Glyph name="play" color="#17151C" size={18} />
                      </Pressable>
                    ) : null}
                  </View>
                </Cell>
              );
            }
            return (
              <Card key={s.id} padding={0} label={label} style={{ borderRadius: 22 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 }}>
                  <Pip w={40} fill={plates[n % plates.length] as string} cut={10} r={12}><PlanIcon name="music" color={c.roseOnFill} size={20} /></Pip>
                  <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                    <Text accessibilityRole="text" numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{s.title}</Text>
                    <Text variant="small" tone="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{[by, from].filter(Boolean).join(' · ')}</Text>
                    {s.note ? <Text variant="small" tone="textSecondary" selectable numberOfLines={3} style={{ marginTop: 4 }}>{s.note}</Text> : null}
                  </View>
                  {s.link ? <RoundButton label={openLabel} kind="quiet" size={44} onPress={() => { void listen(s.link as string); }}>{(col) => <Glyph name="play" color={col} size={18} />}</RoundButton> : null}
                  <RoundButton label={`More for ${s.title}`} kind="quiet" size={44} onPress={() => menu(s)}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
