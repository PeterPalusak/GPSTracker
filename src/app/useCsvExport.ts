/**
 * Preparing a log's CSV export ahead of the tap (REQ-EXP-20, plan D-6).
 *
 * `navigator.share` must be called inside the user's tap, and an await in
 * between can lose the gesture. So the file is built as soon as a log is
 * selected, and the button only shares what is already ready.
 */

import { useEffect, useState } from 'preact/hooks';
import { exportCsv, type ExportFile } from '../core/export';
import type { LogMeta } from '../core/types';
import type { LogRepository } from '../data/logRepository';

export type CsvExportStatus = 'idle' | 'preparing' | 'ready' | 'failed';

export interface CsvExportState {
  status: CsvExportStatus;
  file: ExportFile | null;
}

/** Stream a log's fixes and readings from storage into a CSV file. */
export function prepareCsvExport(repository: LogRepository, log: LogMeta): Promise<ExportFile> {
  return exportCsv(log, repository.streamPoints(log.id), repository.streamMotion(log.id));
}

export function useCsvExport(repository: LogRepository, log: LogMeta | null): CsvExportState {
  const [state, setState] = useState<CsvExportState>({ status: 'idle', file: null });
  const logId = log?.id ?? null;

  useEffect(() => {
    // Only the id matters: a closed log does not change while it is shown.
    if (!log) {
      setState({ status: 'idle', file: null });
      return;
    }

    let cancelled = false;
    setState({ status: 'preparing', file: null });
    prepareCsvExport(repository, log).then(
      (file) => {
        if (!cancelled) setState({ status: 'ready', file });
      },
      () => {
        if (!cancelled) setState({ status: 'failed', file: null });
      },
    );

    return () => {
      cancelled = true;
    };
    // `log` is read through `logId`; depending on the object would re-run
    // the export whenever the list reloads.
  }, [repository, logId]);

  return state;
}
