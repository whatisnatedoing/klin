// Where tapping a notification goes. The notification's data came over the network, so it is checked rather than trusted:
// an id must look like an id, and anything unrecognised opens nothing.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Target =
  | { pathname: '/chat' }
  | { pathname: '/daily' }
  | { pathname: '/mood' }
  | { pathname: '/songs' }
  | { pathname: '/surprises' }
  | { pathname: '/call/[id]'; params: { id: string } }
  | { pathname: '/calls' }
  | { pathname: '/anniversary' }
  | { pathname: '/diary/[id]'; params: { id: string } }
  | { pathname: '/letters/[id]'; params: { id: string } }
  | { pathname: '/bucket/[id]'; params: { id: string } }
  | { pathname: '/event/[id]'; params: { id: string } }
  | { pathname: '/memory/[id]'; params: { id: string } };

export function targetFor(data: unknown): Target | null {
  if (typeof data !== 'object' || data === null) return null;
  const { t, id } = data as { t?: unknown; id?: unknown };
  if (t === 'message') return { pathname: '/chat' };
  if (t === 'question') return { pathname: '/daily' };
  if (t === 'mood') return { pathname: '/mood' };
  if (t === 'song') return { pathname: '/songs' };
  if (t === 'surprise') return { pathname: '/surprises' };
  if (t === 'anniversary') return { pathname: '/anniversary' };
  // An incoming call opens the call itself (it shows "this call is over" if it already is). A missed call opens the history.
  if (t === 'call' && typeof id === 'string' && UUID.test(id)) return (data as { k?: unknown }).k === 'audio' || (data as { k?: unknown }).k === 'video' ? { pathname: '/call/[id]', params: { id } } : { pathname: '/calls' };
  if (t === 'diary' && typeof id === 'string' && UUID.test(id)) return { pathname: '/diary/[id]', params: { id } };
  if (t === 'letter' && typeof id === 'string' && UUID.test(id)) return { pathname: '/letters/[id]', params: { id } };
  if (t === 'bucket' && typeof id === 'string' && UUID.test(id)) return { pathname: '/bucket/[id]', params: { id } };
  if ((t === 'event' || t === 'memory') && typeof id === 'string' && UUID.test(id)) {
    return t === 'event' ? { pathname: '/event/[id]', params: { id } } : { pathname: '/memory/[id]', params: { id } };
  }
  return null;
}

/** Message notifications are not shown as a banner while the app is open: the chat is already there. An incoming call is not either: the call screen comes up by itself. */
export const showsWhileOpen = (data: unknown): boolean => {
  if (typeof data !== 'object' || data === null) return true;
  const { t, k } = data as { t?: unknown; k?: unknown };
  return !(t === 'message' || (t === 'call' && (k === 'audio' || k === 'video')));
};
