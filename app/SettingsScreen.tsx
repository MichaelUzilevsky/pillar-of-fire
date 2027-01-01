import { reloadAppAsync } from 'expo';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { COLOURS } from '../map-style/style';
import { factorFrom, type Sample } from '../src/core/calibration';
import { DEFAULT_PREFS, RANGES, WATER_PRESETS, type Prefs } from '../src/core/prefs';
import type { Language } from '../src/core/language';
import { load, save } from '../src/data/db';
import { installedPack } from '../src/data/pack';
import { chooseLanguage, language, t } from '../src/i18n';
import { date } from '../src/i18n/format';
import device from '../modules/device';
import { Directory } from './Contacts';
import { Button, Choice, LinkRow, Page, s, Section, Stepper } from './ui';

type Key = keyof typeof RANGES;
type Category = 'display' | 'hiker' | 'alerts' | 'power' | 'safety' | 'about';
export type Change = (next: Prefs) => void;

const bump = (value: number, key: Key, direction: number) =>
  Math.round(Math.min(RANGES[key].max, Math.max(RANGES[key].min, value + direction * RANGES[key].step)) * 100) / 100;

const onOff = [['on', t.on], ['off', t.off]] as const;
const LANGUAGES: [Language, string][] = [['en', 'English'], ['he', 'עברית']];
const [winter, mild, hot] = WATER_PRESETS;
const PRESET_CHOICES = [[winter, `${t.winter} ${winter}`], [mild, `${t.springFall} ${mild}`], [hot, `${t.summer} ${hot.toFixed(1)}`]] as const;

export const LanguageChoice = () => (
  <Choice label={t.appLanguage} value={language} options={LANGUAGES}
    onChange={(next) => {
      if (next !== language) chooseLanguage(next).catch((e) => Alert.alert(t.error, String(e)));
    }} />
);

export function DisplayChoices({ prefs, onChange }: { prefs: Prefs; onChange: Change }) {
  return (
    <>
      <LanguageChoice />
      <Choice label={t.mapLabels} value={prefs.mapLabels}
        options={(['match', 'he', 'en', 'both'] as const).map((k) => [k, t.labels[k]] as const)}
        onChange={(mapLabels) => onChange({ ...prefs, mapLabels })} />
      <Choice label={t.coordSystem} value={prefs.coords} options={[['itm', t.itm], ['wgs', t.wgs]]}
        onChange={(coords) => onChange({ ...prefs, coords })} />
    </>
  );
}

export function HikerChoices({ prefs, onChange }: { prefs: Prefs; onChange: Change }) {
  const walker = (key: 'flatSpeed' | 'packKg', label: string, show: (v: number) => string) => (
    <Stepper label={label} value={show(prefs.walker[key])}
      onLess={() => onChange({ ...prefs, walker: { ...prefs.walker, [key]: bump(prefs.walker[key], key, -1) } })}
      onMore={() => onChange({ ...prefs, walker: { ...prefs.walker, [key]: bump(prefs.walker[key], key, 1) } })} />
  );
  const plain = (key: 'dayKm' | 'dayClimb' | 'litresPerHour' | 'maxDifficulty', label: string, show: (v: number) => string) => (
    <Stepper label={label} value={show(prefs[key])}
      onLess={() => onChange({ ...prefs, [key]: bump(prefs[key], key, -1) })}
      onMore={() => onChange({ ...prefs, [key]: bump(prefs[key], key, 1) })} />
  );
  return (
    <>
      {walker('flatSpeed', t.flatSpeed, t.kmh)}
      {walker('packKg', t.packKg, t.kg)}
      {plain('dayKm', t.dayKm, (v) => t.km(v * 1000))}
      {plain('dayClimb', t.dayClimb, t.metres)}
      {plain('litresPerHour', t.litresPerHour, t.litres)}
      <Choice label={t.presets} value={prefs.litresPerHour} options={PRESET_CHOICES}
        onChange={(litresPerHour) => onChange({ ...prefs, litresPerHour })} />
      {plain('maxDifficulty', t.maxDifficulty, (v) => t.grades[v])}
    </>
  );
}

function Calibration({ prefs, onChange }: { prefs: Prefs; onChange: Change }) {
  const [samples, setSamples] = useState(() => load<Sample[]>('calibration') ?? []);
  const apply = (next: Sample[], calibrate: boolean) => {
    save('calibration', next);
    setSamples(next);
    onChange({ ...prefs, calibrate, walker: { ...prefs.walker, factor: calibrate ? factorFrom(next) : 1 } });
  };
  return (
    <Section title={t.calibrate}>
      <Choice value={prefs.calibrate ? 'on' : 'off'} options={onOff} onChange={(v) => apply(samples, v === 'on')} />
      <Text style={s.body}>{t.learned(Math.round((prefs.walker.factor - 1) * 100))}</Text>
      {samples.length > 0 && <Text style={s.caption}>{t.calibrationHikes}</Text>}
      {samples.map((sample) => (
        <Button key={sample.track} kind={sample.use ? 'main' : 'plain'}
          label={`${sample.use ? '✓ ' : ''}${t.ratio(date(new Date(sample.time)), Math.round((sample.ratio - 1) * 100))}`}
          onPress={() => apply(samples.map((x) => (x.track === sample.track ? { ...x, use: !x.use } : x)), prefs.calibrate)} />
      ))}
    </Section>
  );
}

const legend = ['red', 'blue', 'green', 'black', 'orange', 'purple'] as const;

