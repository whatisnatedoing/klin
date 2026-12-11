import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { saveEvent } from '@/features/calendar/api';
import { EventFields, useEventFields } from '@/features/calendar/EventFields';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { uuidv4 } from '@/lib/uuid';

export default function NewEvent() {
  const { session, space: mySpace } = useSession();
  const { day, title } = useLocalSearchParams<{ day?: string; title?: string }>();
  if (!session || !mySpace || mySpace.status !== 'active') return null;
  return <Form userId={session.user.id} relationshipId={mySpace.id} title={typeof title === 'string' ? title.slice(0, 120) : undefined} day={/^\d{4}-\d{2}-\d{2}$/.test(String(day)) ? String(day) : undefined} partner={mySpace.partnerNickname || mySpace.partnerName || 'your partner'} />;
}

function Form({ userId, relationshipId, day, partner, title }: { userId: string; relationshipId: string; day?: string; partner: string; title?: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { space } = useTheme();
  const f = useEventFields(undefined, day, title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useRef(uuidv4());      // one id however many times Save is pressed, so a retry cannot add the event twice

  const save = async () => {
    const checked = f.check();
    if (!checked.ok) return setError(checked.message);
    setBusy(true); setError(null);
    const { error: err } = await saveEvent(id.current, relationshipId, userId, checked.value);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await qc.invalidateQueries({ queryKey: ['events', relationshipId] });
    setBusy(false);
    router.back();
  };

  return (
    <Screen footer={<><Button label="Save event" onPress={() => { void save(); }} busy={busy} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">New event</Text>
        <Text tone="textSecondary">Shared events appear on {partner}&rsquo;s calendar too. Choose &ldquo;Only me&rdquo; to keep one to yourself.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <EventFields f={f} onEdit={() => setError(null)} />
    </Screen>
  );
}
