/**
 * Shutdown from the Home screen (REQ-NAV-40).
 *
 * Pure: the recorder and the platform are passed in. The open log is saved
 * as the Stop control does (REQ-REC-5), never discarded, and the app closes
 * only once that has succeeded (D-B3).
 */

export type ShutdownResult = { ok: true } | { ok: false; error: string };

export interface ShutdownDeps {
  /** True while a log is open, recording or paused. Read when Shutdown is pressed. */
  isLogOpen: () => boolean;
  /** Finish and save the open log (`recorder.stop()`). */
  stop: () => Promise<unknown>;
  /** Close the app. */
  exit: () => Promise<void>;
}

export async function shutDown({ isLogOpen, stop, exit }: ShutdownDeps): Promise<ShutdownResult> {
  if (isLogOpen()) {
    try {
      await stop();
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      return { ok: false, error: `The log could not be saved, so the app was not closed. ${reason}` };
    }
  }
  try {
    await exit();
  } catch (e) {
    // The log, if any, is already saved; only the closing failed.
    const reason = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `The app could not be closed. ${reason}` };
  }
  return { ok: true };
}
