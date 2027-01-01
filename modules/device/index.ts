import { requireOptionalNativeModule } from 'expo';

type Native = {
  requestAlerts(): Promise<boolean>;
  /** Notification, vibration pattern and speech. A null language stays silent; a null pattern stays still. */
  cue(title: string, body: string, language: string | null, pattern: string | null): Promise<void>;
  /** Battery level from 0 to 1, or null when iOS won't say. */
  battery(): number | null;
  copy(text: string): Promise<void>;
  remind(id: string, title: string, body: string, atMs: number): Promise<void>;
  installExpiry(): number | null;
  skipBackup(uri: string): void;
};

export default requireOptionalNativeModule<Native>('PillarOfFireDevice');
