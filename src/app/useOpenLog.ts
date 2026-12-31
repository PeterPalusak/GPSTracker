/**
 * The open log (if any), for the shell and the Home screen.
 *
 * Subscribes to the recorder, but only re-renders when the open log's kind
 * or paused state changes, so the per-fix notifications do not re-render the
 * whole shell.
 */

import { useEffect, useState } from 'preact/hooks';
import type { Recorder } from './recorder';
import { openLogFrom, sameOpenLog, type OpenLog } from './entryStart';

export function useOpenLog(recorder: Recorder): OpenLog | null {
  const [open, setOpen] = useState<OpenLog | null>(() => {
    const snap = recorder.snapshot();
    return openLogFrom(snap.recording, snap.log?.type);
  });

  useEffect(
    () =>
      recorder.subscribe((snap) => {
        const next = openLogFrom(snap.recording, snap.log?.type);
        setOpen((prev) => (sameOpenLog(prev, next) ? prev : next));
      }),
    [recorder],
  );

  return open;
}
