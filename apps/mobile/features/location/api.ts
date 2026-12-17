import { supabase } from '@/lib/supabase';
import type { LocationReply, LocationStatus, OwnPosition, PartnerPosition } from './types';

// Every call goes through a database function. The tables cannot be read or written directly, and no function takes a user id: the
// person is always whoever is signed in. Coordinates travel only inside the rpc body to our own database.

export async function fetchLocationStatus() {
  const { data, error } = await supabase.rpc('location_status');
  return { status: (data ?? null) as LocationStatus | null, error };
}

/** The partner's latest position, or null when there is none to show (not both sharing, or older than 12 hours). */
export async function fetchPartnerPosition() {
  const { data, error } = await supabase.rpc('location_partner');
  const row = ((data ?? []) as PartnerPosition[])[0] ?? null;
  return { position: row, error };
}

export async function requestSharing() {
  const { data, error } = await supabase.rpc('location_request');
  return { reply: (data ?? null) as LocationReply | null, error };
}

export async function respondToRequest(accept: boolean) {
  const { data, error } = await supabase.rpc('location_respond', { p_accept: accept });
  return { reply: (data ?? null) as LocationReply | null, error };
}

/** Off always works and deletes the stored position straight away. On only rejoins a sharing your partner still has on. */
export async function setSharing(on: boolean) {
  const { data, error } = await supabase.rpc('location_set_sharing', { p_on: on });
  return { reply: (data ?? null) as LocationReply | null, error };
}

export async function publishPosition(p: OwnPosition) {
  const { data, error } = await supabase.rpc('location_publish', { p_lat: p.lat, p_lng: p.lng, p_accuracy_m: p.accuracyM });
  return { reply: (data ?? null) as LocationReply | null, error };
}

export async function giveLocationConsent(version: string) {
  const { error } = await supabase.rpc('record_consent', { p_kind: 'location', p_version: version });
  return { error };
}

/** Withdrawing stops sharing and deletes the stored position. */
export async function withdrawLocationConsent() {
  const { error } = await supabase.rpc('withdraw_consent', { p_kind: 'location' });
  return { error };
}
