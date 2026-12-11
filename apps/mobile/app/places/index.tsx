import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Pip } from '@/components/Pip';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { Chips } from '@/features/bucket/Parts';
import { todayIso } from '@/features/calendar/schedule';
import { usePlaces } from '@/features/places/hooks';
import { PLACE_CATEGORIES, applyPlaces, beenLine, placeCategoryLabel, placesSummary, usedPlaceCategories, type PlaceCategory, type PlaceStatus } from '@/features/places/state';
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
    <Screen band={<Band title="Places" lead={q.isSuccess ? placesSummary(all) : null} onBack={back} />} footer={<Button label="Add a place" arrow onPress={() => router.push('/places/edit')} />}>
      <Segmented label="Which places" value={status} onChange={(v) => { setStatus(v); setCat('all'); }} options={[{ value: 'want', label: 'Want to go' }, { value: 'been', label: 'Been' }]} />
      {used.length > 1 ? <Chips label="Kind of place" all="All" options={PLACE_CATEGORIES.filter((c) => used.includes(c.value))} value={chosen} onChange={setCat} /> : null}
      {q.isError ? <Notice>The places could not load. Check your connection and open this again.</Notice> : null}
      {q.isPending ? null : rows.length === 0 && !q.isError ? (
        <Card padding={24} label="Nothing here yet">
          <Text variant="title3">{status === 'been' ? 'Nowhere marked as been yet' : all.length === 0 ? 'No places yet' : 'Nowhere left to go, for now'}</Text>
          <Text tone="textSecondary" style={{ marginTop: 4 }}>{status === 'been' ? 'When you have been somewhere, mark it and it moves here.' : 'Save a restaurant, a view, a town. Either of you can add one.'}</Text>
        </Card>
      ) : rows.length === 0 ? null : (
        <Card padding={0}>
          {rows.map((p, n) => {
            const when = beenLine(p, today);
            return (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}. ${placeCategoryLabel(p.category)}.${when ? ` ${when}.` : ''}`} accessibilityHint="Opens the place" onPress={() => router.push({ pathname: '/places/[id]', params: { id: p.id } })}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.borderSubtle, opacity: pressed ? 0.85 : 1 })}>
                <Pip w={60} fill={plates[n % plates.length] as string} cut={18} r={13}>
                  <Display size={30} accessibilityRole="text" style={{ color: c.roseOnFill }}>{p.name.trim().charAt(0).toUpperCase()}</Display>
                </Pip>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Display size={22} accessibilityRole="text" numberOfLines={2}>{p.name}</Display>
                  <Text variant="caption" tone="textTertiary" style={{ marginTop: 2 }}>{placeCategoryLabel(p.category)}{p.address ? ` · ${p.address}` : ''}{when ? ` · ${when}` : ''}</Text>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
