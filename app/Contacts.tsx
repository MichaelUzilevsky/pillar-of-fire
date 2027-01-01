import { Linking, Text, View, Alert } from 'react-native';
import { COORDINATION, dial, EMERGENCY } from '../src/core/contacts';
import { redNight } from '../src/core/palette';
import { ltr, t } from '../src/i18n';
import { Button, s } from './ui';

const open = (url: string) => Linking.openURL(url).catch((e) => Alert.alert(t.error, String(e)));

/** Red-on-black text for captions at night; nothing by day. */
const tint = (night?: boolean) => (night ? { color: redNight.ink } : null);

/** Army coordination numbers, tap to call. */
export function Coordination({ night }: { night?: boolean }) {
  return (
    <>
      {COORDINATION.map(({ area, numbers }) => (
        <View key={area} style={{ gap: 6 }}>
          <Text style={[s.caption, tint(night)]}>{t.coordinate(t.areas[area])}</Text>
          <View style={s.row}>
            {numbers.map((n) => (
              <Button key={n} kind={night ? 'night' : 'plain'} label={ltr(n)} onPress={() => open(`tel:${dial(n)}`)} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

/** The Nature and Parks Authority's line, for questions about trails and closures. */
export function ParksLine() {
  const parks = EMERGENCY.find((c) => c.key === 'parks')!;
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.caption}>{t.contacts.parks}</Text>
      <View style={s.row}><Button label={`${t.callIt} ${ltr(parks.call)}`} onPress={() => open(`tel:${dial(parks.call)}`)} /></View>
    </View>
  );
}

/** Emergency lines that work offline, with an SMS line where there is one. `body` pre-fills the text. */
export function Directory({ body, coordination = true, night }: { body?: string; coordination?: boolean; night?: boolean }) {
  return (
    <>
      {EMERGENCY.map((c) => (
        <View key={c.key} style={{ gap: 6 }}>
          <Text style={[s.caption, tint(night)]}>{t.contacts[c.key]}</Text>
          <View style={s.row}>
            <Button kind={night ? 'night' : c.key === 'parks' ? 'plain' : 'danger'} label={`${t.callIt} ${ltr(c.call)}`}
              onPress={() => open(`tel:${dial(c.call)}`)} />
            {c.sms && (
              <Button kind={night ? 'night' : 'plain'} label={`${t.textIt} ${ltr(c.sms)}`}
                onPress={() => open(`sms:${dial(c.sms!)}${body ? `&body=${encodeURIComponent(body)}` : ''}`)} />
            )}
          </View>
        </View>
      ))}
      {coordination && <Coordination night={night} />}
    </>
  );
}
