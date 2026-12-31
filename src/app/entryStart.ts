/**
 * Navigation rules for the Home screen and the two tracking screens
 * (Add_Home_Screen_Plan.md, REQ-NAV-21 to REQ-NAV-35).
 *
 * Pure: no Preact, no storage, no platform APIs. The shell asks these
 * functions what to show and what to do; it performs the consequences.
 */

import type { LogType, RecordingState } from '../core/types';
import type { LocationPermission } from '../platform/permissions';

/** The two logs that the Home screen can open (REQ-NAV-23, REQ-NAV-24). */
export type TrackerKind = LogType;

/** The log that is open right now (running or paused), or null when none is. */
export interface OpenLog {
  kind: TrackerKind;
  paused: boolean;
}

export const TRACKER_LABEL: Record<TrackerKind, string> = {
  route: 'GPS Tracker',
  performance: 'Performance',
};

/** Derive the open log from the recorder's state (REQ-REC-0 states). */
export function openLogFrom(
  recording: RecordingState,
  type: LogType | undefined,
): OpenLog | null {
  if (recording === 'idle') return null;
  return { kind: type ?? 'route', paused: recording === 'paused' };
}

/** True when two open-log values describe the same state. */
export function sameOpenLog(a: OpenLog | null, b: OpenLog | null): boolean {
  if (a === null || b === null) return a === b;
  return a.kind === b.kind && a.paused === b.paused;
}

export interface TrackerButton {
  enabled: boolean;
  /** Button text, as specified in REQ-NAV-32 and REQ-NAV-34. */
  label: string;
}

export interface TrackerButtons {
  route: TrackerButton;
  performance: TrackerButton;
}

/**
 * Home is locked (REQ-NAV-36) whenever location is not granted, whether or
 * not a log is open.
 */
export function homeLocked(permission: LocationPermission): boolean {
  return permission !== 'granted';
}

/** Logs and Settings are enabled unless Home is locked (REQ-NAV-36). */
export function navigationEnabled(permission: LocationPermission): boolean {
  return !homeLocked(permission);
}

/**
 * The two tracker buttons on the Home screen (REQ-NAV-32, REQ-NAV-34, REQ-NAV-36).
 *
 * - Home locked: both disabled, plain labels.
 * - No log open: both enabled, plain labels.
 * - The open log's button: enabled, ending "(started)" or "(paused)".
 * - The other button: disabled, saying which log to stop first.
 */
export function trackerAvailability(
  open: OpenLog | null,
  permission: LocationPermission,
): TrackerButtons {
  const locked = homeLocked(permission);
  const button = (kind: TrackerKind): TrackerButton => {
    const label = TRACKER_LABEL[kind];
    if (locked) return { enabled: false, label };
    if (open === null) return { enabled: true, label };
    if (open.kind === kind) {
      return { enabled: true, label: `${label} (${open.paused ? 'paused' : 'started'})` };
    }
    return { enabled: false, label: `${label} (stop ${TRACKER_LABEL[open.kind]} first)` };
  };
  return { route: button('route'), performance: button('performance') };
}

/** The status line on the Home screen (D-H4). Null when nothing is open. */
export function homeStatus(open: OpenLog | null): string | null {
  if (open === null) return null;
  const name = TRACKER_LABEL[open.kind];
  return open.paused ? `Paused: ${name}` : `Recording: ${name}`;
}

/**
 * What entering a tracking screen does (REQ-NAV-27, REQ-NAV-28, REQ-NAV-29).
 *
 * - `open`: a log of this kind is already open. The log is left as it is.
 * - `start`: no log is open and location is granted. A new log starts at once.
 * - `wait-for-permission`: location is not granted. Home keeps the tracker
 *   buttons disabled (REQ-NAV-36), so this is reached only if permission is
 *   lost while on the screen. Nothing starts; the screen shows Permit Location.
 * - `blocked`: a log of the other kind is open. Not reachable from the Home
 *   screen (REQ-NAV-32), so this is a safety check only.
 */
export type EntryAction = 'open' | 'start' | 'wait-for-permission' | 'blocked';

export function entryAction(
  kind: TrackerKind,
  open: OpenLog | null,
  permission: LocationPermission,
): EntryAction {
  if (open !== null && open.kind !== kind) return 'blocked';
  if (open !== null) return 'open';
  if (permission !== 'granted') return 'wait-for-permission';
  return 'start';
}
