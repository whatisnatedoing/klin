// What goes in "Export my data". Pure: no network, so it can be tested.
// The export holds what the person wrote, kept or chose themselves, plus their profile, settings and consents.
// It is gathered through the same database rules as the rest of the app, so it can only ever contain what this person may read.
// Nothing about the partner's private entries, private events or location is ever in it.

export type Source = { key: string; table: string; owner: string; what: string };

/** Each table, the column that says it is theirs, and a plain name for the file. */
export const SOURCES: Source[] = [
  { key: 'messages', table: 'messages', owner: 'sender_id', what: 'Messages you sent' },
  { key: 'message_reactions', table: 'message_reactions', owner: 'user_id', what: 'Your reactions to messages' },
  { key: 'memories', table: 'memories', owner: 'author_id', what: 'Memories you kept' },
  { key: 'memory_hearts', table: 'memory_favourites', owner: 'user_id', what: 'Memories you hearted' },
  { key: 'albums', table: 'albums', owner: 'author_id', what: 'Albums you made' },
  { key: 'album_additions', table: 'album_memories', owner: 'added_by', what: 'What you put in albums' },
  { key: 'diary_entries', table: 'diary_entries', owner: 'author_id', what: 'Your diary entries' },
  { key: 'diary_comments', table: 'diary_comments', owner: 'author_id', what: 'Your comments on entries' },
  { key: 'letters', table: 'letters', owner: 'author_id', what: 'Letters you wrote' },
  { key: 'letters_you_marked', table: 'letter_marks', owner: 'user_id', what: 'Letters you opened' },
  { key: 'events', table: 'calendar_events', owner: 'author_id', what: 'Events you added' },
  { key: 'event_answers', table: 'event_responses', owner: 'user_id', what: 'Your answers to events' },
  { key: 'moods', table: 'mood_entries', owner: 'user_id', what: 'Your mood check-ins' },
  { key: 'daily_answers', table: 'question_responses', owner: 'user_id', what: 'Your answers to the daily question' },
  { key: 'bucket_list', table: 'bucket_list_items', owner: 'author_id', what: 'Bucket list items you added' },
  { key: 'lists', table: 'shared_lists', owner: 'author_id', what: 'Lists you made' },
  { key: 'list_items', table: 'shared_list_items', owner: 'author_id', what: 'Items you put on lists' },
  { key: 'places', table: 'places', owner: 'author_id', what: 'Places you saved' },
  { key: 'songs', table: 'songs', owner: 'author_id', what: 'Songs you shared' },
  { key: 'playlists', table: 'playlist_links', owner: 'added_by', what: 'Playlists you shared' },
  { key: 'milestones', table: 'milestones', owner: 'author_id', what: 'Milestones you added' },
  { key: 'surprises', table: 'surprises', owner: 'author_id', what: 'Surprises you planned' },
  { key: 'streak_choices', table: 'streak_optins', owner: 'user_id', what: 'Your streak choices' },
  { key: 'reports_you_sent', table: 'user_reports', owner: 'reporter_id', what: 'Reports you sent to Klin' },
  { key: 'consents', table: 'consents', owner: 'user_id', what: 'What you agreed to, and when' },
  { key: 'settings', table: 'user_preferences', owner: 'user_id', what: 'Your settings' },
  { key: 'subscription', table: 'subscriptions', owner: 'user_id', what: 'Your Klin Plus subscription' },
];

/** Files that belong to the rows above. `via` is how to find them: by their own owner column, or through the parent row. */
export type FileSource = { key: string; table: string; bucket: string; via: { column: string; parent: string } | { owner: string } };
export const FILE_SOURCES: FileSource[] = [
  { key: 'memory_files', table: 'memory_media', bucket: 'memories', via: { column: 'memory_id', parent: 'memories' } },
  { key: 'chat_files', table: 'message_attachments', bucket: 'chat-media', via: { column: 'message_id', parent: 'messages' } },
  { key: 'diary_files', table: 'diary_media', bucket: 'diary-media', via: { owner: 'author_id' } },
  { key: 'letter_files', table: 'letter_media', bucket: 'letter-media', via: { owner: 'author_id' } },
];

/** Small tables that have no created_at to order by. */
export const UNORDERED = new Set(['album_memories', 'letter_marks', 'question_responses', 'consents']);
export const PAGE = 1000;
export const MAX_PAGES = 20;          // 20,000 rows of one kind; more than that is reported in the file rather than silently dropped
export const LINK_SECONDS = 7 * 24 * 3600;

export const exportFileName = (now: Date): string => `klin-my-data-${now.toISOString().slice(0, 10)}.json`;

export type ExportParts = { profile: unknown; private_details: unknown; tables: Record<string, unknown[]>; files: Record<string, { path: string; link: string | null; [k: string]: unknown }[]>; incomplete: string[] };

/** The file the person receives. It begins with a plain explanation of what it is, so it makes sense to someone who opens it in a year. */
export function assembleExport(parts: ExportParts, now: Date, email: string | null) {
  const count = Object.values(parts.tables).reduce((n, rows) => n + rows.length, 0);
  return {
    about: {
      what: 'A copy of the data you gave Klin, made on your request.',
      made_at: now.toISOString(),
      account_email: email,
      rows: count,
      note: 'It holds what you wrote, kept or chose, plus your profile, settings and consents. It does not hold what your partner wrote or kept, which is theirs. Links to photos, videos and voice notes open for 7 days from the time above, then stop working.',
      ...(parts.incomplete.length ? { incomplete: parts.incomplete, incomplete_note: 'These had more rows than one export holds. Ask us for the rest.' } : {}),
    },
    profile: parts.profile,
    private_details: parts.private_details,
    ...parts.tables,
    files: parts.files,
  };
}
