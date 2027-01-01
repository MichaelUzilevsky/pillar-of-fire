import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChecksScreen from './app/ChecksScreen';
import MapScreen from './app/MapScreen';
import { load, save } from './src/data/db';
import { installedPack } from './src/data/pack';
import { resume } from './src/data/session';

const defaultUrl = (Constants.expoConfig?.extra?.packUrl as string | undefined) ?? '';

export default function App() {
  const [packUrl, setPackUrl] = useState(() => load<string>('pack-url') || defaultUrl);
  const [checks, setChecks] = useState(() => !installedPack());
  useEffect(() => {
    resume().catch((e) => console.warn('resume', e));
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {checks ? (
        <ChecksScreen
          packUrl={packUrl}
          onPackUrl={(url) => {
            setPackUrl(url);
            save('pack-url', url);
          }}
          onClose={() => setChecks(false)}
        />
      ) : (
        <MapScreen packUrl={packUrl} onOpenChecks={() => setChecks(true)} />
      )}
    </SafeAreaProvider>
  );
}
