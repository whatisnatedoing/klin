import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Two tab icons drawn with square joins and caps, to sit with the square-shouldered cells of the logo. */
export function TabIcon({ name, color, size = 24 }: { name: 'home' | 'chat' | 'memories' | 'calendar' | 'profile'; color: ColorValue; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color as string} strokeWidth={1.75} strokeLinejoin="miter" strokeLinecap="square" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === 'home' ? (
        <Path d="M3.5 11 12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20" />
      ) : name === 'chat' ? (
        <Path d="M4.5 5.5h15V16H10.5l-4.5 3.5V16H4.5z" />
      ) : name === 'memories' ? (
        <Path d="M4.5 5.5h15v13h-15zM4.5 16l4.5-4.5 3.5 3 2.5-2 5 4.5M15.5 9.5h.01" />
      ) : name === 'calendar' ? (
        <Path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4" />
      ) : (
        <Path d="M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM4.5 20.5c.5-3.6 3.6-5.5 7.5-5.5s7 1.9 7.5 5.5" />
      )}
    </Svg>
  );
}
