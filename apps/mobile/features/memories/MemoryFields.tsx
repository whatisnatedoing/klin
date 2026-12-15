import { useState } from 'react';
import { View } from 'react-native';
import { toIsoDate } from '@klin/validation';
import { Field } from '@/components/Field';
import { useTheme } from '@/lib/theme';
import { memoryProblem, tidy } from './list';

type Initial = { title: string | null; caption: string | null; place: string | null; date: string | null };
export type MemoryValues = { title: string | null; caption: string | null; place: string | null; happenedOn: string };

const todayParts = () => { const d = new Date(); return { y: String(d.getFullYear()), m: String(d.getMonth() + 1), d: String(d.getDate()) }; };

/** The words and the date of a memory. Used by "new" and "edit" so both behave the same. */
export function useMemoryFields(initial?: Initial) {
  const t = todayParts();
  const [iy, im, id] = (initial?.date ?? '').split('-');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [caption, setCaption] = useState(initial?.caption ?? '');
  const [place, setPlace] = useState(initial?.place ?? '');
  const [day, setDay] = useState(id ? String(Number(id)) : t.d);
  const [month, setMonth] = useState(im ? String(Number(im)) : t.m);
  const [year, setYear] = useState(iy ?? t.y);

  /** The values ready to save, or a message in words. */
  const check = (photoCount: number): { ok: true; value: MemoryValues } | { ok: false; message: string } => {
    const iso = toIsoDate({ day: Number(day), month: Number(month), year: Number(year) });
    if (!iso) return { ok: false, message: 'Enter a real date that has already happened, like 14 / 11 / 2026.' };
    const problem = memoryProblem({ title, caption, place, photoCount });
    if (problem) return { ok: false, message: problem };
    return { ok: true, value: { title: tidy(title), caption: tidy(caption), place: tidy(place), happenedOn: iso } };
  };

  return { title, setTitle, caption, setCaption, place, setPlace, day, setDay, month, setMonth, year, setYear, check };
}

export function MemoryFields({ f, onEdit }: { f: ReturnType<typeof useMemoryFields>; onEdit: () => void }) {
  const { space } = useTheme();
  const digits = (set: (v: string) => void, max: number) => (v: string) => { onEdit(); set(v.replace(/\D/g, '').slice(0, max)); };
  return (
    <View style={{ gap: space[4] }}>
      <Field label="Title (optional)" value={f.title} onChangeText={(v) => { onEdit(); f.setTitle(v); }} autoCapitalize="sentences" maxLength={120} placeholder="Lagos weekend" />
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Field label="Day" value={f.day} onChangeText={digits(f.setDay, 2)} keyboardType="number-pad" maxLength={2} placeholder="DD" /></View>
        <View style={{ flex: 1 }}><Field label="Month" value={f.month} onChangeText={digits(f.setMonth, 2)} keyboardType="number-pad" maxLength={2} placeholder="MM" /></View>
        <View style={{ flex: 1.4 }}><Field label="Year" value={f.year} onChangeText={digits(f.setYear, 4)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" /></View>
      </View>
      <Field label="Place (optional)" value={f.place} onChangeText={(v) => { onEdit(); f.setPlace(v); }} autoCapitalize="words" maxLength={120} placeholder="Lagos" />
      <Field label="Your words" value={f.caption} onChangeText={(v) => { onEdit(); f.setCaption(v); }} autoCapitalize="sentences" multiline textAlignVertical="top" style={{ minHeight: 110, paddingTop: space[3] }} maxLength={4000} placeholder="What do you want to remember?" />
    </View>
  );
}
