import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useCalls, useNow } from '@/features/calls/hooks';
import { historyLine, wasMissedByMe } from '@/features/calls/state';
import { useSession } from '@/features/session/SessionProvider';
import { dayHeading, todayIso } from '@/features/calendar/schedule';
import { useTheme } from '@/lib/theme';

/** Who called, when, and how it went. No recordings and no transcripts: a call leaves only this line. */
export default function Calls() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { session, space: mine } = useSession();
  const meId = session?.user.id ?? '';
  const partner = mine?.partnerNickname || mine?.partnerName || 'Your partner';
  const q = useCalls(mine?.id);
  const now = useNow(true);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chat'));
  const rows = q.data ?? [];
  const day = (iso: string) => dayHeading(iso.slice(0, 10), todayIso());
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <Screen band={<Band title="Calls" lead="Calls are not recorded. Only that they happened is kept." onBack={back} />}>
      {q.isError ? <Notice>Calls could not load. Check your connection and open this again.</Notice> : null}
      {q.isPending || q.isError ? null : rows.length === 0 ? (
        <Card padding={24} label="No calls yet"><Text variant="title3">No calls yet</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>Call {partner} from the phone button in Chat.</Text></Card>
      ) : (
        <Card padding={0}>
          {rows.map((r, n) => {
            const missed = wasMissedByMe(r, meId, now);
            return (
              <View key={r.id} accessible accessibilityLabel={`${historyLine(r, meId, now)}, ${day(r.created_at)} at ${time(r.created_at)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.borderSubtle }}>
                <Glyph name={r.kind === 'video' ? 'video' : 'phone'} color={missed ? c.statusErrorText : c.textPrimary} size={20} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" style={missed ? { color: c.statusErrorText } : undefined}>{r.caller_id === meId ? `To ${partner}` : `From ${partner}`}</Text>
                  <Text variant="small" tone="textSecondary">{historyLine(r, meId, now)}</Text>
                </View>
                <Text variant="small" tone="textSecondary">{`${day(r.created_at)}, ${time(r.created_at)}`}</Text>
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
