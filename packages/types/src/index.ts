// What the database says back. Every RPC in supabase/migrations either returns one of these shapes or raises an
// exception whose message is one of the ErrorCode values below. The tests in supabase/tests/database pin both.

export type ErrorCode =
  | 'not_signed_in' | 'no_profile' | 'reauth_required' | 'email_not_verified' | 'account_deleting'
  | 'invalid_name' | 'invalid_birthday' | 'invalid_timezone' | 'under_age' | 'birthday_locked'
  | 'already_onboarded' | 'not_onboarded'
  | 'invalid_consent' | 'consent_required'
  | 'already_in_space' | 'not_in_space' | 'space_full' | 'space_ended' | 'invalid_status_change'
  | 'not_deleting' | 'try_again' | 'edit_window_closed' | 'message_deleted' | 'invalid_reply' | 'invalid_read_pointer'
  | 'invalid_date' | 'too_many_photos' | 'empty_memory' | 'mood_locked' | 'letter_delivered' | 'letter_not_found' | 'limit_reached' | 'not_found' | 'bad_media' | 'bad_appreciation' | 'too_many_videos' | 'call_in_progress' | 'bad_call' | 'storage_full' | 'albums_full' | 'plus_required' | 'invalid_location' | 'invalid_request' | 'invalid_link' | 'invalid_title' | 'already_added' | 'invalid_reason' | 'invalid_note' | 'invalid_evidence' | 'rate_limited'
  | 'mfa_required' | 'not_authorized' | 'invalid_status' | 'invalid_cursor' | 'note_required' | 'already_closed' | 'cannot_disable_self' | 'reason_required' | 'invalid_filter' | 'invalid_kind' | 'invalid_input' | 'invalid_role' | 'last_super_admin';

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
  'invalid_date', 'too_many_photos', 'empty_memory', 'mood_locked', 'letter_delivered', 'letter_not_found', 'limit_reached', 'not_found', 'bad_media', 'bad_appreciation', 'too_many_videos', 'call_in_progress', 'bad_call', 'storage_full', 'albums_full', 'plus_required', 'invalid_location', 'invalid_request', 'invalid_link', 'invalid_title', 'already_added', 'invalid_reason', 'invalid_note', 'invalid_evidence', 'rate_limited',
  'mfa_required', 'not_authorized', 'invalid_status', 'invalid_cursor', 'note_required', 'already_closed', 'cannot_disable_self', 'reason_required', 'invalid_filter', 'invalid_kind', 'invalid_input', 'invalid_role', 'last_super_admin',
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

// Admin --------------------------------------------------------------------------------------------------------------
// The admin app calls these as the signed-in admin (aal2 token), never with the server key. Every one raises `not_authorized` for anyone whose role is not
// allowed (a non-admin gets the same answer) and `mfa_required` for a token without a second factor. None returns private content. See
// supabase/migrations/20261223000100_admin.sql and docs/database/schema.md.
export type AdminRole = 'super_admin' | 'support' | 'moderator' | 'content_editor' | 'finance_readonly';
export const ADMIN_ROLES: readonly AdminRole[] = ['super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly'];
/** Pages hold 1 to 100 rows (50 by default). next_cursor is null on the last page; pass it back as the cursor for the next. */
export const ADMIN_PAGE_MAX = 100;
export type AdminPage<T, C = string> = { items: T[]; next_cursor: C | null };

export type AdminMe = { user_id: string; role: AdminRole };
export type AdminOverview = {
  users_total: number; signups_7d: number; signups_30d: number; active_spaces: number; open_reports: number; reports_in_review: number;
  pending_deletions: number; failed_push: number; plus_subscriptions: number; disabled_users: number; waitlist: number; generated_at: string;
};

