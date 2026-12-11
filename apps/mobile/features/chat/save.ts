import * as MediaLibrary from 'expo-media-library';
import { Directory, File, Paths } from 'expo-file-system';
import { tempName, type SaveResult } from './save-text';

/** Saves the full photo or video to the phone's library. Asks only to add, never to read what is already there. */
export async function saveToPhone(url: string, messageId: string, mime: string): Promise<SaveResult> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return 'denied';
  const target = new File(new Directory(Paths.cache), tempName(messageId, mime));
  try {
    if (target.exists) target.delete();
    const file = await File.downloadFileAsync(url, target);
    await MediaLibrary.saveToLibraryAsync(file.uri);
    return 'saved';
  } catch {
    return 'failed';
  } finally {
    try { if (target.exists) target.delete(); } catch { /* the cache is cleared by the system anyway */ }
  }
}
