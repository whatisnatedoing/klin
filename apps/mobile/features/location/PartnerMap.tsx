import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import type { OwnPosition, PartnerPosition } from './types';

// react-native-maps is loaded when the map is first drawn, so a build without it (or without a map key) still opens the rest of the app.
type Maps = typeof import('react-native-maps');
let maps: Maps | null | undefined;
function loadMaps(): Maps | null {
  if (maps !== undefined) return maps;
  try { maps = require('react-native-maps') as Maps; } catch { maps = null; }
  return maps;
}

/**
 * Whether a map can be drawn. iPhone uses Apple Maps and needs nothing. Android uses Google Maps: Expo Go brings its own key, and any other build
 * needs GOOGLE_MAPS_ANDROID_API_KEY at build time (see app.config.ts). Without it the screen still shows who is where, in words.
 */
export function mapAvailable(): boolean {
  if (Platform.OS !== 'android') return true;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return true;
  return Constants.expoConfig?.extra?.mapsAndroid === true;
}

export function PartnerMap({ partner, me, name, height = 360 }: { partner: PartnerPosition; me: OwnPosition | null; name: string; height?: number }) {
  const { c } = useTheme();
  const ref = useRef<import('react-native-maps').default | null>(null);
  const M = loadMaps();
  const meLat = me?.lat;
  const meLng = me?.lng;

  useEffect(() => {
    if (!ref.current) return;
    const points = [{ latitude: partner.lat, longitude: partner.lng }, ...(meLat != null && meLng != null ? [{ latitude: meLat, longitude: meLng }] : [])];
    if (points.length === 1) ref.current.animateToRegion({ latitude: partner.lat, longitude: partner.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400);
    else ref.current.fitToCoordinates(points, { edgePadding: { top: 70, right: 70, bottom: 70, left: 70 }, animated: true });
  }, [partner.lat, partner.lng, meLat, meLng]);

  if (!M) return null;
  const { default: MapView, Marker } = M;
  return (
    <View accessibilityLabel={`Map showing you and ${name}`} style={{ height, borderRadius: 28, overflow: 'hidden', backgroundColor: c.bgSunken }}>
      <MapView ref={ref} style={{ flex: 1 }} showsUserLocation={me != null} showsMyLocationButton={false} toolbarEnabled={false} pitchEnabled={false} rotateEnabled={false}
        initialRegion={{ latitude: partner.lat, longitude: partner.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}>
        <Marker coordinate={{ latitude: partner.lat, longitude: partner.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel={name}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.roseFill, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong" style={{ color: '#17151C', fontFamily: 'DMSans_700Bold' }}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
        </Marker>
      </MapView>
    </View>
  );
}
