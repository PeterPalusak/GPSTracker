/**
 * Shell smoke tests.
 *
 * Effects do not run during server rendering, so these verify the static
 * shape — that the screens mount, the nav is present, and the main screen
 * reflects recorder state — rather than the startup sequence.
 */

import 'fake-indexeddb/auto';
import render from 'preact-render-to-string';
import { beforeEach, describe, expect, it } from 'vitest';
import { Recorder } from '../app/recorder';
import { T0, asTrackStats } from '../core/testFixtures';
import { LogRepository } from '../data/logRepository';
import { FakeLocationSource } from '../platform/FakeLocationSource';
import { FakeSharer } from '../platform/FakeSharer';
import { MemorySettingsStore } from '../platform/SettingsStore';
import { App } from './App';
import { MainScreen } from './screens/MainScreen';

let repo: LogRepository;
let source: FakeLocationSource;
let recorder: Recorder;
let clock = T0;
let dbCounter = 0;

beforeEach(async () => {
  clock = T0;
  repo = await LogRepository.open(`app-db-${dbCounter++}`);
  source = new FakeLocationSource();
  recorder = new Recorder({ repository: repo, source, now: () => clock });
});

function shell(initialScreen?: 'home' | 'gps' | 'performance' | 'logs' | 'settings') {
  return render(
    <App
      recorder={recorder}
      repository={repo}
      sharer={new FakeSharer()}
      settingsStore={new MemorySettingsStore()}
      {...(initialScreen ? { initialScreen } : {})}
    />,
  );
}

describe('App shell', () => {
  it('renders without throwing', () => {
    expect(shell()).toContain('GPS Logger');
  });

  it('opens on Home with the four destinations (REQ-NAV-21)', () => {
    const html = shell();
    expect(html).toContain('GPS Tracker');
    expect(html).toContain('>Performance<');
    expect(html).toContain('>Logs<');
    expect(html).toContain('>Settings<');
  });

  it('shows no tracker controls on Home, and no top navigation bar (REQ-NAV-21, REQ-NAV-22)', () => {
    // The Performance screen stays mounted but hidden (REQ-NAV-31), so its
    // Start button is in the markup. Check for content only the GPS screen shows.
    const html = shell();
    expect(html).not.toContain('No rides recorded yet');
    expect(html).not.toContain('nav-btn');
  });

  it('asks for location and disables all four buttons until it is granted (REQ-NAV-36)', () => {
    // The shell starts with permission unknown, so this is the state at app start.
    const html = shell();
    expect(html).toContain('Location needed');
    expect(html).toContain('Permit Location');
    const buttons = html.slice(html.indexOf('home-buttons'));
    expect(buttons.match(/disabled/g)).toHaveLength(4);
  });

  it('has no Home icon on the Home screen, and the title is not a control (REQ-NAV-33)', () => {
    const html = shell();
    expect(html).not.toContain('aria-label="Home"');
  });

  it('gives every other screen a Home icon and its own title (REQ-NAV-22, REQ-NAV-33)', () => {
    expect(shell('gps')).toContain('aria-label="Home"');
    expect(shell('gps')).toContain('>GPS Tracker<');
    expect(shell('performance')).toContain('>Performance<');
    expect(shell('logs')).toContain('>Logs<');
    expect(shell('settings')).toContain('>Settings<');
  });

  it('shows the GPS Tracker statistics on its own screen (REQ-NAV-23)', () => {
    expect(shell('gps')).toContain('No rides recorded yet');
  });
});

describe('MainScreen', () => {
  const props = {
    recorder: null as unknown as Recorder,
    units: 'km' as const,
    permission: 'granted' as const,
    canOpenSettings: false,
    lastLog: null,
    wakeLock: { supported: true, held: false },
    onRequestPermission: () => {},
    onOpenSettings: () => {},
    onLogsChanged: () => {},
  };

  it('shows the empty state before anything is recorded (REQ-STAT-3, REQ-STAT-14)', () => {
    const html = render(<MainScreen {...props} recorder={recorder} />);
    expect(html).toContain('No rides recorded yet');
  });

  it('replaces the controls with a permission prompt when refused (REQ-PERM-1)', () => {
    const html = render(<MainScreen {...props} recorder={recorder} permission="denied" />);
    expect(html).toContain('Permit Location');
    expect(html).not.toContain('>Start<');
  });

  it('asks for permission when it is not yet granted, not only when refused (REQ-PERM-1)', () => {
    const html = render(<MainScreen {...props} recorder={recorder} permission="prompt" />);
    expect(html).toContain('Permit Location');
    expect(html).not.toContain('>Start<');
  });

  it('shows statistics for the last finished log when idle (REQ-STAT-3)', () => {
    const lastLog = {
      id: 'x',
      name: '20261119-0914',
      startedAt: T0,
      endedAt: T0 + 60_000,
      status: 'finished' as const,
      pauses: [],
      pointCount: 60,
      stats: asTrackStats({
        distance: 1234,
        overallTime: 60_000,
        movingTime: 55_000,
        avgSpeed: 20,
        maxSpeed: 30,
        minAlt: 100,
        maxAlt: 150,
        gain: 60,
        drop: 10,
      }),
    };

    const html = render(<MainScreen {...props} recorder={recorder} lastLog={lastLog} />);
    expect(html).toContain('20261119-0914');
    expect(html).toContain('1.23'); // 1234 m as km
    expect(html).not.toContain('No rides recorded yet');
  });
});
