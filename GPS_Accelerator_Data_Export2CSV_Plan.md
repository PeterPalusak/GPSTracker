# GPS Logger — Plan: CSV export of GPS and accelerometer data

**Status:** approved and implemented 2026-12-30. Recommendations taken for D-1 to D-10. Requirements applied in Requirements.md draft 4 and REQ-ACC-160. Not committed.
**Date:** 2026-12-30
**Related:** [Requirements.md](Requirements.md) (§4.3 Export, §11 Accelerometer logging), [Accelleration_Requirements.MD](Accelleration_Requirements.MD) (REQ-ACC-160), [src/core/export/index.ts](src/core/export/index.ts)

> Scope read from the request: there is **no import** into the app. The new feature is a **CSV export** that writes the GPS fixes and the accelerometer readings of a log into one file, in time order. GPX and KML export stay exactly as they are.

---

## 1. Goal

Let the user export a log as one CSV file that holds both streams:

- every stored GPS fix, and
- every stored accelerometer reading.

The two streams are not synchronised. Each row carries its own timestamp, and the rows are ordered by time. The accelerometer can produce many more rows than GPS, and that is expected.

## 2. What the file looks like

One header row, then one row per record. Empty cells mean "not applicable to this row" or "not reported".

| Column | Filled for | Unit / format | Example |
|---|---|---|---|
| `type` | both | `fix` or `motion` | `fix` |
| `t_ms` | both | integer, epoch milliseconds, UTC | `1798621200016` |
| `time_utc` | both | ISO 8601, UTC, milliseconds | `2026-12-30T09:00:00.016Z` |
| `lat` | fix | decimal degrees, 7 dp | `48.1486000` |
| `lon` | fix | decimal degrees, 7 dp | `17.1077000` |
| `alt_m` | fix, when reported | metres, 1 dp | `134.2` |
| `acc_m` | fix, when reported | horizontal accuracy, metres, 1 dp | `8.0` |
| `spd_mps` | fix, when reported | metres per second, 2 dp | `12.40` |
| `hdg_deg` | fix, when reported | degrees from true north, 1 dp | `271.5` |
| `x_mps2` | motion, when reported | m/s², including gravity, device axes, 3 dp | `0.124` |
| `y_mps2` | motion, when reported | m/s², including gravity, device axes, 3 dp | `-0.051` |
| `z_mps2` | motion, when reported | m/s², including gravity, device axes, 3 dp | `9.812` |

Example (times shortened for readability):

```csv
type,t_ms,time_utc,lat,lon,alt_m,acc_m,spd_mps,hdg_deg,x_mps2,y_mps2,z_mps2
fix,1798621200000,2026-12-30T09:00:00.000Z,48.1486000,17.1077000,134.2,8.0,12.40,271.5,,,
motion,1798621200004,2026-12-30T09:00:00.004Z,,,,,,,0.124,-0.051,9.812
motion,1798621200020,2026-12-30T09:00:00.020Z,,,,,,,0.118,-0.049,9.809
fix,1798621201000,2026-12-30T09:00:01.000Z,48.1486110,17.1077200,134.3,7.5,12.52,271.4,,,
```

### Ordering rules

- Rows are sorted by `t_ms`, ascending.
- If a fix and a reading have the same `t_ms`, the `fix` row comes first.
- Within one stream, rows keep their stored order.
- Each stream is in time order as stored. The merge relies on this.

### Missing values

- A null value is an empty cell, never `0`. This matches GPX, which omits `<ele>` rather than writing zero (REQ-GPS-7).
- A reading with one axis not reported (REQ-MOT-2) has that axis empty.
- A log with no accelerometer readings (REQ-MOT-10) has only `fix` rows, under the same header.
- A log with no rows at all has the header only.

### Encoding

- Plain ASCII: no log name, no user text, no quotes. Numbers and fixed tokens only. So no escaping is needed, and no byte-order mark is needed.
- Decimal point, never a comma. No thousands separators.
- Units are SI, as REQ-EXP-10 requires, whatever the display units are.

## 3. Requirements to change

These are the proposed changes. None are applied yet.

### 3.1 New requirements (add to §4.3 Export in Requirements.md)

