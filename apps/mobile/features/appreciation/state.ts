// A thank-you: the lines to start from, and the rules for what can be sent. Pure.
import { APPRECIATION_MAX } from '@klin/types';

/** Starting points, not a menu. Tapping one fills the box so it can be changed. */
export const STARTERS = [
  'Thank you for today.',
  'Thank you for listening.',
  'I noticed what you did. Thank you.',
  'You make the ordinary days better.',
] as const;

/** Trims the ends, keeps line breaks. Null when empty or over the limit. */
export function cleanThanks(input: string): string | null {
  const v = input.replace(/\r\n/g, '\n').trim();
  const n = Array.from(v).length;
  return n >= 1 && n <= APPRECIATION_MAX ? v : null;
}

/** How many characters are left, shown only when it is getting close. */
export function charsLeft(input: string): number {
  return APPRECIATION_MAX - Array.from(input.trim()).length;
}
