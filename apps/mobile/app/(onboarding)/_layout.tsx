import { Stack } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { pageOf } from '@/lib/tone';

export default function OnboardingLayout() {
  const { c, dark } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: pageOf(c, dark, 'cream').color }, animation: 'slide_from_right' }} />;
}
