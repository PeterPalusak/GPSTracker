/**
 * Choosing an export format (REQ-EXP-1, REQ-EXP-2, REQ-SET-6…8).
 */

import type { ExportFormat, Fix, LogMeta, MotionSample } from '../types';
import { CSV_EXTENSION, CSV_MIME, renderCsv } from './csv';
import { GPX_EXTENSION, GPX_MIME, toGpx } from './gpx';
import { KML_EXTENSION, KML_MIME, toKml } from './kml';

export { toGpx, GPX_MIME, GPX_EXTENSION } from './gpx';
export { toKml, KML_MIME, KML_EXTENSION } from './kml';
export { CSV_COLUMNS, CSV_EXTENSION, CSV_MIME, renderCsv } from './csv';

export interface ExportFile {
  /** File name including extension, e.g. `20261119-0914.gpx` (REQ-EXP-2). */
  name: string;
  /**
   * Correct MIME type matters: a generic one makes some share targets
   * refuse the file or save it under the wrong extension.
   */
  mimeType: string;
  text: string;
  /**
   * Binary content, for formats that are not text (PNG charts, §7.1). When
   * present it is what gets shared; `text` is then unused.
   */
  bytes?: Uint8Array;
}

/**
 * The file name of a log, without extension: its name, then `_tracker` for a
 * GPS route log or `_performance` for a performance log (REQ-NAV-35). The
 * stored log name is not changed.
 */
export function exportBaseName(log: LogMeta): string {
  return `${log.name}${log.type === 'performance' ? '_performance' : '_tracker'}`;
}

export function exportLog(
  log: LogMeta,
  fixes: readonly Fix[],
  format: ExportFormat,
): ExportFile {
  if (format === 'kml') {
    return {
      name: `${exportBaseName(log)}.${KML_EXTENSION}`,
      mimeType: KML_MIME,
      text: toKml(log, fixes),
    };
  }
  return {
    name: `${exportBaseName(log)}.${GPX_EXTENSION}`,
    mimeType: GPX_MIME,
    text: toGpx(log, fixes),
  };
}

/**
 * The CSV export of a log (REQ-EXP-11). Separate from `exportLog`, because
 * CSV carries the accelerometer readings as well as the fixes, and those
 * are streamed from storage rather than held in memory.
 */
export async function exportCsv(
  log: LogMeta,
  fixes: AsyncIterable<Fix>,
  readings: AsyncIterable<MotionSample>,
): Promise<ExportFile> {
  return {
    name: `${exportBaseName(log)}.${CSV_EXTENSION}`,
    mimeType: CSV_MIME,
    text: await renderCsv(fixes, readings, log.pauses),
  };
}
