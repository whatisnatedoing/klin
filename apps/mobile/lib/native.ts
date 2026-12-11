import Constants, { ExecutionEnvironment } from 'expo-constants';

/** Expo Go does not carry native code beyond Expo's own. Calls and purchases need a development build or the released app. */
export const inExpoGo = (): boolean => Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
