export type {
  AiConversationRow, AiMessageRow, AiToday, AssistantAttachmentKind, AssistantAttachmentRef, AssistantErrorCode, AssistantReply,
} from '@klin/types';

/** What a person can pick from when attaching: only their own, shown by a short label they will recognise. */
export type AttachableItem = { kind: import('@klin/types').AssistantAttachmentKind; id: string; label: string; detail: string };

/** A message the person has just sent that has no reply yet, shown in the chat straight away. Never stored by the app. */
export type PendingMessage = { conversationId: string | null; body: string; attachments: AttachableItem[]; at: number };
