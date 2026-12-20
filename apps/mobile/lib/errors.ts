// Plain-language messages for everything that can go wrong in the flows so far. Each says what happened and what to do.
// Database errors arrive as machine codes (see @klin/types); anything we have not planned for gets the generic message and
// is reported, never shown raw, because a raw message can carry internals.
import { errorCode, type ErrorCode } from '@klin/types';

export const GENERIC = 'Something went wrong on our side. Try again in a moment.';
export const OFFLINE = 'You seem to be offline. Check your connection and try again.';

const DB: Partial<Record<ErrorCode, string>> = {
  not_signed_in: 'Your session has ended. Sign in again to continue.',
  no_profile: 'We could not find your account. Sign out and sign in again.',
  reauth_required: 'For your security, confirm your password again first.',
  email_not_verified: 'Confirm your email address first. We sent you a code.',
  account_deleting: 'This account is scheduled for deletion. You can restore it from the sign-in screen.',
  invalid_name: 'Enter the name you go by, up to 50 characters.',
  invalid_birthday: 'Check your date of birth.',
  under_age: 'Klin is for people aged 18 and over.',
  birthday_locked: 'Your date of birth cannot be changed once it is set.',
  already_onboarded: 'You have already finished setting up.',
  already_in_space: 'You are already in a space. Leave it first to start or join another.',
  space_full: 'That space already has two people.',
  space_ended: 'That space has ended.',
  not_in_space: 'You are not in a space.',
  not_deleting: 'There is nothing to restore. The account may already have been removed.',
  edit_window_closed: 'Messages can only be edited for 15 minutes after they are sent.',
  message_deleted: 'That message has been deleted.',
  invalid_reply: 'The message you are replying to is no longer available.',
  invalid_date: 'That date will not work. Check it and try again.',
  too_many_photos: 'A memory holds up to 10 photos and videos.',
  too_many_videos: 'A memory holds up to 3 videos.',
  empty_memory: 'Add a photo or a few words first.',
  mood_locked: 'A check-in can only be changed on the day, or the day after.',
  letter_delivered: 'That letter has already arrived, so it cannot be changed or taken back.',
  letter_not_found: 'That letter could not be found. It may have been deleted.',
  limit_reached: 'That is the most it can hold. Remove something first.',
  not_found: 'That could not be found. It may have been deleted.',
  bad_appreciation: 'A thank-you needs a few words, up to 280 characters.',
  call_in_progress: 'There is already a call going. Finish it first.',
  bad_call: 'That kind of call is not available.',
  storage_full: 'Your memory storage is full. Delete something, or see Klin Plus for more room.',
  albums_full: 'You have as many albums as this plan holds. Delete one, or see Klin Plus for more.',
  plus_required: 'A recap that long is part of Klin Plus.',
  consent_required: 'Agree to sharing first, then try again.',
  invalid_location: 'That position could not be read. Try again in a moment.',
  invalid_request: 'That did not work. Try again.',
  invalid_link: 'That link cannot be kept. Klin takes Spotify, Apple Music and YouTube Music playlist links. Copy it again from the app.',
  invalid_title: 'The name can be up to 60 characters, on one line.',
  already_added: 'That one is already on your list.',
  invalid_reason: 'Choose one of the reasons to continue.',
  invalid_note: 'The note can be up to 500 characters.',
  invalid_evidence: 'That could not be attached to a report. Close this and try again from the item itself.',
  rate_limited: 'You have sent several reports today. Please try again tomorrow.',
  bad_media: 'That photo or video could not be sent. Photos and videos can be up to 50 MB, and videos up to a minute.',
};

export function isNetworkError(error: unknown): boolean {
  const m = String((error as { message?: string } | null)?.message ?? '');
  return /network request failed|failed to fetch|timed out|offline/i.test(m);
}

export function dbMessage(error: { message?: string } | null | undefined): string {
  if (isNetworkError(error)) return OFFLINE;
  const code = errorCode(error);
  return (code && DB[code]) || GENERIC;
}

/** Sign-in and sign-up errors from Supabase Auth, translated. Never reveals whether an email has an account. */
export function authMessage(error: { message?: string; status?: number; code?: string } | null | undefined): string {
  if (isNetworkError(error)) return OFFLINE;
  const code = error?.code ?? '';
  if (code === 'invalid_credentials') return 'That email and password do not match. Check them and try again.';
  if (code === 'email_not_confirmed') return 'Confirm your email address first. We sent you a 6 digit code.';
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || error?.status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (code === 'otp_expired') return 'That code has expired. Ask for a new one.';
  if (code === 'weak_password') return 'Choose a stronger password: at least 10 characters with a capital letter, a lowercase letter and a number.';
  if (code === 'same_password') return 'Choose a password you have not used before.';
  if (code === 'validation_failed') return 'Check the details you entered and try again.';
  return GENERIC;
}
