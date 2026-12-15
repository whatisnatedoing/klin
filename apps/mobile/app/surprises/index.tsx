import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Field } from '@/components/Field';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Rings } from '@/components/Rings';
import { RoundButton } from '@/components/RoundButton';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { PlanIcon } from '@/features/plan/Icons';
import { useSession } from '@/features/session/SessionProvider';
import { useSurpriseActions, useSurprises } from '@/features/surprises/hooks';
import { BODY_MAX, bodyProblem, choicesFor, forMe, lineFor, parseWhen, promise, sent, waiting, type Surprise } from '@/features/surprises/state';
import { dbMessage } from '@/lib/errors';
import { textStyle, useTheme } from '@/lib/theme';

type When = 'evening' | 'morning' | 'week' | 'custom';

export default function Surprises() {
  const router = useRouter();
  const { c, space, radius, dark } = useTheme();
  const { session, space: mySpace } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mySpace?.partnerNickname ?? mySpace?.partnerName ?? 'your partner';
  const q = useSurprises(!!session);
  const act = useSurpriseActions();

  const [now, setNow] = useState(() => new Date());
  useEffect(() => { setNow(new Date()); }, [q.dataUpdatedAt]);
  const [body, setBody] = useState('');
  const [mine, setMine] = useState(false);
  const [when, setWhen] = useState<When>('morning');
  const [d, setD] = useState(''), [m, setM] = useState(''), [y, setY] = useState(''), [h, setH] = useState('9'), [mi, setMi] = useState('00');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);

  const rows = q.data ?? [];
  const choices = choicesFor(now);
  const active = mySpace?.status === 'active';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));

  const leave = async () => {
    if (!mySpace) return;
    const problem = bodyProblem(body);
    if (problem) return setError(problem);
    let at: Date | undefined;
    if (when === 'custom') {
      const r = parseWhen(d, m, y, h, mi, new Date());
      if (!r.ok) return setError(r.message);
      at = r.at;
    } else at = choicesFor(new Date()).find((x) => x.key === when)?.at ?? choicesFor(new Date())[0]?.at;
    if (!at) return setError('Pick a time first.');
    setError(null); setDone(null);
    try {
      await act.schedule.mutateAsync({ relationshipId: mySpace.id, forMe: mine, body, at });
      setBody(''); setDone(promise(mine, partner, at)); setComposing(false);
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const remove = async (id: string) => { try { await act.remove.mutateAsync(id); } catch (e) { setError(dbMessage(e as never)); } };

  const chip = (key: When, label: string) => {
    const on = when === key;
    return (
      <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { setError(null); setWhen(key); }}
        style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? c.actionPrimaryBg : c.borderSubtle, backgroundColor: on ? c.actionPrimaryBg : c.bgRaised }}>
        <Text variant="small" style={{ fontFamily: 'DMSans_500Medium', color: on ? c.actionPrimaryText : c.textPrimary }}>{label}</Text>
      </Pressable>
    );
  };
  const item = (s: Surprise, canRemove: boolean) => (
    <Card key={s.id} padding={16} label={`${lineFor(s, meId, partner)}. ${s.body}`}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text>{s.body}</Text>
          <Text variant="caption" tone="textSecondary">{lineFor(s, meId, partner)}</Text>
        </View>
        {canRemove ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Take it back" accessibilityHint="Deletes it so it is never sent" onPress={() => { void remove(s.id); }} hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name="close" color={c.textSecondary} size={18} />
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
  const cell = (s: Surprise, kind: 'waiting' | 'arrived') => {
    const line = lineFor(s, meId, partner);
    const ink = kind === 'waiting';
    const fg = ink ? '#F6EDE7' : '#17151C';
    return (
      <Cell key={s.id} fill={ink ? (dark ? '#221F28' : '#1E1B24') : c.terracottaFill} ring={ink && dark} cut={34} radius={28} padding={18} label={`${line}. ${s.body}`} style={{ minHeight: 130, justifyContent: 'space-between', gap: space[5] }}>
        <Rings color={ink ? '#F6EDE7' : '#17151C'} opacity={ink ? 0.12 : 0.1} step={44} rings={5} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {ink ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: c.roseFill }}>
              <Glyph name="lock" color={c.roseOnFill} size={16} />
              <Text variant="small" style={{ color: c.roseOnFill }}>Only you can see this</Text>
            </View>
          ) : <PlanIcon name="gift" color={fg} size={22} />}
          {ink || s.author_id === meId ? (
            <RoundButton label="Take it back" kind={ink ? 'glass' : 'quiet'} size={44} onPress={() => { void remove(s.id); }} style={{ marginRight: -8, marginTop: -6 }}>{() => <Glyph name="close" color={fg} size={18} />}</RoundButton>
          ) : null}
        </View>
        <View style={{ gap: 2 }}>
          <Display size={24} soft accessibilityRole="text" selectable style={{ color: fg, lineHeight: 30 }}>{s.body}</Display>
          <Text variant="small" style={{ color: ink ? 'rgba(246,237,231,0.7)' : '#17151C' }}>{line}</Text>
        </View>
      </Cell>
    );
  };
  const section = (title: string, list: Surprise[], render: (s: Surprise) => ReactNode) => list.length === 0 ? null : (
    <View key={title} style={{ gap: space[2] }}>
      <Display size={24} accessibilityRole="header" style={{ marginBottom: space[1] }}>{title}</Display>
      {list.map(render)}
    </View>
  );
  const arrived = forMe(rows, meId, now);
  const waits = waiting(rows, meId, now);
  const gone = sent(rows, meId, now);
  const add = () => { setDone(null); setComposing(true); };

  return (
    <Screen band={<Band title="Surprises" lead="Hidden until the day." onBack={back} right={<RoundButton label="Plan a surprise" kind="glass" size={44} onPress={add}>{(col) => <Glyph name="plus" color={col} size={20} />}</RoundButton>} />} footer={composing ? undefined : <Button label="Plan a surprise" arrow onPress={add} />}>
      {q.isError ? <Notice>Your surprises could not load. Check your connection and open this again.</Notice> : null}
      {!active ? <Notice>{`Surprises for ${partner} need the two of you to be together in Klin. You can still set a reminder for yourself.`}</Notice> : null}
      {done && !composing ? <Text variant="small" tone="statusSuccessText" accessibilityLiveRegion="polite">{done}</Text> : null}

      {composing ? (
        <>
      <Card padding={16} label="Plan a surprise">
      <View style={{ gap: space[4] }}>
        <Segmented label="Who is it for" value={mine ? 'me' : 'them'} onChange={(v) => { setMine(v === 'me'); setDone(null); }}
          options={[{ value: 'them', label: active ? partner : 'Partner' }, { value: 'me', label: 'Me, a reminder' }]} />
        <Field label={mine ? 'What should Klin remind you of?' : `What do you want ${partner} to find?`} value={body} onChangeText={(v) => { setError(null); setDone(null); setBody(v); }}
          multiline maxLength={BODY_MAX + 40} autoCapitalize="sentences" placeholder={mine ? 'Call the plumber' : 'Look in your coat pocket'} style={{ ...textStyle('body'), minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }} />
        <View accessibilityRole="radiogroup" accessibilityLabel="When" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {choices.map((x) => chip(x.key, x.label))}
          {chip('custom', 'Pick a day')}
        </View>
        {when === 'custom' ? (
          <View style={{ gap: space[2] }}>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <View style={{ flex: 1 }}><Field label="Day" value={d} onChangeText={(v) => { setError(null); setD(v); }} keyboardType="number-pad" maxLength={2} placeholder="14" /></View>
              <View style={{ flex: 1 }}><Field label="Month" value={m} onChangeText={(v) => { setError(null); setM(v); }} keyboardType="number-pad" maxLength={2} placeholder="02" /></View>
              <View style={{ flex: 1.4 }}><Field label="Year" value={y} onChangeText={(v) => { setError(null); setY(v); }} keyboardType="number-pad" maxLength={4} placeholder="2027" /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <View style={{ flex: 1 }}><Field label="Hour" value={h} onChangeText={(v) => { setError(null); setH(v); }} keyboardType="number-pad" maxLength={2} placeholder="9" /></View>
              <View style={{ flex: 1 }}><Field label="Minute" value={mi} onChangeText={(v) => { setError(null); setMi(v); }} keyboardType="number-pad" maxLength={2} placeholder="00" /></View>
              <View style={{ flex: 1.4 }} />
            </View>
            <Text variant="small" tone="textSecondary">24-hour time, in your phone’s time zone.</Text>
          </View>
        ) : null}
        {error ? <Notice>{error}</Notice> : null}
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <Button label={mine ? 'Remind me' : 'Leave it'} onPress={() => { void leave(); }} busy={act.schedule.isPending} disabled={body.trim().length === 0 || (!mine && !active)} />
          <Button label="Cancel" kind="quiet" onPress={() => { setComposing(false); setError(null); }} disabled={act.schedule.isPending} />
        </View>
      </View>
      </Card>
        </>
      ) : null}

      {!composing && !q.isPending && !q.isError && rows.length === 0 ? (
        <Card padding={24} label="Nothing planned yet">
          <Text variant="title3">Nothing planned yet</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>Leave a note for {partner} to find on the day, or a reminder for yourself.</Text>
        </Card>
      ) : null}

      {section('For you', arrived, (s) => cell(s, 'arrived'))}
      {section('Waiting', waits, (s) => cell(s, 'waiting'))}
      {section('Sent', gone, (s) => item(s, false))}
    </Screen>
  );
}
