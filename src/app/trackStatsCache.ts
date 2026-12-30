/**
 * Stored track statistics, kept current with the cleaning rules (REQ-CLN-14).
 *
 * A finished log keeps the statistics it was stopped with. When the rules or
 * the route activity change, those statistics no longer match, so they are
 * recalculated from the stored fixes. This runs once at startup, after recovery.
 */

import type { RouteActivity } from '../core/cleaning/constants';
import { activityForLog, computeTrackStats, statsAreCurrent } from '../core/trackStats';
import type { SettingsStore } from '../platform/SettingsStore';
import type { LogRepository } from '../data/logRepository';

/** The route activity from Settings, read on demand (REQ-SET-13). */
export function routeActivityFrom(store: SettingsStore): () => Promise<RouteActivity> {
  return async () => (await store.load()).routeActivity;
}

/** Recalculate the statistics of every log that is not current. Returns how many. */
export async function refreshStaleStats(
  repository: LogRepository,
  loadRouteActivity: () => Promise<RouteActivity>,
): Promise<number> {
  const routeActivity = await loadRouteActivity();
  const logs = await repository.listLogs();
  let refreshed = 0;

  for (const log of logs) {
    if (log.status === 'recording') continue;
    const activity = activityForLog(log, routeActivity);
    if (statsAreCurrent(log.stats, activity)) continue;

    const fixes = await repository.readPoints(log.id);
    const motion = await repository.readMotion(log.id);
    const { stats, flags } = computeTrackStats(fixes, {
      startedAt: log.startedAt,
      endedAt: log.endedAt ?? log.startedAt,
      pauses: log.pauses,
      activity,
      motion,
    });
    await repository.setFlags(log.id, fixes, flags);
    await repository.setStats(log.id, stats);
    refreshed++;
  }
  return refreshed;
}
