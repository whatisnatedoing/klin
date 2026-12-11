import { describe, expect, it } from 'vitest';
import { ANSWER_MAX, answerProblem, kindWord, phaseOf, questionSize, statusLine, toHistory, type HistoryRow } from '../features/daily/state';

describe('where the question stands', () => {
  it('is your turn until you answer, whatever your partner has done', () => {
    expect(phaseOf({ i_answered: false, partner_answered: false })).toBe('yours');
    expect(phaseOf({ i_answered: false, partner_answered: true })).toBe('yours');
  });
  it('waits for them once you have, and shows both once they have too', () => {
    expect(phaseOf({ i_answered: true, partner_answered: false })).toBe('waiting');
    expect(phaseOf({ i_answered: true, partner_answered: true })).toBe('both');
  });
  it('says so in plain words', () => {
    expect(statusLine('yours', 'Ada', false)).toBe('Your turn');
    expect(statusLine('yours', 'Ada', true)).toBe('Ada has answered');
    expect(statusLine('waiting', 'Ada', false)).toBe('Waiting for Ada');
    expect(statusLine('both', 'Ada', true)).toBe('Both answered');
  });
  it('labels what kind of thing it is', () => {
    expect(kindWord('question')).toBe('Today’s question');
    expect(kindWord('activity')).toBe('Today, do this together');
  });
});

describe('writing an answer', () => {
  it('needs some words and has a limit that matches the database', () => {
    expect(ANSWER_MAX).toBe(1000);
    expect(answerProblem('')).not.toBeNull();
    expect(answerProblem('   \n ')).not.toBeNull();
    expect(answerProblem('Your laugh.')).toBeNull();
    expect(answerProblem('x'.repeat(1000))).toBeNull();
    expect(answerProblem('x'.repeat(1001))).toMatch(/1 characters too long/);
  });
});

describe('the headline', () => {
  it('shrinks for long questions so it never runs past five lines', () => {
    expect(questionSize('Where do you want to go?').fontSize).toBe(40);
    expect(questionSize('What is a goal of yours that I could help with this month?').fontSize).toBe(34);
    expect(questionSize('If we opened a cafe together, what would be on the menu and who would burn things?').fontSize).toBe(30);
  });
});

const row = (id: string, on: string, answers: [string, string][], body = `Question ${id}`): HistoryRow => ({
  id, prompt_on: on, daily_questions: { body, kind: 'question' }, question_responses: answers.map(([user_id, b]) => ({ user_id, body: b })),
});
describe('past questions', () => {
  const rows = [
    row('1', '2026-11-28', [['me', 'mine 1'], ['they', 'theirs 1']]),
    row('2', '2026-11-30', [['me', 'mine 2']]),
    row('3', '2026-11-29', [['they', 'only theirs, hidden by the database anyway']]),
    row('4', '2026-12-01', [['me', 'today']]),
    row('5', '2026-11-27', []),
  ];
  const h = toHistory(rows, 'me', '2026-12-01');
  it('keeps what you answered, newest first, and leaves out today', () => {
    expect(h.map((x) => x.id)).toEqual(['2', '1']);
  });
  it('shows your partner’s answer where both are in, and nothing where they did not answer', () => {
    expect(h.find((x) => x.id === '1')).toMatchObject({ mine: 'mine 1', theirs: 'theirs 1' });
    expect(h.find((x) => x.id === '2')).toMatchObject({ mine: 'mine 2', theirs: null });
  });
  it('skips a prompt whose question is missing', () => {
    expect(toHistory([{ id: 'x', prompt_on: '2026-11-01', daily_questions: null, question_responses: [{ user_id: 'me', body: 'a' }] }], 'me', '2026-12-01')).toEqual([]);
  });
});
