import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useRoute } from 'expo-router';
import { useMemo } from 'react';
import { useTheme } from '@/lib/theme';
import { pageOf, toneFor, type Tone } from '@/lib/tone';
import { PageProvider } from './Page';
import { useTabInset } from './TabBar';

/** The coloured page every screen sits on: its tone comes from where it is in the app (lib/tone.ts), or from `tone`. Surfaces on it read the colour and hairline from here. */
export function PageSafe({ children, tone, edges }: { children: ReactNode; tone?: Tone; edges: Edge[] }) {
  const { c, dark } = useTheme();
  const route = useRoute();
  const page = useMemo(() => pageOf(c, dark, tone ?? toneFor(route.name)), [c, dark, tone, route.name]);
  return (
    <PageProvider value={page}>
      <SafeAreaView style={{ flex: 1, backgroundColor: page.color }} edges={edges}>{children}</SafeAreaView>
    </PageProvider>
  );
}

/** The page: safe areas, a scroll view that survives the keyboard, one generous gutter, and an optional pinned footer. */
export function Screen({ children, footer, scroll = true, tabbed, tone, band }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; tabbed?: boolean; tone?: Tone; band?: ReactNode }) {
  const { space } = useTheme();

  const inset = useTabInset();
  const body = scroll ? (
    <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ flexGrow: 1, padding: space[5], paddingBottom: tabbed ? inset : space[5], gap: space[5] }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, padding: space[5], paddingBottom: tabbed ? inset : space[5], gap: space[5] }}>{children}</View>
  );
  return (
    <PageSafe tone={tone} edges={tabbed ? ['top', 'left', 'right'] : band ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']}>
      {band}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
        {footer ? <View style={{ padding: space[5], paddingTop: space[3], paddingBottom: tabbed ? inset : space[5], gap: space[3] }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </PageSafe>
  );
}
