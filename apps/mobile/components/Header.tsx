import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Display } from './Display';
import { RoundButton } from './RoundButton';
import { Glyph } from './Glyph';

/** A tab screen's title in Outfit, with the screen's one primary action as a round Ink button. */
export function Header({ title, action }: { title: string; action?: { label: string; onPress: () => void } | ReactNode }) {
  const isAction = !!action && typeof action === 'object' && 'label' in action && 'onPress' in action;
  return (
    <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Display size={44} style={{ flexShrink: 1, marginLeft: -1 }}>{title}</Display>
      {isAction ? (
        <RoundButton label={(action as { label: string }).label} onPress={(action as { onPress: () => void }).onPress}>{(col) => <Glyph name="plus" color={col} />}</RoundButton>
      ) : (action as ReactNode)}
    </View>
  );
}
