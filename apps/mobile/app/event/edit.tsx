import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import type { CalendarEventRow } from '@klin/types';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { updateEvent } from '@/features/calendar/api';
import { EventFields, useEventFields } from '@/features/calendar/EventFields';
import { useEvent } from '@/features/calendar/hooks';
import { canChangeVisibility, canEditEvent } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EditEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const q = useEvent(String(id));
  const router = useRouter();
  const { space } = useTheme();
  if (!session) return null;
  if (q.isPending) return <Screen><Text tone="textSecondary">Loading…</Text></Screen>;
  if (!q.data || !canEditEvent(q.data, session.user.id)) return (
    <Screen footer={<Button label="Back" onPress={() => router.back()} />}>
      <View style={{ gap: space[2] }}><Text variant="title1">Event not found</Text><Text tone="textSecondary">It may have been deleted, or made private.</Text></View>
    </Screen>
  );
  return <Form event={q.data} meId={session.user.id} />;
}

function Form({ event, meId }: { event: CalendarEventRow; meId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { space } = useTheme();
  const f = useEventFields(event);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const checked = f.check(event.timezone);
    if (!checked.ok) return setError(checked.message);
    setBusy(true); setError(null);
    const { error: err } = await updateEvent(event.id, checked.value);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await Promise.all([qc.invalidateQueries({ queryKey: ['event', event.id] }), qc.invalidateQueries({ queryKey: ['events', event.relationship_id] })]);
    setBusy(false);
    router.back();
  };

  return (
    <Screen footer={<><Button label="Save changes" onPress={() => { void save(); }} busy={busy} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Edit event</Text>
        {event.recurrence ? <Text tone="textSecondary">This changes every repeat, not just one day.</Text> : null}
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <EventFields f={f} onEdit={() => setError(null)} canChangeVisibility={canChangeVisibility(event, meId)} />
    </Screen>
  );
}
