import { create } from 'zustand';

// The answers so far, held in memory only while someone moves through the three steps. Nothing is saved to the database
// until the last step, so there is no half-finished profile, and nothing is written to the phone's storage.
type Draft = { firstName: string; birthday: string | null; set: (patch: Partial<Pick<Draft, 'firstName' | 'birthday'>>) => void; reset: () => void };
export const useDraft = create<Draft>((set) => ({
  firstName: '',
  birthday: null,
  set: (patch) => set(patch),
  reset: () => set({ firstName: '', birthday: null }),
}));
