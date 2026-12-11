import { create } from 'zustand';

/** What is playing in the chat right now. One voice note at a time: starting another stops the first. */
type VoiceState = {
  id: string | null;          // the message being played or paused
  url: string | null;
  playing: boolean;
  positionMs: number;
  durationMs: number | null;
  /** Starts a message, or pauses/resumes it if it is already the current one. */
  toggle: (id: string, url: string, durationMs: number | null) => void;
  set: (patch: Partial<Pick<VoiceState, 'playing' | 'positionMs' | 'durationMs'>>) => void;
  stop: () => void;
};

export const useVoice = create<VoiceState>((set, get) => ({
  id: null, url: null, playing: false, positionMs: 0, durationMs: null,
  toggle: (id, url, durationMs) => {
    const s = get();
    if (s.id === id) set({ playing: !s.playing });
    else set({ id, url, playing: true, positionMs: 0, durationMs });
  },
  set: (patch) => set(patch),
  stop: () => set({ id: null, url: null, playing: false, positionMs: 0, durationMs: null }),
}));
