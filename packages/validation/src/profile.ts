import { z } from 'zod';

export const MIN_AGE = 18;   // decision D1. The database enforces it too (the age gate trigger).

export const firstName = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Enter the name you go by.').max(50, 'Use 50 characters or fewer.'));

export type DateParts = { year: number; month: number; day: number };

/** A real calendar date, or null. 31 February and a year before 1900 are not dates. */
export function toIsoDate({ year, month, day }: DateParts, now = new Date()): string | null {
  if (![year, month, day].every(Number.isInteger)) return null;
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  if (d.getTime() > Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) return null;   // not in the future
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Whole years on a given day. Compared by calendar date, so it does not depend on a time zone. */
export function ageOn(isoDate: string, today: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  let age = today.getFullYear() - y;
  const hadBirthday = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
  if (!hadBirthday) age -= 1;
  return age;
}

export const isAdult = (isoDate: string, today?: Date) => ageOn(isoDate, today) >= MIN_AGE;

export const profileSchema = z.object({ firstName });

/** What someone calls their partner, shown only to them. Blank clears it. At most 40 characters, the same limit the database enforces. */
export const NICKNAME_MAX = 40;
export function cleanNickname(input: string): { ok: true; value: string | null } | { ok: false; message: string } {
  const v = input.trim().replace(/\s+/g, ' ');
  if (v.length === 0) return { ok: true, value: null };
  if (Array.from(v).length > NICKNAME_MAX) return { ok: false, message: `Use ${NICKNAME_MAX} characters or fewer.` };
  return { ok: true, value: v };
}

/** The path of a new profile photo. Always inside the person's own folder: storage rules and the database check both depend on it. */
export function avatarPath(userId: string, token: string): string {
  return `${userId}/${token}.jpg`;
}
