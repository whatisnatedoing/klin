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
import { RoundButton } from '@/components/RoundButton';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useSession } from '@/features/session/SessionProvider';
import { useSongActions, useSongs } from '@/features/songs/hooks';
import { byLine, canEditSong, fromLine, hostOf, orderSongs, type Song } from '@/features/songs/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Songs() {
  const router = useRouter();
  const { space, c, dark } = useTheme();
  const { space: mySpace, session } = useSession();
  const me = session?.user.id ?? null;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const q = useSongs(!!session);
  const actions = useSongActions();
  const [error, setError] = useState<string | null>(null);
  const rows = orderSongs(q.data ?? []);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); } catch (e) { setError(dbMessage(e as never)); } };
  const listen = async (link: string) => { setError(null); try { await Linking.openURL(link); } catch { setError('That link could not be opened.'); } };
  const menu = (s: Song) => Alert.alert(s.title, undefined, [
    { text: 'Change it', onPress: () => router.push({ pathname: '/songs/edit', params: { id: s.id } }) },
    { text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete this song?', 'It is removed for both of you.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(() => actions.remove.mutateAsync(s.id)); } }]) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  return (
    <Screen band={<Band title="Songs" lead="Klin keeps the link and your words, nothing else." onBack={back} />} footer={<Button label="Share a song" arrow onPress={() => router.push('/songs/edit')} />}>
      {q.isError ? <Notice>The songs could not load. Check your connection and open this again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}
      {q.isPending ? null : rows.length === 0 && !q.isError ? (
        <Card padding={24} label="No songs yet">
          <Text variant="title3">No songs yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Share a song with a few words, from any music app. {partner} gets one notification, and no more than that it is there.</Text>
        </Card>
      ) : (
        <View style={{ gap: space[3] }}>
          {rows.map((s, n) => {
            const host = s.link ? hostOf(s.link) : null;
            const from = fromLine(s, me, partner);
            const hero = n === 0;
            const by = byLine(s);
            const label = `${s.title}${by ? ` by ${by}` : ''}.${s.ours ? ' Your song.' : ''}${from ? ` ${from}.` : ''}`;
            const oursToggle = (
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: s.ours, disabled: actions.ours.isPending }} accessibilityLabel={s.ours ? 'Ours. Tap to say it is not' : 'Make ours'} disabled={actions.ours.isPending}
                onPress={() => { void run(() => actions.ours.mutateAsync({ id: s.id, ours: !s.ours })); }} hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
                style={{ height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: s.ours ? c.roseFill : hero ? 'rgba(246,237,231,0.14)' : c.bgSunken }}>
                <Text variant="caption" style={{ fontFamily: 'DMSans_500Medium', color: s.ours ? c.roseOnFill : hero ? '#F6EDE7' : c.textPrimary }}>{s.ours ? 'Ours' : 'Make ours'}</Text>
              </Pressable>
            );
            const bars = hero ? [20, 38, 28, 54, 34, 18] : [10, 22, 15, 28];
            const equaliser = (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: hero ? 6 : 4, height: hero ? 56 : 30 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {bars.map((h, i) => <Pip key={i} w={hero ? 14 : 8} h={h} fill={hero ? (i === 2 || i === 4 ? c.terracottaFill : c.roseFill) : c.borderSubtle} cut={hero ? 5 : 3} r={hero ? 3 : 2} />)}
              </View>
            );
            const more = canEditSong(s, me) ? (
              <RoundButton label={`More for ${s.title}`} kind="quiet" size={44} onPress={() => menu(s)}>{(col) => <Glyph name="more" color={hero ? '#F6EDE7' : col} size={20} />}</RoundButton>
            ) : null;
            if (hero) {
              return (
                <Cell key={s.id} fill={dark ? '#221F28' : '#1E1B24'} ring={false} cut={40} radius={30} padding={22}
                  washes={[{ x: 1, y: 0, rx: 0.7, ry: 0.6, color: '#F4B8C5', opacity: 0.5 }, { x: 0, y: 1, rx: 0.6, ry: 0.7, color: '#E9A77E', opacity: 0.32 }]}>
                  <View accessible accessibilityLabel={label} style={{ gap: space[1] }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space[3] }}>
                      {oursToggle}
                      <View style={{ marginRight: 34 }}>{equaliser}</View>
                    </View>
                    <Display size={36} accessibilityRole="text" numberOfLines={3} style={{ color: '#F6EDE7', marginTop: space[4] }}>{s.title}</Display>
                    {by ? <Text variant="small" style={{ color: '#D9D0D3', marginTop: 4 }} numberOfLines={1}>{by}</Text> : null}
                    {s.note ? <Display size={21} soft accessibilityRole="text" selectable style={{ color: '#F6EDE7', lineHeight: 30, marginTop: space[3] }}>{s.note}</Display> : null}
                    {from ? <Text variant="caption" style={{ color: '#BDB4B8', marginTop: 4 }}>{from}</Text> : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[4] }}>
                    {s.link ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={host ? `Open on ${host}` : 'Open the link'} onPress={() => { void listen(s.link as string); }} style={{ minHeight: 46, paddingHorizontal: 20, borderRadius: 999, justifyContent: 'center', backgroundColor: '#F6EDE7' }}>
                        <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: '#17151C' }}>{host ? `Open on ${host}` : 'Open the link'}</Text>
                      </Pressable>
                    ) : null}
                    <View style={{ marginLeft: 'auto' }}>{more}</View>
                  </View>
                </Cell>
              );
            }
            return (
              <Card key={s.id} padding={18} label={label}>
                <View style={{ gap: space[3] }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Display size={26} accessibilityRole="text" numberOfLines={2}>{s.title}</Display>
                      {by ? <Text variant="small" tone="textSecondary" numberOfLines={1}>{by}</Text> : null}
                    </View>
                    {equaliser}
                  </View>
                  {s.note ? <Display size={19} soft accessibilityRole="text" selectable style={{ lineHeight: 28 }}>{s.note}</Display> : null}
                  {from ? <Text variant="caption" tone="textTertiary">{from}</Text> : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
                    {s.link ? <Button label={host ? `Open on ${host}` : 'Open the link'} kind="secondary" onPress={() => { void listen(s.link as string); }} /> : null}
                    {oursToggle}
                    <View style={{ marginLeft: 'auto' }}>{more}</View>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
