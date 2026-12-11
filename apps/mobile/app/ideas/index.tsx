import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glow } from '@/components/Glow';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { Pip } from '@/components/Pip';
import { Band, BandLink } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useIdeas, useItems, useSaveItem } from '@/features/bucket/hooks';
import { Chips } from '@/features/bucket/Parts';
import { IDEA_CATEGORIES, categoryLabel, fromIdea, ideasIn, savedIdeaIds, surprise, type IdeaCategory } from '@/features/bucket/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Ideas() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session } = useSession();
  const [cat, setCat] = useState<IdeaCategory | 'all'>('all');
  const [shownId, setShownId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ideas = useIdeas();
  const items = useItems(!!session);
  const save = useSaveItem();
  const saved = savedIdeaIds(items.data ?? []);
  const rows = ideasIn(ideas.data ?? [], cat, false);
  const current = rows.find((i) => i.id === shownId) ?? rows[0] ?? null;
  const onList = current ? (items.data ?? []).find((i) => i.date_idea_id === current.id) ?? null : null;
  const rest = rows.filter((i) => i.id !== current?.id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const open = (id: string) => router.push({ pathname: '/ideas/[id]', params: { id } });
  const again = () => { const one = surprise(rows.length ? rows : ideas.data ?? [], saved, current?.id ?? null); if (one) setShownId(one.id); };
  const add = async () => {
    if (!mySpace || !session || !current) return;
    setError(null);
    try {
      const d = fromIdea(current);
      const newId = await save.mutateAsync({ id: null, relationshipId: mySpace.id, userId: session.user.id, title: d.title, description: d.description, category: d.category, target_on: null, date_idea_id: d.date_idea_id });
      if (newId) router.push({ pathname: '/bucket/[id]', params: { id: newId } });
    } catch (e) { setError(dbMessage(e as never)); }
  };
  const plates = [c.roseFill, c.terracottaFill, c.sageFill];

  return (
    <Screen band={<Band title="Date ideas" onBack={back} right={<><BandLink label="Bucket list" onPress={() => router.push('/bucket')} /></>} />}>
      <Chips label="Kind of date" all="All" options={IDEA_CATEGORIES} value={cat} onChange={(v) => { setCat(v); setShownId(null); }} />
      {ideas.isError ? <Notice>The ideas could not load. Check your connection and open this again.</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      {current ? (
        <>
          <View style={{ marginTop: space[3], marginBottom: space[2] }}>
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transform: [{ rotate: '5deg' }, { translateX: 10 }, { translateY: 6 }] }}>
              <Cell fill={c.sageFill} ring={false} cut={44} radius={32} padding={0} style={{ flex: 1 }} />
            </View>
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transform: [{ rotate: '-3.5deg' }, { translateX: -6 }, { translateY: 4 }] }}>
              <Cell fill={c.terracottaFill} ring={false} cut={44} radius={32} padding={0} style={{ flex: 1 }} />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${current.title}. ${categoryLabel(current.category)}.${saved.has(current.id) ? ' On your list.' : ''}`} accessibilityHint="Opens the idea" onPress={() => open(current.id)}>
              <Glow radius={32} cut={44} padding={24}>
                <View style={{ minHeight: 300, justifyContent: 'space-between', gap: space[5] }}>
                  <Text variant="small" tone="textOnGlow">{categoryLabel(current.category)}{current.long_distance_friendly && current.category !== 'long_distance' ? ' · Works from afar' : ''}</Text>
                  <View style={{ gap: 12 }}>
                    <Display size={42} accessibilityRole="text">{current.title}</Display>
                    <Text style={{ color: '#2E2A31', fontSize: 16, lineHeight: 24 }} numberOfLines={4}>{current.description}</Text>
                  </View>
                </View>
              </Glow>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: space[3], marginTop: space[3] }}>
            <View style={{ flex: 1 }}><Button label="Surprise us again" kind="secondary" onPress={again} disabled={rows.length < 2 && (ideas.data?.length ?? 0) < 2} /></View>
            <View style={{ flex: 1 }}>
              {onList
                ? <Button label="See it on your list" onPress={() => router.push({ pathname: '/bucket/[id]', params: { id: onList.id } })} />
                : <Button label="Save it" onPress={() => { void add(); }} busy={save.isPending} />}
            </View>
          </View>
        </>
      ) : ideas.isPending ? null : <Text tone="textSecondary">Nothing in this kind yet. Try another.</Text>}

      {rest.length > 0 ? (
        <View style={{ gap: 2 }}>
          {rest.map((i, n) => (
            <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.title}. ${categoryLabel(i.category)}.${saved.has(i.id) ? ' On your list.' : ''}`} accessibilityHint="Opens the idea" onPress={() => open(i.id)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 64, opacity: pressed ? 0.85 : 1 })}>
              <Pip w={46} fill={plates[n % plates.length] as string} cut={13} r={9}>
                <Display size={22} accessibilityRole="text" style={{ color: c.roseOnFill }}>{i.title.trim().charAt(0).toUpperCase()}</Display>
              </Pip>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{i.title}</Text>
                <Text variant="caption" tone="textTertiary" numberOfLines={1}>{categoryLabel(i.category)}{i.long_distance_friendly && i.category !== 'long_distance' ? ' · Works from afar' : ''}{saved.has(i.id) ? ' · On your list' : ''}</Text>
              </View>
              {saved.has(i.id) ? <Glyph name="check" color={c.roseText} size={16} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
