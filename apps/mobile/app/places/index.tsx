import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Pip } from '@/components/Pip';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Chips } from '@/features/bucket/Parts';
import { PlanIcon } from '@/features/plan/Icons';
import { todayIso } from '@/features/calendar/schedule';
import { usePlaces } from '@/features/places/hooks';
import { PLACE_CATEGORIES, applyPlaces, beenLine, placeCategoryLabel, usedPlaceCategories, type PlaceCategory, type PlaceStatus } from '@/features/places/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Places() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { session } = useSession();
  const q = usePlaces(!!session);
  const [status, setStatus] = useState<PlaceStatus>('want');
  const [cat, setCat] = useState<PlaceCategory | 'all'>('all');
  const all = q.data ?? [];
  const used = usedPlaceCategories(all, status);
  const chosen = cat !== 'all' && !used.includes(cat) ? 'all' : cat;
  const rows = applyPlaces(all, status, chosen);
  const today = todayIso();
  const toGo = all.filter((p) => p.status === 'want').length;
  const plates = [c.roseFill, c.terracottaFill, c.sageFill];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));

  return (
    <Screen band={<Band title="Places" onBack={back} right={<RoundButton label="Add a place" kind="glass" size={44} onPress={() => router.push('/places/edit')}>{(col) => <Glyph name="plus" color={col} size={20} />}</RoundButton>} />}>
      <Chips label="Which places" value={status} onChange={(v) => { if (v !== 'all') { setStatus(v); setCat('all'); } }} options={[{ value: 'been', label: 'Been' }, { value: 'want', label: 'Want to go' }]} />
      {used.length > 1 ? <Chips label="Kind of place" all="All" options={PLACE_CATEGORIES.filter((c) => used.includes(c.value))} value={chosen} onChange={setCat} /> : null}
      {q.isError ? <Notice>The places could not load. Check your connection and open this again.</Notice> : null}
      {q.isPending ? null : rows.length === 0 && !q.isError ? (
        <Card padding={24} label="Nothing here yet">
          <Text variant="title3">{status === 'been' ? 'Nowhere marked as been yet' : all.length === 0 ? 'No places yet' : 'Nowhere left to go, for now'}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{status === 'been' ? 'When you have been somewhere, mark it and it moves here.' : 'Save a restaurant, a view, a town. Either of you can add one.'}</Text>
          <View style={{ alignItems: 'flex-start', marginTop: space[4] }}><Button label="Add a place" arrow onPress={() => router.push('/places/edit')} /></View>
        </Card>
      ) : rows.length === 0 ? null : (
        <View style={{ gap: space[2] }}>
          {rows.map((p, n) => {
            const when = beenLine(p, today);
            const sub = [p.status === 'been' ? (when ?? 'Been') : 'Want to go', placeCategoryLabel(p.category), p.address].filter(Boolean).join(' · ');
            return (
              <Card key={p.id} padding={0} onPress={() => router.push({ pathname: '/places/[id]', params: { id: p.id } })} label={`${p.name}. ${placeCategoryLabel(p.category)}.${when ? ` ${when}.` : ''}`} hint="Opens the place" style={{ borderRadius: 22 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
                  <Pip w={40} fill={plates[n % plates.length] as string} cut={10} r={12}><PlanIcon name="pin" color={c.roseOnFill} size={20} /></Pip>
                  <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                    <Text accessibilityRole="text" numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{p.name}</Text>
                    <Text variant="small" tone="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{sub}</Text>
                  </View>
                  <Glyph name="chevronRight" color={c.textPrimary} size={18} />
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
