import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChecksScreen from './app/ChecksScreen';
import MapScreen from './app/MapScreen';
import device from './modules/device';
import { reminderTime } from './src/core/expiry';
import { load, save } from './src/data/db';
import { installedPack } from './src/data/pack';
import { resume } from './src/data/session';
import { t } from './src/i18n';

/** With a free Apple account the app stops opening after 7 days, so say so the day before. */
async function remindBeforeExpiry(): Promise<void> {
  const expiry = device?.installExpiry();
  const at = expiry ? reminderTime(expiry, Date.now()) : null;
  if (!device || !at || !(await device.requestAlerts())) return;
  await device.remind('expiry', t.expiryReminder, t.expiryReminderBody, at);
}

const defaultUrl = (Constants.expoConfig?.extra?.packUrl as string | undefined) ?? '';

export default function App() {
  const [packUrl, setPackUrl] = useState(() => load<string>('pack-url') || defaultUrl);
  const [checks, setChecks] = useState(() => !installedPack());
  useEffect(() => {
    resume().catch((e) => console.warn('resume', e));
    remindBeforeExpiry().catch((e) => console.warn('reminder', e));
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
