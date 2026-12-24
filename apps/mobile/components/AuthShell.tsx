import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Display } from './Display';
import { Glyph } from './Glyph';
import { PageSafe } from './Screen';
import { RoundButton } from './RoundButton';
import { Text } from './Text';
import { Wordmark } from './Wordmark';
import { Hero } from '@/features/home/Hero';
import { useTheme } from '@/lib/theme';

/**
 * The frame of every sign-in step: an Ink top with the title in Cream, then the form on the page below it.
 * Same family as Home, so the first screens already look like the app.
 */
export function AuthShell({ title, lead, children, footer, back = true }: { title: string; lead?: string; children: ReactNode; footer?: ReactNode; back?: boolean }) {
  const { space } = useTheme();
  const router = useRouter();
  const focused = useIsFocused();
  return (
    <PageSafe tone="cream" edges={['left', 'right', 'bottom']}>
      {focused ? <StatusBar style="light" /> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: space[5] }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets bounces={false} overScrollMode="never">
          <Hero>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {back && router.canGoBack() ? (
                <RoundButton label="Back" kind="glass" size={44} onPress={() => router.back()}>{(col) => <Glyph name="back" color={col} size={20} />}</RoundButton>
              ) : <View style={{ height: 44 }} />}
              <Wordmark width={64} color="#F6EDE7" />
            </View>
            <View style={{ gap: space[2], marginTop: space[6] }}>
              <Display size={40} style={{ color: '#F6EDE7' }}>{title}</Display>
              {lead ? <Text style={{ color: 'rgba(246,237,231,0.72)' }}>{lead}</Text> : null}
            </View>
          </Hero>
          <View style={{ padding: space[5], gap: space[5] }}>{children}</View>
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: space[5], paddingTop: space[2], gap: space[2] }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </PageSafe>
  );
}
