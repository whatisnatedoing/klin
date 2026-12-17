/** What the database says about the caller's side of "Where we are". It never carries a coordinate. */
export type LocationStatus = {
  in_space: boolean;
  /** The caller has agreed to share location (record_consent 'location') and has not withdrawn. */
  consent: boolean;
  /** The caller's own switch. */
  i_share: boolean;
  /** The partner's switch. Their position is a separate call and needs both switches on. */
  partner_shares: boolean;
  request: 'none' | 'sent' | 'received' | 'declined';
};

/** The partner's latest position. Only ever returned while both of you are sharing and it is under 12 hours old. */
export type PartnerPosition = { lat: number; lng: number; accuracy_m: number | null; updated_at: string };

/** A position from this phone, on its way to the database. Never logged, never sent to analytics or crash reports. */
export type OwnPosition = { lat: number; lng: number; accuracyM: number | null };

/** What the screen shows. One of these at any time. */
export type LocationState = 'no_space' | 'off' | 'asking' | 'asked' | 'declined' | 'partner_off' | 'paused' | 'live';

/** Why a request, a switch or a position was not accepted. Expected outcomes, not errors. */
export type LocationReason = 'already_sharing' | 'already_asked' | 'partner_asked' | 'declined_recently' | 'no_request' | 'ask_first' | 'too_soon' | 'not_sharing' | 'partner_not_sharing';
export type LocationReply = { ok: boolean; reason?: LocationReason; accepted?: boolean; sharing?: boolean };
