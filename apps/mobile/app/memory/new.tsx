import { useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { MEMORY_MAX_PHOTOS } from '@klin/types';
import { Band } from '@/components/Band';
import { Cell } from '@/components/Cell';
import { Glyph } from '@/components/Glyph';
import { clock, problemText, type Picked } from '@/features/chat/media';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { fetchMemory, pickMedia, removeFiles, saveMemory, uploadItem, type UploadedPhoto } from '@/features/memories/api';
import { mediaCounts, mediaProblem } from '@/features/memories/list';
import { MemoryFields, useMemoryFields } from '@/features/memories/MemoryFields';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { uuidv4 } from '@/lib/uuid';

export default function NewMemory() {
  const { session, space: mySpace } = useSession();
  if (!session || !mySpace || mySpace.status !== 'active') return null;
  return <Form userId={session.user.id} relationshipId={mySpace.id} />;
}

function Form({ userId, relationshipId }: { userId: string; relationshipId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, radius, space } = useTheme();
  const f = useMemoryFields();
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One id for this memory however many times Save is pressed, and the photos already uploaded, so a retry does not start over.
  const memoryId = useRef(uuidv4());
  const uploaded = useRef(new Map<string, UploadedPhoto>());

  const add = async () => {
    setError(null);
    try {
      const { picked, skipped } = await pickMedia(MEMORY_MAX_PHOTOS - photos.length);
      const next = [...photos, ...picked].slice(0, MEMORY_MAX_PHOTOS);
      const tooMany = mediaProblem(next);
      if (tooMany) return setError(tooMany);
      if (picked.length) setPhotos(next);
      if (skipped.length) setError(`${skipped.length === 1 ? 'One file was' : `${skipped.length} files were`} left out. ${problemText(skipped[0]!)}`);
    } catch { setError('The photo library could not be opened. Check that Klin may use your photos in Settings.'); }
  };
  const remove = (uri: string) => { setPhotos((p) => p.filter((x) => x.uri !== uri)); const u = uploaded.current.get(uri); if (u) { void removeFiles([u.storage_path, u.thumb_path]); uploaded.current.delete(uri); } };

  const save = async () => {
    const checked = f.check(photos.length);
    if (!checked.ok) return setError(checked.message);
    setBusy(true); setError(null);
    try {
      const media: UploadedPhoto[] = [];
      for (let i = 0; i < photos.length; i++) {
        const p = photos[i]!;
        let u = uploaded.current.get(p.uri);
        if (!u) {
          setProgress(`Saving ${p.kind === 'video' ? 'video' : 'photo'} ${i + 1} of ${photos.length}…`);
          u = await uploadItem(relationshipId, userId, p);
          uploaded.current.set(p.uri, u);
        }
        media.push(u);
      }
      setProgress('Saving the memory…');
      const { error: err } = await saveMemory({ id: memoryId.current, ...checked.value, media });
      if (err) throw err;
      uploaded.current.clear();
      await qc.invalidateQueries({ queryKey: ['memories', relationshipId] });
      router.back();
    } catch (e) {
      setError(`${dbMessage(e as { message?: string })} Your photos are kept here, so you can try again.`);
    } finally { setBusy(false); setProgress(null); }
  };

  /** Leaving without saving: remove what was uploaded, unless the save did in fact go through. */
  const discard = async () => {
    const files = [...uploaded.current.values()].flatMap((u) => [u.storage_path, u.thumb_path]);
    if (files.length) {
      const { row } = await fetchMemory(memoryId.current);
      if (!row) await removeFiles(files);
    }
    router.back();
  };

  const room = MEMORY_MAX_PHOTOS - photos.length;
  const counts = mediaCounts(photos.map((x) => ({ kind: x.kind })));
  return (
    <Screen band={<Band title="New memory" lead="Photos, a few words, or both." onBack={() => { if (!busy) void discard(); }} />} footer={<Button label={busy ? 'Saving…' : 'Save memory'} arrow onPress={() => { void save(); }} busy={busy} />}>
      {error ? <Notice>{error}</Notice> : null}
      {progress ? <Text variant="small" tone="textSecondary" accessibilityLiveRegion="polite">{progress}</Text> : null}

      <View style={{ gap: space[3] }}>
        {photos.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
            {photos.map((p, i) => (
              <View key={p.uri} style={{ width: 96, height: 96, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: c.bgSunken }}>
                {p.kind === 'image' ? <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors accessibilityLabel={`Photo ${i + 1}`} /> : (
                  <View accessible accessibilityLabel={`Video ${i + 1}, ${clock(p.durationMs)}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    <Glyph name="play" color={c.textPrimary} size={22} />
                    <Text variant="caption" tone="textSecondary">{clock(p.durationMs)}</Text>
                  </View>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.kind === 'video' ? 'video' : 'photo'} ${i + 1}`} disabled={busy} onPress={() => remove(p.uri)} hitSlop={6}
                  style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: c.bgCanvas, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="small">✕</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Cell ring cut={30} radius={26} padding={0} onPress={busy || room <= 0 ? undefined : () => { void add(); }} label={photos.length ? 'Add more' : 'Add photos or videos'} style={{ height: photos.length ? 96 : 140, alignItems: 'center', justifyContent: 'center', opacity: busy || room <= 0 ? 0.5 : 1 }}>
          <View style={{ alignItems: 'center', gap: space[2] }}>
            <Glyph name="camera" color={c.textPrimary} size={photos.length ? 22 : 28} />
            <Text style={{ fontFamily: 'DMSans_500Medium' }}>{photos.length ? 'Add more' : 'Add photos or videos'}</Text>
          </View>
        </Cell>
        <Text variant="small" tone="textTertiary">{photos.length} of {MEMORY_MAX_PHOTOS}{counts.videos ? `, ${counts.videos} of 3 videos` : ''}. Videos can be up to a minute. All of it is optional.</Text>
        <Text variant="small" tone="textTertiary">Only the two of you can see this. Photos and videos are kept private. Photos are shrunk before they leave your phone, with location details removed.</Text>
      </View>

      <MemoryFields f={f} onEdit={() => setError(null)} />
    </Screen>
  );
}
