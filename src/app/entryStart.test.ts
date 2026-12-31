import { describe, expect, it } from 'vitest';
import {
  entryAction,
  homeLocked,
  homeStatus,
  navigationEnabled,
  openLogFrom,
  sameOpenLog,
  trackerAvailability,
  type OpenLog,
} from './entryStart';

const route = (paused = false): OpenLog => ({ kind: 'route', paused });
const perf = (paused = false): OpenLog => ({ kind: 'performance', paused });

describe('openLogFrom', () => {
  it('is null while idle', () => {
    expect(openLogFrom('idle', undefined)).toBeNull();
    expect(openLogFrom('idle', 'performance')).toBeNull();
  });

  it('reads the kind and paused state of an open log', () => {
    expect(openLogFrom('recording', 'performance')).toEqual({ kind: 'performance', paused: false });
    expect(openLogFrom('paused', 'route')).toEqual({ kind: 'route', paused: true });
  });

  it('treats a log with no type as a route log (REQ-ACC-105)', () => {
    expect(openLogFrom('recording', undefined)).toEqual({ kind: 'route', paused: false });
  });
});

describe('sameOpenLog', () => {
  it('compares kind and paused state', () => {
    expect(sameOpenLog(null, null)).toBe(true);
    expect(sameOpenLog(null, route())).toBe(false);
    expect(sameOpenLog(route(), route())).toBe(true);
    expect(sameOpenLog(route(), route(true))).toBe(false);
    expect(sameOpenLog(route(), perf())).toBe(false);
  });
});

describe('home locking (REQ-NAV-36)', () => {
  it('locks Home whenever location is not granted', () => {
    expect(homeLocked('unknown')).toBe(true);
    expect(homeLocked('prompt')).toBe(true);
    expect(homeLocked('denied')).toBe(true);
    expect(homeLocked('granted')).toBe(false);
  });

  it('disables Logs and Settings exactly when Home is locked', () => {
    expect(navigationEnabled('prompt')).toBe(false);
    expect(navigationEnabled('granted')).toBe(true);
  });
});

describe('trackerAvailability (REQ-NAV-32, REQ-NAV-34, REQ-NAV-36)', () => {
  it('enables both with plain labels when nothing is open and location is granted', () => {
    expect(trackerAvailability(null, 'granted')).toEqual({
      route: { enabled: true, label: 'GPS Tracker' },
      performance: { enabled: true, label: 'Performance' },
    });
  });

  it('disables both with plain labels while location is not granted', () => {
    expect(trackerAvailability(null, 'prompt')).toEqual({
      route: { enabled: false, label: 'GPS Tracker' },
      performance: { enabled: false, label: 'Performance' },
    });
  });

  it('marks a running route log and disables Performance', () => {
    expect(trackerAvailability(route(), 'granted')).toEqual({
      route: { enabled: true, label: 'GPS Tracker (started)' },
      performance: { enabled: false, label: 'Performance (stop GPS Tracker first)' },
    });
  });

  it('marks a paused route log', () => {
    expect(trackerAvailability(route(true), 'granted').route.label).toBe('GPS Tracker (paused)');
  });

  it('disables the open log too when permission is withdrawn (REQ-NAV-36)', () => {
    expect(trackerAvailability(perf(), 'denied').performance).toEqual({
      enabled: false,
      label: 'Performance',
    });
  });

  it('marks a running performance log and disables GPS Tracker', () => {
    expect(trackerAvailability(perf(), 'granted')).toEqual({
      route: { enabled: false, label: 'GPS Tracker (stop Performance first)' },
      performance: { enabled: true, label: 'Performance (started)' },
    });
  });

  it('marks a paused performance log', () => {
    expect(trackerAvailability(perf(true), 'granted').performance.label).toBe('Performance (paused)');
  });
});

describe('homeStatus (D-H4)', () => {
  it('is null when nothing is open', () => {
    expect(homeStatus(null)).toBeNull();
  });

  it('says which log is recording or paused', () => {
    expect(homeStatus(route())).toBe('Recording: GPS Tracker');
    expect(homeStatus(perf(true))).toBe('Paused: Performance');
  });
});

describe('entryAction (REQ-NAV-27, REQ-NAV-28, REQ-NAV-29)', () => {
  it('starts a log when none is open and location is granted (REQ-NAV-27 a)', () => {
    expect(entryAction('route', null, 'granted')).toBe('start');
    expect(entryAction('performance', null, 'granted')).toBe('start');
  });

  it('never starts a log without granted location (REQ-NAV-29, REQ-NAV-36)', () => {
    expect(entryAction('route', null, 'prompt')).toBe('wait-for-permission');
    expect(entryAction('route', null, 'unknown')).toBe('wait-for-permission');
    expect(entryAction('route', null, 'denied')).toBe('wait-for-permission');
    expect(entryAction('performance', null, 'denied')).toBe('wait-for-permission');
  });

  it('leaves a running or paused log of the same kind alone (REQ-NAV-27 b, c)', () => {
    expect(entryAction('route', route(), 'granted')).toBe('open');
    expect(entryAction('route', route(true), 'granted')).toBe('open');
    expect(entryAction('performance', perf(), 'granted')).toBe('open');
    expect(entryAction('performance', perf(true), 'denied')).toBe('open');
  });

  it('never starts a second log beside an open one (REQ-NAV-28)', () => {
    expect(entryAction('route', perf(), 'granted')).toBe('blocked');
    expect(entryAction('performance', route(), 'granted')).toBe('blocked');
  });
});
