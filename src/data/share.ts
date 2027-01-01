import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Hands a GPX file to the share sheet. */
export async function shareGpx(name: string, gpx: string): Promise<void> {
  const safe = name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'pillar-of-fire';
  const file = new File(Paths.cache, `${safe}.gpx`);
  file.writeSync(gpx);
  await Sharing.shareAsync(file.uri, { UTI: 'com.topografix.gpx', mimeType: 'application/gpx+xml' });
}
