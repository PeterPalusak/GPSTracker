/**
 * Statistics of a log, computed from its accepted fixes only (§12, REQ-STAT-20).
 *
 * The raw positions are never changed. Cleaning decides which fixes count,
 * and the statistics sum over those. Inside a stop, distance adds nothing and
 * the time counts as stopped time (REQ-CLN-7). The function also returns the
 * flags for every fix, so the caller can write them back to storage.
 */

import { clean, isExcludingFlag } from './cleaning/clean';
import { CLEANING_VERSION, type RouteActivity } from './cleaning/constants';
import { finalise, createAccumulator, MOVING_THRESHOLD_MPS, type StatsAccumulator } from './statistics';
import { haversine, impliedSpeed } from './geo';
import type { CleaningFlag, Fix, MotionSample, PauseInterval, Stats } from './types';
import { motionStillFrom } from './cleaning/sensor';

export interface DataQuality {
  fixesTotal: number;
  fixesAccepted: number;
  /** Fixes excluded, by flag. A fix with two exclusion flags counts under both. */
  excluded: Partial<Record<CleaningFlag, number>>;
  /** Median horizontal accuracy of the accepted fixes, or null if none reported one. */
  medianAccuracy: number | null;
  /** Milliseconds spanned by stale fixes (REQ-CLN-9). */
  staleTime: number;
  /** Milliseconds of stops that the accelerometer confirmed as still (REQ-CLN-10). */
  stopTimeConfirmed: number;
}

export interface TrackStats extends Stats {
  /** Milliseconds in stop periods (REQ-CLN-6, REQ-CLN-8). Not moving time. */
  stoppedTime: number;
  /** Signal loss: gaps over 60 s that are not stops or pauses (REQ-STAT-21). */
  signalLoss: { time: number; count: number };
  quality: DataQuality;
  /** The rules and activity these figures were computed with (REQ-CLN-14). */
  cleaning: { version: number; activity: RouteActivity };
}

export interface TrackStatsOptions {
  startedAt: number;
  endedAt: number;
  pauses: readonly PauseInterval[];
  activity: RouteActivity;
  /** Accelerometer samples of the log, if any (REQ-CLN-10). */
  motion?: readonly MotionSample[];
}

