import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Display } from './Display';
import { RoundButton } from './RoundButton';
import { Glyph } from './Glyph';

/** A tab screen's title in Outfit, with the screen's one primary action as a round Ink button, and an optional quiet Refresh button beside it (pages do not slide down to refresh). */
export function Header({ title, action, refresh }: { title: string; action?: { label: string; onPress: () => void } | ReactNode; refresh?: { onPress: () => void; busy?: boolean } }) {
  const isAction = !!action && typeof action === 'object' && 'label' in action && 'onPress' in action;
  return (
    <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Display size={44} style={{ flexShrink: 1, marginLeft: -1 }}>{title}</Display>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {refresh ? <RoundButton label={refresh.busy ? 'Refreshing' : 'Refresh'} kind="paper" size={44} disabled={refresh.busy} onPress={refresh.onPress}>{(col) => <Glyph name="refresh" color={col} size={20} />}</RoundButton> : null}
        {isAction ? (
          <RoundButton label={(action as { label: string }).label} onPress={(action as { onPress: () => void }).onPress}>{(col) => <Glyph name="plus" color={col} />}</RoundButton>
        ) : (action as ReactNode)}
      </View>
    </View>
  );
}
