import { useCallback, useMemo, useState } from 'react';
import { Text, TextInput, View, StyleSheet } from 'react-native';
import device from '../modules/device';
import { daylight } from '../src/core/daylight';
import { endsAfter } from '../src/core/expiry';
import { cumulative, pointAt } from '../src/core/geo';
import type { Prefs } from '../src/core/prefs';
import { addDays, dayKey, isStale } from '../src/core/weather';
import { installedPack } from '../src/data/pack';
import { savedTreks, saveTrek } from '../src/data/treks';
import { savedForecast, type Forecast } from '../src/data/weather';
import { t } from '../src/i18n';
import { date, dayName, placeName, time } from '../src/i18n/format';
import { Hazards } from './Hazards';
import { litresFor, PlacesSection } from './PlacesSection';
import { Button, C, Notice, s, Screen, Section, Stepper } from './ui';
import type { usePlan } from './usePlan';
import { forecastFor, WeatherSection } from './WeatherSection';

type Check = { label: string; ok: boolean | null };

function Ready({ checks }: { checks: Check[] }) {
  return (
    <Section title={t.ready}>
      {checks.map(({ label, ok }) => (
        <Text key={label} style={[s.body, ok === false && { color: C.danger }]}>
          {`${ok === null ? '—' : ok ? '✓' : '✗'}  ${label}${ok === null ? ` (${t.notChecked})` : ok ? '' : ` (${t.missing})`}`}
        </Text>
      ))}
    </Section>
  );
}

/** Everything to look at before leaving: days, daylight, water, warnings and weather. */
export function TrekDetails({ plan, prefs, onClose }: {
  plan: ReturnType<typeof usePlan>; prefs: Prefs; onClose: () => void;
}) {
  const { trek, setTrek, line, profile, crossings, outside, found, days } = plan;
  const [saved, setSaved] = useState(() => savedTreks().some((x) => x.id === trek.id));
  const [forecast, setForecast] = useState(() => savedForecast(trek.id));
  const pack = installedPack();
  const expiry = device?.installExpiry() ?? null;
  const cum = useMemo(() => cumulative(line), [line]);

  const today = dayKey(new Date());
  // A trek whose last day has passed counts as undated, so nothing is judged against old dates.
  const start = trek.startDate && addDays(trek.startDate, Math.max(1, days.length) - 1) >= today ? trek.startDate : null;
  // Weather needs a date, so an undated trek is shown as if it started today.
  const dated = useMemo(
    () => (days.length ? days.map((d) => d.to) : [cum[cum.length - 1] ?? 0]).map((to, i, ends) => ({
      date: addDays(start ?? today, i),
      point: pointAt(line, cum, ((i ? ends[i - 1] : 0) + to) / 2),
    })),
    [days, start, today, line, cum]);

  const bbox = pack?.bbox;
  const expires = endsAfter(expiry, start ?? today, days.length || 1);
  const checks: Check[] = [
    { label: t.readyMap, ok: !!pack },
    { label: t.readyArea, ok: bbox ? !outside : null },
    { label: t.readyHeights, ok: !!profile },
    { label: t.readyPlaces, ok: !!found },
    {
      label: t.readyWeather,
      ok: start ? !!forecast && !isStale(forecast.fetched, Date.now())
        && dated.every((d) => forecastFor(forecast, d.point, d.date)) : null,
    },
    // Without days the length of the trek is unknown, so only a failure can be reported.
    { label: t.readyExpiry, ok: expiry === null ? null : expires ? false : days.length ? true : null },
  ];

  const step = (by: number) => {
    const next = start ? addDays(start, by) : by > 0 ? today : null;
    // A trek already under way may move back to today but no earlier.
    setTrek((old) => ({ ...old, startDate: next && next >= today ? next : null }));
  };
  const sleepAt = (along: number) => setTrek((old) => ({ ...old, stops: [...old.stops, along].sort((a, b) => a - b) }));
  const onForecast = useCallback((next: Forecast) => setForecast(next), []);

  return (
    <Screen title={t.details} onClose={onClose}>
      <View style={{ gap: 8 }}>
        <TextInput style={styles.input} value={trek.name} placeholder={t.trekName} accessibilityLabel={t.trekName}
          onChangeText={(name) => setTrek((old) => ({ ...old, name }))} />
        <Button label={saved ? t.saved : t.save} kind="main" disabled={saved}
          onPress={() => {
            saveTrek(trek);
            setSaved(true);
          }} />
        <Stepper label={t.startDate} value={start ? dayName(start) : t.noDate} onLess={() => step(-1)} onMore={() => step(1)} />
      </View>
      {expiry !== null && expires && (
        <Notice danger>{t.expiresDuring(date(new Date(expiry)))}</Notice>
      )}
      <Ready checks={checks} />
      <Hazards crossings={crossings} outside={outside} />
      <Section title={t.days}>
        {!days.length && <Notice danger>{profile === undefined ? t.working : t.noHeights}</Notice>}
        {days.map((day, i) => {
          const on = dated[i].date;
          const sun = daylight(new Date(`${on}T12:00:00`), pointAt(line, cum, day.to));
          const light = (sun.sunset.getTime() - sun.sunrise.getTime()) / 60_000;
          const last = i === days.length - 1;
          return (
            <View key={day.to} style={{ gap: 4 }}>
              <Text style={s.buttonText}>{start ? `${t.dayN(i + 1)} · ${dayName(on)}` : t.dayN(i + 1)}</Text>
              <Text style={s.body}>
                {t.dayTotals(t.km(day.metres), t.metres(day.climb), t.metres(day.descent), t.duration(day.minutes))}
              </Text>
              {!last && (
                <Text style={s.body}>
                  {day.camp ? t.nightAt(placeName(day.camp) || t.kinds.camp_site) : t.noCamp}
                </Text>
              )}
              <Text style={s.caption}>{`${t.sun(time(sun.sunrise), time(sun.sunset))} · ${t.waterNeed(String(litresFor(day.minutes, prefs.litresPerHour)))}`}</Text>
              {day.minutes > light && <Notice danger>{t.tooLong}</Notice>}
              {!last && trek.stops.includes(day.to) && (
                <View style={s.row}>
                  <Button label={t.dontSleep}
                    onPress={() => setTrek((old) => ({ ...old, stops: old.stops.filter((x) => x !== day.to) }))} />
                </View>
              )}
            </View>
          );
        })}
        {trek.stops.length > 0 && <Button label={t.autoDays} onPress={() => setTrek((old) => ({ ...old, stops: [] }))} />}
      </Section>
      <WeatherSection trekId={trek.id} days={dated} onSaved={onForecast} />
      <PlacesSection day={start && start > today ? start : today} line={line} profile={profile ?? null} found={found} walker={prefs.walker}
        litresPerHour={prefs.litresPerHour} onSleep={sleepAt} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, fontSize: 17,
    color: C.ink, backgroundColor: '#fff', textAlign: 'auto',
  },
});
