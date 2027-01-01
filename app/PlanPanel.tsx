import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { climbStats } from '../src/core/elevation';
import { lineLength } from '../src/core/geo';
import { walkingMinutes, type Walker } from '../src/core/walktime';
import { t } from '../src/i18n';
import { Hazards } from './Hazards';
import { Button, Notice, ProfileChart, s, Stat } from './ui';
import type { usePlan } from './usePlan';

/** The figures for the route you are drawing. */
export function PlanPanel({ plan, walker, onScrub, onDetails, onShare, onStart, starting }: {
  plan: ReturnType<typeof usePlan>; walker: Walker; onScrub: (d: number | null) => void;
  onDetails: () => void; onShare: () => void; onStart: () => void; starting: boolean;
}) {
  const { line, profile, difficulty, crossings, outside, days } = plan;
  const stats = useMemo(() => (profile ? climbStats(profile) : null), [profile]);
  return (
    <>
      <View style={s.row}>
        <Stat label={t.distance} value={t.km(lineLength(line))} />
        {stats && <Stat label={t.climb} value={t.metres(stats.climb)} />}
        {stats && <Stat label={t.descent} value={t.metres(stats.descent)} />}
        {profile && <Stat label={t.walking} value={t.duration(walkingMinutes(profile, walker))} />}
      </View>
      <Hazards crossings={crossings} outside={outside} />
      {days.length > 1 && <Notice>{`${t.days}: ${days.length}`}</Notice>}
      <View style={s.row}>
        <Button label={t.details} onPress={onDetails} />
        <Button label={t.share} onPress={onShare} />
      </View>
      <Button label={t.start} kind="main" disabled={starting || profile === undefined} onPress={onStart} />
      {profile ? <ProfileChart profile={profile} onScrub={onScrub} />
        : <Text style={s.caption}>{profile === null ? t.noHeights : t.working}</Text>}
      {stats && <Text style={s.caption}>{`${t.steepest} ${Math.round(stats.steepest)}%`}</Text>}
      <Text style={s.caption}>
        {difficulty === undefined ? t.working : difficulty === null ? t.difficultyUnchecked
          : difficulty === 'none' ? t.difficultyUnknown
            : t.difficulty(t.grades[difficulty.hardest], Math.round(difficulty.mapped * 100))}
      </Text>
    </>
  );
}
