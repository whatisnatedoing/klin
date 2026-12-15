import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Pip } from '@/components/Pip';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { PlanIcon, type PlanIconName } from '@/features/plan/Icons';
import { useLimits, useMyPlan } from '@/features/plus/hooks';
import { buy, manageUrl, offers, restore, sellable, type Offer } from '@/features/plus/purchases';
import { comparison, headline, storageLine, usedFraction } from '@/features/plus/state';
import { useSession } from '@/features/session/SessionProvider';
import { inExpoGo } from '@/lib/native';
import { legalLinks, openLegal } from '@/lib/legal';
import { useTheme } from '@/lib/theme';

/** What Free and Plus hold, and a way to buy Plus. Prices come from the store, never from this app. */
const PERIOD_NAME: Record<string, string> = { 'a year': 'Yearly', 'a month': 'Monthly', 'a week': 'Weekly' };
const ROW_ICONS: { icon: PlanIconName; tile: 'rose' | 'terracotta' | 'sage' }[] = [{ icon: 'spark', tile: 'rose' }, { icon: 'clock', tile: 'terracotta' }, { icon: 'star', tile: 'sage' }];

export default function Plus() {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, space } = useTheme();
  const { space: mine } = useSession();
  const partner = mine?.partnerNickname || mine?.partnerName || 'Your partner';
  const plan = useMyPlan(mine?.id);
  const limits = useLimits();
  const canSell = sellable();
  const store = useQuery({ queryKey: ['plus', 'offers'], enabled: canSell && plan.data?.plan === 'free', staleTime: 5 * 60_000, queryFn: offers });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

  // The store tells RevenueCat, RevenueCat tells our server, and only then does the space become Plus. That takes a few seconds.
  const waitForServer = () => {
    setNote({ kind: 'info', text: 'Thank you. Confirming with the store…' });
    let tries = 0;
    timer.current = setInterval(async () => {
      tries += 1;
      await qc.invalidateQueries({ queryKey: ['plan'] });
      const p = qc.getQueryData<{ plan: string } | null>(['plan', mine?.id]);
      if (p?.plan === 'plus') { if (timer.current) clearInterval(timer.current); setNote({ kind: 'success', text: 'You have Klin Plus.' }); }
      else if (tries >= 10) { if (timer.current) clearInterval(timer.current); setNote({ kind: 'info', text: 'The store has your purchase and it can take a minute to show here. Open this screen again shortly.' }); }
    }, 2000);
  };

  const subscribe = async (o: Offer) => {
    setBusy(o.id); setNote(null);
    const r = await buy(o);
    setBusy(null);
    if (r === 'bought') waitForServer();
    else if (r === 'pending') setNote({ kind: 'info', text: 'Your payment is waiting for approval. Plus starts when it goes through.' });
    else if (r === 'failed') setNote({ kind: 'error', text: 'The purchase did not go through and you have not been charged. Try again in a moment.' });
  };
  const restoreIt = async () => {
    setBusy('restore'); setNote(null);
    const r = await restore();
    setBusy(null);
    if (r === 'restored') waitForServer();
    else setNote({ kind: r === 'nothing' ? 'info' : 'error', text: r === 'nothing' ? 'There is no Plus subscription on this store account to restore.' : 'Purchases could not be restored. Try again in a moment.' });
  };

  const p = plan.data;
  const head = p ? headline(p, partner) : null;
  const free = limits.data?.find((l) => l.plan === 'free'), plus = limits.data?.find((l) => l.plan === 'plus');
  const rows = free && plus ? comparison(free, plus) : [];

  return (
    <Screen band={<Band title="Klin Plus" lead="One subscription covers both of you, whoever buys it." onBack={back} />}>
      {plan.isError ? <Notice>This could not load. Check your connection and open this again.</Notice> : null}
      {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}

      {p && head ? (
        <Card padding={20}>
          <Text variant="title3">{head.title}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{head.body}</Text>
          <View style={{ marginTop: space[4], gap: space[2] }} accessible accessibilityLabel={`Memory storage. ${storageLine(p)}.`}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.bgSunken, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(usedFraction(p.memory_used_bytes, p.memory_limit_bytes) * 100)}%`, height: 8, backgroundColor: c.roseOnFill }} />
            </View>
            <Text variant="small" tone="textSecondary">{`Memories: ${storageLine(p)}`}</Text>
            <Text variant="small" tone="textSecondary">{`Albums: ${p.albums_used} of ${p.albums_max}`}</Text>
          </View>
        </Card>
      ) : null}

      {rows.length > 0 ? (
        <View style={{ gap: space[2] }}>
          {rows.map((r, n) => {
            const look = ROW_ICONS[n % ROW_ICONS.length]!;
            const fill = look.tile === 'rose' ? c.roseFill : look.tile === 'terracotta' ? c.terracottaFill : c.sageFill;
            return (
              <Card key={r.what} padding={0} style={{ borderRadius: 22 }}>
                <View accessible accessibilityLabel={`${r.what}. Free: ${r.free}. Plus: ${r.plus}.`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
                  <Pip w={40} fill={fill} cut={10} r={12}><PlanIcon name={look.icon} color={c.roseOnFill} size={20} /></Pip>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{r.what}</Text>
                    <Text variant="small" tone="textSecondary">{`Free: ${r.free}. Plus: ${r.plus}.`}</Text>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {p?.plan === 'free' ? (
        canSell ? (
          <View style={{ gap: space[3] }}>
            {store.isPending ? null : !store.data || store.data.length === 0 ? <Notice kind="info">Plus is not on sale in your store yet.</Notice> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
                {store.data.map((o, n) => {
                  const ink = n % 2 === 1;
                  const fg = ink ? '#F6EDE7' : c.roseOnFill;
                  const soft = ink ? 'rgba(246,237,231,0.8)' : c.roseOnFill;
                  const action = o.trial ? 'Start free trial' : `Subscribe for ${o.price}`;
                  return (
                    <View key={o.id} style={{ flexBasis: '47%', flexGrow: 1, opacity: busy !== null && busy !== o.id ? 0.6 : 1 }}>
                      <Cell fill={ink ? '#1E1B24' : c.roseFill} ring={false} cut={22} radius={22} padding={16} onPress={() => { if (busy === null) void subscribe(o); }}
                        label={`${action}. ${o.period ? `${o.price} ${o.period}` : o.price}.${o.trial ? ` Starts with ${o.trial}.` : ''}`} hint="Opens the store to confirm" style={{ minHeight: 120, justifyContent: 'space-between' }}>
                        <Text variant="small" style={{ color: soft, fontFamily: 'DMSans_500Medium' }}>{PERIOD_NAME[o.period] ?? o.title}</Text>
                        <View style={{ gap: 2, marginTop: space[2] }}>
                          <Display size={24} accessibilityRole="text" style={{ color: fg }}>{o.price}</Display>
                          {o.period ? <Text variant="small" style={{ color: soft }}>{o.period}</Text> : null}
                          {o.trial ? <Text variant="small" style={{ color: soft }}>{`Starts with ${o.trial}`}</Text> : null}
                        </View>
                        <Text variant="small" style={{ color: fg, fontFamily: 'DMSans_700Bold', marginTop: space[2] }}>{busy === o.id ? 'One moment…' : action}</Text>
                      </Cell>
                    </View>
                  );
                })}
              </View>
            )}
            <Text variant="small" tone="textSecondary">You confirm in the store before anything is charged. It renews until you cancel, which you can do any time in your store account. Nothing is taken from you if you back out.</Text>
            <Button label="Restore a purchase" kind="quiet" onPress={() => { void restoreIt(); }} busy={busy === 'restore'} disabled={busy !== null} />
          </View>
        ) : (
          <Notice kind="info">{inExpoGo() ? 'Plus can be bought in the development build or the released app, not in Expo Go.' : 'Plus is not on sale yet.'}</Notice>
        )
      ) : p?.covered_by === 'you' && canSell ? (
        <Button label="Manage your subscription" kind="secondary" onPress={() => { void Linking.openURL(manageUrl()); }} />
      ) : p?.covered_by === 'partner' ? <Text variant="small" tone="textSecondary">{`${partner} manages it from their store account.`}</Text> : null}

      {legalLinks ? (
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <Button label="Terms of Use" kind="quiet" onPress={() => openLegal('terms')} />
          <Button label="Privacy Policy" kind="quiet" onPress={() => openLegal('privacy')} />
        </View>
      ) : null}
    </Screen>
  );
}
