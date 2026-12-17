// What the database says back. Every RPC in supabase/migrations either returns one of these shapes or raises an
// exception whose message is one of the ErrorCode values below. The tests in supabase/tests/database pin both.

export type ErrorCode =
  | 'not_signed_in' | 'no_profile' | 'reauth_required' | 'email_not_verified' | 'account_deleting'
  | 'invalid_name' | 'invalid_birthday' | 'invalid_timezone' | 'under_age' | 'birthday_locked'
  | 'already_onboarded' | 'not_onboarded'
  | 'invalid_consent' | 'consent_required'
  | 'already_in_space' | 'not_in_space' | 'space_full' | 'space_ended' | 'invalid_status_change'
  | 'not_deleting' | 'try_again' | 'edit_window_closed' | 'message_deleted' | 'invalid_reply' | 'invalid_read_pointer'
  | 'invalid_date' | 'too_many_photos' | 'empty_memory' | 'mood_locked' | 'letter_delivered' | 'letter_not_found' | 'limit_reached' | 'not_found' | 'bad_media' | 'bad_appreciation' | 'too_many_videos' | 'call_in_progress' | 'bad_call' | 'storage_full' | 'albums_full' | 'plus_required' | 'invalid_location' | 'invalid_request' | 'invalid_link' | 'invalid_title' | 'already_added';

/** Decision D3: how long a space stays readable after it ends. Must match private.read_only_window() in the database. */
export const READ_ONLY_DAYS = 30;

export type RelationshipStatus = 'pending' | 'active' | 'ended';

export type CreateInvitationResult =
  | { ok: true; invitation_id: string; relationship_id: string; code: string; expires_at: string }
  | { ok: false; reason: 'rate_limited' };

export type PreviewInvitationResult =
  | { ok: true; inviter_first_name: string; expires_at: string; replaces_pending_space: boolean }
  | { ok: false; reason: 'invalid' | 'own_code' }
  | { ok: false; reason: 'rate_limited'; retry_after_seconds: number };

export type AcceptInvitationResult =
  | { ok: true; relationship_id: string; already_joined?: boolean }
  | { ok: false; reason: 'invalid' | 'own_code' }
  | { ok: false; reason: 'rate_limited'; retry_after_seconds: number };

export type LeaveRelationshipResult =
  | { state: 'cancelled' }
  | { state: 'ended'; relationship_id: string; read_only_until: string };

export type RequestDeletionResult = { ok: true; scheduled_for: string };

export type ProfileRow = { id: string; first_name: string | null; avatar_path: string | null; timezone: string; locale: string };
export type ProfilePrivateRow = {
  user_id: string; date_of_birth: string | null; onboarded_at: string | null;
  deletion_requested_at: string | null; deletion_scheduled_for: string | null;
};
export type RelationshipRow = {
  id: string; status: RelationshipStatus; created_by: string; relationship_kind: string | null;
  started_on: string | null; ended_at: string | null; created_at: string;
};
export type MemberRow = { relationship_id: string; user_id: string; role: string; nickname_for_partner: string | null; joined_at: string; left_at: string | null };
export type InvitationRow = { id: string; relationship_id: string; status: 'pending' | 'accepted' | 'expired' | 'revoked'; expires_at: string };

/** The error code from a Supabase error, when the database raised one of ours. Anything else is unexpected. */
export function errorCode(error: { message?: string } | null | undefined): ErrorCode | null {
  const m = error?.message ?? '';
  return (KNOWN as readonly string[]).includes(m) ? (m as ErrorCode) : null;
}
const KNOWN: readonly ErrorCode[] = [
  'not_signed_in', 'no_profile', 'reauth_required', 'email_not_verified', 'account_deleting', 'invalid_name',
  'invalid_birthday', 'invalid_timezone', 'under_age', 'birthday_locked', 'already_onboarded', 'not_onboarded',
  'invalid_consent', 'consent_required', 'already_in_space', 'not_in_space', 'space_full', 'space_ended',
  'invalid_status_change', 'not_deleting', 'try_again', 'edit_window_closed', 'message_deleted', 'invalid_reply', 'invalid_read_pointer',
  'invalid_date', 'too_many_photos', 'empty_memory', 'mood_locked', 'letter_delivered', 'letter_not_found', 'limit_reached', 'not_found', 'bad_media', 'bad_appreciation', 'too_many_videos', 'call_in_progress', 'bad_call', 'storage_full', 'albums_full', 'plus_required', 'invalid_location', 'invalid_request', 'invalid_link', 'invalid_title', 'already_added',
];

