// The state of one open conversation, as a reducer so each way it can change has a test.
import type { MessageRow, ReactionRow } from '@klin/types';
import type { Msg } from './list';

export type ChatState = {
  messages: Record<string, Msg>;
  reactions: ReactionRow[];
  partnerReadId: string | null;
  myReadId: string | null;
  hasMore: boolean;
  loaded: boolean;
};

export const initialChat: ChatState = { messages: {}, reactions: [], partnerReadId: null, myReadId: null, hasMore: false, loaded: false };

export type ChatAction =
  | { type: 'reset' }
  | { type: 'loaded'; messages: MessageRow[]; reactions: ReactionRow[]; hasMore?: boolean }
  | { type: 'older'; messages: MessageRow[]; reactions: ReactionRow[]; hasMore: boolean }
  | { type: 'upsert'; message: MessageRow }
  | { type: 'local_add'; message: Msg }
  | { type: 'local_status'; id: string; status: 'sending' | 'failed' }
  | { type: 'local_drop'; id: string }
  | { type: 'reaction_add'; reaction: ReactionRow }
  | { type: 'reaction_remove'; messageId: string; userId: string; emoji: string }
  | { type: 'read'; partnerReadId?: string | null; myReadId?: string | null };

const sameReaction = (a: ReactionRow, b: Pick<ReactionRow, 'message_id' | 'user_id' | 'emoji'>) => a.message_id === b.message_id && a.user_id === b.user_id && a.emoji === b.emoji;

function mergeServer(current: Record<string, Msg>, incoming: MessageRow[]): Record<string, Msg> {
  const next = { ...current };
  for (const m of incoming) {
    // The server's version wins and clears any local flag. Live updates arrive without the files, so keep the ones already held;
    // a deleted message has none.
    const files = m.deleted_at ? [] : m.message_attachments ?? current[m.id]?.message_attachments;
    next[m.id] = files ? { ...m, message_attachments: files } : { ...m };
  }
  return next;
}

function mergeReactions(current: ReactionRow[], incoming: ReactionRow[]): ReactionRow[] {
  const out = [...current];
  for (const r of incoming) if (!out.some((x) => sameReaction(x, r))) out.push(r);
  return out;
}

export function chatReducer(state: ChatState, a: ChatAction): ChatState {
  switch (a.type) {
    case 'reset': return initialChat;
    case 'loaded':
      return { ...state, loaded: true, messages: mergeServer(state.messages, a.messages), reactions: mergeReactions(state.reactions, a.reactions), hasMore: a.hasMore ?? state.hasMore };
    case 'older':
      return { ...state, messages: mergeServer(state.messages, a.messages), reactions: mergeReactions(state.reactions, a.reactions), hasMore: a.hasMore };
    case 'upsert':
      return { ...state, messages: mergeServer(state.messages, [a.message]) };
    case 'local_add':
      return { ...state, messages: { ...state.messages, [a.message.id]: a.message } };
    case 'local_status': {
      const m = state.messages[a.id];
      if (!m || !m.local) return state;                       // already confirmed by the server: leave it alone
      return { ...state, messages: { ...state.messages, [a.id]: { ...m, local: a.status } } };
    }
    case 'local_drop': {
      const m = state.messages[a.id];
      if (!m?.local) return state;                            // never drop a message the server has
      const { [a.id]: _gone, ...rest } = state.messages;
      return { ...state, messages: rest };
    }
    case 'reaction_add':
      return { ...state, reactions: mergeReactions(state.reactions, [a.reaction]) };
    case 'reaction_remove':
      return { ...state, reactions: state.reactions.filter((r) => !sameReaction(r, { message_id: a.messageId, user_id: a.userId, emoji: a.emoji })) };
    case 'read':
      return { ...state, partnerReadId: a.partnerReadId !== undefined ? a.partnerReadId : state.partnerReadId, myReadId: a.myReadId !== undefined ? a.myReadId : state.myReadId };
  }
}
