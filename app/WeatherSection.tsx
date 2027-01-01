import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { distance, type LngLat } from '../src/core/geo';
import { isStale, type DayWeather } from '../src/core/weather';
import {
  fetchForecast, fetchWarnings, savedForecast, savedWarnings, type Forecast,
} from '../src/data/weather';
import { language, t } from '../src/i18n';
import { dateTime, dayName } from '../src/i18n/format';
import { Button, Notice, s, Section } from './ui';

const HOT_C = 32;
/** The feed is normally rebuilt often; one this old may be stuck. */
const OLD_FEED_MS = 48 * 3_600_000;
const WET_MM = 1;
/** A saved forecast point further than this from the day's route no longer describes it. */
const SAME_PLACE_M = 5000;

/** The saved forecast for a day, or undefined when nothing saved covers that date and place. */
export function forecastFor(saved: Forecast | null, point: LngLat, day: string): DayWeather | undefined {
  if (!saved) return undefined;
  const i = saved.points.findIndex((p) => distance(p, point) < SAME_PLACE_M);
  return saved.days[i]?.find((d) => d.date === day);
}

function DayForecast({ weather }: { weather: DayWeather }) {
  const { high, low, rainMm, rainChance, wind } = weather;
  const feels = weather.feels ?? high;
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.body}>
        {[
          high === null || low === null ? t.tempUnknown : t.temps(Math.round(high), Math.round(low)),
          rainMm === null ? t.rainUnknown : t.rain(rainMm, rainChance),
          wind === null ? t.windUnknown : t.wind(Math.round(wind)),
        ].join(' · ')}
      </Text>
      {feels !== null && feels >= HOT_C && <Notice danger>{t.hot(Math.round(feels))}</Notice>}
      {rainMm !== null && rainMm >= WET_MM && <Notice danger>{t.wet}</Notice>}
    </View>
  );
}

/** Forecast for each day and the official warnings, both marked with when they were fetched. */
export function WeatherSection({ trekId, days, onSaved }: {
  trekId: string; days: { date: string; point: LngLat }[]; onSaved: (forecast: Forecast) => void;
}) {
  const [forecast, setForecast] = useState(() => savedForecast(trekId));
  const [warnings, setWarnings] = useState(() => savedWarnings(language));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    const results = await Promise.allSettled([
      days.length ? fetchForecast(trekId, days.map((d) => d.point)).then((next) => {
        setForecast(next);
        onSaved(next);
      }) : Promise.resolve(),
      fetchWarnings(language).then(setWarnings),
    ]);
    const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));
    errors.forEach((e) => console.warn('weather', e));
    setFailed(errors.length > 0);
    setBusy(false);
  }, [trekId, days, onSaved]);

  // Once when opened, if what is saved is old or doesn't cover these days.
  useEffect(() => {
    const now = Date.now();
    const covered = days.every((d) => forecastFor(forecast, d.point, d.date));
    if (!covered || !forecast || isStale(forecast.fetched, now) || !warnings || isStale(warnings.fetched, now)) update();
  }, [days.length]);

  return (
    <>
      <Section title={t.weather}>
        {failed && <Notice danger>{t.weatherFailed}</Notice>}
        {forecast ? <Text style={s.caption}>{t.updated(dateTime(forecast.fetched))}</Text>
          : <Notice danger>{t.noForecast}</Notice>}
        {forecast && isStale(forecast.fetched, Date.now()) && <Notice danger>{t.stale}</Notice>}
        {forecast && days.map((day, i) => {
          const weather = forecastFor(forecast, day.point, day.date);
          return (
            <View key={day.date} style={{ gap: 4 }}>
              <Text style={s.buttonText}>{`${t.dayN(i + 1)} · ${dayName(day.date)}`}</Text>
              {weather ? <DayForecast weather={weather} /> : <Text style={s.caption}>{t.beyondForecast}</Text>}
            </View>
          );
        })}
        <Button label={t.refresh} busy={busy} onPress={update} />
      </Section>
      <Section title={t.official}>
        {!warnings && <Notice danger>{t.warningsUnknown}</Notice>}
        {warnings && <Text style={s.caption}>{t.updated(dateTime(warnings.fetched))}</Text>}
        {warnings?.published != null && <Text style={s.caption}>{t.issued(dateTime(warnings.published))}</Text>}
        {warnings && isStale(warnings.fetched, Date.now()) && <Notice danger>{t.staleWarnings}</Notice>}
        {warnings?.published != null && warnings.fetched - warnings.published > OLD_FEED_MS && (
          <Notice danger>{t.oldFeed}</Notice>
        )}
        {warnings && !warnings.items.length && <Text style={s.body}>{t.noWarnings}</Text>}
        {warnings?.items.map((w) => <Notice key={`${w.title}${w.text}`} danger>{`${w.title}\n${w.text}`}</Notice>)}
      </Section>
    </>
  );
}
