import 'react-native-get-random-values';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { env } from './env';
import { secureSession } from './secure-session';

// With no configuration the client points at a harmless local address; the root layout never lets the app get this far.
export const supabase = createClient(env.configured ? env.supabaseUrl : 'http://127.0.0.1:54321', env.configured ? env.supabaseAnonKey : 'unconfigured-key-unconfigured-key', {
  auth: {
    storage: secureSession,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground, as the Supabase docs advise for React Native.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