export type ReportStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';
export type ReportTargetKind = 'message' | 'memory' | 'diary_entry' | 'letter' | 'photo' | 'video' | 'other';
export type ReportReason = 'threats_or_abuse' | 'harassment' | 'unwanted_sexual_content' | 'private_image_shared' | 'hate' | 'self_harm' | 'spam_or_scam' | 'other';
/** A reference to a file the reporter chose to send. The admin app signs it server-side, only after admin_log_evidence_access. */
export type ReportMediaRef = { bucket: string; path: string; kind: 'image' | 'video' };
export type ReportEvidence = { v: 1; text?: string; media?: ReportMediaRef[] };
export type AdminReportListItem = {
  id: string; target_kind: ReportTargetKind; reason: ReportReason; status: ReportStatus; created_at: string; resolved_at: string | null; has_media: boolean;
};
export type AdminReport = {
  id: string; target_kind: ReportTargetKind; target_id: string | null; reason: ReportReason; note: string | null; evidence: ReportEvidence; status: ReportStatus;
  resolution_note: string | null; resolved_by: string | null; resolved_at: string | null; reporter_id: string | null; reported_user_id: string | null; created_at: string;
};
export type AdminEvidenceAccess = { ok: true; media: ReportMediaRef[] };
export type AdminResolveReportResult = { ok: true; id: string; status: Exclude<ReportStatus, 'open'> };
export const REPORT_RESOLUTION_NOTE_MAX = 1000;

export type SubscriptionStatus = 'trial' | 'active' | 'grace' | 'billing_retry' | 'cancelled' | 'expired' | 'refunded';
export type AdminEntitlementFilter = 'live' | 'ended' | SubscriptionStatus;
export type AdminPlan = { plan: 'plus' | 'free'; source: 'own' | 'partner' | 'none'; status: SubscriptionStatus | null; current_period_end: string | null };
export type AdminEntitlementItem = {
  id: string; user_id: string; entitlement: 'plus'; product_id: string; store: 'app_store' | 'play_store' | 'promotional' | 'other'; status: SubscriptionStatus;
  current_period_end: string; cancelled_at: string | null; environment: 'production' | 'sandbox'; last_event_type: string; last_event_at: string; updated_at: string; live: boolean;
};
export type AdminEntitlement = {
  user_id: string; effective: AdminPlan;
  subscription: (Omit<AdminEntitlementItem, 'user_id'> & { created_at: string }) | null;
};

/** Account facts only: no name, no partner, nothing a person wrote. */
export type AdminUser = {
  id: string; email: string | null; email_confirmed: boolean; created_at: string; last_sign_in_at: string | null; onboarded: boolean;
  deletion_requested_at: string | null; deletion_scheduled_for: string | null; space_status: 'none' | 'left' | 'pending' | 'active' | 'ended';
  space_members: number; space_created_at: string | null; plan: AdminPlan; device_count: number; device_platforms: string[]; last_device_seen_at: string | null;
  disabled: boolean; is_admin: boolean;
};
export type AdminSetUserDisabledResult = { ok: true; id: string; disabled: boolean };
export const DISABLE_REASON_MAX = 500;

export type AdminWaitlistItem = { id: string; email: string; source: string; created_at: string };
export type AdminWaitlistPage = AdminPage<AdminWaitlistItem> & { total: number };

export type AdminContentKind = 'daily_question' | 'date_idea';
export type AdminDailyQuestion = { id: string; kind: string; body: string; category: string; tier: string; locale: string; active: boolean; created_at: string };
export type AdminDateIdea = {
  id: string; title: string; description: string; category: string; tier: string; long_distance_friendly: boolean; active: boolean; created_at: string;
};
export type AdminContentWrite = { ok: true; id: string };
export type AdminSetActiveResult = { ok: true; id: string; active: boolean };

export type AdminListedAdmin = { user_id: string; email: string | null; role: AdminRole; disabled_at: string | null; created_by: string | null; created_at: string };
export type AdminGrantRoleResult = { ok: true; user_id: string; role: AdminRole };
export type AdminRevokeRoleResult = { ok: true; user_id: string };

export type AuditTargetKind = 'report' | 'user' | 'entitlement' | 'waitlist' | 'daily_question' | 'date_idea' | 'admin' | 'audit';
export type AdminAuditEntry = {
  id: number; actor_id: string; action: string; target_kind: AuditTargetKind; target_id: string | null;
  before_meta: Record<string, unknown> | null; after_meta: Record<string, unknown> | null; ip: string | null; user_agent: string | null; created_at: string;
};
/** next_cursor is the id of the last row, as a string; pass it back as the (bigint) cursor. */
export type AdminAuditPage = AdminPage<AdminAuditEntry>;
