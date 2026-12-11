import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { AccountPanel } from '@/features/account/AccountPanel';

export default function Account() {
  const router = useRouter();
  return (
    <Screen footer={<Button label="Back" kind="quiet" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      <AccountPanel />
    </Screen>
  );
}
