import { describe, expect, it } from 'vitest';
import { assembleExport, exportFileName, FILE_SOURCES, SOURCES, UNORDERED } from '../features/account/exportPlan';

describe('export my data', () => {
  it('names the file by day', () => {
    expect(exportFileName(new Date('2026-12-21T09:00:00Z'))).toBe('klin-my-data-2026-12-21.json');
  });
  it('covers each table once, keyed by a plain name', () => {
    const keys = SOURCES.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    const tables = SOURCES.map((s) => s.table);
    expect(new Set(tables).size).toBe(tables.length);
  });
  it('only ever asks for rows by the person\'s own column', () => {
    for (const s of SOURCES) expect(s.owner).toMatch(/^(sender_id|author_id|user_id|added_by|reporter_id)$/);
  });
  it('never includes location, devices or what only a partner holds', () => {
    const tables = SOURCES.map((s) => s.table).join(',');
    for (const t of ['location_shares', 'location_requests', 'devices', 'push_outbox', 'admin_users', 'admin_audit_logs', 'relationship_members']) expect(tables).not.toContain(t);
  });
  it('lists the files of the four places people add them', () => {
    expect(FILE_SOURCES.map((f) => f.bucket).sort()).toEqual(['chat-media', 'diary-media', 'letter-media', 'memories']);
  });
  it('knows which tables have no created_at', () => {
    expect([...UNORDERED].sort()).toEqual(['album_memories', 'consents', 'letter_marks', 'question_responses']);
  });
  it('starts with a plain explanation and counts the rows', () => {
    const out = assembleExport({ profile: { first_name: 'Tobi' }, private_details: null, tables: { messages: [{}, {}], memories: [{}] }, files: {}, incomplete: [] }, new Date('2026-12-21T09:00:00Z'), 'a@b.test');
    expect(Object.keys(out)[0]).toBe('about');
    expect(out.about.rows).toBe(3);
    expect(out.about.account_email).toBe('a@b.test');
    expect(out.about.note).toMatch(/7 days/);
    expect('incomplete' in out.about).toBe(false);
    expect((out as Record<string, unknown>).messages).toHaveLength(2);
  });
  it('says so when a table was too big to hold', () => {
    const out = assembleExport({ profile: null, private_details: null, tables: {}, files: {}, incomplete: ['messages'] }, new Date(), null);
    expect((out.about as { incomplete?: string[] }).incomplete).toEqual(['messages']);
  });
});
