import { requireOptionalNativeModule } from 'expo';

type Native = {
  requestAlerts(): Promise<boolean>;
  alert(title: string, body: string, language: string): Promise<void>;
  remind(id: string, title: string, body: string, atMs: number): Promise<void>;
  installExpiry(): number | null;
  skipBackup(uri: string): void;
};

export default requireOptionalNativeModule<Native>('PillarOfFireDevice');
