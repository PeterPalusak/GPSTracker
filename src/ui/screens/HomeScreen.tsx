/**
 * The Home screen (REQ-NAV-21 to REQ-NAV-36): four buttons, a status line
 * while a log is open (D-H4), and the permission gate while location is not
 * granted (REQ-NAV-36).
 *
 * The button texts and availability come from `trackerAvailability` and
 * `navigationEnabled`, so this component only renders them.
 */

import {
  homeStatus,
  navigationEnabled,
  trackerAvailability,
  type OpenLog,
  type TrackerKind,
} from '../../app/entryStart';
import type { LocationPermission } from '../../platform/permissions';
import { PermissionGate } from '../components/PermissionGate';

interface HomeScreenProps {
  open: OpenLog | null;
  permission: LocationPermission;
  /** True in the APK, where system settings can be opened (REQ-PERM-2). */
  canOpenSettings: boolean;
  onRequestPermission: () => void;
  onOpenSettings: () => void;
  onOpenTracker: (kind: TrackerKind) => void;
  onLogs: () => void;
  onSettings: () => void;
}

export function HomeScreen({
  open,
  permission,
  canOpenSettings,
  onRequestPermission,
  onOpenSettings,
  onOpenTracker,
  onLogs,
  onSettings,
}: HomeScreenProps) {
  const buttons = trackerAvailability(open, permission);
  const others = navigationEnabled(permission);
  const status = homeStatus(open);

  return (
    <div class="screen home">
      {permission !== 'granted' && (
        <PermissionGate
          permission={permission}
          canOpenSettings={canOpenSettings}
          onRequest={onRequestPermission}
          onOpenSettings={onOpenSettings}
        />
      )}

      {status && <p class="home-status">{status}</p>}

      <nav class="home-buttons" aria-label="Main menu">
        <button
          type="button"
          class={`home-btn-main${open?.kind === 'route' ? ' is-live' : ''}`}
          disabled={!buttons.route.enabled}
          onClick={() => onOpenTracker('route')}
        >
          {buttons.route.label}
        </button>
        <button
          type="button"
          class={`home-btn-main${open?.kind === 'performance' ? ' is-live' : ''}`}
          disabled={!buttons.performance.enabled}
          onClick={() => onOpenTracker('performance')}
        >
          {buttons.performance.label}
        </button>
        <button type="button" class="home-btn-main" disabled={!others} onClick={onLogs}>
          Logs
        </button>
        <button type="button" class="home-btn-main" disabled={!others} onClick={onSettings}>
          Settings
        </button>
      </nav>
    </div>
  );
}
