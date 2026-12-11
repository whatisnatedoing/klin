import { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { answerCall, endCall, fetchRoomToken, missCall } from '@/features/calls/api';
import { callsSupported, joinRoom, loadKit, type Joined } from '@/features/calls/engine';
import { useCall, useNow } from '@/features/calls/hooks';
import { NEEDS_BUILD, RING_GIVE_UP_MS, clock, effectiveStatus, overWords, phaseOf, talkSeconds } from '@/features/calls/state';
import { useRoomView } from '@/features/calls/useRoomView';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

const INK = '#17151C';
/** If the other person is not in the room for this long while a call is going, their phone has gone: hang up. */
const GONE_MS = 25_000;

/** One screen for a call from first ring to hang up: calling, incoming, connecting, talking, over. */
export default function CallScreen() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const callId = String(id);
  const { session, space: mine } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mine?.partnerNickname || mine?.partnerName || 'Your partner';
  const { data: call, isPending } = useCall(callId, mine?.id);
  const supported = callsSupported();

  const [joined, setJoined] = useState<Joined | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [Video, setVideo] = useState<typeof import('@livekit/react-native').VideoTrack | null>(null);
  const joining = useRef(false);
  const gave = useRef(false);
  const goneSince = useRef<number | null>(null);

  const live = !!call && (call.status === 'ringing' || call.status === 'answered');
  const now = useNow(live);
  const view = useRoomView(joined?.room ?? null);
  const phase = call ? phaseOf(call, meId, now, !!joined) : 'over';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/chat'));

  // Join the room once the call is answered.
  useEffect(() => {
    if (!call || call.status !== 'answered' || joined || joining.current || !supported) return;
    joining.current = true;
    void (async () => {
      const t = await fetchRoomToken(call.id);
      if ('error' in t) { setProblem(t.error === 'not_set_up' ? 'Calls are not set up on the server yet.' : 'The call could not connect. Try again.'); await endCall(call.id); return; }
      const j = await joinRoom({ url: t.url, token: t.token, video: t.kind === 'video' });
      if ('error' in j) { setProblem(j.error === 'permission' ? 'Allow the microphone (and camera for video) in Settings, then call again.' : 'The call could not connect. Try again.'); await endCall(call.id); return; }
      setSpeaker(t.kind === 'video');
      if (t.kind === 'video') void loadKit().then((k) => setVideo(() => k.rn.VideoTrack));
      setJoined(j);
    })().finally(() => { joining.current = false; });
  }, [call, joined, supported]);

  // Leave the room as soon as the call is over, however it ended.
  useEffect(() => {
    if (!joined || live) return;
    void joined.leave().finally(() => setJoined(null));
  }, [joined, live]);
  useEffect(() => () => { void joined?.leave(); }, [joined]);

  // The caller's phone gives up ringing after about 40 seconds.
  useEffect(() => {
    if (!call || gave.current || phase !== 'calling' || now - Date.parse(call.created_at) < RING_GIVE_UP_MS) return;
    gave.current = true;
    void missCall(call.id);
  }, [call, phase, now]);

  // The other person has dropped out of the room: hang up after a while.
  useEffect(() => {
    if (!joined || phase !== 'live') { goneSince.current = null; return; }
    if (view.remoteHere) { goneSince.current = null; return; }
    goneSince.current ??= Date.now();
    if (Date.now() - goneSince.current >= GONE_MS && call) void endCall(call.id);
  }, [joined, phase, view.remoteHere, now, call]);

  // The back button hangs up instead of leaving a call running behind the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (live && call) { void endCall(call.id); return true; } return false; });
    return () => sub.remove();
  }, [live, call]);

  if (isPending) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bgCanvas }} />;
  if (!call) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bgCanvas, padding: space[5], justifyContent: 'center', gap: space[4] }}><Notice kind="info">This call could not be found.</Notice><Button label="Close" kind="secondary" onPress={close} /></SafeAreaView>;

  const video = call.kind === 'video';
  const fullBleed = video && phase === 'live';
  const bg = fullBleed ? INK : c.bgCanvas;
  const fg = fullBleed ? '#F6EDE7' : c.textPrimary;
  const fgSoft = fullBleed ? 'rgba(246,237,231,0.7)' : c.textSecondary;

  const run = async (f: () => Promise<{ error: unknown }>) => { setBusy(true); setProblem(null); const { error } = await f(); setBusy(false); if (error) setProblem(dbMessage(error as never)); };
  const answer = () => run(async () => { const r = await answerCall(call.id); if (!r.error && r.call && r.call.status !== 'answered') setProblem('That call is over.'); return r; });
  const decline = async () => { await run(() => endCall(call.id)); close(); };
  const hangUp = () => run(() => endCall(call.id));
  const talked = talkSeconds(call, now);
  const status = effectiveStatus(call, now);

  const line = phase === 'calling' ? 'Calling…' : phase === 'incoming' ? (video ? 'Video call' : 'Voice call') : phase === 'connecting' ? 'Connecting…'
    : phase === 'live' ? (view.remoteHere ? clock(talked ?? 0) : 'Waiting for them to join…') : overWords(call, meId, now, partner);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
      {fullBleed && Video ? (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          {view.remoteCamera ? <Video trackRef={view.remoteCamera as never} style={{ flex: 1 }} objectFit="cover" /> : null}
        </View>
      ) : null}
      {fullBleed && Video && view.localCamera ? (
        <View style={{ position: 'absolute', top: 64, right: space[4], width: 96, height: 136, borderRadius: 20, overflow: 'hidden', backgroundColor: INK }}>
          <Video trackRef={view.localCamera as never} style={{ flex: 1 }} objectFit="cover" mirror zOrder={1} />
        </View>
      ) : null}

      <View style={{ flex: 1, padding: space[5], alignItems: 'center' }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: fullBleed ? 'flex-start' : 'center', gap: space[3] }}>
          {fullBleed ? null : <Avatar name={mine?.partnerName} path={mine?.partnerAvatarPath} tone="terracotta" size={112} />}
          <Text variant="title1" style={{ color: fg, fontSize: 30, textAlign: 'center' }} accessibilityRole="header">{partner}</Text>
          <Text style={{ color: fgSoft, textAlign: 'center' }} accessibilityLiveRegion="polite">{line}</Text>
          {phase === 'live' && !view.remoteHere ? null : null}
        </View>

        <View style={{ alignSelf: 'stretch', gap: space[3] }}>
          {!supported && phase !== 'over' ? <Notice kind="info">{NEEDS_BUILD}</Notice> : null}
          {problem ? <Notice>{problem}</Notice> : null}

          {phase === 'incoming' ? (
            <>
              {supported ? <Button label="Answer" arrow onPress={() => { void answer(); }} busy={busy} /> : null}
              <Button label="Decline" kind="danger" onPress={() => { void decline(); }} disabled={busy} />
            </>
          ) : null}

          {phase === 'calling' ? <Button label="Cancel" kind="danger" onPress={() => { void hangUp(); }} busy={busy} /> : null}

          {phase === 'connecting' || phase === 'live' ? (
            <>
              {joined ? (
                <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[4] }}>
                  <RoundButton label={view.micOn ? 'Mute' : 'Unmute'} kind="paper" size={56} onPress={() => { void joined.setMic(!view.micOn); }}>{(col) => <Glyph name={view.micOn ? 'mic' : 'micoff'} color={col} size={24} />}</RoundButton>
                  {video ? <RoundButton label={view.cameraOn ? 'Turn the camera off' : 'Turn the camera on'} kind="paper" size={56} onPress={() => { void joined.setCamera(!view.cameraOn); }}>{(col) => <Glyph name="video" color={col} size={24} />}</RoundButton> : null}
                  {video ? <RoundButton label="Switch camera" kind="paper" size={56} onPress={() => { void joined.flip(); }}>{(col) => <Glyph name="flip" color={col} size={24} />}</RoundButton> : null}
                  <RoundButton label={speaker ? 'Use the earpiece' : 'Use the speaker'} kind="paper" size={56} onPress={() => { const on = !speaker; setSpeaker(on); void joined.setSpeaker(on); }}>{(col) => <Glyph name="speaker" color={col} size={24} />}</RoundButton>
                </View>
              ) : null}
              <Button label="End call" kind="danger" onPress={() => { void hangUp(); }} busy={busy} />
            </>
          ) : null}

          {phase === 'over' ? <Button label="Close" kind={status === 'ended' ? 'secondary' : 'primary'} onPress={close} /> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
