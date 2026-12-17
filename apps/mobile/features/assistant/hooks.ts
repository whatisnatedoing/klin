import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AssistantError, deleteAllChats, fetchAttachable, fetchConversations, fetchMessages, fetchToday, giveAssistantConsent, sendMessage, withdrawAssistantConsent } from './api';
import { addAttachment, assistantStatus, errorText, removeAttachment, toRefs } from './state';
import type { AiToday, AssistantAttachmentRef, AssistantErrorCode, AssistantReply, AttachableItem, PendingMessage } from './types';

const KEY = ['assistant'] as const;

/** How many messages are left today, and whether the assistant is on. Also the answer to "is it switched on?". */
export function useAssistantToday(enabled = true) {
  const q = useQuery({ queryKey: [...KEY, 'today'], enabled, staleTime: 15_000, queryFn: async () => { const { today, error } = await fetchToday(); if (error) throw error; return today; } });
  return { ...q, status: assistantStatus(q.data) };
}

export function useConversations(enabled = true) {
  return useQuery({ queryKey: [...KEY, 'conversations'], enabled, queryFn: async () => { const { rows, error } = await fetchConversations(); if (error) throw error; return rows; } });
}

/** One chat's messages. gcTime is short: the app does not keep what was said around longer than the screen needs it. */
export function useMessages(conversationId: string | null) {
  return useQuery({
    queryKey: [...KEY, 'messages', conversationId], enabled: !!conversationId, gcTime: 60_000,
    queryFn: async () => { const { rows, error } = await fetchMessages(conversationId!); if (error) throw error; return rows; },
  });
}

type SendInput = { conversationId: string | null; message: string; attachments: AttachableItem[] };

/**
 * Send a message. `pending` is the message waiting for its reply (so the chat can show it straight away); `reply` is the last answer,
 * including the fixed safety message when `reply.safety` is true. Errors are an AssistantError with a code, and `errorMessage` is wording to show.
 * Nothing the person wrote goes anywhere but the assistant function.
 */
export function useSendMessage() {
  const qc = useQueryClient();
  const [pending, setPending] = useState<PendingMessage | null>(null);
  const m = useMutation<AssistantReply, AssistantError, SendInput>({
    mutationFn: (i) => { setPending({ conversationId: i.conversationId, body: i.message, attachments: i.attachments, at: Date.now() }); return sendMessage({ conversationId: i.conversationId, message: i.message, attachments: toRefs(i.attachments) }); },
    onSuccess: (r) => {
      // What is left is known now; no need to ask again.
      qc.setQueryData<AiToday | null>([...KEY, 'today'], (t) => (t ? { ...t, used: Math.max(0, t.daily_limit - r.remaining) } : t));
    },
    onSettled: () => {
      setPending(null);
      void qc.invalidateQueries({ queryKey: [...KEY, 'messages'] });
      void qc.invalidateQueries({ queryKey: [...KEY, 'conversations'] });
      void qc.invalidateQueries({ queryKey: [...KEY, 'today'] });
    },
  });
  const code: AssistantErrorCode | null = m.error ? (m.error instanceof AssistantError ? m.error.code : 'failed') : null;
  return { send: m.mutateAsync, reset: m.reset, isSending: m.isPending, pending, reply: m.data ?? null, errorCode: code, errorMessage: code ? errorText(code) : null };
}

/** Turn the assistant on (records agreement) or off (withdraws it). Off stops it at once; chats stay until deleted. */
export function useAssistantSwitch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (on: boolean) => { const { error } = on ? await giveAssistantConsent() : await withdrawAssistantConsent(); if (error) throw error; },
    onSettled: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
}

/** One tap, everything gone, and nothing is kept on the phone either. */
export function useDeleteAllChats() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => { const { error } = await deleteAllChats(); if (error) throw error; },
    onSuccess: () => {
      qc.removeQueries({ queryKey: [...KEY, 'messages'] });
      qc.setQueryData([...KEY, 'conversations'], []);
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
}

/** Your own diary entries, memories and letters to pick from. Loaded only while the picker is open. */
export function useAttachable(userId: string | undefined, open: boolean) {
  return useQuery({
    queryKey: [...KEY, 'attachable', userId], enabled: open && !!userId, gcTime: 0,
    queryFn: async () => { const { items, error } = await fetchAttachable(userId!); if (error) throw error; return items; },
  });
}

/** The things chosen for the message being written. Starts empty for every message; nothing is ever attached on its own. */
export function useAttachments() {
  const [items, setItems] = useState<AttachableItem[]>([]);
  const add = useCallback((i: AttachableItem) => setItems((l) => addAttachment(l, i)), []);
  const remove = useCallback((i: Pick<AttachableItem, 'kind' | 'id'>) => setItems((l) => removeAttachment(l, i)), []);
  const clear = useCallback(() => setItems([]), []);
  return { items, add, remove, clear, refs: toRefs(items) as AssistantAttachmentRef[] };
}
