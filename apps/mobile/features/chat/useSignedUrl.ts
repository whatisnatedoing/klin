import { useEffect, useState } from 'react';
import { signedUrl } from './api';

const KEEP_MS = 50 * 60_000;   // links last an hour; ask again a little before
const cache = new Map<string, { url: string; at: number }>();
const fresh = (path: string | null | undefined) => {
  const hit = path ? cache.get(path) : undefined;
  return hit && Date.now() - hit.at < KEEP_MS ? hit.url : null;
};

/** A short-lived link to a private file in the chat, or null while it is being fetched (or if it cannot be). */
export function useSignedUrl(path: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => fresh(path));
  useEffect(() => {
    if (!path) { setUrl(null); return; }
    const hit = fresh(path);
    if (hit) { setUrl(hit); return; }
    let alive = true;
    void signedUrl(path).then((u) => { if (!alive || !u) return; cache.set(path, { url: u, at: Date.now() }); setUrl(u); });
    return () => { alive = false; };
  }, [path]);
  return url;
}
