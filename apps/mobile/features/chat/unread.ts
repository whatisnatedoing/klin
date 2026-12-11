// The unread dot on the Chat tab. The database counts (up to 100); this decides what to show and say.

/** What to say aloud for the Chat tab. */
export function unreadLabel(n: number): string {
  if (n <= 0) return 'Chat';
  return `Chat, ${n >= 100 ? 'more than 99' : n} unread`;
}

/** Whether to show the dot. Counts that are not a positive whole number show nothing. */
export function hasUnread(n: number | undefined | null): boolean {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}
