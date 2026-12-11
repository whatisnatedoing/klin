import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Chips } from '@/features/bucket/Parts';
import { usePlace, useSavePlace } from '@/features/places/hooks';
import { ADDRESS_MAX, NAME_MAX, NOTE_MAX, PLACE_CATEGORIES, placeProblem, type PlaceCategory } from '@/features/places/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function EditPlace() {
  const router = useRouter();
  const { space } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;
  const { space: mySpace, session } = useSession();
  const existing = usePlace(editingId ?? undefined);
  const save = useSavePlace();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<PlaceCategory>('other');
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const p = existing.data;
    if (!editingId || !p || loaded.current) return;
    loaded.current = true;
    setName(p.name); setAddress(p.address ?? ''); setNote(p.note ?? ''); setCategory(p.category);
  }, [existing.data, editingId]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/places'));
  const send = async () => {
    if (!mySpace || !session) return;
    const problem = placeProblem(name, address, note);
    if (problem) return setError(problem);
    setError(null);
    try {
      await save.mutateAsync({ id: editingId, relationshipId: mySpace.id, userId: session.user.id, name, address, note, category });
      leave();
    } catch (e) { setError(dbMessage(e as never)); }
  };

  if (editingId && existing.isPending) return <Screen><View /></Screen>;
  if (editingId && !existing.data) return <Screen footer={<Button label="Back" kind="secondary" onPress={leave} />}><Notice kind="info">This place could not be found. It may have been deleted.</Notice></Screen>;

  return (
    <Screen footer={<><Button label={editingId ? 'Save the change' : 'Save the place'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={name.trim().length === 0} /><Button label="Cancel" kind="quiet" onPress={leave} disabled={save.isPending} /></>}>
      <View style={{ gap: space[2] }}>
        <Display size={40} style={{ marginLeft: -1 }}>{editingId ? 'Change this place' : 'A place for the two of you'}</Display>
        <Text tone="textSecondary">Either of you can add, change or mark a place as been.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
      <Field label="Name" value={name} onChangeText={(v) => { setError(null); setName(v); }} autoCapitalize="words" maxLength={NAME_MAX + 20} placeholder="The rooftop at Transcorp" />
      <Field label="Address or area, if you want" value={address} onChangeText={(v) => { setError(null); setAddress(v); }} autoCapitalize="words" maxLength={ADDRESS_MAX + 20} placeholder="Maitama, Abuja" />
      <Field label="A few words about it" value={note} onChangeText={(v) => { setError(null); setNote(v); }} multiline autoCapitalize="sentences" maxLength={NOTE_MAX + 50} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
      <View style={{ gap: space[3] }}>
        <Text variant="bodyStrong">What kind of place is it?</Text>
        <Chips label="Kind of place" options={PLACE_CATEGORIES} value={category} onChange={(v) => setCategory(v === 'all' ? 'other' : v)} />
      </View>
      <Text variant="small" tone="textSecondary">Klin does not keep a map or your location. Open in Maps hands the name and address to the maps app you already use.</Text>
    </Screen>
  );
}
