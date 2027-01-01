import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { isLoop, outAndBack, reverse } from '../src/core/edit';
import { climbStats, gradeAt, heightAt } from '../src/core/elevation';
import { lineLength } from '../src/core/geo';
import { isReliable, isWater, nextAhead } from '../src/core/places';
import type { Prefs } from '../src/core/prefs';
import { sliceProfile } from '../src/core/stages';
import type { Cache, Pin } from '../src/core/trek';
import { walkingMinutes } from '../src/core/walktime';
import { dayKey } from '../src/core/weather';
import { cacheStops } from '../src/core/water';
import { REACH_M } from '../src/data/session';
import { waterChecks } from '../src/data/treks';
import { t } from '../src/i18n';
import { placeName } from '../src/i18n/format';
import { Hazards } from './Hazards';
import { ProfileChart, type ProfilePin } from './ProfileChart';
import { DayList, DifficultyBadge, WayBar, WaypointList } from './RouteDetails';
import { Button, Field, Notice, s, Stat, Stepper } from './ui';
import type { PlanState } from './usePlan';

/** What the next tap on the map does. */
export type Tool = 'cache' | 'trailhead' | 'bailout' | null;

const TOOLS = [['cache', t.addCache], ['trailhead', t.addTrailhead], ['bailout', t.addBailout]] as const;

function CacheRow({ cache, onChange, onRemove }: { cache: Cache; onChange: (next: Cache) => void; onRemove: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Stepper label={`${t.litresStashed} · ${t.datePlaced}: ${cache.date}`} value={t.cache(cache.litres)}
        onLess={() => onChange({ ...cache, litres: Math.max(1, cache.litres - 1) })}
        onMore={() => onChange({ ...cache, litres: Math.min(40, cache.litres + 1) })} />
      <View style={s.row}>
        <Button label={cache.confirmed ? t.confirmed : t.planned} kind={cache.confirmed ? 'main' : 'plain'}
          onPress={() => onChange({ ...cache, confirmed: !cache.confirmed })} />
        <Button label={t.remove} onPress={onRemove} />
      </View>
    </View>
  );
}

function PinRow({ pin, onChange, onRemove }: { pin: Pin; onChange: (next: Pin) => void; onRemove: () => void }) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1 }}>
        <Field label={`${pin.kind === 'trailhead' ? t.addTrailhead : t.addBailout}: ${t.noteText}`} value={pin.text}
          onChangeText={(text) => onChange({ ...pin, text })} />
      </View>
      <View><Button label={t.remove} onPress={onRemove} /></View>
    </View>
  );
}

