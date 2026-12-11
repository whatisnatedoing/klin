// Supabase sessions are larger than SecureStore's ~2 KB value limit, so the session is encrypted with a random key and
// only the key lives in the keystore/keychain; the ciphertext goes in AsyncStorage. This is the pattern Supabase documents
// for React Native. Losing the key (a restore onto another phone) simply signs the person out, which is the safe failure.
import 'react-native-get-random-values';
import AsyncStorage from '@react-native-async-storage/async-storage';
import aesjs from 'aes-js';
import * as SecureStore from 'expo-secure-store';

const KEY_PREFIX = 'klin.k.';

async function key(name: string, create: boolean): Promise<Uint8Array | null> {
  const stored = await SecureStore.getItemAsync(KEY_PREFIX + name);
  if (stored) return aesjs.utils.hex.toBytes(stored);
  if (!create) return null;
  const fresh = crypto.getRandomValues(new Uint8Array(32));
  await SecureStore.setItemAsync(KEY_PREFIX + name, aesjs.utils.hex.fromBytes(fresh), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  return fresh;
}

export const secureSession = {
  async getItem(name: string): Promise<string | null> {
    const [cipher, k] = await Promise.all([AsyncStorage.getItem(name), key(name, false)]);
    if (!cipher || !k) return null;
    try {
      const ctr = new aesjs.ModeOfOperation.ctr(k, new aesjs.Counter(1));
      return aesjs.utils.utf8.fromBytes(ctr.decrypt(aesjs.utils.hex.toBytes(cipher)));
    } catch {
      return null;
    }
  },
  async setItem(name: string, value: string): Promise<void> {
    const k = (await key(name, true))!;
    const ctr = new aesjs.ModeOfOperation.ctr(k, new aesjs.Counter(1));
    await AsyncStorage.setItem(name, aesjs.utils.hex.fromBytes(ctr.encrypt(aesjs.utils.utf8.toBytes(value))));
  },
  async removeItem(name: string): Promise<void> {
    await AsyncStorage.removeItem(name);
    await SecureStore.deleteItemAsync(KEY_PREFIX + name);
  },
};
