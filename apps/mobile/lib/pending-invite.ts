import { create } from 'zustand';

// A code someone arrived with (a join link) before they had an account. Kept in memory only, so closing the app forgets it;
// the person can always type the code in again.
export const usePendingInvite = create<{ code: string | null; set: (c: string | null) => void }>((set) => ({ code: null, set: (code) => set({ code }) }));
