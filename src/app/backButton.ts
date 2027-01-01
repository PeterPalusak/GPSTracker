/**
 * The Android back button (Back_Button_Functionality_Plan.md,
 * REQ-NAV-37 to REQ-NAV-39).
 *
 * Pure: no Preact, no storage, no platform APIs. The shell passes in what is
 * on screen and the functions that carry out the result.
 */

/** The screens of the app (REQ-NAV-21). */
export type Screen = 'home' | 'gps' | 'performance' | 'logs' | 'settings';

/**
 * - `close-dialog`: a dialog is open; close it without its action (D-B2).
 * - `go-home`: show the Home screen, as the Home icon does (REQ-NAV-37).
 * - `ask-shutdown`: on Home, ask "Do you want to shut down?" (REQ-NAV-38).
 */
export type BackAction = 'close-dialog' | 'go-home' | 'ask-shutdown';

/** What a back press does. An open dialog always comes first. */
export function backAction(screen: Screen, dialogOpen: boolean): BackAction {
  if (dialogOpen) return 'close-dialog';
  return screen === 'home' ? 'ask-shutdown' : 'go-home';
}

export interface BackHandlers {
  /** The dismiss function of the newest open dialog, or null when none is open. */
  topDialog: () => (() => void) | null;
  goHome: () => void;
  askShutdown: () => void;
}

/** Decide what a back press does and do it. Returns the action taken. */
export function handleBack(screen: Screen, handlers: BackHandlers): BackAction {
  const dismiss = handlers.topDialog();
  const action = backAction(screen, dismiss !== null);
  if (action === 'close-dialog') dismiss?.();
  else if (action === 'go-home') handlers.goHome();
  else handlers.askShutdown();
  return action;
}
