import { create } from 'zustand';

// Resetting a password signs the person in for a moment (the emailed code creates a session) before the new password is
// saved. While this is true the app treats them as still signed out, so the reset screen is not pulled away mid-way.
export const useAuthFlow = create<{ recovering: boolean; setRecovering: (v: boolean) => void }>((set) => ({
  recovering: false,
  setRecovering: (recovering) => set({ recovering }),
}));