export interface TrackStatsResult {
  stats: TrackStats;
  /** Flags for each input fix, in input order, to be written back (REQ-STO-2). */
  flags: CleaningFlag[][];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Speed at a fix, as statistics.ts defines it: the device's value, else implied. */
function speedAt(fix: Fix, prev: Fix | null): number | null {
  if (fix.spd !== null && Number.isFinite(fix.spd) && fix.spd >= 0) return fix.spd;
  return prev ? impliedSpeed(prev, fix) : null;
}

export function computeTrackStats(fixes: readonly Fix[], opts: TrackStatsOptions): TrackStatsResult {
  const motionStill = opts.motion ? motionStillFrom(opts.motion) : undefined;
  const result = clean({
    fixes,
    pauses: opts.pauses,
    activity: opts.activity,
    ...(motionStill ? { motionStill } : {}),
  });

  // Stopped spans: stop runs and gaps that count as stops (REQ-CLN-6, REQ-CLN-8).
  const stopped = [
    ...result.stops.map((s) => ({ fromT: s.fromT, toT: s.toT, confirmed: s.confirmed })),
    ...result.gaps
      .filter((g) => g.kind === 'stop')
      .map((g) => ({ fromT: g.fromT, toT: g.toT, confirmed: g.confirmed })),
  ].sort((a, b) => a.fromT - b.fromT);

  let stopIndex = 0;
  const inStop = (fromT: number, toT: number): boolean => {
    while (stopIndex < stopped.length && stopped[stopIndex]!.toT < fromT) stopIndex++;
    const s = stopped[stopIndex];
    return s !== undefined && s.fromT <= fromT && toT <= s.toT;
  };

  const acc: StatsAccumulator = createAccumulator();
  let stoppedTime = 0;
  let prev: Fix | null = null;
  const accuracies: number[] = [];

  for (let i = 0; i < fixes.length; i++) {
    if (!result.accepted[i]) continue;
    const fix = fixes[i]!;
    if (fix.acc !== null && Number.isFinite(fix.acc)) accuracies.push(fix.acc);

    let speed: number | null = null;
    const stoppedPair = prev !== null && inStop(prev.t, fix.t);

    if (prev) {
      const dt = fix.t - prev.t;
      if (stoppedPair) {
        stoppedTime += dt;
      } else {
        acc.distance += haversine(prev, fix);
        speed = speedAt(fix, prev);
        if (dt > 0 && speed !== null && speed >= MOVING_THRESHOLD_MPS) acc.movingTime += dt;
      }
    } else {
      speed = speedAt(fix, null);
    }

    if (!stoppedPair && speed !== null && speed > acc.maxSpeed) acc.maxSpeed = speed;

    if (fix.alt !== null && Number.isFinite(fix.alt)) {
      acc.minAlt = acc.minAlt === null ? fix.alt : Math.min(acc.minAlt, fix.alt);
      acc.maxAlt = acc.maxAlt === null ? fix.alt : Math.max(acc.maxAlt, fix.alt);
      if (acc.prevAlt !== null) {
        const d = fix.alt - acc.prevAlt;
        if (d > 0) acc.gain += d;
        else acc.drop += -d;
      }
      acc.prevAlt = fix.alt;
    }

    prev = fix;
    acc.count += 1;
  }

  const base = finalise(acc, { startedAt: opts.startedAt, endedAt: opts.endedAt, pauses: opts.pauses });

  const excluded: Partial<Record<CleaningFlag, number>> = {};
  let staleTime = 0;
  result.flags.forEach((flags, i) => {
    for (const flag of flags) {
      if (isExcludingFlag(flag)) excluded[flag] = (excluded[flag] ?? 0) + 1;
    }
    if (flags.includes('STALE') && i > 0) staleTime += fixes[i]!.t - fixes[i - 1]!.t;
  });

  const stopTimeConfirmed = stopped
    .filter((s) => s.confirmed === true)
    .reduce((sum, s) => sum + (s.toT - s.fromT), 0);

  const signalLoss = result.gaps
    .filter((g) => g.kind === 'loss')
    .reduce(
      (sum, g) => ({ time: sum.time + (g.toT - g.fromT), count: sum.count + 1 }),
      { time: 0, count: 0 },
    );

  const stats: TrackStats = {
    ...base,
    stoppedTime,
    signalLoss,
    quality: {
      fixesTotal: fixes.length,
      fixesAccepted: result.accepted.filter(Boolean).length,
      excluded,
      medianAccuracy: median(accuracies),
      staleTime,
      stopTimeConfirmed,
    },
    cleaning: { version: CLEANING_VERSION, activity: opts.activity },
  };

  return { stats, flags: result.flags };
}

/** Whether statistics are the final, cleaned figures of a stopped log. */
export function isTrackStats(stats: Stats): stats is TrackStats {
  return 'quality' in stats;
}

/**
 * The activity a log is judged by: a performance log uses its vehicle (REQ-ACC-7),
 * a route log uses the activity chosen in Settings (REQ-SET-13).
 */
export function activityForLog(
  log: { type?: 'route' | 'performance'; vehicle?: 'motorcycle' | 'car' | 'bicycle' | null },
  routeActivity: RouteActivity,
): RouteActivity {
  if (log.type !== 'performance') return routeActivity;
  switch (log.vehicle) {
    case 'car':
      return 'car';
    case 'bicycle':
      return 'bicycle';
    default:
      return 'motorbike';
  }
}

/**
 * Whether stored statistics were computed with the current rules and activity.
 * If not, they are recalculated the next time the log is opened (REQ-CLN-14).
 */
export function statsAreCurrent(
  stats: Partial<TrackStats> | null | undefined,
  activity: RouteActivity,
): boolean {
  return (
    stats?.cleaning?.version === CLEANING_VERSION && stats.cleaning.activity === activity
  );
}
