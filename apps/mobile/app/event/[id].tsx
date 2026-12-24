import { PageSafe } from '@/components/Screen';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import type { CalendarEventRow, RsvpStatus } from '@klin/types';
import { Button } from '@/components/Button';
import { Choice } from '@/components/Choice';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { answerEvent, deleteEvent } from '@/features/calendar/api';
import { useEvent } from '@/features/calendar/hooks';
import {
  ANSWER_LABEL, answerOf, canAnswer, canDeleteEvent, canEditEvent, deviceZone, KIND_LABEL, occurrencesIn, REPEAT_LABEL, remindLabel, whenLabel, zoneNote,
} from '@/features/calendar/schedule';
import { BackRow } from '@/features/memories/Back';
import { longDate } from '@/features/home/together';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EventDetail() {
  const { id, on } = useLocalSearchParams<{ id: string; on?: string }>();
  const { session, space: mySpace } = useSession();
  const { c, space } = useTheme();
  const router = useRouter();
  const q = useEvent(String(id));
  if (!session || !mySpace || mySpace.status !== 'active') return null;

  const shell = (children: React.ReactNode) => (
    <PageSafe edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ paddingHorizontal: space[5] }}><BackRow /></View>
      {children}
    </PageSafe>
  );
  if (q.isPending) return shell(<View style={{ padding: space[8] }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading event" /></View>);
  if (q.isError) return shell(<View style={{ padding: space[5], gap: space[3] }}><Notice>This event could not load.</Notice><View style={{ alignItems: 'flex-start' }}><Button label="Try again" kind="secondary" onPress={() => { void q.refetch(); }} /></View></View>);
  if (!q.data) return shell(
    <View style={{ padding: space[5], gap: space[2] }}>
      <Text variant="title1">Event not found</Text>
      <Text tone="textSecondary">It may have been deleted, or made private by the person who added it.</Text>
      <View style={{ alignItems: 'flex-start', marginTop: space[3] }}><Button label="Back to the calendar" onPress={() => router.replace('/calendar')} /></View>
    </View>,
  );
  const partner = mySpace.partnerNickname || mySpace.partnerName || 'Your partner';
  return shell(<Detail event={q.data} on={/^\d{4}-\d{2}-\d{2}$/.test(String(on)) ? String(on) : undefined} meId={session.user.id} partnerId={mySpace.partnerId} partner={partner} />);
}

function Detail({ event: e, on, meId, partnerId, partner }: { event: CalendarEventRow; on?: string; meId: string; partnerId: string | null; partner: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, radius, space } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The day being looked at: the one tapped in a list, which for a repeat is not the day it began.
  const occ = occurrencesIn(e, on ?? e.starts_on, on ?? e.starts_on)[0] ?? { event: e, on: e.starts_on, endsOn: e.ends_on };
  const zone = zoneNote(e, deviceZone());
  const mine = answerOf(e, meId), theirs = answerOf(e, partnerId);
  const mineAuthor = e.author_id === meId;
  const authorName = mineAuthor ? 'you' : e.author_id ? partner : 'someone who has left';
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['event', e.id] }), qc.invalidateQueries({ queryKey: ['events', e.relationship_id] })]);

  const answer = async (status: RsvpStatus) => {
    setBusy(true); setError(null);
    const { error: err } = await answerEvent(e, meId, status);
    if (err) setError(dbMessage(err));
    await refresh();
    setBusy(false);
  };
  const confirmDelete = () => Alert.alert(
    e.recurrence ? 'Delete every repeat?' : 'Delete this event?',
    e.visibility === 'shared' ? `It is removed from both of your calendars. This cannot be undone.` : 'This cannot be undone.',
    [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void doDelete(); } }],
  );
  const doDelete = async () => {
    setBusy(true); setError(null);
    const { error: err } = await deleteEvent(e.id);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    qc.removeQueries({ queryKey: ['event', e.id] });
    await qc.invalidateQueries({ queryKey: ['events', e.relationship_id] });
    router.back();
  };

  const dateText = occ.endsOn === occ.on ? longDate(occ.on) : `${longDate(occ.on)} to ${longDate(occ.endsOn)}`;
  return (
    <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ padding: space[5], paddingTop: space[2], gap: space[5] }}>
      <View style={{ gap: space[2] }}>
        <Text variant="small" style={{ color: c.terracottaText }}>{KIND_LABEL[e.kind]}</Text>
        <Text variant="title1">{e.title}</Text>
      </View>

      <View style={{ gap: space[1], borderLeftWidth: 4, borderLeftColor: c.terracottaFill, paddingLeft: space[4] }}>
        <Text variant="title3">{dateText}</Text>
        <Text tone="textSecondary">{whenLabel(occ)}{zone ? `, ${zone}` : ''}</Text>
        {e.recurrence ? <Text variant="small" tone="textTertiary">{REPEAT_LABEL[e.recurrence]}</Text> : null}
        {e.remind_before_minutes !== null ? <Text variant="small" tone="textTertiary">Reminder: {remindLabel(e.remind_before_minutes, e.all_day).toLowerCase()}</Text> : null}
      </View>

      {e.location ? <View style={{ gap: 2 }}><Text variant="small" tone="textTertiary">Place</Text><Text>{e.location}</Text></View> : null}
      {e.description ? <View style={{ gap: 2 }}><Text variant="small" tone="textTertiary">Notes</Text><Text>{e.description}</Text></View> : null}

      <View style={{ gap: space[1] }}>
        <Text variant="small" tone="textTertiary">Added by {authorName}</Text>
        <Text variant="small" tone="textTertiary">{e.visibility === 'private' ? 'Private. Only you can see this.' : 'Shared with both of you.'}</Text>
      </View>

      {error ? <Notice>{error}</Notice> : null}

      {canAnswer(e, meId) ? (
        <Choice label={`Can you make it?`} options={(Object.keys(ANSWER_LABEL) as RsvpStatus[]).map((s) => ({ value: s, label: ANSWER_LABEL[s] }))} value={(mine ?? '') as RsvpStatus} onChange={(s) => { void answer(s); }} disabled={busy} />
      ) : null}
      {e.visibility === 'shared' && mineAuthor ? (
        <View style={{ backgroundColor: c.bgSunken, borderRadius: radius.xl, padding: space[4] }}>
          <Text variant="small">{theirs ? `${partner} said ${ANSWER_LABEL[theirs].toLowerCase()}.` : `${partner} has not answered yet.`}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        {canEditEvent(e, meId) ? <Button label="Edit" kind="secondary" disabled={busy} onPress={() => router.push({ pathname: '/event/edit', params: { id: e.id } })} /> : null}
        {canDeleteEvent(e, meId) ? <Button label="Delete" kind="danger" disabled={busy} onPress={confirmDelete} /> : null}
      </View>
      {!canDeleteEvent(e, meId) ? <Text variant="small" tone="textTertiary">Only the person who added an event can delete it. You can both edit it.</Text> : null}
    </ScrollView>
  );
}
