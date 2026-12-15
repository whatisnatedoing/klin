import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Rings } from '@/components/Rings';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { isQuiet, lines, type Line, type Recap } from './state';

const CREAM = '#F6EDE7';

/** The numbers for a stretch of days, and the memory with the most hearts. Used by the recap and the anniversary. */
export function RecapBody({ recap: r }: { recap: Recap }) {
  const router = useRouter();
  const { c, space, dark } = useTheme();
  const CARD = dark ? '#221F28' : '#1E1B24';
  if (isQuiet(r)) return <Card padding={24} label="A quiet stretch"><Text variant="title3">A quiet stretch</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>Nothing was saved or ticked off in these days.</Text></Card>;

  const all = lines(r);
  // Messages are the loud one when there are any; otherwise the first thing that happened.
  const hero = all.find((l) => l.key === 'messages') ?? all[0]!;
  const rest = all.filter((l) => l.key !== hero.key);
  const tiles = [{ fill: c.terracottaFill, ink: c.terracottaOnFill }, { fill: c.sageFill, ink: c.sageOnFill }, { fill: CARD, ink: CREAM }, { fill: c.roseFill, ink: c.roseOnFill }];
  const pairs = Array.from({ length: Math.ceil(rest.length / 2) }, (_, n) => rest.slice(n * 2, n * 2 + 2));
  const split = (l: Line) => ({ top: l.key === 'messages' ? 'You wrote to each other' : '', unit: l.text });

  const heroText = split(hero);
  return (
    <View style={{ gap: space[3] }}>
      <Cell fill={c.roseFill} ring={false} cut={34} radius={28} padding={20} label={`${hero.n} ${hero.text}`} style={{ minHeight: 170, justifyContent: 'space-between' }}>
        <Rings color={c.roseOnFill} opacity={0.1} step={44} rings={5} />
        {heroText.top ? <Text style={{ color: c.roseOnFill }}>{heroText.top}</Text> : null}
        <Display size={72} accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: c.roseOnFill, marginTop: space[2] }}>{String(hero.n)}</Display>
        <Text style={{ color: c.roseOnFill }}>{heroText.unit}</Text>
      </Cell>

      {pairs.map((pair, row) => (
        <View key={pair[0]!.key} style={{ flexDirection: 'row', gap: space[3] }}>
          {pair.map((l, col) => {
            const t = tiles[(row * 2 + col) % tiles.length]!;
            return (
              <Cell key={l.key} fill={t.fill} ring={dark && t.fill === CARD} cut={22} radius={22} padding={18} label={`${l.n} ${l.text}`} style={{ flex: 1, minHeight: 140, justifyContent: 'space-between' }}>
                <Display size={52} accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: t.ink }}>{String(l.n)}</Display>
                <Text style={{ color: t.ink }}>{l.text}</Text>
              </Cell>
            );
          })}
        </View>
      ))}

      {r.top_memory_id ? (
        <Cell fill={CARD} ring={dark} cut={30} radius={26} padding={20} onPress={() => router.push({ pathname: '/memory/[id]', params: { id: r.top_memory_id as string } })} label={`The one you hearted most: ${r.top_memory_title}`} hint="Opens the memory" style={{ gap: 4 }}>
          <Text variant="small" style={{ color: 'rgba(246,237,231,0.8)' }}>The memory with the most hearts</Text>
          <Text variant="title3" numberOfLines={2} style={{ color: CREAM }}>{r.top_memory_title}</Text>
        </Cell>
      ) : null}
    </View>
  );
}
