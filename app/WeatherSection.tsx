import { Text, View } from 'react-native';
import { freshness } from '../src/core/freshness';
import type { LngLat } from '../src/core/geo';
import { warningWindow } from '../src/core/validity';
import type { DayWeather } from '../src/core/weather';
import { ltr, t } from '../src/i18n';
import { dateTime, dayName } from '../src/i18n/format';
import { Button, Notice, s, Section } from './ui';
import { forecastFor, type useWeather } from './weatherData';

const HOT_C = 32;
/** The feed is normally rebuilt often; one this old may be stuck. */
const OLD_FEED_MS = 48 * 3_600_000;
const WET_MM = 1;

function Age({ fetched }: { fetched: number }) {
  const how = freshness(fetched, Date.now());
  const ago = t.updatedAgo(Math.round((Date.now() - fetched) / 60_000));
  if (how === 'unknown') return <Notice tone="warn">{`${t.unknownOffline}. ${t.updated(dateTime(fetched))}`}</Notice>;
  return how === 'old' ? <Notice tone="warn">{ago}</Notice> : <Text style={s.caption}>{ago}</Text>;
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
      {feels !== null && feels >= HOT_C && <Notice tone="warn">{t.hot(Math.round(feels))}</Notice>}
      {rainMm !== null && rainMm >= WET_MM && <Notice tone="warn">{t.wet}</Notice>}
    </View>
  );
}

/** Official warnings, then the forecast for each day, each marked with how old it is. */
export function WeatherSection({ weather, days }: {
  weather: ReturnType<typeof useWeather>; days: { date: string; point: LngLat }[];
}) {
  const { forecast, warnings, failed, busy, update } = weather;
  // After a day without an update, neither "no warnings" nor a forecast can be relied on.
  const known = freshness(warnings?.fetched ?? null, Date.now()) !== 'unknown';
  return (
    <>
      <Section title={t.official}>
        {!warnings && <Notice tone="warn">{t.warningsUnknown}</Notice>}
        {warnings && <Age fetched={warnings.fetched} />}
        {warnings?.published != null && <Text style={s.caption}>{t.issued(dateTime(warnings.published))}</Text>}
        {warnings?.published != null && warnings.fetched - warnings.published > OLD_FEED_MS && (
          <Notice tone="warn">{t.oldFeed}</Notice>
        )}
        {warnings && known && !warnings.items.length && <Text style={s.body}>{t.noWarnings}</Text>}
        {warnings?.items.map((w) => {
          const window = warningWindow(w.text);
          const hours = window && t.validHours(window.day, ltr(`${window.from}–${window.until}`));
          return <Notice key={`${w.title}${w.text}`} tone="danger">{[w.title, hours, w.text].filter(Boolean).join('\n')}</Notice>;
        })}
        <Text style={s.caption}>{t.floodNote}</Text>
      </Section>
      <Section title={t.weather}>
        {failed && <Notice tone="warn">{t.weatherFailed}</Notice>}
        {forecast ? <Age fetched={forecast.fetched} /> : <Notice tone="warn">{t.noForecast}</Notice>}
        {forecast && freshness(forecast.fetched, Date.now()) !== 'unknown' && days.map((day, i) => {
          const on = forecastFor(forecast, day.point, day.date);
          return (
            <View key={day.date} style={{ gap: 4 }}>
              <Text style={s.buttonText}>{`${t.dayN(i + 1)} · ${dayName(day.date)}`}</Text>
              {on ? <DayForecast weather={on} /> : <Text style={s.caption}>{t.beyondForecast}</Text>}
            </View>
          );
        })}
        <Button label={t.refresh} busy={busy} onPress={update} />
      </Section>
    </>
  );
}
