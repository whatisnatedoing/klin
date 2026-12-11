import type { ExpoConfig } from 'expo/config';

// Identifiers below are placeholders until the Apple and Google developer accounts exist. They cannot be changed
// after the first store release, so confirm them before the first EAS build:  KLIN_IOS_BUNDLE_ID / KLIN_ANDROID_PACKAGE.
const IOS_BUNDLE = process.env.KLIN_IOS_BUNDLE_ID ?? 'app.klin.mobile';
const ANDROID_PACKAGE = process.env.KLIN_ANDROID_PACKAGE ?? 'app.klin.mobile';
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;

const config: ExpoConfig = {
  name: 'Klin',
  slug: 'klin',
  scheme: 'klin',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    bundleIdentifier: IOS_BUNDLE,
    supportsTablet: false,
    // `audio` keeps a call going when you switch apps or lock the phone.
    infoPlist: { ITSAppUsesNonExemptEncryption: false, UIBackgroundModes: ['audio'] },
  },
  android: {
    package: ANDROID_PACKAGE,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-monochrome.png',
      backgroundColor: '#FFFFFF',
    },
    // No backup of app data: the session lives in the keystore-backed store and should not travel to another phone.
    allowBackup: false,
    permissions: ['android.permission.RECORD_AUDIO', 'android.permission.CAMERA', 'android.permission.MODIFY_AUDIO_SETTINGS', 'android.permission.BLUETOOTH_CONNECT'],
    // Android push goes through Firebase (FCM V1). The file comes from the Firebase console; leave it unset until it exists.
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    'expo-localization',
    ['expo-image-picker', {
      photosPermission: 'Klin uses the photos and videos you choose for your profile picture, your memories and your chat. Only you and your partner can see them.',
      cameraPermission: 'Klin uses the camera for photos and videos you send your partner and for video calls. Only the two of you can see it.',
      microphonePermission: 'Klin uses the microphone for voice notes, the sound on videos, and calls with your partner. Only the two of you can hear it.',
    }],
    'expo-video',
    ['expo-audio', { microphonePermission: 'Klin uses the microphone for voice notes, the sound on videos, and calls with your partner. Only the two of you can hear it.' }],
    // Calls: LiveKit (audio and video over WebRTC). These carry native code, so calls need a development build, not Expo Go.
    'expo-dev-client',
    '@livekit/react-native-expo-plugin',
    ['@config-plugins/react-native-webrtc', { cameraPermission: 'Klin uses the camera for photos and videos you send your partner and for video calls. Only the two of you can see it.', microphonePermission: 'Klin uses the microphone for voice notes, the sound on videos, and calls with your partner. Only the two of you can hear it.' }],
    ['expo-media-library', { photosPermission: false, savePhotosPermission: 'Klin saves a photo or video to your phone only when you tap Save.', isAccessMediaLocationEnabled: false }],
    ['expo-notifications', { color: '#17151C', defaultChannel: 'default' }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 160, resizeMode: 'contain', backgroundColor: '#FFFFFF', dark: { image: './assets/splash-icon-dark.png', backgroundColor: '#17151C' } }],
    ['@sentry/react-native/expo', { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT }],
  ],
  extra: { eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined },
};

export default config;