| ID | Proposed text |
|---|---|
| REQ-EXP-11 | Export shall offer a **CSV** export of the selected log, as a separate action from the format configured in Settings. GPX and KML export are unchanged (REQ-EXP-8, REQ-EXP-9). |
| REQ-EXP-12 | The CSV file shall contain one row for each stored position fix and one row for each stored accelerometer reading. |
| REQ-EXP-13 | Rows shall be in ascending time order. Where a fix and a reading have the same time, the fix shall come first. The two streams need not be synchronised: each record appears at its own time. |
| REQ-EXP-14 | The first row shall be a header naming the columns listed in the plan, §2. |
| REQ-EXP-15 | Each row shall state its `type` (`fix` or `motion`) and its time as both epoch milliseconds and ISO 8601 UTC. Cells that do not apply to the row's type shall be empty. |
| REQ-EXP-16 | Numbers shall use a decimal point and the SI units of REQ-EXP-10. They shall not be localised. |
| REQ-EXP-17 | The CSV file shall be named after the log with the extension `.csv` (REQ-EXP-2), and shall be shared with MIME type `text/csv`. |
| REQ-EXP-18 | Exporting CSV shall not alter or delete the stored log (REQ-EXP-7), and shall not require a network connection (REQ-STO-6). |
| REQ-EXP-19 | A log with no accelerometer readings shall export fix rows only, under the same header. |

### 3.2 Changes to existing requirements

| Existing | Change |
|---|---|
| REQ-NAV-5 — the screen shall provide an **Export** button | Add: "and an **Export CSV** button". |
| REQ-MOT-9 — readings are neither displayed nor included in GPX or KML | Change to: "Version 1 stores readings and exports them in CSV (REQ-EXP-11 to REQ-EXP-19). It neither displays them nor includes them in GPX or KML." |
| REQ-ACC-160 — performance logs exportable only in the form that suits their measurements | Depends on decision D-2 below. |
| Requirements.md header | Status draft 3 → draft 4, dated when the change is accepted. |

Unchanged on purpose: REQ-SET-6 to REQ-SET-8 (the format setting still offers KML and GPX only) and REQ-NAV-6 (Export still uses that setting).

## 4. Technical plan

### 4.1 Core (pure, in `src/core/export/`)

- New `csv.ts`:
  - `mergeByTime(fixes, readings)`: a two-way merge of two time-ordered sequences. It yields rows in the order of §2. It takes iterables, so it works with arrays in tests and with streams in the app.
  - `toCsv(rows)`: formats the header and rows as text.
  - Number formatting helpers, one per column, so precision lives in one place.
- Extend `exportLog` in `index.ts` with a `csv` path, or add `exportCsv` beside it. The file name is `${log.name}.csv`, and the MIME type is `text/csv`.
- `ExportFormat` (`types.ts`) stays `gpx | kml`. CSV is a separate action, not a format, so the Settings type does not change (see D-1).

### 4.2 Data access

- `LogRepository.streamMotion(logId)`: an async generator over the `motion` store, mirroring the existing `streamPoints`. The existing `readMotion` loads everything into memory, which is fine for tests and too heavy for long logs.
- Both streams are read in `seq` order, which is time order, and merged on the fly.

### 4.3 Preparing the file

The current export is synchronous from the tap, because the browser share sheet needs the user gesture (see [src/platform/Sharer.ts](src/platform/Sharer.ts)). The CSV needs readings from the database, so it cannot be built inside the tap.

Proposed: **prepare the CSV when the log is selected**, the same way REQ-ACC-163 prepares a chart image. The button is enabled once the file is ready, and the tap then shares a file that already exists. Preparation runs in the background, and the UI shows "Preparing…" until it finishes.

Build the text as an array of string chunks and make a `Blob` from them, rather than one large string, to keep peak memory down. Measure before deciding whether this is needed.

### 4.4 Sharing

- Web: `WebSharer` already accepts a file with `text` and a MIME type. Only the name and MIME type change.
- Android: `NativeSharer` writes text to the cache directory and shares it. Confirm that text is written as UTF-8 (it is ASCII, so this is a check, not a fix).

### 4.5 UI

- `LogListScreen.tsx`: add an **Export CSV** button beside **Export**, with the same state messages ("Handed to the share sheet.", "Export failed.").

### 4.6 Files affected

| File | Change |
|---|---|
| `src/core/export/csv.ts` | new: merge, format, number helpers |
| `src/core/export/index.ts` | add CSV path and file naming |
| `src/data/logRepository.ts` | add `streamMotion` |
| `src/ui/screens/LogListScreen.tsx` | add Export CSV button; prepare on selection |
| `src/ui/screens/PerformanceScreen.tsx` or `PerformanceLogView.tsx` | only if D-2 says yes |
| `src/core/export/csv.test.ts` | new |
| `src/core/export/export.test.ts` | extend for CSV naming and MIME type |
| `src/data/logRepository.test.ts` | test `streamMotion` |
| `src/ui/screens/LogListScreen.test.tsx` | test the new button |
| `Requirements.md`, `Accelleration_Requirements.MD` | §3 changes above |

## 5. Tests

**Unit (`csv.test.ts`)**

