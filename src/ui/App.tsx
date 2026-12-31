/**
 * Application shell: navigation between the Home screen and its four
 * destinations, and the one-time startup work (recover an interrupted log,
 * ask for persistent storage, read the permission state).
 *
 * Navigation is a piece of state rather than a router. Every screen other
 * than Home is reached from Home and left through its Home icon
 * (REQ-NAV-21, REQ-NAV-22).
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Recorder } from '../app/recorder';
import { useOpenLog } from '../app/useOpenLog';
import { useWakeLock } from '../app/useWakeLock';
import { entryAction, TRACKER_LABEL, type TrackerKind } from '../app/entryStart';
import { unlockAlarm } from '../platform/alarm';
import { AppHeader } from './components/AppHeader';
import { HomeScreen } from './screens/HomeScreen';
import { useSettings } from '../app/useSettings';
import { useWantedSpeedAlert } from '../app/useWantedSpeedAlert';
import { kmhToMps } from '../core/performance/constants';
import { formatSpeed } from '../core/format';
import type { LogMeta } from '../core/types';
import type { LogRepository } from '../data/logRepository';
import { isNativePlatform, onAppResume, openAppSettings } from '../platform';
import {
  queryLocationPermission,
  requestLocationPermission,
  watchLocationPermission,
  type LocationPermission,
} from '../platform/permissions';
import type { SettingsStore } from '../platform/SettingsStore';
import type { Sharer } from '../platform/Sharer';
import { requestPersistentStorage } from '../platform/storage';
import { AlertOverlay } from './components/AlertOverlay';
import { InstallHint } from './components/InstallHint';
import { PerformanceScreen } from './screens/PerformanceScreen';
import { refreshStaleStats, routeActivityFrom } from '../app/trackStatsCache';
import type { RouteActivity } from '../core/cleaning/constants';
import { LogListScreen } from './screens/LogListScreen';
import { MainScreen } from './screens/MainScreen';
import { SettingsScreen } from './screens/SettingsScreen';

export type Screen = 'home' | 'gps' | 'performance' | 'logs' | 'settings';

const TITLES: Record<Screen, string> = {
  home: 'GPS Logger',
  gps: 'GPS Tracker',
  performance: 'Performance',
  logs: 'Logs',
  settings: 'Settings',
};

interface AppProps {
  recorder: Recorder;
  repository: LogRepository;
  sharer: Sharer;
  settingsStore: SettingsStore;
  /** For tests: the screen to show first. The app itself always opens on Home. */
  initialScreen?: Screen;
}

