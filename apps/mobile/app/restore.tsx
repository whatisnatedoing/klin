import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { restoreAccount } from '@/features/account/api';
import { signOut } from '@/features/auth/api';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Restore() {
  const { space } = useTheme();
  const { priv, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const until = priv?.deletion_scheduled_for ? new Date(priv.deletion_scheduled_for).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  const restore = async () => {
    setBusy(true); setError(null);
    const { error: err } = await restoreAccount();
    if (err) { setBusy(false); return setError(dbMessage(err)); }
    await refresh();
    setBusy(false);
  };

  return (
    <Screen footer={<><Button label="Restore my account" onPress={restore} busy={busy} /><Button label="Sign out" kind="quiet" onPress={() => void signOut()} /></>}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1">Your account is scheduled for deletion</Text>
        <Text tone="textSecondary">{until ? `It will be permanently removed on ${until}.` : 'It will be permanently removed soon.'} Until then you can change your mind.</Text>
        <Text tone="textSecondary">Restoring brings your account back. A space that already ended stays ended.</Text>
      </View>
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
