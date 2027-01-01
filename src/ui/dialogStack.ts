/**
 * The dialogs that are open now, newest last (D-B2).
 *
 * Every `ConfirmDialog` registers its dismiss function while it is mounted.
 * The Android back button closes the newest one before it does anything
 * else (REQ-NAV-37, REQ-NAV-39), so the screens do not need to tell the shell
 * about their dialogs.
 */

type Dismiss = () => void;

let stack: Dismiss[] = [];

/** Register an open dialog. Returns the function that removes it. */
export function pushDialog(dismiss: Dismiss): () => void {
  stack = [...stack, dismiss];
  return () => {
    stack = stack.filter((entry) => entry !== dismiss);
  };
}

/** The dismiss function of the newest open dialog, or null when none is open. */
export function topDialog(): Dismiss | null {
  return stack.length > 0 ? stack[stack.length - 1]! : null;
}

/** For tests only: forget every registered dialog. */
export function resetDialogStack(): void {
  stack = [];
}