- Header is exactly the §2 columns, in order.
- A fix row fills the fix columns and leaves the motion columns empty. A motion row does the reverse.
- Merge order: rows sorted by `t_ms`; a fix precedes a reading with the same time; each stream keeps its stored order.
- Merge with one empty stream, and with both empty (header only).
- A null altitude, speed or heading is an empty cell, never `0`.
- A reading with an unreported axis has that cell empty.
- Number precision per column (§2).
- Decimal point, no thousands separators, for values such as `1000.5` and `-0.05`.

**Round-trip**

- Record a synthetic log with fixes and readings, export it, parse the CSV, and check the counts match the stored counts and every value matches.

**Scale**

- Generate a one-hour synthetic log (about 3,600 fixes and 216,000 readings). Export must finish well within a few seconds on a desktop test run. Measure it on a phone as well.

**Not automated**

- Open the exported file in pandas and with a plain CSV parser, and check that the columns, numbers and time order read correctly. Excel is not a target (REQ-EXP-21).
- Share from a phone to Google Drive and to email.

## 6. Decisions for review

| ID | Question | Recommendation |
|---|---|---|
| D-1 | Export CSV as a separate button, or as a third choice in the format setting? | **Separate button.** It leaves GPX and KML settings untouched, and CSV is data rather than a route format. |
| D-2 | Should performance logs offer CSV? REQ-ACC-160 limits them to measurement-specific exports. | **Yes**, and amend REQ-ACC-160 to allow the raw CSV. The raw data is what someone analysing a run would want. |
| D-3 | Keep both `t_ms` and `time_utc`? | **Yes.** `t_ms` is exact for tools. `time_utc` is readable by people. |
| D-4 | Line endings: CRLF (RFC 4180) or LF? | **CRLF.** pandas and standard CSV parsers read both. CRLF is the standard for CSV. |
| D-5 | Precision: 7 dp for coordinates, 1 dp for altitude, 3 dp for readings. | Accept as in §2. |
| D-6 | Prepare the file on selection, or build it on tap? | **On selection**, because the share sheet needs the tap to be immediate (§4.3). |
| D-7 | Excel's row limit (1,048,576 rows, about 4.8 hours of readings at 60 a second). Split long logs, or document the limit? | **Closed 2026-12-30: no limit and no splitting.** The file is for analysis with scripts and AI-generated tools, not Excel (REQ-EXP-21). |
| D-8 | Include the internal `seq` number as a column? | **No.** It adds nothing a reader needs, and `t_ms` orders the rows. |
| D-9 | Should the CSV carry any summary or header comment lines (log name, start time)? | **No.** Comment lines break most CSV readers. The file name carries the log name. |
| D-10 | Time zones: should the CSV show local time as well as UTC? | **No. UTC only** (`t_ms` and `time_utc`). A log crossing a border keeps one continuous UTC timeline. The app does not store zone history, so a local column computed at export would be wrong for a log recorded in another zone. **Agreed.** |

## 7. Risks

- **Clock steps.** If the device clock jumps during a log, timestamps stop being monotonic and the merge output can be out of order. The recorder does not guard against this today. Time-zone changes do not cause this: the device updates its zone automatically, and epoch timestamps are unaffected (D-10). Only a manual clock change, or a large network time correction, would step the clock. Mitigation: document it, and test that a backward step is still written in stored order.n
- **Clock sources differ.** GPS timestamps come from the GPS fix. Readings use the time the app received them (REQ-MOT-11). Both use the system clock, so they agree to a few milliseconds, but this is not a guarantee.
- **File size.** About 13 MB per hour at 60 readings a second, roughly 4 hours' worth of text in memory at peak if built as one string. Measure before optimising.
- **Consumers assume a fixed rate.** Analysis code, including AI-generated code, may assume rows arrive at a steady interval. They do not (REQ-EXP-23). Mitigation: the format requirements say so, and timing comes from `t_ms`.
- **Time parsing.** A tool that converts `time_utc` into local time shows a different clock reading in another zone. `t_ms` is the exact value, which is why both are kept (D-3).
- **Background.** CSV export does not change what is recorded, so the screen-off limitation in REQ-MOT-13 is unaffected.

## 8. Order of work

1. **Review this plan.** Decide D-1 to D-9. Revise the requirement text.
2. **Requirements.** Apply the §3 changes to the documents, after the review.
3. **Core.** `csv.ts` and its unit tests. Pure functions, no UI.
4. **Data.** `streamMotion` and its test.
5. **Export wiring.** CSV path in `index.ts`, with naming and MIME type tests.
6. **UI.** Export CSV button, prepare on selection, UI test.
7. **Verification.** Full test run, `tsc`, production build. Then the manual checks in §5 on a phone.
8. **Commit** only when you ask for it.

Steps 3 to 6 can each be reviewed on their own.
