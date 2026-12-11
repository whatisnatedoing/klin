import { Linking } from 'react-native';
import { env } from './env';

// The version recorded with each consent. Bump it when the Terms or Privacy Policy change in a way people must re-accept.
// The pages are still drafts awaiting legal review (docs/legal), hence the "draft" prefix: change this when counsel signs off.
export const LEGAL_VERSION = 'draft-2026-11';

export const legalLinks = env.webUrl ? { terms: `${env.webUrl}/terms`, privacy: `${env.webUrl}/privacy` } : null;

export const open = (url: string) => Linking.openURL(url).catch(() => {});

export const openLegal = (which: 'terms' | 'privacy') => { if (legalLinks) void open(legalLinks[which]); };
