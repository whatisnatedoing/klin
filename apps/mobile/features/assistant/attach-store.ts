import { create } from 'zustand';
import { addAttachment, removeAttachment } from './state';
import type { AttachableItem } from './types';

/** What is chosen for the message being written, shared between the chat and the picker. In memory only: never saved, empty after every send. */
type Store = { items: AttachableItem[]; add: (i: AttachableItem) => void; remove: (i: Pick<AttachableItem, 'kind' | 'id'>) => void; clear: () => void };
export const useAttachStore = create<Store>((set) => ({
  items: [],
  add: (i) => set((s) => ({ items: addAttachment(s.items, i) })),
  remove: (i) => set((s) => ({ items: removeAttachment(s.items, i) })),
  clear: () => set({ items: [] }),
}));
