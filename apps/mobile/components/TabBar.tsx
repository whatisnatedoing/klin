import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { pageOf, toneFor } from '@/lib/tone';
import { hasUnread, unreadLabel } from '@/features/chat/unread';
import { Paint } from './Paint';
import { TabIcon } from './TabIcon';

/** Space a screen should leave at its bottom so nothing hides behind the floating bar: bar 68, 24 from the edge, 16 of air. */
export const TAB_BAR_SPACE = 68 + 24 + 16;

/** True while the on-screen keyboard is open. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

/** How far down the bar sits: 24 above the home indicator, or 24 from the edge when there is none. */
export function useTabInset() {
  const { bottom } = useSafeAreaInsets();
  return TAB_BAR_SPACE + Math.max(0, bottom - 8);
}

// Only what the bar needs from React Navigation, so this file does not depend on its types.
type Route = { key: string; name: string };
type BarProps = {
  state: { index: number; routes: Route[] };
  descriptors: Record<string, { options: { title?: string; hidden?: boolean; tabBarAccessibilityLabel?: string; tabBarHideOnKeyboard?: boolean } }>;
  // React Navigation 8 (Expo Router 58) hands the bar an emitter and navigateToTab. Older versions handed it `navigation`.
  emitter?: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  navigateToTab?: (routeKey: string) => void;
  navigation?: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean }; navigate: (name: string) => void };
  /** A small dot on a tab, by route name. Only Chat uses it: it shows while there are unread messages and you are not already in the chat. */
  unread?: { chat?: number | null };
};
const ICONS = { home: 'home', chat: 'chat', memories: 'memories', calendar: 'calendar', profile: 'profile' } as const;

/**
 * A floating pill with the tabs as round buttons. The current one is a filled circle in the page's colour, so the
 * state never rests on colour alone. Icons only, each with a spoken label. It hides while the keyboard is open.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, navigation, unread }: BarProps) {
  const { c, dark, float, radius } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  const page = pageOf(c, dark, toneFor(state.routes[state.index]?.name));
  // The current tab is a filled circle in the page's own colour (Ink on cream), so state never rests on colour alone.
  const on = { paper: '#F6EDE7', cream: '#F6EDE7', rose: c.roseFill, terracotta: c.terracottaFill, sage: c.sageFill }[page.tone];
  const onText = '#17151C';
  const bar = dark ? '#2A2630' : '#1E1B24';
  if (typing) return null;
  const routes = state.routes.filter((r) => !descriptors[r.key]?.options.hidden && r.name in ICONS);
  const lift = Math.max(24, bottom);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      {/* Content fades out behind the bar instead of being cut off by it. Not on Chat, where the composer sits just above the bar. */}
      {state.routes[state.index]?.name === 'chat' ? null : (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: lift + 68 + 40 }}>
          <Paint render={(w, h) => (
            <>
              <Defs>
                <LinearGradient id="fade" x1="0" y1="1" x2="0" y2="0">
                  <Stop offset="0.4" stopColor={page.color} stopOpacity={1} />
                  <Stop offset="1" stopColor={page.color} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={w} height={h} fill="url(#fade)" />
            </>
          )} />
        </View>
      )}
      <View
        accessibilityRole="tablist"
        style={{ marginHorizontal: 16, marginBottom: lift, height: 68, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.pill, backgroundColor: bar, ...float }}
      >
        {routes.map((route) => {
          const focused = state.routes[state.index]?.key === route.key;
          const dot = route.name === 'chat' && !focused && hasUnread(unread?.chat);
          const label = dot ? unreadLabel(unread?.chat ?? 0) : descriptors[route.key]?.options.tabBarAccessibilityLabel ?? descriptors[route.key]?.options.title ?? route.name;
          const press = () => {
            const e = (emitter ?? navigation)?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (focused || e?.defaultPrevented) return;
            if (navigateToTab) navigateToTab(route.key);
            else navigation?.navigate(route.name);
          };
          return (
            <Pressable
              key={route.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={press}
              style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? on : 'transparent' }}
            >
              <TabIcon name={ICONS[route.name as keyof typeof ICONS]} color={focused ? onText : 'rgba(246,237,231,0.72)'} />
              {dot ? <View aria-hidden style={{ position: 'absolute', top: 10, right: 11, width: 10, height: 10, borderRadius: 5, backgroundColor: c.terracottaFill, borderWidth: 2, borderColor: bar }} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
