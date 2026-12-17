import { useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { openCleanUrl } from './open';
import { isSpotifyEmbedUrl, navigationVerdict } from './parse';

const PLAYER_HEIGHT = { playlist: 352, album: 352, track: 152 } as const;

/**
 * Spotify's own embedded player. Nothing is loaded, and Spotify is not contacted, until the person taps the button: loading it lets Spotify see
 * their IP address and set cookies. Once loaded it is locked to open.spotify.com, and anything else it tries to open is blocked or handed to the app.
 */
export function SpotifyPlayer({ embedUrl, kind }: { embedUrl: string; kind: 'playlist' | 'album' | 'track' }) {
  const { c, space } = useTheme();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // Belt and braces: never hand the WebView anything but Spotify's player page.
  if (!isSpotifyEmbedUrl(embedUrl)) return null;

  if (!loaded) {
    return (
      <Card padding={20} label="Play it in Klin">
        <Text variant="title3">Play it in Klin</Text>
        <Text tone="textSecondary" style={{ marginTop: 4 }}>
          This loads Spotify&apos;s own player. When it loads, Spotify can see your IP address and may store cookies on this phone. Klin does not load it unless you ask.
        </Text>
        <View style={{ alignItems: 'flex-start', marginTop: space[4] }}><Button label="Load the Spotify player" arrow onPress={() => { setFailed(false); setLoaded(true); }} /></View>
      </Card>
    );
  }
  return (
    <View style={{ gap: space[3] }}>
      <View style={{ height: PLAYER_HEIGHT[kind], borderRadius: 16, overflow: 'hidden', backgroundColor: c.bgSunken }} accessibilityLabel="Spotify player">
        <WebView
          source={{ uri: embedUrl }}
          style={{ flex: 1, backgroundColor: 'transparent' }}
          originWhitelist={['https://open.spotify.com']}
          onShouldStartLoadWithRequest={(req) => {
            const v = navigationVerdict(req.url, embedUrl);
            if (v.action === 'open_outside') void openCleanUrl(v.url);
            return v.action === 'allow';
          }}
          onError={() => setFailed(true)}
          onHttpError={() => setFailed(true)}
          // Nothing of ours goes in, and nothing is kept afterwards.
          injectedJavaScript={undefined}
          injectedJavaScriptBeforeContentLoaded={undefined}
          incognito
          cacheEnabled={false}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          allowsLinkPreview={false}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          mixedContentMode="never"
          geolocationEnabled={false}
          saveFormDataDisabled
          allowsInlineMediaPlayback
          scrollEnabled={false}
          javaScriptEnabled
          domStorageEnabled
        />
      </View>
      {failed ? <Text variant="small" tone="statusErrorText">The player could not load. Check your connection, or use the button below to open it in Spotify.</Text> : null}
      <View style={{ alignItems: 'flex-start' }}><Button label="Stop the player" kind="quiet" onPress={() => setLoaded(false)} /></View>
    </View>
  );
}