export function App({
  recorder,
  repository,
  sharer,
  settingsStore,
  initialScreen = 'home',
}: AppProps) {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const openLog = useOpenLog(recorder);
  // REQ-BG-1/REQ-BG-2: held while any log is open, including through pauses,
  // and kept here so it survives leaving a tracking screen (REQ-NAV-30).
  const wakeLock = useWakeLock(openLog !== null);
  /** A message for the tracking screen, such as a refused start (REQ-NAV-28). */
  const [notice, setNotice] = useState<string | null>(null);
  /** Counts visits to the Performance screen, so it can start each visit without results (D-H5). */
  const [performanceVisit, setPerformanceVisit] = useState(0);
  const [permission, setPermission] = useState<LocationPermission>('unknown');
  const [lastLog, setLastLog] = useState<LogMeta | null>(null);
  const [logCount, setLogCount] = useState(0);
  const [recovered, setRecovered] = useState<LogMeta | null>(null);
  /** Bumped whenever stored logs change, so dependent screens reload. */
  const [revision, setRevision] = useState(0);

  const { settings, update } = useSettings(settingsStore);

  // Changing the route activity recalculates the stored statistics at once (REQ-CLN-14).
  const changeSetting: typeof update = (key, value) => {
    update(key, value);
    if (key === 'routeActivity') {
      void refreshStaleStats(repository, async () => value as RouteActivity)
        .then(() => refreshLogs())
        .catch(() => undefined);
    }
  };
  const { units, exportFormat } = settings;

  // The alert runs in the shell, so it still fires on another screen (§8).
  const alarmCount = useWantedSpeedAlert(recorder, settings.wantedSpeedKmh);
  const wantedLabel = (() => {
    if (settings.wantedSpeedKmh === null) return null;
    const speed = formatSpeed(kmhToMps(settings.wantedSpeedKmh), units);
    return `${speed.value} ${speed.unit}`;
  })();

  const refreshLogs = useCallback(async () => {
    const logs = await repository.listLogs();
    setLastLog(logs.find((log) => log.status !== 'recording') ?? null);
    setLogCount(logs.filter((log) => log.status !== 'recording').length);
    setRevision((n) => n + 1);
  }, [repository]);

  useEffect(() => {
    void (async () => {
      // REQ-REC-15…17: close anything left open by a killed session before
      // the user can start a new ride on top of it.
      const interrupted = await recorder.recoverInterrupted();
      if (interrupted) setRecovered(interrupted);

      // REQ-CLN-14: statistics stamped with other rules or another activity
      // are recalculated once, before the list is shown.
      try {
        await refreshStaleStats(repository, routeActivityFrom(settingsStore));
      } catch {
        // A failed refresh leaves the stored figures as they were; it must not stop the app.
      }

      await requestPersistentStorage();
      setPermission(await queryLocationPermission());
      await refreshLogs();
    })();
  }, [recorder, refreshLogs]);

  useEffect(() => {
    let dispose = () => {};
    void watchLocationPermission(setPermission).then((fn) => {
      dispose = fn;
    });
    return () => dispose();
  }, []);

  // REQ-BG-12: a recording can continue while the interface is away, so
  // returning to the app must bring the panel up to date rather than show
  // whatever it last rendered.
  useEffect(() => {
    let dispose = () => {};
    void onAppResume(() => {
      void refreshLogs();
      void queryLocationPermission().then(setPermission);
    }).then((fn) => {
      dispose = fn;
    });
    return () => dispose();
  }, [refreshLogs]);

  const handleRequestPermission = useCallback(async () => {
    setPermission(await requestLocationPermission());
  }, []);

  const handleOpenSettings = useCallback(async () => {
    await openAppSettings();
  }, []);

  /** Start a log of this kind now (REQ-NAV-23, REQ-NAV-24). */
  const startTracker = useCallback(
    async (kind: TrackerKind) => {
      setNotice(null);
      try {
        if (kind === 'route') await recorder.start();
        else await recorder.start({ type: 'performance', vehicle: settings.vehicle });
      } catch (e) {
        setNotice(e instanceof Error ? e.message : `${TRACKER_LABEL[kind]} could not be started.`);
      }
      void refreshLogs();
    },
    [recorder, settings.vehicle, refreshLogs],
  );

  /**
   * Open a tracker from Home. What happens depends on the open log and on
   * permission (`entryAction`, REQ-NAV-27 to REQ-NAV-29). Called from a tap,
   * so the alarm sound can be unlocked here, where the browser allows it.
   */
  const openTracker = useCallback(
    (kind: TrackerKind) => {
      setNotice(null);
      setScreen(kind === 'route' ? 'gps' : 'performance');
      if (kind === 'performance') setPerformanceVisit((n) => n + 1);

      const action = entryAction(kind, openLog, permission);
      if (action === 'blocked' && openLog) {
        setNotice(`${TRACKER_LABEL[openLog.kind]} is running. Stop it on its screen first.`);
      } else if (action === 'start') {
        if (kind === 'performance') unlockAlarm();
        void startTracker(kind);
      }
      // 'open': the log is already running or paused and is left unchanged.
    },
    [openLog, permission, startTracker],
  );

  /** The Home icon. */
  const goHome = useCallback(() => {
    setNotice(null);
    setScreen('home');
  }, []);

  return (
    <div class="app">
      <AppHeader title={TITLES[screen]} onHome={screen === 'home' ? undefined : goHome} />

      <InstallHint />

      {notice && <p class="notice notice-error">{notice}</p>}

      {recovered && (
        <p class="notice">
          “{recovered.name}” was interrupted and has been saved as unfinished.
          <button type="button" class="notice-dismiss" onClick={() => setRecovered(null)}>
            Dismiss
          </button>
        </p>
      )}

      {/*
        Mounted for the life of the app and hidden when not in use, so that
        readiness, the wake lock and the wanted-speed alert keep running while
        the user is on another screen during a run.
      */}
      <div hidden={screen !== 'performance'}>
        <PerformanceScreen
          recorder={recorder}
          repository={repository}
          sharer={sharer}
          settings={settings}
          onSettingsChange={update}
          units={units}
          permission={permission}
          canOpenSettings={isNativePlatform()}
          indicative={!isNativePlatform()}
          wakeLock={wakeLock}
          visit={performanceVisit}
          onRequestPermission={() => void handleRequestPermission()}
          onOpenSettings={() => void handleOpenSettings()}
          revision={revision}
          onLogsChanged={() => void refreshLogs()}
        />
      </div>

      <AlertOverlay
        count={alarmCount}
        vibrate={settings.alertVibration}
        wantedLabel={wantedLabel}
      />

      {screen === 'home' && (
        <HomeScreen
          open={openLog}
          permission={permission}
          canOpenSettings={isNativePlatform()}
          onRequestPermission={() => void handleRequestPermission()}
          onOpenSettings={() => void handleOpenSettings()}
          onOpenTracker={openTracker}
          onLogs={() => setScreen('logs')}
          onSettings={() => setScreen('settings')}
        />
      )}

      {screen === 'gps' && (
        <MainScreen
          recorder={recorder}
          units={units}
          permission={permission}
          canOpenSettings={isNativePlatform()}
          lastLog={lastLog}
          wakeLock={wakeLock}
          onRequestPermission={() => void handleRequestPermission()}
          onOpenSettings={() => void handleOpenSettings()}
          onLogsChanged={() => void refreshLogs()}
        />
      )}

      {screen === 'logs' && (
        <LogListScreen
          repository={repository}
          sharer={sharer}
          units={units}
          exportFormat={exportFormat}
          revision={revision}
          onLogsChanged={() => void refreshLogs()}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen settings={settings} logCount={logCount} onChange={changeSetting} />
      )}
    </div>
  );
}
