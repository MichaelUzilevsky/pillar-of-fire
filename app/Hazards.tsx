import { Text } from 'react-native';
import type { Crossing } from '../src/core/hazards';
import { t } from '../src/i18n';
import { placeName } from '../src/i18n/format';
import { Notice, s } from './ui';

/** Warning areas the route passes through. Says so when the check could not be made. */
export function Hazards({ crossings, outside }: { crossings: Crossing[] | null; outside: boolean }) {
  if (!crossings) return <Notice tone="warn">{t.hazardUnknown}</Notice>;
  const serious = crossings.filter((c) => c.kind !== 'reserve');
  const reserves = crossings.filter((c) => c.kind === 'reserve');
  const describe = (c: Crossing) => t.hazardOn(t.hazard[c.kind], placeName(c), t.km(c.from));
  return (
    <>
      {outside && <Notice tone="warn">{t.hazardOutside}</Notice>}
      {!serious.length && !outside && <Text style={s.caption}>{t.hazardNone}</Text>}
      {serious.length > 0 && <Notice tone="danger">{`${serious.map(describe).join('\n')}\n${t.hazardCheck}`}</Notice>}
      {reserves.length > 0 && <Text style={s.caption}>{`${reserves.map(describe).join('\n')}\n${t.campingRule}`}</Text>}
    </>
  );
}
