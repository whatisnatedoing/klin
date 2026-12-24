import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabase';
import { assembleExport, exportFileName, FILE_SOURCES, LINK_SECONDS, MAX_PAGES, PAGE, SOURCES, UNORDERED, type ExportParts } from './exportPlan';

type Row = Record<string, unknown>;
const chunk = <T,>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Every row where `column` equals the value, a page at a time. Throws if the database says no, so a failure is never mistaken for "nothing there". */
async function pages(table: string, column: string, value: string, incomplete: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    const base = supabase.from(table).select('*').eq(column, value);
    const { data, error } = await (UNORDERED.has(table) ? base : base.order('created_at', { ascending: true })).range(p * PAGE, p * PAGE + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE) return out;
  }
  incomplete.push(table);
  return out;
}

async function rowsIn(table: string, column: string, ids: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (const part of chunk(ids, 100)) {
    const { data, error } = await supabase.from(table).select('*').in(column, part);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
  }
  return out;
}

/** Gather the person's data through the app's own database rules. */
export async function collectMyData(userId: string, email: string | null, now = new Date()) {
  const incomplete: string[] = [];
  const profile = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (profile.error) throw profile.error;
  const priv = await supabase.from('profile_private').select('*').eq('user_id', userId).maybeSingle();
  if (priv.error) throw priv.error;

  const tables: Record<string, Row[]> = {};
  for (const s of SOURCES) tables[s.key] = await pages(s.table, s.owner, userId, incomplete);

  const files: ExportParts['files'] = {};
  for (const f of FILE_SOURCES) {
    const rows = 'owner' in f.via
      ? await pages(f.table, f.via.owner, userId, incomplete)
      : await rowsIn(f.table, f.via.column, (tables[f.via.parent === 'memories' ? 'memories' : 'messages'] ?? []).map((r) => String(r.id)));
    const paths = [...new Set(rows.flatMap((r) => [r.storage_path, r.thumb_path]).filter((p): p is string => typeof p === 'string'))];
    const links = new Map<string, string>();
    for (const part of chunk(paths, 100)) {
      const { data } = await supabase.storage.from(f.bucket).createSignedUrls(part, LINK_SECONDS);
      for (const d of data ?? []) if (d.path && d.signedUrl) links.set(d.path, d.signedUrl);
    }
    files[f.key] = rows.map((r) => ({ ...r, path: String(r.storage_path ?? ''), link: links.get(String(r.storage_path ?? '')) ?? null }));
  }
  if (profile.data && (profile.data as Row).avatar_path) {
    const p = String((profile.data as Row).avatar_path);
    const { data } = await supabase.storage.from('avatars').createSignedUrl(p, LINK_SECONDS);
    files.profile_photo = [{ path: p, link: data?.signedUrl ?? null }];
  }

  return assembleExport({ profile: profile.data, private_details: priv.data, tables, files, incomplete }, now, email);
}

/** Write the file and hand it to the phone's share sheet, so the person chooses where it goes: Files, email, AirDrop. Nothing is sent anywhere by Klin. */
export async function exportMyData(userId: string, email: string | null): Promise<'shared' | 'unavailable'> {
  const now = new Date();
  const data = await collectMyData(userId, email, now);
  const file = new File(new Directory(Paths.cache), exportFileName(now));
  try {
    if (file.exists) file.delete();
    file.create();
    file.write(JSON.stringify(data, null, 2));
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Your Klin data' });
    return 'shared';
  } finally {
    try { if (file.exists) file.delete(); } catch { /* the cache is cleared by the system anyway */ }
  }
}
