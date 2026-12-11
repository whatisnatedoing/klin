import { Stack } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { pageOf } from '@/lib/tone';

export default function AuthLayout() {
  const { c, dark } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: pageOf(c, dark, 'cream').color }, animation: 'fade_from_bottom' }} />;
}