function Detail({ category, prefs, onChange }: { category: Category; prefs: Prefs; onChange: Change }) {
  const step = (key: 'offRouteM' | 'springTrustDays' | 'zoneWarnM', label: string, show: (v: number) => string) => (
    <Stepper label={label} value={show(prefs[key])}
      onLess={() => onChange({ ...prefs, [key]: bump(prefs[key], key, -1) })}
      onMore={() => onChange({ ...prefs, [key]: bump(prefs[key], key, 1) })} />
  );
  if (category === 'display') {
    return (
      <>
        <DisplayChoices prefs={prefs} onChange={onChange} />
        <Choice label={t.theme} value={prefs.theme}
          options={(['daylight', 'auto', 'night'] as const).map((k) => [k, t.themes[k]] as const)}
          onChange={(theme) => {
            onChange({ ...prefs, theme });
            reloadAppAsync().catch((e) => Alert.alert(t.error, String(e)));
          }} />
        <Text style={s.caption}>{t.restartNote}</Text>
        <Section title={t.legend}>
          <View style={[s.row, { direction: 'ltr' }]}>
            {legend.map((c) => <View key={c} style={{ flex: 1, height: 18, borderRadius: 4, backgroundColor: COLOURS[c], borderWidth: 3, borderColor: '#fff' }} />)}
          </View>
          <Text style={s.body}>{t.legendText}</Text>
        </Section>
      </>
    );
  }
  if (category === 'hiker') {
    return (
      <>
        <HikerChoices prefs={prefs} onChange={onChange} />
        <Calibration prefs={prefs} onChange={onChange} />
      </>
    );
  }
  if (category === 'alerts') {
    return (
      <>
        {step('offRouteM', t.offRouteRadius, t.metres)}
        <Text style={s.caption}>{`${t.canyonNote}\n${t.hysteresis}`}</Text>
        <Choice label={t.voice} value={prefs.voice}
          options={(['off', 'critical', 'all'] as const).map((k) => [k, t.voices[k]] as const)}
          onChange={(voice) => onChange({ ...prefs, voice })} />
        <Button label={t.testVoice} onPress={() => testVoice()} />
        <Choice label={t.vibration} value={prefs.vibrate ? 'on' : 'off'} options={onOff}
          onChange={(v) => onChange({ ...prefs, vibrate: v === 'on' })} />
        <Choice label={t.sunsetBuffer} value={prefs.sunsetBufferMin}
          options={([30, 45, 60] as const).map((n) => [n, t.minutes(n)] as const)}
          onChange={(sunsetBufferMin) => onChange({ ...prefs, sunsetBufferMin })} />
      </>
    );
  }
  if (category === 'power') {
    return (
      <>
        <Choice label={t.defaultMode} value={prefs.navMode}
          options={(['normal', 'balanced', 'ultra'] as const).map((k) => [k, t.modes[k]] as const)}
          onChange={(navMode) => onChange({ ...prefs, navMode })} />
        {(['normal', 'balanced', 'ultra'] as const).map((k) => (
          <Section key={k} title={t.modes[k]}><Text style={s.body}>{t.modeInfo[k]}</Text></Section>
        ))}
      </>
    );
  }
  if (category === 'safety') {
    return (
      <>
        {step('springTrustDays', t.springTrust, t.days_)}
        {step('zoneWarnM', t.zoneBuffer, t.metres)}
        <Section title={t.directory}><Directory /></Section>
      </>
    );
  }
  const pack = installedPack();
  return (
    <>
      <Text style={s.body}>{t.units}</Text>
      <Text style={s.body}>{t.elevationSource}</Text>
      <Text style={s.body}>{pack ? t.packVersion(date(new Date(pack.built))) : t.noPackVersion}</Text>
      <Text style={s.caption}>{t.credits}</Text>
      <Button label={t.resetAll} kind="danger" onPress={() => {
        const ask = (title: string, then: () => void) => Alert.alert(title, undefined, [
          { text: t.cancel, style: 'cancel' }, { text: t.resetAll, style: 'destructive', onPress: then },
        ]);
        ask(t.resetAsk, () => ask(t.resetSure, () => {
          save('calibration', null);
          onChange(DEFAULT_PREFS);
        }));
      }} />
    </>
  );
}

export const testVoice = () => {
  device?.requestAlerts()
    .then(() => device?.cue('Pillar of Fire', t.voiceSample, language === 'he' ? 'he-IL' : 'en-US', 'test'))
    .catch((e) => Alert.alert(t.error, String(e)));
};

const CATEGORIES: [Category, string][] = [
  ['display', t.catDisplay], ['hiker', t.catHiker], ['alerts', t.catAlerts],
  ['power', t.catPower], ['safety', t.catSafety], ['about', t.catAbout],
];

export function SettingsScreen({ prefs, onChange }: { prefs: Prefs; onChange: Change }) {
  const [category, setCategory] = useState<Category | null>(null);
  if (!category) {
    return (
      <Page title={t.settings}>
        <View style={{ gap: 8 }}>
          {CATEGORIES.map(([key, name]) => <LinkRow key={key} label={name} onPress={() => setCategory(key)} />)}
        </View>
      </Page>
    );
  }
  return (
    <Page key={category} title={CATEGORIES.find(([k]) => k === category)![1]} onBack={() => setCategory(null)}>
      <Detail category={category} prefs={prefs} onChange={onChange} />
    </Page>
  );
}
