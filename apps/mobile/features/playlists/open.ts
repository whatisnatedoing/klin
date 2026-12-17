import { Linking } from 'react-native';
import { safeLink } from './parse';

/** Opens a stored link in the real app or site. The link is checked against the allowlist again first, so only the three music services are ever opened. */
export async function openPlaylist(stored: string): Promise<boolean> {
  const link = safeLink(stored);
  if (!link) return false;
  try { await Linking.openURL(link.url); return true; } catch { return false; }
}

/** Same, for a clean https address the player handed over (it has already been through navigationVerdict). */
export async function openCleanUrl(url: string): Promise<void> {
  try { await Linking.openURL(url); } catch { /* nothing else to try; the player stays where it is */ }
}