// Chat -----------------------------------------------------------------------------------------------------------------
export type MessageKind = 'text' | 'image' | 'video' | 'voice' | 'system' | 'appreciation';
/** A photo or video that came with a message. thumb_path is a small still, used in the chat itself. */
export type AttachmentRow = {
  id: string; storage_path: string; mime_type: string; width: number | null; height: number | null; duration_ms: number | null; thumb_path: string | null;
};
export type MessageRow = {
  id: string; conversation_id: string; relationship_id: string; sender_id: string | null; client_id: string; kind: MessageKind;
  body: string | null; reply_to_id: string | null; edited_at: string | null; deleted_at: string | null; created_at: string;
  /** Present when the row was loaded with its files. Live updates do not carry it, so the chat keeps what it already has. */
  message_attachments?: AttachmentRow[];
};
export const MEDIA_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 60;
export type ReactionRow = { message_id: string; user_id: string; emoji: string };
export type ConversationMemberRow = { conversation_id: string; user_id: string; last_read_message_id: string | null };
export const MESSAGE_MAX = 4000;
/** A thank-you is a sentence or two. Matches the check in the database. */
export const APPRECIATION_MAX = 280;
export const EDIT_WINDOW_MINUTES = 15;

// Memories --------------------------------------------------------------------------------------------------------------
export const MEMORY_MAX_PHOTOS = 10;
/** Within the ten, at most three can be videos. Matches the database. */
export const MEMORY_MAX_VIDEOS = 3;
export type MemoryMediaRow = { id: string; position: number; storage_path: string; thumb_path: string | null; width: number | null; height: number | null; kind: 'image' | 'video'; duration_ms: number | null };
export type MemoryRow = {
  id: string; relationship_id: string; author_id: string | null; title: string | null; caption: string | null;
  happened_on: string; place_name: string | null; created_at: string; updated_at: string;
  memory_media: MemoryMediaRow[]; memory_favourites: { user_id: string }[];
};

// Calendar --------------------------------------------------------------------------------------------------------------
export type EventKind = 'date_night' | 'travel' | 'birthday' | 'anniversary' | 'personal' | 'other';
export type EventVisibility = 'shared' | 'private';
export type EventRepeat = 'weekly' | 'monthly' | 'yearly';
export type RsvpStatus = 'going' | 'maybe' | 'declined';
/** Dates are YYYY-MM-DD and times HH:MM:SS, both as the couple thinks of them in the event's own time zone. */
export type CalendarEventRow = {
  id: string; relationship_id: string; author_id: string | null; visibility: EventVisibility; kind: EventKind;
  title: string; description: string | null; location: string | null; all_day: boolean;
  starts_on: string; ends_on: string; start_time: string | null; end_time: string | null; timezone: string;
  recurrence: EventRepeat | null; remind_before_minutes: number | null; created_at: string; updated_at: string;
  event_responses: { user_id: string; status: RsvpStatus }[];
};
export const EVENT_TITLE_MAX = 120;
export const EVENT_NOTES_MAX = 2000;
export const EVENT_PLACE_MAX = 120;
export const EVENT_MAX_SPAN_DAYS = 90;


// Assistant ------------------------------------------------------------------------------------------------------------------
// Private to the person using it. Nothing here is ever shared with a partner, and the app never sends any of it to analytics or crash reports.
export type AssistantAttachmentKind = 'diary_entry' | 'memory' | 'letter';
/** One thing the person chose to attach. Only their own items are accepted, and only ever one at a time by explicit choice. */
export type AssistantAttachmentRef = { kind: AssistantAttachmentKind; id: string };
export type AiConversationRow = { id: string; title: string; created_at: string; updated_at: string };
export type AiMessageRow = {
  id: string; conversation_id: string; role: 'user' | 'assistant'; body: string; created_at: string;
  /** What the person chose to share with this message, exactly as it was sent. Present on their own messages only. */
  attached_context: { label: string; text: string }[] | null;
};
/** ai_today(): messages used today, today's allowance on the person's plan, and whether the assistant is switched on for them. */
export type AiToday = { used: number; daily_limit: number; enabled: boolean };
/** What the `assistant` function says when it cannot answer. `try_again` and the network are the app's own. */
export type AssistantErrorCode =
  | 'assistant_off' | 'not_in_space' | 'limit_reached' | 'slow_down' | 'busy' | 'assistant_unavailable' | 'assistant_not_set_up'
  | 'attachment_not_found' | 'bad_attachment' | 'too_many_attachments' | 'message_empty' | 'message_too_long' | 'bad_request'
  | 'not_found' | 'not_signed_in' | 'try_again' | 'failed';
export type AssistantReply = {
  conversation_id: string;
  /** null when nothing was stored (the day's allowance was used up and the reply was the safety message). */
  message_id: string | null;
  reply: { id: string | null; body: string };
  /** True when the message suggested the person might be in distress or danger, so the reply is the fixed safety message and nothing was sent to the AI. */
  safety: boolean;
  stored: boolean;
  /** How many messages are left today. */
  remaining: number;
};
