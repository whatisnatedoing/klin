import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Rings } from '@/components/Rings';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Explainer } from '@/features/location/Explainer';
import { PartnerMap, mapAvailable } from '@/features/location/PartnerMap';
import { useAsk, useLocationStatus, usePartnerPosition, useRespond, useSwitch, useWithdraw } from '@/features/location/hooks';
import { askForPermission, publishNow } from '@/features/location/phone';
import { apartText, deriveState, isStale, metresBetween, stateCopy, updatedText } from '@/features/location/state';
import type { LocationReply, OwnPosition } from '@/features/location/types';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const CREAM = '#F6EDE7';
const MUTED = '#BDB4B8';

/** Why a request or a switch did not go through, in words. */
function reasonText(reply: LocationReply | null, name: string): string | null {
  switch (reply?.reason) {
    case 'partner_asked': return `${name} has already asked you. Answer their request below.`;
    case 'declined_recently': return `${name} said not now. You can ask again tomorrow.`;
    case 'no_request': return 'That request is no longer there.';
    default: return null;
  }
}

/** Where we are: the two of you on one map, only while you both say yes. Foreground only, latest position only. */
export default function Where() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mySpace } = useSession();
  const active = mySpace?.status === 'active';
  const name = mySpace?.partnerNickname ?? mySpace?.partnerName ?? 'Your partner';
  const status = useLocationStatus(active);
  const state = deriveState(status.data);
  const partner = usePartnerPosition(state === 'live');
  const ask = useAsk(); const respond = useRespond(); const sw = useSwitch(); const withdraw = useWithdraw();
  const busy = ask.isPending || respond.isPending || sw.isPending || withdraw.isPending;
  const [notice, setNotice] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);
  const [me, setMe] = useState<OwnPosition | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  // Opening the map while you are both sharing sends your position straight away, so your partner is not looking at an old one.
  useEffect(() => { if (state === 'live') void publishNow().then((p) => { if (p) setMe(p); }); else setMe(null); }, [state]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/distance'));
  const run = async (go: () => Promise<LocationReply | null>) => {
    setNotice(null);
    try { setNotice(reasonText(await go(), name)); } catch (e) { setNotice(dbMessage(e as { message?: string })); }
  };
  // The system asks first. If the answer is no, nothing is recorded and nothing is asked of your partner.
  const permitted = async () => {
    setNeedsSettings(false);
    if ((await askForPermission()) === 'granted') return true;
    setNeedsSettings(true);
    setNotice('Klin needs your location while you use it. Allow it in Settings, then try again.');
    return false;
  };
  const onAsk = () => { void (async () => { if (await permitted()) await run(() => ask.mutateAsync()); })(); };
  const onAnswer = (yes: boolean) => { void (async () => { if (!yes || (await permitted())) await run(() => respond.mutateAsync(yes)); })(); };
  const onStart = () => { void (async () => {
    if (!(await permitted())) return;
    await run(async () => {
      const r = await sw.mutateAsync(true);
      return r?.reason === 'ask_first' ? ask.mutateAsync() : r;
    });
  })(); };
  const onStop = () => { setMe(null); void run(() => sw.mutateAsync(false)); };
  const onWithdraw = () => { setMe(null); void run(async () => { await withdraw.mutateAsync(); return null; }); };

  const copy = stateCopy(state, name);
  const mine = status.data?.i_share === true;
  const pos = partner.data && !isStale(partner.data.updated_at, now) ? partner.data : null;
  const updated = pos ? updatedText(pos.updated_at, now) : null;
  const apart = pos && me ? apartText(metresBetween(me, { lat: pos.lat, lng: pos.lng })) : null;

  return (
    <Screen band={<Band title="Where we are" lead="Only the two of you, and only when you both say yes." onBack={back} />}>
      {notice ? <Notice>{notice}</Notice> : null}
      {needsSettings ? <Button label="Open Settings" kind="secondary" onPress={() => { void Linking.openSettings(); }} /> : null}
      {status.isError ? <Notice>{dbMessage(status.error as { message?: string })}</Notice> : null}

      {state === 'live' ? (
        <View style={{ gap: space[3] }}>
          {pos && mapAvailable() ? <PartnerMap partner={pos} me={me} name={name} /> : null}
          <Cell fill="#1E1B24" ring={false} cut={34} radius={28} padding={18} label={pos ? `${name}. ${updated ?? ''}. ${apart ?? ''}` : `${name} has no recent position`} style={{ minHeight: 110, justifyContent: 'center' }}>
            <Rings color={CREAM} opacity={0.1} step={44} rings={5} />
            {pos ? (
              <View style={{ gap: space[1], paddingVertical: space[2] }}>
                <Text variant="caption" style={{ color: MUTED }}>{name}</Text>
                <Display size={28} accessibilityRole="text" style={{ color: CREAM }}>{updated}</Display>
                {apart ? <Text variant="small" style={{ color: CREAM }}>{apart}</Text> : null}
                {!mapAvailable() ? <Text variant="small" style={{ color: MUTED }}>The map is not set up in this build, so this shows the distance only.</Text> : null}
              </View>
            ) : (
              <View style={{ gap: space[1], paddingVertical: space[2] }}>
                <Display size={24} accessibilityRole="text" style={{ color: CREAM, lineHeight: 30 }}>No recent position from {name}</Display>
                <Text variant="small" style={{ color: MUTED }}>It appears as soon as their phone updates. That happens while Klin is open.</Text>
              </View>
            )}
          </Cell>
          <Text variant="small" tone="textSecondary" style={{ paddingHorizontal: space[1] }}>Your position is sent about once a minute while Klin is open. Nothing is sent in the background.</Text>
        </View>
      ) : (
        <View style={{ gap: space[2] }}>
          <Display size={28} accessibilityRole="header">{copy.title}</Display>
          <Text tone="textSecondary">{copy.body}</Text>
        </View>
      )}

      {state === 'off' || state === 'declined' || state === 'asked' ? <Explainer /> : null}

      {state === 'off' || state === 'declined' ? <Button label={`Ask ${name} to share`} arrow busy={ask.isPending} disabled={busy} onPress={onAsk} /> : null}
      {state === 'asked' ? (
        <View style={{ gap: space[2] }}>
          <Button label="Agree and share" arrow busy={respond.isPending} disabled={busy} onPress={() => onAnswer(true)} />
          <Button label="Not now" kind="secondary" disabled={busy} onPress={() => onAnswer(false)} />
        </View>
      ) : null}
      {state === 'paused' ? <Button label="Start sharing again" arrow busy={sw.isPending} disabled={busy} onPress={onStart} /> : null}
      {state === 'partner_off' ? <Button label={`Ask ${name} to share`} kind="secondary" busy={ask.isPending} disabled={busy} onPress={onAsk} /> : null}
      {mine ? <Button label="Stop sharing" kind="secondary" busy={sw.isPending} disabled={busy} onPress={onStop} /> : null}
      {status.data?.consent ? <Button label="Withdraw my consent" kind="quiet" disabled={busy} onPress={onWithdraw} accessibilityHint="Stops sharing and deletes your stored position" /> : null}
    </Screen>
  );
}
