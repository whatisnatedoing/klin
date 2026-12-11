// Albums: names, counts and who may do what. No network, no screens.

export const ALBUM_TITLE_MAX = 60;
export const ALBUMS_MAX = 20;
export const ALBUM_MEMORIES_MAX = 200;

export type Album = { id: string; relationship_id: string; author_id: string; title: string; created_at: string; album_memories: { memory_id: string }[] };

export function albumProblem(title: string): string | null {
  const t = title.trim();
  if (t.length === 0) return 'Give the album a name first.';
  if (Array.from(t).length > ALBUM_TITLE_MAX) return `The name is ${Array.from(t).length - ALBUM_TITLE_MAX} characters too long. The limit is ${ALBUM_TITLE_MAX}.`;
  return null;
}

export const countLine = (n: number): string => (n === 0 ? 'No memories yet' : n === 1 ? '1 memory' : `${n} memories`);

/** Only the one who made an album can delete it. Either of you can rename it and change what is in it. */
export const canDeleteAlbum = (a: Pick<Album, 'author_id'>, meId: string): boolean => a.author_id === meId;

/** The ids already in an album, as a set. */
export const memberSet = (a: Pick<Album, 'album_memories'> | undefined): Set<string> => new Set((a?.album_memories ?? []).map((m) => m.memory_id));

/** Which of the two actions a tap on a row in the picker means. */
export const pickAction = (inAlbum: boolean): 'remove' | 'add' => (inAlbum ? 'remove' : 'add');

/** Whether one more memory fits. */
export const roomFor = (count: number): boolean => count < ALBUM_MEMORIES_MAX;
