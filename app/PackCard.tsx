import { useState } from 'react';
import { installedPack, installPack, PackError, type Progress } from '../src/data/pack';
import { t } from '../src/i18n';
import { date } from '../src/i18n/format';
import { Text } from 'react-native';
import { Button, Notice, s } from './ui';

/** The state of the Israel map pack, with download or update. */
export function PackCard({ packUrl, onChanged }: { packUrl: string; onChanged?: () => void }) {
  const [pack, setPack] = useState(installedPack);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    setError(null);
    setProgress({ phase: 'checking', fraction: 0 });
    try {
      setPack(await installPack(packUrl, setProgress));
      onChanged?.();
    } catch (e) {
      setError(e instanceof PackError ? t.packErrors[e.kind] : `${t.error}: ${String(e)}`);
    } finally {
      setProgress(null);
    }
  };

  return (
    <>
      <Text style={s.body}>
        {pack
          ? t.packReady(Math.round(pack.files.reduce((n, f) => n + f.size, 0) / 1e6), date(new Date(pack.built)))
          : t.packNone}
      </Text>
      {progress ? (
        <Notice>{progress.phase === 'checking' ? t.checking : t.downloading(Math.floor(progress.fraction * 100))}</Notice>
      ) : (
        <Button label={pack ? t.update : t.download} kind={pack ? 'plain' : 'main'} onPress={download} />
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </>
  );
}
