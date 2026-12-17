import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Glyph } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { PageSafe } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAttachStore } from '@/features/assistant/attach-store';
import { useAttachable } from '@/features/assistant/hooks';
import { addAttachment, MAX_ATTACHMENTS, removeAttachment } from '@/features/assistant/state';
import type { AttachableItem } from '@/features/assistant/types';
import { groupByKind, sendLine } from '@/features/assistant/view';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function AssistantAttach() {
  const router = useRouter();
  const { c, space, radius } = useTheme();
  const { session } = useSession();
  const q = useAttachable(session?.user.id, true);
  const store = useAttachStore();
  const [chosen, setChosen] = useState<AttachableItem[]>(store.items);
  const done = () => (router.canGoBack() ? router.back() : router.replace('/assistant'));
  const toggle = (i: AttachableItem) => setChosen((l) => (l.some((a) => a.kind === i.kind && a.id === i.id) ? removeAttachment(l, i) : addAttachment(l, i)));
  const commit = () => { store.clear(); chosen.forEach(store.add); done(); };
  const groups = groupByKind(q.data ?? []);

  return (
    <PageSafe edges={['left', 'right', 'bottom']}>
      <Band title="Attach" lead="Only the items you tick are sent, and only with this message. Your own diary entries, memories and letters. Never your partner’s." onBack={done} />
      <ScrollView contentContainerStyle={{ padding: space[5], gap: space[4] }}>
        {q.isLoading ? <ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading your items" /> : null}
        {q.isError ? <Notice>Your items could not load. Check your connection and try again.</Notice> : null}
        {!q.isLoading && !q.isError && groups.length === 0 ? <Text tone="textSecondary">You have not written a diary entry, memory or letter yet. When you do, you can attach it here.</Text> : null}
        {groups.map((g) => (
          <View key={g.kind} style={{ gap: space[2] }}>
            <Text variant="caption" tone="textSecondary" accessibilityRole="header">{g.title}</Text>
            <View style={{ borderRadius: radius.card, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle, overflow: 'hidden' }}>
              {g.items.map((i, n) => {
                const on = chosen.some((a) => a.kind === i.kind && a.id === i.id);
                const full = !on && chosen.length >= MAX_ATTACHMENTS;
                return (
                  <Pressable key={i.id} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: full }} accessibilityLabel={`${i.label}, ${i.detail}`} accessibilityHint={full ? `You can attach up to ${MAX_ATTACHMENTS}` : undefined} disabled={full} onPress={() => toggle(i)}
                    style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.borderSubtle, opacity: full ? 0.4 : 1 }}>
                    <View style={{ width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: on ? c.actionPrimaryBg : c.borderStrong, backgroundColor: on ? c.actionPrimaryBg : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <Glyph name="check" color={c.actionPrimaryText} size={14} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong" numberOfLines={1}>{i.label}</Text>
                      <Text variant="small" tone="textSecondary">{i.detail}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <Text variant="caption" tone="textSecondary">Up to {MAX_ATTACHMENTS} items, and the first 1,500 characters of each.</Text>
      </ScrollView>
      <View style={{ padding: space[5], paddingTop: space[3], gap: space[3] }}>
        <View style={{ padding: space[4], borderRadius: radius.xl, backgroundColor: c.terracottaFill + '33' }} accessibilityLiveRegion="polite">
          <Text variant="small">{sendLine(chosen)}</Text>
        </View>
        <Button label={chosen.length ? `Attach ${chosen.length}` : 'Attach nothing'} arrow disabled={chosen.length === 0 && store.items.length === 0} onPress={commit} />
        <Button label="Cancel" kind="quiet" onPress={done} />
      </View>
    </PageSafe>
  );
}
