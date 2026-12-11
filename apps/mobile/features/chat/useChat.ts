import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { MessageRow, ReactionRow } from '@klin/types';
import { supabase } from '@/lib/supabase';
import { uuidv4 } from '@/lib/uuid';
import * as api from './api';
import { isMediaKind, MediaProblem, type Picked, type Problem } from './media';
import { uploadMedia, uploadVoice } from './upload';
import type { Recorded } from './useVoiceRecorder';
import { buildRows, cleanBody, seenMessageId, sortMessages, unreadUpTo, type Msg } from './list';
import { chatReducer, initialChat } from './state';

const TYPING_SHOW_MS = 5000;
const TYPING_SEND_EVERY_MS = 2500;

/**
 * One open conversation: loads the latest page, listens for live changes, catches up after a dropped connection or when
 * the app returns to the foreground, sends with an instant local copy, and keeps the read marker. Nothing is stored on
 * the phone: messages live in memory only and are fetched again next time.
 */
/** With readOnly (an ended space) nothing is written: no typing signal, no read marker. */
export function useChat({ relationshipId, meId, active, readOnly = false }: { relationshipId: string; meId: string; active: boolean; readOnly?: boolean }) {
  const [state, dispatch] = useReducer(chatReducer, initialChat);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [mediaProblem, setMediaProblem] = useState<Problem | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadLatest = useCallback(async (conv: string) => {
    const [m, k] = await Promise.all([api.fetchMessages(conv), api.fetchReadMarkers(conv)]);
    if (m.error) { setLoadError(true); return; }
    const r = await api.fetchReactions(m.rows.map((x) => x.id));
    setLoadError(false);
    dispatch({ type: 'loaded', messages: m.rows, reactions: r.rows, hasMore: m.hasMore && !stateRef.current.loaded ? true : undefined });
    if (!k.error) {
      const theirs = k.rows.find((x) => x.user_id !== meId);
      const mine = k.rows.find((x) => x.user_id === meId);
      dispatch({ type: 'read', partnerReadId: theirs?.last_read_message_id ?? null, myReadId: mine?.last_read_message_id ?? null });
    }
  }, [meId]);

  // Find the conversation and load it.
  useEffect(() => {
    let alive = true;
    dispatch({ type: 'reset' });
    setConversationId(null);
    (async () => {
      const { id, error } = await api.fetchConversationId(relationshipId);
      if (!alive) return;
      if (error || !id) { setLoadError(true); return; }
      setConversationId(id);
      await loadLatest(id);
    })();
    return () => { alive = false; };
  }, [relationshipId, loadLatest]);

  // Live changes. Row level security applies to these too, so only this couple's rows ever arrive.
  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase.channel(`chat:${conversationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (p) => {
        const row = p.new as MessageRow;
        if (!row?.id) return;
        dispatch({ type: 'upsert', message: row });
        if (row.sender_id && row.sender_id !== meId) setPartnerTyping(false);
        // A live update does not carry the files. Fetch the message again so the photo or video can show.
        if (isMediaKind(row.kind) && !row.deleted_at && !stateRef.current.messages[row.id]?.message_attachments?.length) {
          void api.fetchMessage(row.id).then(({ row: full }) => { if (full) dispatch({ type: 'upsert', message: full }); });
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions', filter: `relationship_id=eq.${relationshipId}` }, (p) => {
        const r = p.new as ReactionRow;
        if (r?.message_id) dispatch({ type: 'reaction_add', reaction: { message_id: r.message_id, user_id: r.user_id, emoji: r.emoji } });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions', filter: `relationship_id=eq.${relationshipId}` }, (p) => {
        const r = p.old as Partial<ReactionRow>;
        if (r?.message_id && r.user_id && r.emoji) dispatch({ type: 'reaction_remove', messageId: r.message_id, userId: r.user_id, emoji: r.emoji });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` }, (p) => {
        const r = p.new as { user_id?: string; last_read_message_id?: string | null };
        if (r?.user_id && r.user_id !== meId) dispatch({ type: 'read', partnerReadId: r.last_read_message_id ?? null });
      })
      .subscribe((status) => { if (status === 'SUBSCRIBED') void loadLatest(conversationId); });   // (re)connected: catch up on anything missed
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void loadLatest(conversationId); });
    return () => { sub.remove(); void supabase.removeChannel(channel); };
  }, [conversationId, relationshipId, meId, loadLatest]);

  // Typing: a private broadcast channel only members of the space can join. Nothing is stored.
  useEffect(() => {
    if (readOnly) return;
    const channel = supabase.channel(`rel:${relationshipId}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if ((payload as { user?: string } | null)?.user === meId) return;
        setPartnerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPartnerTyping(false), TYPING_SHOW_MS);
      })
      .subscribe();
    typingChannel.current = channel;
    return () => { if (typingTimer.current) clearTimeout(typingTimer.current); typingChannel.current = null; void supabase.removeChannel(channel); };
  }, [relationshipId, meId, readOnly]);

  const sorted = useMemo(() => sortMessages(Object.values(state.messages)), [state.messages]);
  const rows = useMemo(() => buildRows(sorted, meId), [sorted, meId]);
  const seenId = useMemo(() => seenMessageId(sorted, meId, state.partnerReadId), [sorted, meId, state.partnerReadId]);

  // Keep my read marker at the newest message from my partner while the chat is on screen.
  const unreadId = useMemo(() => unreadUpTo(sorted, meId, state.myReadId), [sorted, meId, state.myReadId]);
  useEffect(() => {
    if (readOnly || !active || !conversationId || !unreadId) return;
    dispatch({ type: 'read', myReadId: unreadId });
    void api.markRead(conversationId, meId, unreadId);
  }, [readOnly, active, conversationId, unreadId, meId]);

  const picks = useRef(new Map<string, { picked: Picked; replyToId: string | null }>());

  const attemptMedia = useCallback(async (m: Msg) => {
    const held = picks.current.get(m.id);
    if (!held || !isMediaKind(m.kind)) return dispatch({ type: 'local_status', id: m.id, status: 'failed' });
    try {
      const media = await uploadMedia(relationshipId, meId, m.id, held.picked);
      const { row, error } = await api.sendMedia({ id: m.id, relationshipId, kind: m.kind, replyToId: held.replyToId, media });
      if (error) return dispatch({ type: 'local_status', id: m.id, status: 'failed' });
      picks.current.delete(m.id);
      if (row) dispatch({ type: 'upsert', message: row });
      else if (conversationId) void loadLatest(conversationId);
    } catch (e) {
      // A file that is too big or too long will not get better by trying again.
      if (e instanceof MediaProblem) { picks.current.delete(m.id); dispatch({ type: 'local_drop', id: m.id }); setMediaProblem(e.reason); return; }
      dispatch({ type: 'local_status', id: m.id, status: 'failed' });
    }
  }, [relationshipId, meId, conversationId, loadLatest]);

  const voices = useRef(new Map<string, { recorded: Recorded; replyToId: string | null }>());
  const attemptVoice = useCallback(async (m: Msg) => {
    const held = voices.current.get(m.id);
    if (!held) return dispatch({ type: 'local_status', id: m.id, status: 'failed' });
    try {
      const path = await uploadVoice(relationshipId, meId, m.id, held.recorded.uri);
      const { row, error } = await api.sendVoice({ id: m.id, relationshipId, replyToId: held.replyToId, path, sizeBytes: held.recorded.sizeBytes, durationMs: held.recorded.durationMs });
      if (error) return dispatch({ type: 'local_status', id: m.id, status: 'failed' });
      voices.current.delete(m.id);
      if (row) dispatch({ type: 'upsert', message: row });
      else if (conversationId) void loadLatest(conversationId);
    } catch { dispatch({ type: 'local_status', id: m.id, status: 'failed' }); }
  }, [relationshipId, meId, conversationId, loadLatest]);

  const attempt = useCallback(async (m: Msg) => {
    if (m.kind === 'voice') return attemptVoice(m);
    if (isMediaKind(m.kind)) return attemptMedia(m);
    const { row, error, duplicate } = await api.sendMessage({ id: m.id, conversationId: m.conversation_id, relationshipId, senderId: meId, body: m.body ?? '', replyToId: m.reply_to_id });
    if (error) return dispatch({ type: 'local_status', id: m.id, status: 'failed' });
    if (row) dispatch({ type: 'upsert', message: row });
    else if (duplicate && conversationId) void loadLatest(conversationId);
  }, [relationshipId, meId, conversationId, loadLatest, attemptMedia, attemptVoice]);

  const send = useCallback((text: string, replyToId: string | null): boolean => {
    const body = cleanBody(text);
    if (!body || !conversationId) return false;
    const id = uuidv4();
    const m: Msg = { id, conversation_id: conversationId, relationship_id: relationshipId, sender_id: meId, client_id: id, kind: 'text', body, reply_to_id: replyToId, edited_at: null, deleted_at: null, created_at: new Date().toISOString(), local: 'sending' };
    dispatch({ type: 'local_add', message: m });
    void attempt(m);
    return true;
  }, [conversationId, relationshipId, meId, attempt]);

  const sendMedia = useCallback((picked: Picked, replyToId: string | null): boolean => {
    if (!conversationId) return false;
    const id = uuidv4();
    const m: Msg = {
      id, conversation_id: conversationId, relationship_id: relationshipId, sender_id: meId, client_id: id, kind: picked.kind, body: null, reply_to_id: replyToId,
      edited_at: null, deleted_at: null, created_at: new Date().toISOString(), local: 'sending',
      localMedia: { uri: picked.uri, kind: picked.kind, width: picked.width, height: picked.height },
    };
    picks.current.set(id, { picked, replyToId });
    dispatch({ type: 'local_add', message: m });
    void attempt(m);
    return true;
  }, [conversationId, relationshipId, meId, attempt]);

  const sendVoice = useCallback((recorded: Recorded, replyToId: string | null): boolean => {
    if (!conversationId) return false;
    const id = uuidv4();
    const m: Msg = {
      id, conversation_id: conversationId, relationship_id: relationshipId, sender_id: meId, client_id: id, kind: 'voice', body: null, reply_to_id: replyToId,
      edited_at: null, deleted_at: null, created_at: new Date().toISOString(), local: 'sending', localVoice: { uri: recorded.uri, durationMs: recorded.durationMs },
    };
    voices.current.set(id, { recorded, replyToId });
    dispatch({ type: 'local_add', message: m });
    void attempt(m);
    return true;
  }, [conversationId, relationshipId, meId, attempt]);

  const retry = useCallback((id: string) => {
    const m = stateRef.current.messages[id];
    if (!m?.local) return;
    dispatch({ type: 'local_status', id, status: 'sending' });
    void attempt(m);
  }, [attempt]);

  const discard = useCallback((id: string) => { picks.current.delete(id); voices.current.delete(id); dispatch({ type: 'local_drop', id }); }, []);

  const edit = useCallback(async (id: string, text: string) => {
    const body = cleanBody(text);
    if (!body) return { error: { message: 'empty' } as { message: string } | null };
    const { row, error } = await api.editMessage(id, body);
    if (row) dispatch({ type: 'upsert', message: row });
    return { error };
  }, []);

  const remove = useCallback(async (id: string) => {
    const files = stateRef.current.messages[id]?.message_attachments;
    const { row, error } = await api.deleteMessage(id);
    if (row) { dispatch({ type: 'upsert', message: row }); void api.removeFiles(files); }
    return { error };
  }, []);

  const react = useCallback(async (messageId: string, emoji: string) => {
    const has = stateRef.current.reactions.some((r) => r.message_id === messageId && r.user_id === meId && r.emoji === emoji);
    if (has) {
      dispatch({ type: 'reaction_remove', messageId, userId: meId, emoji });
      const { error } = await api.removeReaction({ messageId, userId: meId, emoji });
      if (error) dispatch({ type: 'reaction_add', reaction: { message_id: messageId, user_id: meId, emoji } });
      return { error };
    }
    dispatch({ type: 'reaction_add', reaction: { message_id: messageId, user_id: meId, emoji } });
    const { error } = await api.addReaction({ messageId, relationshipId, userId: meId, emoji });
    if (error) dispatch({ type: 'reaction_remove', messageId, userId: meId, emoji });
    return { error };
  }, [meId, relationshipId]);

  const loadOlder = useCallback(async () => {
    if (!conversationId || loadingOlder || !stateRef.current.hasMore) return;
    const oldest = sortMessages(Object.values(stateRef.current.messages)).find((m) => !m.local);
    if (!oldest) return;
    setLoadingOlder(true);
    const m = await api.fetchMessages(conversationId, oldest.created_at);
    if (!m.error) {
      const r = await api.fetchReactions(m.rows.map((x) => x.id));
      dispatch({ type: 'older', messages: m.rows, reactions: r.rows, hasMore: m.hasMore });
    }
    setLoadingOlder(false);
  }, [conversationId, loadingOlder]);

  const notifyTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSent.current < TYPING_SEND_EVERY_MS) return;
    lastTypingSent.current = now;
    void typingChannel.current?.send({ type: 'broadcast', event: 'typing', payload: { user: meId } });
  }, [meId]);

  const reload = useCallback(() => {
    setLoadError(false);
    if (conversationId) void loadLatest(conversationId);
    else void api.fetchConversationId(relationshipId).then(({ id }) => { if (id) setConversationId(id); else setLoadError(true); });
  }, [conversationId, loadLatest, relationshipId]);

  return { loaded: state.loaded, loadError, rows, sorted, messages: state.messages, reactions: state.reactions, seenId, hasMore: state.hasMore, loadingOlder, partnerTyping, send, sendMedia, sendVoice, mediaProblem, clearMediaProblem: () => setMediaProblem(null), retry, discard, edit, remove, react, loadOlder, notifyTyping, reload };
}
