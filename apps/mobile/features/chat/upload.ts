import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { supabase } from '@/lib/supabase';
import { fitWithin } from '../memories/list';
import { MEDIA_BUCKET, type UploadedMedia } from './api';
import { checkPicked, mediaPaths, MediaProblem, videoMime, type Picked } from './media';
import { VOICE_MIME, voicePath } from './voice';

const FULL_SIDE = 1600;
const THUMB_SIDE = 480;

/**
 * Opens the camera or the photo library for one photo or video. Null when the person backs out. Throws a MediaProblem
 * when the camera is not allowed, or the file is too big or too long. The library picker needs no permission.
 */
export async function pick(source: 'camera' | 'library'): Promise<Picked | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new MediaProblem('camera_denied');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], allowsMultipleSelection: false, videoMaxDuration: 60, quality: 1, exif: false };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const kind = a.type === 'video' ? 'video' : 'image';
  const picked: Picked = {
    kind, uri: a.uri, width: a.width, height: a.height, durationMs: kind === 'video' ? a.duration ?? null : null,
    mime: kind === 'video' ? videoMime(a.mimeType, a.uri) : 'image/jpeg', sizeBytes: a.fileSize ?? null,
  };
  const problem = checkPicked(picked);
  if (problem) throw new MediaProblem(problem);
  return picked;
}

async function shrinkAndRead(uri: string, w: number, h: number, side: number) {
  const ref = await ImageManipulator.manipulate(uri).resize(fitWithin(w, h, side)).renderAsync();   // re-encoding also drops location and camera details
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const bytes = await (await fetch(out.uri)).arrayBuffer();
  return { bytes, width: out.width, height: out.height };
}

/** Uploading the same path twice is a retry that already got this far, so "already exists" counts as done. */
async function put(path: string, bytes: ArrayBuffer, contentType: string, bucket: string) {
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
  if (error && !/already exists|duplicate/i.test(error.message)) throw error;
}

/** Shrinks a photo, or takes a still from a video, and uploads it with a small preview into the person's own folder. */
export async function uploadMedia(relationshipId: string, userId: string, messageId: string, p: Picked, bucket: string = MEDIA_BUCKET): Promise<UploadedMedia> {
  const paths = mediaPaths(relationshipId, userId, messageId, p.kind, p.mime);
  if (p.kind === 'image') {
    const full = await shrinkAndRead(p.uri, p.width, p.height, FULL_SIDE);
    const thumb = await shrinkAndRead(p.uri, p.width, p.height, THUMB_SIDE);
    await put(paths.file, full.bytes, 'image/jpeg', bucket);
    await put(paths.thumb, thumb.bytes, 'image/jpeg', bucket);
    return { storage_path: paths.file, thumb_path: paths.thumb, mime_type: 'image/jpeg', size_bytes: full.bytes.byteLength, width: full.width, height: full.height, duration_ms: null };
  }
  const bytes = await (await fetch(p.uri)).arrayBuffer();
  const problem = checkPicked({ kind: 'video', durationMs: p.durationMs, sizeBytes: bytes.byteLength });
  if (problem) throw new MediaProblem(problem);
  const still = await VideoThumbnails.getThumbnailAsync(p.uri, { time: 0 });
  const thumb = await shrinkAndRead(still.uri, still.width, still.height, THUMB_SIDE);
  await put(paths.file, bytes, p.mime, bucket);
  await put(paths.thumb, thumb.bytes, 'image/jpeg', bucket);
  return { storage_path: paths.file, thumb_path: paths.thumb, mime_type: p.mime, size_bytes: bytes.byteLength, width: still.width, height: still.height, duration_ms: p.durationMs };
}

/** A voice note's file goes into the same private folder as the chat's photos. Uploading the same path twice is fine: a retry reuses the file. */
export async function uploadVoice(relationshipId: string, userId: string, messageId: string, uri: string): Promise<string> {
  const path = voicePath(relationshipId, userId, messageId);
  const bytes = await (await fetch(uri)).arrayBuffer();
  await put(path, bytes, VOICE_MIME, MEDIA_BUCKET);
  return path;
}
