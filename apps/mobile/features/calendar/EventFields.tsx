import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import type { CalendarEventRow, EventKind, EventRepeat, EventVisibility } from '@klin/types';
import { Field } from '@/components/Field';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import type { EventFields } from './api';
import { deviceZone, eventProblem, KIND_LABEL, KINDS, REPEAT_LABEL, remindChoices, remindValue, todayIso, toDate, toTime, parts } from './schedule';

const trim = (v: string) => v.trim().replace(/\r\n/g, '\n');
const orNull = (v: string) => (trim(v) ? trim(v) : null);
const clock = (t: string | null) => { const [h, m] = (t ?? '').split(':'); return { h: h ? String(Number(h)) : '', m: m ?? '' }; };

/** The form state for adding or editing an event. `day` pre-fills the date for a new one. */
export function useEventFields(initial?: CalendarEventRow, day?: string, startTitle?: string) {
  const start = initial?.starts_on ?? day ?? todayIso();
  const [sy, sm, sd] = parts(start);
  const [ey, em, ed] = parts(initial?.ends_on ?? start);
  const st = clock(initial?.start_time ?? null), et = clock(initial?.end_time ?? null);
  const [title, setTitle] = useState(initial?.title ?? startTitle ?? '');
  const [kind, setKind] = useState<EventKind>(initial?.kind ?? 'date_night');
  const [visibility, setVisibility] = useState<EventVisibility>(initial?.visibility ?? 'shared');
  const [allDay, setAllDay] = useState(initial?.all_day ?? true);
  const [d, setD] = useState(String(sd)), [m, setM] = useState(String(sm)), [y, setY] = useState(String(sy));
  const [multi, setMulti] = useState(!!initial && initial.ends_on !== initial.starts_on);
  const [ed2, setEd] = useState(String(ed)), [em2, setEm] = useState(String(em)), [ey2, setEy] = useState(String(ey));
  const [sh, setSh] = useState(st.h), [smin, setSmin] = useState(st.m);
  const [eh, setEh] = useState(et.h), [emin, setEmin] = useState(et.m);
  const [repeat, setRepeat] = useState<EventRepeat | 'none'>(initial?.recurrence ?? 'none');
  const [remind, setRemind] = useState<string>(initial?.remind_before_minutes == null ? 'none' : String(initial.remind_before_minutes));
  const [location, setLocation] = useState(initial?.location ?? '');
  const [notes, setNotes] = useState(initial?.description ?? '');

  /** The values ready to save, or a message in words. */
  const check = (zone: string = initial?.timezone ?? deviceZone()): { ok: true; value: EventFields } | { ok: false; message: string } => {
    const startsOn = toDate(d, m, y);
    if (!startsOn) return { ok: false, message: 'Enter a real date, like 14 / 02 / 2027.' };
    const endsOn = allDay && multi ? toDate(ed2, em2, ey2) : startsOn;
    if (!endsOn) return { ok: false, message: 'Enter a real end date, like 21 / 02 / 2027.' };
    let startTime: string | null = null, endTime: string | null = null;
    if (!allDay) {
      startTime = toTime(sh, smin);
      if (!startTime) return { ok: false, message: 'Enter the time it starts as hours and minutes, like 19 and 30.' };
      if (eh.trim() !== '' || emin.trim() !== '') {
        endTime = toTime(eh, emin);
        if (!endTime) return { ok: false, message: 'Enter the end time as hours and minutes, or leave both blank.' };
      }
    }
    const rep = repeat === 'none' ? null : repeat;
    const problem = eventProblem({ title, description: notes, location, allDay, startsOn, endsOn, startTime, endTime, repeat: rep });
    if (problem) return { ok: false, message: problem };
    const remindMinutes = remindValue(remind === 'none' ? null : Number(remind), allDay);
    return { ok: true, value: { visibility, kind, title: trim(title), description: orNull(notes), location: orNull(location), allDay, startsOn, endsOn, startTime, endTime, timezone: zone, repeat: rep, remind: remindMinutes } };
  };

  return { title, setTitle, kind, setKind, visibility, setVisibility, allDay, setAllDay, d, setD, m, setM, y, setY, multi, setMulti, ed: ed2, setEd, em: em2, setEm, ey: ey2, setEy,
    sh, setSh, smin, setSmin, eh, setEh, emin, setEmin, repeat, setRepeat, remind, setRemind, location, setLocation, notes, setNotes, check };
}