/** The planner's drawer: the route's figures first, then its shape, days and points. */
export function PlanPanel({ plan, prefs, snap, tool, onTool, grade, onGrade, onScrub, onBrief, onClose }: {
  plan: PlanState; prefs: Prefs; snap: boolean; tool: Tool; onTool: (tool: Tool) => void;
  grade: boolean; onGrade: (on: boolean) => void; onScrub: (d: number | null) => void; onBrief: () => void; onClose: () => void;
}) {
  const { trek, setTrek, line, profile, analysis, spurs, crossings, outside, found, days, busy } = plan;
  const [more, setMore] = useState(false);
  const stats = useMemo(() => (profile ? climbStats(profile) : null), [profile]);
  const drawn = line.length > 1;

  const describe = (along: number) => {
    const p = profile!;
    const water = found && nextAhead(found, along, isWater);
    const minutes = along > 0 ? walkingMinutes(sliceProfile(p, 0, along), prefs.walker) : 0;
    const text = t.scrubLine(t.km(along), t.metres(heightAt(p, along)), Math.round(gradeAt(p, along)), t.duration(minutes));
    if (!water) return text;
    const sure = isReliable(water, waterChecks(), dayKey(new Date()), prefs.springTrustDays);
    return `${text}\n${t.nextWater}: ${placeName(water) || t.kinds[water.class]}, ${t.km(water.along - along)}${sure ? '' : ` (${t.unverified})`}`;
  };

  const pins = (): ProfilePin[] => {
    const today = dayKey(new Date());
    const checks = waterChecks();
    const sources = (found ?? []).flatMap((p): ProfilePin[] => {
      if (p.class === 'camp_site') return [{ along: p.along, kind: 'camp' }];
      const sure = isReliable(p, checks, today, prefs.springTrustDays);
      return sure || isWater(p) ? [{ along: p.along, kind: sure ? 'sure' : 'unsure' }] : [];
    });
    return [...sources, ...cacheStops(line, trek.caches ?? [], REACH_M).map((along) => ({ along, kind: 'sure' as const }))];
  };

  return (
    <>
      <View style={s.row}>
        <Button label={t.done} onPress={onClose} />
        <Button label={t.undo} disabled={busy || !plan.canUndo} onPress={plan.undo} />
        <Button label={t.more} kind={more ? 'main' : 'plain'} busy={busy} onPress={() => setMore(!more)} />
      </View>
      {more && (
        <>
          <View style={s.row}>
            <Button label={t.redo} disabled={busy || !plan.canRedo} onPress={plan.redo} />
            <Button label={t.outBack} disabled={!drawn} onPress={() => plan.edit(outAndBack)} />
            <Button label={t.closeLoop} disabled={!drawn || isLoop(trek)} onPress={() => plan.add(line[0], snap)} />
            <Button label={t.reverse} disabled={!drawn} onPress={() => plan.edit(reverse)} />
            <Button label={t.grade} kind={grade ? 'main' : 'plain'} disabled={!profile} onPress={() => onGrade(!grade)} />
            <Button label={t.clear} disabled={busy || !trek.points.length} onPress={plan.clear} />
          </View>
          <View style={s.row}>
            {TOOLS.map(([key, name]) => (
              <Button key={key} label={name} kind={tool === key ? 'main' : 'plain'} onPress={() => onTool(tool === key ? null : key)} />
            ))}
          </View>
        </>
      )}
      {plan.message && <Notice tone="danger">{plan.message}</Notice>}
      {(tool || busy || !drawn) && (
        <Text style={s.caption}>
          {tool ? t.tapToPlace(TOOLS.find(([k]) => k === tool)![1]) : busy ? t.routing : trek.points.length ? t.planNext : t.planHint}
        </Text>
      )}
      {drawn && (
        <>
          <View style={s.row}>
            <Stat label={t.distance} value={t.km(lineLength(line))} />
            {stats && <Stat label={t.climb} value={`↑${t.metres(stats.climb)}`} />}
            {stats && <Stat label={t.descent} value={`↓${t.metres(stats.descent)}`} />}
            {profile && <Stat label={t.walking} value={t.duration(walkingMinutes(profile, prefs.walker))} />}
          </View>
          <DifficultyBadge analysis={analysis} />
          <Button label={t.openBrief} kind="main" onPress={onBrief} />
          {spurs.map((spur) => <Notice key={spur.at} tone="warn">{t.spur(Math.round(spur.metres), t.km(spur.at))}</Notice>)}
          {trek.off?.some(Boolean) && <Notice tone="warn">{t.offTrail}</Notice>}
          <Hazards crossings={crossings} outside={outside} />
          {profile ? (
            <ProfileChart profile={profile} pins={pins()} dividers={days.slice(0, -1).map((d) => d.to)}
              onScrub={onScrub} describe={describe} />
          ) : <Text style={s.caption}>{profile === null ? t.noHeights : t.working}</Text>}
          {analysis && <WayBar ways={analysis.ways} />}
          <DayList plan={plan} prefs={prefs} />
        </>
      )}
      <WaypointList plan={plan} prefs={prefs} />
      {trek.caches?.map((cache) => (
        <CacheRow key={cache.id} cache={cache}
          onChange={(next) => setTrek((old) => ({ ...old, caches: old.caches!.map((c) => (c.id === next.id ? next : c)) }))}
          onRemove={() => setTrek((old) => ({ ...old, caches: old.caches!.filter((c) => c.id !== cache.id) }))} />
      ))}
      {trek.pins?.map((pin) => (
        <PinRow key={pin.id} pin={pin}
          onChange={(next) => setTrek((old) => ({ ...old, pins: old.pins!.map((x) => (x.id === next.id ? next : x)) }))}
          onRemove={() => setTrek((old) => ({ ...old, pins: old.pins!.filter((x) => x.id !== pin.id) }))} />
      ))}
    </>
  );
}
