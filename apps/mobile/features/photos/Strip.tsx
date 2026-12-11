import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { pickPhotos, type PhotoRow } from './api';
import { usePhotoActions, usePhotos } from './hooks';
import { canRemovePhoto, photoHint, room, type PhotoKind } from './state';

const SIZE = 88;

/** A short row of photos on an entry or item. Tap one to see it larger; you can take your own off. With `canAdd`, one more can be added from your library. */
export function PhotoStrip({ kind, parentId, relationshipId, canAdd }: { kind: PhotoKind; parentId: string; relationshipId: string; canAdd: boolean }) {
  const { c, radius, space } = useTheme();
  const { session, writable } = useSession();
  const meId = session?.user.id;
  const q = usePhotos(kind, parentId);
  const actions = usePhotoActions(kind, parentId);
  const [open, setOpen] = useState<PhotoRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = q.data?.rows ?? [];
  const urls = q.data?.urls ?? {};
  const adding = canAdd && writable && room(rows.length) > 0;
  if (!q.isPending && rows.length === 0 && !(canAdd && writable)) return null;

  const add = async () => {
    if (!meId) return;
    setError(null);
    const picked = await pickPhotos(room(rows.length));
    if (picked.length === 0) return;
    setBusy(true);
    const r = await actions.add({ relationshipId, userId: meId, taken: rows.map((x) => x.position), picked });
    setBusy(false);
    if (r.error) setError(dbMessage(r.error as never));
  };
  const take = async (row: PhotoRow) => {
    setBusy(true); setError(null);
    const r = await actions.remove(row);
    setBusy(false); setOpen(null);
    if (r.error) setError(dbMessage(r.error as never));
  };

  return (
    <View style={{ gap: space[3] }}>
      {error ? <Notice>{error}</Notice> : null}
      {q.isError ? <Text variant="small" tone="textSecondary">The photos could not load.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        {rows.map((r) => (
          <Pressable key={r.id} accessibilityRole="imagebutton" accessibilityLabel="Photo. Opens it larger." onPress={() => setOpen(r)}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.bgSunken, borderWidth: 1, borderColor: c.borderSubtle }}>
            {urls[r.storage_path] ? <Image source={{ uri: urls[r.storage_path] }} accessibilityIgnoresInvertColors style={{ width: SIZE, height: SIZE }} resizeMode="cover" /> : null}
          </Pressable>
        ))}
        {adding ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" disabled={busy} onPress={() => { void add(); }}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.borderSubtle, backgroundColor: c.bgRaised, opacity: busy ? 0.6 : 1 }}>
            {busy ? <ActivityIndicator color={c.textSecondary} /> : <Glyph name="plus" color={c.textPrimary} size={22} />}
          </Pressable>
        ) : null}
      </View>
      {photoHint(rows.length, canAdd && writable) ? <Text variant="small" tone="textSecondary">{photoHint(rows.length, true)}</Text> : null}

      <Modal visible={!!open} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#17151C', justifyContent: 'center' }}>
          {open && urls[open.storage_path] ? <Image source={{ uri: urls[open.storage_path] }} accessibilityIgnoresInvertColors resizeMode="contain" style={{ flex: 1 }} /> : null}
          <View style={{ position: 'absolute', top: 56, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(null)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="close" color="#FFFFFF" size={20} />
            </Pressable>
          </View>
          {open && canRemovePhoto(open.owner_id, meId, writable) ? (
            <View style={{ position: 'absolute', bottom: 48, left: 20, right: 20 }}><Button label="Remove photo" kind="secondary" busy={busy} onPress={() => { void take(open); }} /></View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
