import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { useRecap } from '@/features/recap/hooks';
import { RecapBody } from '@/features/recap/RecapBody';
import { periods, spanOf, type Period } from '@/features/recap/state';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

/** A look back over a stretch of days: counts of what you made and did together. It never reads anything you wrote. */
export default function RecapScreen() {
  const router = useRouter();
  const { space } = useTheme();
  const { space: mine } = useSession();
  const today = todayIso();
  const options = periods(today, mine?.startedOn);
  const [period, setPeriod] = useState<Period>('last_month');
  const span = spanOf(options.some((o) => o.value === period) ? period : 'last_month', today, mine?.startedOn);
  const q = useRecap(mine?.id, span);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/plan'));
  const r = q.data;

  return (
    <Screen band={<Band title="Looking back" lead={span?.label ?? 'Nothing you wrote is read.'} onBack={back} />}>
      <Segmented label="Which stretch" value={period} onChange={setPeriod} options={options} />
      {q.isError ? <Notice>This could not load. Check your connection and try again.</Notice> : null}
      {q.isPending || !r ? null : <RecapBody recap={r} />}
      {span ? <Text variant="small" tone="textSecondary" style={{ textAlign: 'center' }}>Nothing you wrote is read.</Text> : null}
    </Screen>
  );
}
