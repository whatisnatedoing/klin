import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { avatarPath } from '@klin/validation';
import { supabase } from '@/lib/supabase';
import type { ThemePreference } from '@/lib/theme-preference';

export const AVATAR_SIZE = 512;

export async function updateName(userId: string, firstName: string) {
  const { error } = await supabase.from('profiles').update({ first_name: firstName }).eq('id', userId);
  return { error };
}

export async function setNickname(userId: string, relationshipId: string, nickname: string | null) {
  const { error } = await supabase.from('relationship_members').update({ nickname_for_partner: nickname }).eq('relationship_id', relationshipId).eq('user_id', userId);
  return { error };
}

export async function setThemePreference(userId: string, theme: ThemePreference) {
  const { error } = await supabase.from('user_preferences').update({ theme }).eq('user_id', userId);
  return { error };
}

/** A short-lived link to a private photo. Storage rules decide who may ask: you, and your partner while you share a space. */
export async function signedAvatarUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

export type PickResult = { ok: true; path: string } | { ok: false; reason: 'cancelled' | 'failed' };

/**
 * Pick a square photo, shrink it and re-encode it as a plain JPEG (which drops the location and camera details that
 * photos carry), upload it into the person's own folder, then point their profile at it and remove the old file.
 * The order matters: if anything fails before the profile changes, the person keeps their current photo.
 */
export async function changeAvatar(userId: string, previousPath: string | null): Promise<PickResult> {
  try {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, exif: false });
    if (picked.canceled || !picked.assets[0]) return { ok: false, reason: 'cancelled' };

    const ref = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: AVATAR_SIZE, height: AVATAR_SIZE }).renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });

    const bytes = await (await fetch(out.uri)).arrayBuffer();
    const token = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    const path = avatarPath(userId, token);
    const up = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    if (up.error) return { ok: false, reason: 'failed' };

    const set = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
    if (set.error) { await supabase.storage.from('avatars').remove([path]); return { ok: false, reason: 'failed' }; }
    if (previousPath) await supabase.storage.from('avatars').remove([previousPath]);   // best effort: an orphan is harmless and is swept with the account
    return { ok: true, path };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export async function removeAvatar(userId: string, previousPath: string) {
  const set = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId);
  if (set.error) return { error: set.error };
  await supabase.storage.from('avatars').remove([previousPath]);
  return { error: null };
}
