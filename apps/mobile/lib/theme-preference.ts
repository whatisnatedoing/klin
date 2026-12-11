import { create } from 'zustand';

export type ThemePreference = 'system' | 'light' | 'dark';

/** The person's chosen appearance. Set from their saved preference once it loads, and back to "system" on sign out. */
export const useThemePreference = create<{ preference: ThemePreference; set: (p: ThemePreference) => void }>((set) => ({
  preference: 'system',
  set: (preference) => set({ preference }),
}));
