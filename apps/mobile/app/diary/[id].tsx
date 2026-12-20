import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Field } from '@/components/Field';
import { Display } from '@/components/Display';
import { Glyph, Heart } from '@/components/Glyph';
import { Monogram } from '@/components/Monogram';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { fullDay } from '@/features/calendar/schedule';
import { dayLabel, timeLabel } from '@/features/chat/list';
import { GlowCell } from '@/features/home/Tiles';
import { PhotoStrip } from '@/features/photos/Strip';
import { removeAllPhotos } from '@/features/photos/api';
import { useCommentActions, useComments, useEntry, useEntryActions } from '@/features/diary/hooks';
import { COMMENT_MAX, commentProblem, wordsLabel } from '@/features/diary/state';
import { useSession } from '@/features/session/SessionProvider';
import { ReportLink } from '@/features/reports/ReportLink';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { diaryTarget } from '@/features/reports/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Entry() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space: mySpace, session, profile } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const entry = useEntry(id);
  const e = entry.data ?? null;
  const shared = e?.visibility === 'shared';
  const mine = !!e && e.author_id === meId;
  const comments = useComments(e?.id, shared);
  const actions = useEntryActions();
  const commentActions = useCommentActions(e?.id);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/diary'));
  const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <RoundButton label="Back" kind="paper" size={44} onPress={back}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
      {e && mine ? <RoundButton label="More" kind="paper" size={44} onPress={() => menu()}>{(col) => <Glyph name="more" color={col} size={20} />}</RoundButton> : null}
    </View>
  );

  const run = async (f: () => Promise<unknown>, after?: () => void) => {
    setError(null);
    try { await f(); after?.(); } catch (err) { setError(dbMessage(err as never)); }
  };
  const menu = () => {
    if (!e) return;
    Alert.alert('This entry', undefined, [
      { text: e.favourite ? 'Remove from favourites' : 'Mark as a favourite', onPress: () => { void run(() => actions.favourite.mutateAsync({ id: e.id, value: !e.favourite })); } },
      { text: shared ? 'Make private' : `Share with ${partner}`, onPress: () => (shared ? confirmPrivate() : confirmShare()) },
      { text: 'Delete', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const confirmShare = () => Alert.alert(`Share with ${partner}?`, `${partner} can read it and comment, and will be told you shared an entry, not what it says. You can make it private again whenever you like.`, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Share', onPress: () => { if (e) void run(() => actions.visibility.mutateAsync({ id: e.id, value: 'shared' })); } },
  ]);
  const confirmPrivate = () => Alert.alert('Make this private?', `${partner} will no longer see it. Any comments on it are removed.`, [
    { text: 'Keep it shared', style: 'cancel' },
    { text: 'Make private', onPress: () => { if (e) void run(() => actions.visibility.mutateAsync({ id: e.id, value: 'private' })); } },
  ]);
  const confirmDelete = () => Alert.alert('Delete this entry?', shared ? `It is removed for both of you, comments included. This cannot be undone.` : 'It is removed for good. This cannot be undone.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { if (e) void run(async () => { await removeAllPhotos('diary', e.id); await actions.remove.mutateAsync(e.id); }, back); } },
  ]);

  const send = async () => {
    if (!e || !mySpace || !meId) return;
    const problem = commentProblem(draft);
    if (problem) return setError(problem);
    await run(() => commentActions.add.mutateAsync({ entryId: e.id, relationshipId: mySpace.id, userId: meId, body: draft }), () => setDraft(''));
  };
  const removeComment = (cid: string) => Alert.alert('Remove this comment?', undefined, [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void run(() => commentActions.remove.mutateAsync(cid)); } },
  ]);

  if (entry.isPending) return <Screen>{top}</Screen>;
  if (entry.isError || !e) {
    return (
      <Screen footer={<Button label="Back to the diary" kind="secondary" onPress={back} />}>
        {top}
        <Notice kind="info">{entry.isError ? 'This entry could not load. Check your connection and try again.' : 'This entry is not here any more. It may have been deleted or made private.'}</Notice>
      </Screen>
    );
  }

  const heroTitle = e.title?.trim() ? e.title.trim() : fullDay(e.entry_on);
  const authorName = mine ? (profile?.first_name ?? 'You') : partner;
  return (
    <Screen footer={mine ? <Button label="Edit" kind="secondary" onPress={() => router.push({ pathname: '/diary/write', params: { id: e.id } })} /> : undefined}>
      {top}

      <GlowCell padding={24}>
        <View style={{ gap: space[5], minHeight: 150, justifyContent: 'space-between' }}>
          <Text variant="small" tone="textOnGlow">{e.title?.trim() ? fullDay(e.entry_on) : mine ? 'Your entry' : `From ${partner}`}</Text>
          <Display size={heroTitle.length > 40 ? 30 : 40}>{heroTitle}</Display>
        </View>
      </GlowCell>

      {error ? <Notice>{error}</Notice> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Monogram name={authorName} tone={mine ? 'rose' : 'terracotta'} size={28} />
        <Text variant="small" tone="textSecondary" style={{ flex: 1 }}>
          {mine ? 'You' : partner} · {shared ? 'Shared' : 'Only you'} · {wordsLabel(e.body)}
        </Text>
        {e.favourite && mine ? <Heart color={c.roseText} size={16} /> : null}
      </View>

      <Text variant="letter" selectable>{e.body}</Text>

      {mySpace ? <PhotoStrip kind="diary" parentId={e.id} relationshipId={mySpace.id} canAdd={mine} /> : null}

      {!mine && shared && mySpace ? <ReportLink label="Report this entry" onPress={() => setReporting(true)} /> : null}

      {shared ? (
        <View style={{ gap: space[4] }}>
          <Display size={24}>Comments</Display>
          {comments.isError ? <Notice>Comments could not load. They will keep trying.</Notice> : null}
          {comments.data?.length === 0 ? <Text variant="small" tone="textSecondary">{mine ? `${partner} has not commented yet.` : 'Be the first to say something.'}</Text> : null}
          {comments.data?.map((m) => {
            const own = m.author_id === meId;
            const name = own ? (profile?.first_name ?? 'You') : partner;
            const when = dayLabel(m.created_at) === 'Today' ? timeLabel(m.created_at) : `${dayLabel(m.created_at)}, ${timeLabel(m.created_at)}`;
            return (
              <Card key={m.id} padding={16} label={`${own ? 'You' : name} wrote: ${m.body}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[2] }}>
                  <Monogram name={name} tone={own ? 'rose' : 'terracotta'} size={24} />
                  <Text variant="small" style={{ fontFamily: 'DMSans_700Bold', flex: 1 }}>{own ? 'You' : name}</Text>
                  <Text variant="caption" tone="textSecondary">{when}</Text>
                </View>
                <Text selectable>{m.body}</Text>
                {own || mine ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove this comment" onPress={() => removeComment(m.id)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
                    <Text variant="small" tone="textSecondary">Remove</Text>
                  </Pressable>
                ) : null}
              </Card>
            );
          })}
          <Field label="Add a comment" value={draft} onChangeText={(v) => { setError(null); setDraft(v); }} multiline autoCapitalize="sentences" maxLength={COMMENT_MAX + 50}
            placeholder={mine ? 'Reply' : `Say something to ${partner === 'Your partner' ? 'them' : partner}`} style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12, paddingBottom: 12 }} />
          <View style={{ alignItems: 'flex-start' }}><Button label="Send comment" kind="secondary" onPress={() => { void send(); }} busy={commentActions.add.isPending} disabled={draft.trim().length === 0} /></View>
        </View>
      ) : null}
      <ReportSheet target={reporting && mySpace && !mine && shared ? diaryTarget(e, mySpace.id, partner) : null} partner={partner} onClose={() => setReporting(false)} />
    </Screen>
  );
}
