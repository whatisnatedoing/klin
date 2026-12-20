import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useLetter, useLetterActions, useMarks } from '@/features/letters/hooks';
import { SendSheet } from '@/features/letters/SendSheet';
import { removeAllPhotos } from '@/features/photos/api';
import { PhotoStrip } from '@/features/photos/Strip';
import { showsLetterPhotos } from '@/features/photos/state';
import { Arriving, Sealed } from '@/features/letters/Unsealing';
import { arrival, isArchived, isOpened, kindOf, occasionLabel, whenLabel } from '@/features/letters/state';
import { useSession } from '@/features/session/SessionProvider';
import { ReportLink } from '@/features/reports/ReportLink';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { letterTarget } from '@/features/reports/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { useWashes } from '@/features/letters/washes';

export default function LetterScreen() {
  const router = useRouter();
  const { space } = useTheme();
  const wash = useWashes();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space: mySpace, session } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const letter = useLetter(id);
  const marks = useMarks(!!meId);
  const actions = useLetterActions(meId);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [local, setLocal] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reporting, setReporting] = useState(false);

  const l = letter.data ?? null;
  const now = new Date();
  const kind = l ? kindOf(l, now) : null;
  const mine = !!l && l.author_id === meId;
  const archived = !!l && isArchived(marks.data ?? [], l.id);
  const opened = !!l && (mine || local || isOpened(marks.data ?? [], l.id));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/letters'));
  const run = async (f: () => Promise<unknown>, after?: () => void) => { setError(null); try { await f(); after?.(); } catch (e) { setError(dbMessage(e as never)); } };

  const menu = () => {
    if (!l) return;
    const items: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (mine && kind === 'scheduled') {
      items.push({ text: 'Change the day', onPress: () => { setSheetError(null); setSheet(true); } });
      items.push({ text: 'Back to a draft', onPress: () => confirmUnseal() });
      items.push({ text: 'Delete', style: 'destructive', onPress: () => confirmDelete() });
    } else {
      items.push({ text: archived ? 'Move out of the archive' : 'Archive', onPress: () => { void run(() => actions.archive.mutateAsync({ id: l.id, archived: !archived })); } });
    }
    items.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('This letter', undefined, items);
  };
  const confirmUnseal = () => Alert.alert('Take it back to a draft?', `${partner} will not receive it unless you seal it again.`, [
    { text: 'Keep it sealed', style: 'cancel' },
    { text: 'Back to a draft', onPress: () => { if (l) void run(() => actions.unseal.mutateAsync(l.id), () => router.replace({ pathname: '/letters/write', params: { id: l.id } })); } },
  ]);
  const confirmDelete = () => Alert.alert('Delete this letter?', 'It is removed for good. This cannot be undone.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { if (l) void run(async () => { await removeAllPhotos('letter', l.id); await actions.remove.mutateAsync(l.id); }, back); } },
  ]);
  const reseal = async (at: Date | null) => {
    if (!l) return;
    setSheetError(null);
    try { await actions.seal.mutateAsync({ id: l.id, at }); setSheet(false); } catch (e) { setSheetError(dbMessage(e as never)); }
  };

  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {l && opened && kind !== 'draft' ? <RoundButton label="More" kind="paper" size={44} onPress={menu}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton> : null}
    </View>
  );

  if (letter.isPending || (!!meId && marks.isPending)) return <Screen>{top}</Screen>;
  if (letter.isError || !l || !kind) {
    return (
      <Screen footer={<Button label="Back to letters" kind="secondary" onPress={back} />}>
        {top}
        <Notice kind="info">{letter.isError ? 'This letter could not load. Check your connection and try again.' : 'This letter is not here. It may not have arrived yet, or it may have been deleted.'}</Notice>
      </Screen>
    );
  }

  // Waiting to be opened: nothing of it is shown.
  if (!mine && kind === 'delivered' && !opened) {
    const open = () => { setLocal(true); setPlaying(true); void run(() => actions.opened.mutateAsync(l.id)); };
    return (
      <Screen>
        {top}
        {error ? <Notice>{error}</Notice> : null}
        <Sealed from={partner} when={arrival(l, now)} onOpen={open} />
      </Screen>
    );
  }

  const hero = l.subject?.trim() ? l.subject.trim() : mine ? `A letter for ${partner}` : `A letter from ${partner}`;
  const occ = occasionLabel(l.occasion);

  return (
    <>
      <Screen footer={mine && kind === 'scheduled' ? <Button label="Edit the letter" kind="secondary" onPress={() => router.push({ pathname: '/letters/write', params: { id: l.id } })} /> : mine && kind === 'draft' ? <Button label="Keep writing" arrow onPress={() => router.replace({ pathname: '/letters/write', params: { id: l.id } })} /> : undefined}>
        {top}
        <Arriving play={playing && !mine} onDone={() => setPlaying(false)}>
          <View style={{ gap: space[5] }}>
            <Cell fill={wash.fill} washes={wash.washes} ring={false} cut={40} radius={28} padding={24}>
              <View style={{ gap: space[5], minHeight: 170, justifyContent: 'space-between' }}>
                <Text variant="small" tone="textOnGlow">{mine ? `To ${partner}` : `From ${partner}`}{occ ? ` · ${occ}` : ''}</Text>
                <Display size={hero.length > 36 ? 32 : 44}>{hero}</Display>
              </View>
            </Cell>
            {error ? <Notice>{error}</Notice> : null}
            <Text variant="small" tone="textSecondary">{arrival(l, now)}</Text>
            {mine && kind === 'scheduled' ? <Notice kind="info">{`Sealed. ${partner} cannot see it, and will not know it is coming, until ${whenLabel(new Date(l.deliver_at as string))}.`}</Notice> : null}
            <Text variant="letter" selectable>{l.body}</Text>
            {mySpace && showsLetterPhotos(mine, kind) ? <PhotoStrip kind="letter" parentId={l.id} relationshipId={mySpace.id} canAdd={false} locked /> : null}
            {kind === 'delivered' ? <Text variant="small" tone="textSecondary">{mine ? 'It has arrived, so it stays with both of you.' : `${partner} wrote this for you.`}</Text> : null}
            {!mine && kind === 'delivered' && mySpace ? <ReportLink label="Report this letter" onPress={() => setReporting(true)} /> : null}
          </View>
        </Arriving>
      </Screen>
      <ReportSheet target={reporting && !mine && kind === 'delivered' && mySpace ? letterTarget(l, mySpace.id, partner) : null} partner={partner} onClose={() => setReporting(false)} />
      <SendSheet visible={sheet} partner={partner} startedOn={mySpace?.startedOn ?? null} busy={actions.seal.isPending} error={sheetError} onClose={() => setSheet(false)} onSend={(at) => { void reseal(at); }} />
    </>
  );
}
