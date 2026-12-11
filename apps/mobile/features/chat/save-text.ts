// The words and file names around saving to the phone. Pure, so they can be tested.

export type SaveResult = 'saved' | 'denied' | 'failed';

/** Where the downloaded copy briefly lives before it goes to the photo library. */
export const tempName = (messageId: string, mime: string) =>
  `klin-${messageId}.${mime === 'video/quicktime' ? 'mov' : mime.startsWith('video/') ? 'mp4' : 'jpg'}`;

/** What to tell the person. */
export const saveText = (r: SaveResult, kind: 'image' | 'video') =>
  r === 'saved' ? `Saved to your ${kind === 'video' ? 'videos' : 'photos'}.`
  : r === 'denied' ? 'Klin needs permission to add to your photos. You can allow it in your phone settings.'
  : 'That could not be saved. Check your connection and try again.';
