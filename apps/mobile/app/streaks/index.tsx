import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Pip } from '@/components/Pip';
import { Rings } from '@/components/Rings';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { PlanIcon } from '@/features/plan/Icons';
import { SwitchRow } from '@/features/notifications/Rows';
import { todayIso } from '@/features/calendar/schedule';
import { useSession } from '@/features/session/SessionProvider';
import { useStreak, useStreakActions } from '@/features/streaks/hooks';
import { ACTIVITIES, GRACE_OPTIONS, SNAP_STYLE, bigNumber, bigUnit, bothAllows, cells, graceLine, isPaused, isSnapStyle, pauseFor, phaseOf, runLine, toggled, todayLine, turnLine, withBoth, type Activity, type StreakStatus } from '@/features/streaks/state';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';

/** Streaks, off until both of you turn them on. What counts is your choice, a quiet spell pauses the run, and the best is never taken away. */
export default function Streaks() {
  const router = useRouter();
  const { c, space, dark } = useTheme();
  const { space: mySpace, session } = useSession();
  const q = useStreak(mySpace?.id);
  const act = useStreakActions(mySpace?.id, session?.user.id);
  const [error, setError] = useState<string | null>(null);
  const today = todayIso();
  const partner = mySpace?.partnerNickname ?? mySpace?.partnerName ?? 'Your partner';
  const s = q.data ?? null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); } catch (e) { setError(dbMessage(e as never)); } };
  const busy = act.optin.isPending || act.settings.isPending;
  const save = (patch: Partial<Pick<StreakStatus, 'counts' | 'grace_days' | 'needs_both' | 'paused_from' | 'paused_until'>>) => {
    if (!s) return;
    void run(() => act.settings.mutateAsync({ counts: s.counts, grace_days: s.grace_days, needs_both: s.needs_both, paused_from: s.paused_from, paused_until: s.paused_until, ...patch }));
  };

  const band = <Band title="Streaks" onBack={back} lead="You both opt in, either of you can stop it, and a missed day costs nothing." />;

  if (q.isPending) return <Screen band={band}>{null}</Screen>;
  const phase = s ? phaseOf(s) : 'off';
  const paused = !!s && isPaused(s, today);

  return (
    <Screen band={band}>
      {q.isError || !s ? <Notice>This could not load. Check your connection and open it again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      {s && phase === 'off' ? (
        <View style={{ gap: space[3] }}>
          <Cell ring cut={40} radius={30} padding={22} style={{ minHeight: 210, justifyContent: 'space-between', gap: space[5] }}>
            <Rings color={c.textPrimary} opacity={0.08} step={44} rings={5} />
            <Pip w={52} fill={dark ? c.roseFill : INK} cut={15} r={15}><PlanIcon name="spark" color={dark ? c.roseOnFill : '#F6EDE7'} size={26} /></Pip>
            <View style={{ gap: 6 }}>
              <Display size={24} accessibilityRole="text">Counting days is optional</Display>
              <Text tone="textSecondary">{s.partner ? `${partner} has turned it on. Turn it on too and it starts counting. A missed day never counts against you.` : `Turn it on and ${partner} is asked nothing. It only starts once ${partner} turns it on as well. A missed day never counts against you.`}</Text>
            </View>
          </Cell>
          <Card padding={0} style={{ borderRadius: 22 }}>
            <SwitchRow label="Show streaks" hint="Turn it on for me" value={false} disabled={busy} onChange={() => { void run(() => act.optin.mutateAsync(true)); }} />
          </Card>
        </View>
      ) : null}

      {s && phase === 'waiting' ? (
        <Card shape="tile" padding={22} style={{ gap: space[3] }}>
          <Display size={28} accessibilityRole="text">{`Waiting for ${partner}`}</Display>
          <Text tone="textSecondary">You have turned it on. Nothing counts until {partner} does too, and Klin does not remind them.</Text>
          <Button label="Turn it off" kind="secondary" busy={busy} onPress={() => { void run(() => act.optin.mutateAsync(false)); }} />
        </Card>
      ) : null}

      {s && phase === 'running' ? (
        <Cell fill="#FBEFE8" ring={false} cut={40} radius={30} padding={22} label={`${bigNumber(s)} ${bigUnit(s)}. ${runLine(s, today)} ${todayLine(s)}`}
          washes={[{ x: 0.12, y: 0.06, rx: 0.7, ry: 0.9, color: '#F4B8C5' }, { x: 0.96, y: 1, rx: 0.6, ry: 0.9, color: '#E9A77E' }]} style={{ gap: space[4] }}>
          <View>
            <Display size={84} accessibilityRole="text" style={{ color: INK }}>{bigNumber(s)}</Display>
            <Text variant="body" style={{ color: '#3B363E' }}>{bigUnit(s)}</Text>
          </View>
          <Text style={{ color: INK }}>{runLine(s, today)} {paused ? '' : todayLine(s)}</Text>
          {!paused && turnLine(s, partner) ? <Text variant="bodyStrong" style={{ color: INK }}>{turnLine(s, partner)}</Text> : null}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {cells(s.recent, today).map((d) => <Pip key={d.day} w={30} h={26} cut={9} r={6} fill={d.on ? '#17151C' : 'rgba(23,21,28,0.12)'} />)}
          </View>
        </Cell>
      ) : null}

      {s && phase !== 'off' ? (
        <>
          <View style={{ gap: space[3] }}>
            <Display size={26} accessibilityRole="header">Who has to show up</Display>
            <Segmented label="Who has to show up each day" value={s.needs_both ? 'both' : 'either'} onChange={(v) => save(v === 'both' ? { needs_both: true, counts: withBoth(s.counts as Activity[], true) } : { needs_both: false })}
              options={[{ value: 'either', label: 'Either of us' }, { value: 'both', label: 'Both of us' }]} />
            <Text variant="small" tone="textSecondary">
              {s.needs_both ? `Each of you has to do one of these. You can see whether ${partner} has, and they can see you. Mood is left out.` : 'Either of you doing one of these is enough. Klin never says who.'}
            </Text>
            {isSnapStyle(s) ? null : <Button label="Like Snapchat: a photo or video each, every day" kind="secondary" busy={busy} onPress={() => save(SNAP_STYLE)} />}
          </View>

          <View style={{ gap: space[3] }}>
            <Display size={26} accessibilityRole="header">What counts</Display>
            <Card padding={0}>
              {ACTIVITIES.map((a, i) => {
                const on = s.counts.includes(a.value);
                const locked = s.needs_both && !bothAllows(a.value);
                return (
                  <Pressable key={a.value} accessibilityRole="checkbox" accessibilityLabel={a.label} accessibilityHint={locked ? 'Not available while both of you have to show up' : a.hint} accessibilityState={{ checked: on, disabled: busy || locked }} disabled={busy || locked}
                    onPress={() => save({ counts: toggled(s.counts as Activity[], a.value) })}
                    style={{ minHeight: 64, opacity: locked ? 0.45 : 1, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingLeft: space[2], paddingRight: space[4], borderBottomWidth: i === ACTIVITIES.length - 1 ? 0 : 1, borderBottomColor: c.borderSubtle }}>
                    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <Pip w={32} fill={on ? c.roseFill : c.bgRaised} ring={on ? c.terracottaFill : c.borderStrong} cut={10} r={7}>{on ? <Glyph name="check" color={c.roseOnFill} size={16} /> : null}</Pip>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong">{a.label}</Text>
                      <Text variant="caption" tone="textSecondary">{locked ? 'Private, so not available when both of you have to show up.' : a.hint}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          </View>

          <View style={{ gap: space[3] }}>
            <Display size={26} accessibilityRole="header">Quiet days</Display>
            <Segmented label="Quiet days that will not end the run" value={String(s.grace_days)} onChange={(v) => save({ grace_days: Number(v) })} options={GRACE_OPTIONS} />
            <Text variant="small" tone="textSecondary">{graceLine(s.grace_days)}</Text>
          </View>

          <View style={{ gap: space[3] }}>
            <Display size={26} accessibilityRole="header">Take a break</Display>
            {paused ? (
              <>
                <Text tone="textSecondary">On pause until {s.paused_until}. The days in the pause are forgiven, and the run carries on after it.</Text>
                <Button label="End the pause" kind="secondary" busy={busy} onPress={() => save({ paused_from: null, paused_until: null })} />
              </>
            ) : (
              <>
                <Text tone="textSecondary">Away, busy, or just not feeling it? Pause for a while. The days in the pause are forgiven.</Text>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <View style={{ flex: 1 }}><Button label="A week" kind="secondary" busy={busy} onPress={() => save(pauseFor(today, 7))} /></View>
                  <View style={{ flex: 1 }}><Button label="Two weeks" kind="secondary" busy={busy} onPress={() => save(pauseFor(today, 14))} /></View>
                </View>
              </>
            )}
          </View>

          <Button label="Turn streaks off for me" kind="quiet" busy={busy} onPress={() => { void run(() => act.optin.mutateAsync(false)); }} />
          <Text variant="small" tone="textSecondary">Turning it off hides streaks for both of you. Your best run is worked out from what you did, so it is still there if you turn it back on.</Text>
        </>
      ) : null}
    </Screen>
  );
}
