import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { pickPhotos, type PickedPhoto } from './api';
import { pendingRoom, addWaiting, PHOTO_LIMIT } from './state';

const SIZE = 88;

/**
 * Photos chosen on a write screen before the entry or letter has been saved. They stay on the phone until the words are saved, then go up.
 * `saved` counts any already attached, so the four-photo limit holds across both. After a failed upload the screen passes `notice` and `onRetry`.
 */
export function PendingPhotos({ waiting, saved, onChange, busy = false, notice, onRetry }: {
  waiting: PickedPhoto[]; saved: number; onChange: (next: PickedPhoto[]) => void; busy?: boolean; notice?: string | null; onRetry?: () => void;
}) {
  const { c, radius, space } = useTheme();
  const [picking, setPicking] = useState(false);
  const left = pendingRoom(saved, waiting.length);
  const add = async () => {
    setPicking(true);
    try {
      const picked = await pickPhotos(left);
      if (picked.length) onChange(addWaiting(waiting, picked, saved));
    } finally { setPicking(false); }
  };
  if (waiting.length === 0 && left === 0) return null;
  return (
    <View style={{ gap: space[3] }}>
      {notice ? <Notice>{notice}</Notice> : null}
      {notice && onRetry ? <View style={{ alignItems: 'flex-start' }}><Button label="Try the photos again" kind="secondary" onPress={onRetry} busy={busy} /></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        {waiting.map((p, i) => (
          <View key={`${p.uri}-${i}`} accessible accessibilityLabel={`Photo ${i + 1} of ${waiting.length}, ready to add when you save`}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.bgSunken, borderWidth: 1, borderColor: c.borderSubtle }}>
            <Image source={{ uri: p.uri }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: SIZE, height: SIZE }} />
            {busy ? (
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23,21,28,0.35)' }}><ActivityIndicator color="#FFFFFF" /></View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Take photo ${i + 1} off`} hitSlop={8} onPress={() => onChange(waiting.filter((_, k) => k !== i))}
                style={{ position: 'absolute', top: 4, right: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(23,21,28,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                <Glyph name="close" color="#FFFFFF" size={16} />
              </Pressable>
            )}
          </View>
        ))}
        {left > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" accessibilityHint={`Up to ${PHOTO_LIMIT} photos`} disabled={busy || picking} onPress={() => { void add(); }}
            style={{ width: SIZE, height: SIZE, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.borderSubtle, backgroundColor: c.bgRaised, opacity: busy || picking ? 0.6 : 1 }}>
            {picking ? <ActivityIndicator color={c.textSecondary} /> : <Glyph name="plus" color={c.textPrimary} size={22} />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
