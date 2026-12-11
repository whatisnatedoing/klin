import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { updateMemory } from '@/features/memories/api';
import { useMemory } from '@/features/memories/hooks';
import { MemoryFields, useMemoryFields } from '@/features/memories/MemoryFields';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import type { MemoryRow } from '@klin/types';

export default function EditMemory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useMemory(String(id));
  const router = useRouter();
  const { space } = useTheme();
  if (q.isPending) return <Screen><Text tone="textSecondary">Loading…</Text></Screen>;
  if (!q.data?.row) return (
    <Screen footer={<Button label="Back" onPress={() => router.back()} />}>
      <View style={{ gap: space[2] }}><Text variant="title1">Memory not found</Text><Text tone="textSecondary">It may have been deleted.</Text></View>
    </Screen>
  );
  return <Form memory={q.data.row} />;
}

function Form({ memory }: { memory: MemoryRow }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { space } = useTheme();
  const f = useMemoryFields({ title: memory.title, caption: memory.caption, place: memory.place_name, date: memory.happened_on });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    // The photos stay as they are, so the photo count only needs to satisfy "a memory is not empty".
    const checked = f.check(memory.memory_media.length);
    if (!checked.ok) return setError(checked.message);
    setBusy(true); setError(null);
    const { error: err } = await updateMemory(memory.id, checked.value);
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await Promise.all([qc.invalidateQueries({ queryKey: ['memory', memory.id] }), qc.invalidateQueries({ queryKey: ['memories', memory.relationship_id] })]);
    setBusy(false);
    router.back();
  };

  return (
    <Screen footer={<><Button label="Save changes" onPress={() => { void save(); }} busy={busy} /><Button label="Cancel" kind="quiet" onPress={() => router.back()} disabled={busy} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Edit memory</Text>
        <Text tone="textSecondary">You can change the words and the date. To change the photos, add a new memory.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <MemoryFields f={f} onEdit={() => setError(null)} />
    </Screen>
  );
}
