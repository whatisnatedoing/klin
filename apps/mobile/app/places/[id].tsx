import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { usePlace, usePlaceActions } from '@/features/places/hooks';
import { beenLine, mapsUrl, placeCategoryLabel } from '@/features/places/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function PlaceScreen() {
  const router = useRouter();
  const { space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const q = usePlace(id);
  const actions = usePlaceActions();
  const [error, setError] = useState<string | null>(null);
  const p = q.data ?? null;
  const today = todayIso();
  const canDelete = !!p && (p.author_id === null || p.author_id === session?.user.id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/places'));
  const run = async (f: () => Promise<unknown>, after?: () => void) => { setError(null); try { await f(); after?.(); } catch (e) { setError(dbMessage(e as never)); } };
  const openMaps = async () => { if (!p) return; setError(null); try { await Linking.openURL(mapsUrl(p)); } catch { setError('The maps app could not be opened.'); } };
  const menu = () => {
    if (!p) return;
    const list: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [{ text: 'Change it', onPress: () => router.push({ pathname: '/places/edit', params: { id: p.id } }) }];
    if (canDelete) list.push({ text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete this place?', 'It is removed for both of you.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void run(() => actions.remove.mutateAsync(p.id), back); } }]) });
    list.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('This place', canDelete ? undefined : 'Only the person who added it can delete it.', list);
  };
  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {p ? <RoundButton label="More" kind="paper" size={44} onPress={menu}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton> : null}
    </View>
  );

  if (q.isPending) return <Screen>{top}</Screen>;
  if (q.isError || !p) return <Screen footer={<Button label="Back to the places" kind="secondary" onPress={back} />}>{top}<Notice kind="info">{q.isError ? 'This could not load. Check your connection and try again.' : 'This place could not be found. It may have been deleted.'}</Notice></Screen>;

  const been = p.status === 'been';
  const when = beenLine(p, today);
  return (
    <Screen footer={<><Button label={been ? 'Not been after all' : 'We went'} arrow={!been} kind={been ? 'secondary' : 'primary'} busy={actions.status.isPending} onPress={() => { void run(() => actions.status.mutateAsync({ id: p.id, status: been ? 'want' : 'been', visitedOn: been ? null : today })); }} /><Button label="Open in Maps" kind="quiet" onPress={() => { void openMaps(); }} /></>}>
      {top}
      <Cell fill="#FBEFE8" ring={false} cut={36} radius={28} padding={22} washes={[{ x: 0.16, y: 0.14, rx: 0.7, ry: 0.8, color: '#F4B8C5' }, { x: 0.94, y: 1, rx: 0.6, ry: 0.8, color: '#E9A77E' }]} style={{ minHeight: 260, justifyContent: 'space-between', gap: space[5] }}>
        <Text variant="small" style={{ color: '#3B363E' }}>{placeCategoryLabel(p.category)}{when ? ` · ${when}` : ''}</Text>
        <Display size={p.name.length > 28 ? 36 : 44} style={{ color: '#17151C' }}>{p.name}</Display>
      </Cell>
      {error ? <Notice>{error}</Notice> : null}
      {p.address ? <Text selectable tone="textSecondary">{p.address}</Text> : null}
      {p.note ? <Text variant="letter" selectable>{p.note}</Text> : null}
    </Screen>
  );
}
