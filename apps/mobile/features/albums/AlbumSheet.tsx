import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { useAlbumActions, useAlbums } from './hooks';
import { countLine, memberSet, pickAction, roomFor } from './state';

/**
 * Put one memory in an album, or take it out, from the memory itself. Tap an album to switch it. Either of you can do this.
 */
export function AlbumSheet({ visible, memoryId, relationshipId, meId, onClose }: { visible: boolean; memoryId: string; relationshipId: string; meId: string; onClose: () => void }) {
  const { c, space, radius } = useTheme();
  const router = useRouter();
  const albums = useAlbums(visible ? relationshipId : undefined);
  const act = useAlbumActions();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rows = albums.data ?? [];

  const toggle = async (albumId: string, inAlbum: boolean, count: number) => {
    setError(null);
    if (pickAction(inAlbum) === 'add' && !roomFor(count)) return setError('That album is full.');
    setBusyId(albumId);
    try {
      if (inAlbum) await act.take.mutateAsync({ albumId, memoryId });
      else await act.add.mutateAsync({ albumId, memoryId, relationshipId, userId: meId });
    } catch (e) {
      setError(dbMessage(e as { message?: string }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(23,21,28,0.5)' }} />
      <View style={{ backgroundColor: c.bgCanvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '80%' }}>
        <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ padding: space[5], gap: space[3], paddingBottom: space[7] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title2" accessibilityRole="header" style={{ flex: 1 }}>Add to album</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Glyph name="close" color={c.textPrimary} size={20} /></Pressable>
          </View>
          {albums.isError ? <Notice>Albums could not load. Close this and try again.</Notice> : null}
          {error ? <Notice>{error}</Notice> : null}
          {albums.isSuccess && rows.length === 0 ? (
            <View style={{ gap: space[3] }}>
              <Text tone="textSecondary">You have no albums yet. Make one, then come back to put this memory in it.</Text>
              <Button label="Make an album" onPress={() => { onClose(); router.push('/albums/edit'); }} />
            </View>
          ) : null}
          {rows.map((a) => {
            const inAlbum = memberSet(a).has(memoryId);
            const busy = busyId === a.id;
            return (
              <Pressable
                key={a.id} accessibilityRole="checkbox" accessibilityState={{ checked: inAlbum, busy }} accessibilityLabel={`${a.title}. ${countLine(a.album_memories.length)}.`}
                accessibilityHint={inAlbum ? 'Takes this memory out of the album' : 'Puts this memory in the album'} disabled={busy}
                onPress={() => { void toggle(a.id, inAlbum, a.album_memories.length); }}
                style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.xl, backgroundColor: c.bgRaised, borderWidth: inAlbum ? 2 : 1, borderColor: inAlbum ? c.borderFocus : c.borderSubtle, opacity: busy ? 0.6 : 1 }}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>{a.title}</Text>
                  <Text variant="small" tone="textSecondary">{countLine(a.album_memories.length)}</Text>
                </View>
                {inAlbum ? <Glyph name="check" color={c.textPrimary} size={20} /> : null}
              </Pressable>
            );
          })}
          {rows.length > 0 ? <Button label="Done" onPress={onClose} /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
