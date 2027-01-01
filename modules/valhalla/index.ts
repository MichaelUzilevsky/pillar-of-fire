import { requireOptionalNativeModule } from 'expo';

type Native = {
  open(tilesUri: string, elevationUri: string): Promise<void>;
  route(request: string): Promise<string>;
  height(request: string): Promise<string>;
  traceAttributes(request: string): Promise<string>;
  close(): Promise<void>;
};

/** Null on platforms without the on-phone router (Android, for now). */
export default requireOptionalNativeModule<Native>('PillarOfFireValhalla');