/** A row of single-choice pills that wraps: the chosen one is filled Ink, the others sit on paper. */
function Choice<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; disabled?: boolean }) {
  const { c, radius, space } = useTheme();
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="bodyStrong">{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(o.value)}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: on ? 0 : 1, borderColor: c.borderStrong, backgroundColor: on ? c.actionPrimaryBg : c.bgRaised, opacity: disabled ? 0.5 : 1 }}>
              <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function EventFields({ f, onEdit, canChangeVisibility = true }: { f: ReturnType<typeof useEventFields>; onEdit: () => void; canChangeVisibility?: boolean }) {
  const { c, space } = useTheme();
  const digits = (set: (v: string) => void, max: number) => (v: string) => { onEdit(); set(v.replace(/\D/g, '').slice(0, max)); };
  const text = (set: (v: string) => void) => (v: string) => { onEdit(); set(v); };
  const row = (children: React.ReactNode) => <View style={{ flexDirection: 'row', gap: space[3] }}>{children}</View>;
  const cell = (flex: number, node: React.ReactNode) => <View style={{ flex }}>{node}</View>;
  const current = f.remind === 'none' ? null : Number(f.remind);

  return (
    <View style={{ gap: space[5] }}>
      <Field label="Title" value={f.title} onChangeText={text(f.setTitle)} autoCapitalize="sentences" maxLength={120} placeholder="Dinner at Nkoyo" />

      <Pressable accessibilityRole="switch" accessibilityState={{ checked: f.allDay }} accessibilityLabel="All day" onPress={() => { onEdit(); f.setAllDay(!f.allDay); }}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text>All day</Text>
        <Switch value={f.allDay} onValueChange={(v) => { onEdit(); f.setAllDay(v); }} trackColor={{ true: c.sageFill, false: c.borderStrong }} thumbColor={c.bgCanvas} accessibilityElementsHidden importantForAccessibility="no" />
      </Pressable>

      <View style={{ gap: space[2] }}>
        <Text variant="small" tone="textSecondary">{f.allDay && f.multi ? 'Starts' : 'Date'}</Text>
        {row(<>
          {cell(1, <Field label="Day" value={f.d} onChangeText={digits(f.setD, 2)} keyboardType="number-pad" maxLength={2} placeholder="DD" />)}
          {cell(1, <Field label="Month" value={f.m} onChangeText={digits(f.setM, 2)} keyboardType="number-pad" maxLength={2} placeholder="MM" />)}
          {cell(1.4, <Field label="Year" value={f.y} onChangeText={digits(f.setY, 4)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" />)}
        </>)}
      </View>

      {f.allDay ? (
        <View style={{ gap: space[2] }}>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: f.multi }} accessibilityLabel="Lasts more than one day" onPress={() => { onEdit(); f.setMulti(!f.multi); }}
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text>Lasts more than one day</Text>
            <Switch value={f.multi} onValueChange={(v) => { onEdit(); f.setMulti(v); }} trackColor={{ true: c.sageFill, false: c.borderStrong }} thumbColor={c.bgCanvas} accessibilityElementsHidden importantForAccessibility="no" />
          </Pressable>
          {f.multi ? (
            <>
              <Text variant="small" tone="textSecondary">Ends</Text>
              {row(<>
                {cell(1, <Field label="Day" value={f.ed} onChangeText={digits(f.setEd, 2)} keyboardType="number-pad" maxLength={2} placeholder="DD" />)}
                {cell(1, <Field label="Month" value={f.em} onChangeText={digits(f.setEm, 2)} keyboardType="number-pad" maxLength={2} placeholder="MM" />)}
                {cell(1.4, <Field label="Year" value={f.ey} onChangeText={digits(f.setEy, 4)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" />)}
              </>)}
            </>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: space[3] }}>
          <Text variant="small" tone="textSecondary">Starts at (24-hour clock)</Text>
          {row(<>
            {cell(1, <Field label="Hour" value={f.sh} onChangeText={digits(f.setSh, 2)} keyboardType="number-pad" maxLength={2} placeholder="19" />)}
            {cell(1, <Field label="Minute" value={f.smin} onChangeText={digits(f.setSmin, 2)} keyboardType="number-pad" maxLength={2} placeholder="30" />)}
          </>)}
          <Text variant="small" tone="textSecondary">Ends at (optional)</Text>
          {row(<>
            {cell(1, <Field label="Hour" value={f.eh} onChangeText={digits(f.setEh, 2)} keyboardType="number-pad" maxLength={2} placeholder="21" />)}
            {cell(1, <Field label="Minute" value={f.emin} onChangeText={digits(f.setEmin, 2)} keyboardType="number-pad" maxLength={2} placeholder="00" />)}
          </>)}
        </View>
      )}

      <View style={{ gap: space[2] }}>
        <Choice label="Who can see it" options={[{ value: 'shared', label: 'Both of us' }, { value: 'private', label: 'Only me' }]} value={f.visibility} onChange={(v) => { onEdit(); f.setVisibility(v); }} disabled={!canChangeVisibility} />
        <Text variant="small" tone="textTertiary">{!canChangeVisibility ? 'Only the person who added it can change this.' : f.visibility === 'private' ? 'Your partner will not see this, and will not know it exists.' : 'Your partner sees it, can edit it and can answer.'}</Text>
      </View>
      <Choice label="What kind" options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} value={f.kind} onChange={(v) => { onEdit(); f.setKind(v); }} />

      <View style={{ gap: space[2] }}>
        <Choice label="Repeats" options={(['none', 'weekly', 'monthly', 'yearly'] as const).map((r) => ({ value: r, label: REPEAT_LABEL[r] }))} value={f.repeat} onChange={(v) => { onEdit(); f.setRepeat(v); }} disabled={f.allDay && f.multi} />
        {f.allDay && f.multi ? <Text variant="small" tone="textTertiary">Only one-day events can repeat.</Text> : f.repeat !== 'none' ? <Text variant="small" tone="textTertiary">Changes and deleting apply to every repeat.</Text> : null}
      </View>

      <View style={{ gap: space[2] }}>
        <Choice label="Remind us" options={remindChoices(f.allDay, current)} value={remindValue(current, f.allDay) === null ? 'none' : f.remind} onChange={(v) => { onEdit(); f.setRemind(v); }} />
        <Text variant="small" tone="textTertiary">{f.visibility === 'private' ? 'Only you get the reminder.' : 'Both of you get the reminder.'} It comes as a notification, on each phone that has notifications turned on.</Text>
      </View>

      <Field label="Place (optional)" value={f.location} onChangeText={text(f.setLocation)} autoCapitalize="words" maxLength={120} />
      <Field label="Notes (optional)" value={f.notes} onChangeText={text(f.setNotes)} autoCapitalize="sentences" multiline textAlignVertical="top" style={{ minHeight: 96, paddingTop: space[3] }} maxLength={2000} />
    </View>
  );
}
