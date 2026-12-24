import { create } from 'zustand';

// The answers so far, held in memory only while someone moves through the three steps. Nothing is saved to the database
// until the last step, so there is no half-finished profile, and nothing is written to the phone's storage.
// The photo is only a picture waiting on the phone: it is uploaded after the last step, once age and consent are done.
type Draft = { firstName: string; birthday: string | null; photoUri: string | null; set: (patch: Partial<Pick<Draft, 'firstName' | 'birthday' | 'photoUri'>>) => void; reset: () => void };
export const useDraft = create<Draft>((set) => ({
  firstName: '',
  birthday: null,
  photoUri: null,
  set: (patch) => set(patch),
  reset: () => set({ firstName: '', birthday: null, photoUri: null }),
}));
