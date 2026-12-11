import { Image, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { signedAvatarUrl } from '@/features/profile/api';
import { useTheme } from '@/lib/theme';
import { Monogram } from './Monogram';

/** A person's photo if they have one, otherwise their initial on a brand-colour block. Photos are private; the link expires after an hour. */
export function Avatar({ name, path, tone, size = 64 }: { name: string | null | undefined; path: string | null | undefined; tone: 'rose' | 'terracotta'; size?: number }) {
  const { c } = useTheme();
  const url = useQuery({
    queryKey: ['avatar', path],
    queryFn: () => signedAvatarUrl(path!),
    enabled: !!path,
    staleTime: 50 * 60_000,
  });
  if (!path || !url.data) return <Monogram name={name} tone={tone} size={size} />;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: c.bgSunken }}>
      <Image source={{ uri: url.data }} style={{ width: size, height: size }} resizeMode="cover" />
    </View>
  );
}
