import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useSession } from '@/features/session/SessionProvider';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { stripPhotoTarget, type ReportTarget } from '@/features/reports/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { pickPhotos, type PhotoRow } from './api';
import { usePhotoActions, usePhotos } from './hooks';
import { canRemovePhoto, photoHint, PHOTO_PLACES, room, type PhotoKind } from './state';

const SIZE = 88;

/** A short row of photos on an entry, item or letter. Tap one to see it larger; you can take your own off. With `canAdd`, one more can be added from your library. `locked` (a letter that has arrived) means nothing can be added or taken off. */
export function PhotoStrip({ kind, parentId, relationshipId, canAdd, locked = false }: { kind: PhotoKind; parentId: string; relationshipId: string; canAdd: boolean; locked?: boolean }) {
  const { c, radius, space } = useTheme();
  const { session, space: mySpace, writable } = useSession();
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const meId = session?.user.id;
  const q = usePhotos(kind, parentId);
  const actions = usePhotoActions(kind, parentId);
  const [open, setOpen] = useState<PhotoRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const rows = q.data?.rows ?? [];
  const urls = q.data?.urls ?? {};
  const adding = canAdd && writable && !locked && room(rows.length) > 0;
  const mayRemove = !locked;
  if (!q.isPending && !q.isError && rows.length === 0 && !(canAdd && writable && !locked)) return null;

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
      {q.isError ? (
        <View style={{ gap: space[2], alignItems: 'flex-start' }}>
          <Text variant="small" tone="textSecondary" accessibilityLiveRegion="polite">The photos could not load.</Text>
          <Button label="Try again" kind="secondary" onPress={() => { void q.refetch(); }} busy={q.isFetching} />
        </View>
      ) : null}
      {q.isPending ? (
        <View accessible accessibilityLabel="Loading the photos" accessibilityRole="progressbar" style={{ width: SIZE, height: SIZE, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bgSunken, borderWidth: 1, borderColor: c.borderSubtle }}>
          <ActivityIndicator color={c.textSecondary} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        {rows.map((r, i) => {
          const failed = !urls[r.storage_path] || broken[r.id];
          return (
            <Pressable key={r.id} accessibilityRole="imagebutton" accessibilityLabel={failed ? `Photo ${i + 1} of ${rows.length}. It could not load.` : `Photo ${i + 1} of ${rows.length}. Opens it larger.`}
              disabled={failed} onPress={() => setOpen(r)}
              style={{ width: SIZE, height: SIZE, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.bgSunken, borderWidth: 1, borderColor: c.borderSubtle, alignItems: 'center', justifyContent: 'center', padding: 6 }}>
              {failed ? <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center' }}>Could not load</Text>
                : <Image source={{ uri: urls[r.storage_path] }} accessibilityIgnoresInvertColors onError={() => setBroken((b) => ({ ...b, [r.id]: true }))} style={{ position: 'absolute', width: SIZE, height: SIZE }} resizeMode="cover" />}
            </Pressable>
          );
        })}
        {adding ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" disabled={busy} onPress={() => { void add(); }}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.borderSubtle, backgroundColor: c.bgRaised, opacity: busy ? 0.6 : 1 }}>
            {busy ? <ActivityIndicator color={c.textSecondary} /> : <Glyph name="plus" color={c.textPrimary} size={22} />}
          </Pressable>
        ) : null}
      </View>
      {photoHint(rows.length, canAdd && writable && !locked) ? <Text variant="small" tone="textSecondary">{photoHint(rows.length, true)}</Text> : null}

      <Modal visible={!!open} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#17151C', justifyContent: 'center' }}>
          {open && urls[open.storage_path] ? <Image source={{ uri: urls[open.storage_path] }} accessibilityIgnoresInvertColors resizeMode="contain" style={{ flex: 1 }} /> : null}
          <View style={{ position: 'absolute', top: 56, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(null)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="close" color="#FFFFFF" size={20} />
            </Pressable>
          </View>
          {open && open.owner_id !== meId ? (
            <View style={{ position: 'absolute', bottom: 48, left: 20, right: 20 }}>
              <Button label="Report this photo" kind="secondary" onPress={() => {
                const t = stripPhotoTarget(open, PHOTO_PLACES[kind].bucket, relationshipId, partner);
                setOpen(null);
                setTimeout(() => setReporting(t), 400);   // let the viewer finish closing first; two modals changing at once can fail on iPhone
              }} />
            </View>
          ) : null}
          {open && mayRemove && canRemovePhoto(open.owner_id, meId, writable) ? (
            <View style={{ position: 'absolute', bottom: 48, left: 20, right: 20 }}><Button label="Remove photo" kind="secondary" busy={busy} onPress={() => { void take(open); }} /></View>
          ) : null}
        </View>
      </Modal>
      <ReportSheet target={reporting} partner={partner} onClose={() => setReporting(null)} />
    </View>
  );
}
