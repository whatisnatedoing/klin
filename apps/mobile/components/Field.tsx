import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { textStyle, useTheme } from '@/lib/theme';
import { Glyph } from './Glyph';
import { Text } from './Text';

type Props = TextInputProps & { label: string; error?: string; hint?: string; secure?: boolean; icon?: 'mail' | 'lock' };

/** A labelled input. The label sits above, not inside, so it never disappears while typing and screen readers read it. */
export const Field = forwardRef<ComponentRef<typeof TextInput>, Props>(function Field({ label, error, hint, secure, icon, style, onFocus, onBlur, ...rest }, ref) {
  const { c, radius, space, size } = useTheme();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="bodyStrong">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.bgRaised, borderRadius: radius.xl, borderWidth: focused ? 2 : 1, borderColor: error ? c.statusErrorText : focused ? c.borderFocus : c.borderStrong }}>
        {icon ? <View style={{ paddingLeft: space[4] }}><Glyph name={icon} color={focused ? c.textPrimary : c.textTertiary} size={20} /></View> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={c.textTertiary}
          selectionColor={c.roseText}
          secureTextEntry={secure && !shown}
          autoCapitalize="none"
          {...rest}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[textStyle('body'), { flex: 1, minHeight: size.touchMin + 4, paddingLeft: icon ? space[3] : space[4], paddingRight: space[4], color: c.textPrimary }, style]}
        />
        {secure ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} onPress={() => setShown((v) => !v)} hitSlop={6} style={{ paddingHorizontal: space[4], minHeight: size.touchMin, justifyContent: 'center' }}>
            <Glyph name={shown ? 'eye' : 'eyeOff'} color={c.textSecondary} size={22} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text variant="small" tone="statusErrorText" accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text variant="small" tone="textSecondary">{hint}</Text> : null}
    </View>
  );
});
