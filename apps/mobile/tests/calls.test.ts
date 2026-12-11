import { describe, expect, it } from 'vitest';
import { clock, effectiveStatus, historyLine, incomingFor, isLive, lengthWords, overWords, phaseOf, talkSeconds, wasMissedByMe, type CallRow } from '../features/calls/state';

const T = Date.parse('2026-12-08T12:00:00Z');
const at = (s: number) => new Date(T + s * 1000).toISOString();
const call = (o: Partial<CallRow> = {}): CallRow => ({ id: 'c1', relationship_id: 'r', caller_id: 'me', callee_id: 'her', kind: 'audio', status: 'ringing', created_at: at(0), answered_at: null, ended_at: null, ...o });

describe('call status', () => {
  it('treats a stale ring as missed', () => {
    expect(effectiveStatus(call(), T + 30_000)).toBe('ringing');
    expect(effectiveStatus(call(), T + 60_000)).toBe('missed');
    expect(effectiveStatus(call({ status: 'answered' }), T + 900_000)).toBe('answered');
  });
  it('knows whether a call is live', () => {
    expect(isLive(call(), T + 1000)).toBe(true);
    expect(isLive(call(), T + 61_000)).toBe(false);
    expect(isLive(call({ status: 'declined' }), T)).toBe(false);
  });
  it('finds the call ringing for you, and not your own', () => {
    const mine = call(), hers = call({ id: 'c2', caller_id: 'her', callee_id: 'me' });
    expect(incomingFor([mine, hers], 'me', T + 1000)?.id).toBe('c2');
    expect(incomingFor([mine], 'me', T + 1000)).toBeNull();
    expect(incomingFor([hers], 'me', T + 90_000)).toBeNull();
  });
});

describe('call length', () => {
  it('counts from the answer to the end', () => {
    expect(talkSeconds(call({ answered_at: at(5), ended_at: at(251) }))).toBe(246);
    expect(talkSeconds(call())).toBeNull();
    expect(talkSeconds(call({ answered_at: at(5) }), T + 65_000)).toBe(60);
    expect(talkSeconds(call({ answered_at: at(5) }))).toBeNull();
  });
  it('shows a clock', () => { expect(clock(0)).toBe('0:00'); expect(clock(247)).toBe('4:07'); expect(clock(3729)).toBe('1:02:09'); });
  it('says it in words', () => { expect(lengthWords(20)).toBe('under a minute'); expect(lengthWords(250)).toBe('4 min'); expect(lengthWords(3720)).toBe('1 h 2 min'); expect(lengthWords(3600)).toBe('1 h'); });
});

describe('history lines', () => {
  const now = T + 3_600_000;
  it('reads from your side', () => {
    expect(historyLine(call({ status: 'ended', answered_at: at(2), ended_at: at(250) }), 'me', now)).toBe('Voice call, 4 min');
    expect(historyLine(call({ status: 'missed', kind: 'video' }), 'me', now)).toBe('Video call, no answer');
    expect(historyLine(call({ status: 'missed', kind: 'video' }), 'her', now)).toBe('Missed video call');
    expect(historyLine(call({ status: 'declined' }), 'her', now)).toBe('Declined voice call');
    expect(historyLine(call({ status: 'cancelled' }), 'her', now)).toBe('Missed voice call');
    expect(historyLine(call({ status: 'cancelled' }), 'me', now)).toBe('Cancelled voice call');
  });
  it('flags only the calls you missed', () => {
    expect(wasMissedByMe(call({ status: 'missed' }), 'her', now)).toBe(true);
    expect(wasMissedByMe(call({ status: 'missed' }), 'me', now)).toBe(false);
    expect(wasMissedByMe(call({ status: 'ended' }), 'her', now)).toBe(false);
  });
});

describe('call screen', () => {
  it('moves through its phases', () => {
    expect(phaseOf(call(), 'me', T + 1000, false)).toBe('calling');
    expect(phaseOf(call(), 'her', T + 1000, false)).toBe('incoming');
    expect(phaseOf(call({ status: 'answered' }), 'me', T + 5000, false)).toBe('connecting');
    expect(phaseOf(call({ status: 'answered' }), 'me', T + 5000, true)).toBe('live');
    expect(phaseOf(call({ status: 'ended' }), 'me', T + 5000, true)).toBe('over');
  });
  it('explains how it ended', () => {
    expect(overWords(call({ status: 'missed' }), 'me', T, 'Ada')).toBe('Ada did not answer.');
    expect(overWords(call({ status: 'missed' }), 'her', T, 'Ada')).toBe("You missed Ada's call.");
    expect(overWords(call({ status: 'declined' }), 'me', T, 'Ada')).toBe('Ada could not talk right now.');
    expect(overWords(call({ status: 'ended', answered_at: at(0), ended_at: at(130) }), 'me', T, 'Ada')).toBe('The call lasted 2 min.');
  });
});
