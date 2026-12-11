import { Image, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { GlowCell } from '@/components/GlowCell';
import { GoCircle } from '@/components/GoCircle';
import { CutCorner } from '@/components/Cut';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { Monogram } from '@/components/Monogram';
import { Scrim } from '@/components/Scrim';
import { Text } from '@/components/Text';
import { dayLabel, preview, timeLabel } from '@/features/chat/list';
import { headline, sortedMedia, whenAndWhere } from '@/features/memories/list';
import { useTheme } from '@/lib/theme';
import { useLastMessage, useLatestMemory } from './hooks';

export { GlowCell, GoCircle };

/** The last thing either of you said. Quiet and honest: it shows the real message, or invites the first one. */
export function LastMessageTile({ relationshipId, meId, meName, partnerName }: { relationshipId: string; meId: string; meName: string | null; partnerName: string }) {
  const router = useRouter();
  const { space } = useTheme();
  const q = useLastMessage(relationshipId);
  const m = q.data;
  const mine = !!m && m.sender_id === meId;
  const who = mine ? 'You' : partnerName;
  const when = m ? (dayLabel(m.created_at) === 'Today' ? timeLabel(m.created_at) : dayLabel(m.created_at)) : '';
  const body = m ? preview({ ...m, conversation_id: '', relationship_id: relationshipId, client_id: m.id, kind: 'text', reply_to_id: null, edited_at: null, deleted_at: null }) : '';
  return (
    <Card shape="tile" padding={18} onPress={() => router.push('/chat')}
      label={m ? `Chat. ${who}: ${body}. ${when}.` : `Chat with ${partnerName}`}
      style={{ flex: 1, height: 172, justifyContent: 'space-between' }}>
      {m ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 1 }}>
              <Monogram name={mine ? meName : partnerName} tone={mine ? 'rose' : 'terracotta'} size={26} />
              <Text variant="small" style={{ fontFamily: 'DMSans_700Bold' }} numberOfLines={1}>{who}</Text>
            </View>
            <Text variant="caption" tone="textSecondary">{when}</Text>
          </View>
          <Text style={{ fontSize: 15, lineHeight: 21, paddingRight: 30 }} numberOfLines={3}>{body}</Text>
        </>
      ) : (
        <>
          <Text variant="small" tone="textSecondary">{q.isError ? 'Chat' : 'No messages yet'}</Text>
          <Text style={{ fontSize: 15, lineHeight: 21, paddingRight: 30 }}>{q.isError ? 'Messages could not load. Open Chat to try again.' : `Say hello to ${partnerName}.`}</Text>
        </>
      )}
      <GoCircle />
    </Card>
  );
}

/** The newest memory, as a wide card: its photo with a caption, or a soft glow when it is words only. */
export function LatestMemoryCard({ relationshipId }: { relationshipId: string }) {
  const router = useRouter();
  const { c, radius } = useTheme();
  const q = useLatestMemory(relationshipId);
  if (q.isPending) return <View style={{ height: 132, borderRadius: 26, borderTopRightRadius: 0, backgroundColor: c.bgSunken }} />;
  const row = q.data?.row;
  if (q.isError || !row) {
    return (
      <Card shape="tile" padding={18} onPress={() => router.push(q.isError ? '/memories' : '/memory/new')} label={q.isError ? 'Memories' : 'Keep your first memory'} style={{ height: 112, justifyContent: 'center' }}>
        <Text variant="title3">{q.isError ? 'Memories could not load' : 'Keep your first memory'}</Text>
      </Card>
    );
  }
  const photos = sortedMedia(row).length;
  const uri = q.data?.uri;
  const title = headline(row);
  const line = `${whenAndWhere(row)}${photos > 1 ? `, ${photos} photos` : ''}`;
  const open = () => router.push({ pathname: '/memory/[id]', params: { id: row.id } });
  const label = `Latest memory: ${title}. ${line}.`;
  if (uri) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={{ height: 132, borderRadius: 26, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: c.bgSunken }}>
        <Image source={{ uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
        <Scrim height="100%" />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 16 }}>
          <Text variant="caption" style={{ color: '#F6EDE7' }}>Latest memory</Text>
          <Text variant="title3" style={{ color: '#F6EDE7' }} numberOfLines={1}>{title}</Text>
          <Text variant="caption" style={{ color: '#F6EDE7' }} numberOfLines={1}>{line}</Text>
        </View>
        <CutCorner size={30} color={c.bgCanvas} />
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open}>
      <GlowCell padding={18} cut={30} radius={26} style={{ height: 132, justifyContent: 'flex-end' }}>
        <Text variant="caption" tone="textOnGlow">Latest memory</Text>
        <Display size={24} accessibilityRole="text" numberOfLines={1}>{title}</Display>
        <Text variant="caption" tone="textOnGlow" numberOfLines={1}>{line}</Text>
      </GlowCell>
    </Pressable>
  );
}
