# GPS Logger — Plan: better GPS logging and statistics

**Status:** accepted 2026-12-30. Being implemented phase by phase; section 10 records progress.
**Date:** 2026-12-30
**Based on:** [Moto_GPS_Mistakes.md](Moto_GPS_Mistakes.md), sections 5, 7 and 9
**Related:** [Requirements.md](Requirements.md) (§5 Statistics, §8 GPS signal handling, §4.3 Export), [Requirements_Analysis.md](Requirements_Analysis.md) (trap T2, decision log §8), [Accelleration_Requirements.MD](Accelleration_Requirements.MD) (performance analysis)

> **Scope.** This plan covers the methods you accepted in the analysis (section 7.3, steps 1, 2, 3, 4 and 6) and the statistics display that depends on them. The return rule and the accelerometer check (section 9) are proposals you have not decided on, so they sit in an optional phase behind a decision gate. Step 5 of 7.3, validation on a known route, was not accepted. It is kept here as a release gate that needs your decision.

---

## 1. What is wrong today

| Problem | Evidence | Where in the code / requirements |
|---|---|---|
| Single bad fixes set the maximum speed | Motorola logs: 2015 and 1898 km/h maxima from one interval each | REQ-STAT-8, REQ-STAT-18; `addFix` in `src/core/statistics.ts` takes the highest single interval |
| Far-off points inflate distance, gain and drop | Section 4 of the analysis: 103 and 24 far-off points | REQ-STAT-4, REQ-STAT-12, REQ-STAT-13, REQ-STAT-19 |
| Wrong positions that last minutes are kept | Section 9.1: excursions of 4 to 8 minutes | No rule exists; every fix is kept |
| Accuracy is not used for statistics | `Fix.acc` is used by the acquisition gate, the CSV export and the performance readiness flag (`READY_ACCURACY_M`), but not by the statistics | `src/core/acquisition.ts`, `src/core/performance/analysis.ts`, `src/core/statistics.ts` |
| Satellite count and provider are lost | `RawFix` has them on native builds; `Fix` does not keep them | `src/core/types.ts` (`Fix`) vs `src/platform/LocationSource.ts` (`RawFix`) |
| Accuracy is lost in export | GPX writes only lat, lon, ele and time | REQ-EXP-8; `src/core/export/gpx.ts` |
| Device speed may be missing | The Motorola maxima matched position-based speed exactly, which suggests no device speed was stored for those fixes | Trap T2 (accepted): "a single bad fix can show an implausible maximum. One zero-cost mitigation is… take speed from the device's own Doppler-derived value" |
| Live statistics show raw values only | The panel recomputes on every fix, with no quality information | REQ-STAT-2; `StatisticsPanel.tsx` |
| The cleaned-data question is not answered for performance logs | Acceleration results come from device speed, so a spike creates a false peak | `src/core/performance/series.ts` (uses `fix.spd`) |

## 2. Requirement conflicts to resolve first

Cleaning is currently forbidden. The requirements say so in several places, and the decision was made deliberately (trap T2 and REQ-GEN-3). The accepted steps reverse part of that decision, so the requirements have to change before any code does.

| Requirement | Current text (summary) | Proposed change |
|---|---|---|
| REQ-GEN-3 | The app is a recorder. Cleaning is left to other tools. | The app **records raw data unchanged** and **also flags** suspect fixes and offers cleaned statistics. Cleaning is no longer only left to other tools. |
| REQ-STAT-19 | Gain and drop are computed without filtering. | **Decided 2026-12-30:** all statistics, including gain and drop, are computed from accepted fixes only. No raw statistics are stored or shown (decision D-S9). |
| REQ-STAT-8 / REQ-STAT-18 | Maximum speed is the highest speed reported by the device. | **Decided 2026-12-30:** keep only the cleaned maximum speed. It is the highest speed among fixes that pass the cleaning rules. The raw maximum is no longer stored or shown; it can still be worked out from the CSV. Speed comes from the device where it passes the rules, otherwise from accepted fixes (risk R2). |
| REQ-STO-2 | Each fix is committed as received. | Unchanged. Flags are written after the fact, as an update to the stored fix, and this must be stated. |
| REQ-EXP-8 | GPX writes one trkpt with ele and time. | Add accuracy as a GPX extension. Raw points stay unchanged; flags are optional (decision D-S4). |
| REQ-EXP-14, REQ-EXP-22 | CSV column set is a format contract; changes need a new version. | **Decided 2026-12-30:** the CSV goes to format version 2, which appends `satellites`, `provider`, `flags` and `segment` (section 3.6). |
| REQ-EXP-16, REQ-EXP-17 | Number and quoting rules. | Version 2 adds an integer satellite count, an enumerated provider and `;`-separated flag codes. No value needs quoting. |
| Trap T2 (Requirements_Analysis.md) | Accepted: no outlier rejection. | Re-open T2 and record the new decision in the §8 decision log. |

## 3. Design

### 3.1 Data captured per fix (step 2, accepted)

- **Keep** the existing `acc`, `spd`, `hdg` fields.
- **Add** `satellites` and `provider` to the stored `Fix`. They are null on the PWA, because the web Geolocation API does not expose them (see `WebLocationSource`). **Blocked on the APK:** the background-geolocation plugin exposes neither (checked 2026-12-30, its `Location` type has no satellite count or provider). Filling them needs an Android-side change, so both stay null on the APK too, and the source filter has no input until then.
- **Add** an optional `flags` field: a list of short codes, for example `ACC_HIGH`, `SPEED_GATE`, `GAP_START`. Empty for raw fixes.
- **Storage:** IndexedDB version 3, with a migration that keeps all existing logs (REQ-STO-7). Existing fixes get null for the new fields.

### 3.2 Recording (online, causal)

- Store every raw fix as now (REQ-STO-2). Nothing is dropped while recording.
- The live statistics panel shows **provisional** values, computed with the causal rules only (accuracy gate and speed gate against the last accepted point). They are labelled "provisional" until Stop.
- Acquisition (REQ-GPS-1) is unchanged.

### 3.3 Cleaning pipeline (run on Stop, and when a stored log is opened)

A pure function in `src/core/` takes the stored fixes and returns flags and a cleaned track. It has four steps, accepted from section 7.3:

1. **Accuracy gate** (method 1): flag fixes whose accuracy is above a limit (default 30 m). Skipped where accuracy is missing, and the skip is recorded. The limit is 30 m. It differs from the performance start check (`READY_ACCURACY_M`, 5 m) on purpose, because a 5 m gate would reject ordinary phone fixes while driving (REQ-CLN-3).
2. **Time-aware speed gate** (method 4): reference is the median of the last 10 accepted fixes. A fix is accepted when its distance from the reference is at most `vmax × Δt + slack`, with slack about 30 m. The limit `vmax` depends on the activity (section 4.2).
3. **Source and satellite filter** (method 2): on the APK, flag fixes from a non-GNSS provider, and fixes with fewer than a minimum satellite count. Skipped on the PWA.
4. **Gap segmentation** (method 8): start a new segment at any time gap over 60 s. No line is drawn across a gap.
5. **Stop and stale detection** (section 3.7): run on the accepted fixes after steps 1 to 4.

Cleaning returns the flags and recomputes the statistics from the accepted fixes only. No raw statistics are stored or shown (D-S9). Raw positions remain in storage and in the CSV.

**Device speed (risk R2):** where the device reports speed, the cleaned maximum uses the device speed only after it passes the same gates. Where the device reports none, the position-derived speed is used, and only between accepted fixes.

### 3.4 Storage of results

- `LogMeta.stats` holds only cleaned statistics: distance, overall time, moving time, maximum speed, gain and drop, computed from accepted fixes. It also holds the data-quality fields, and records the algorithm version (as the performance cache does, REQ-ACC-108). No raw statistics are stored (D-S9).
- When the stored version differs from the current one, the cache is recomputed on the next open (as REQ-ACC-109).

### 3.5 Optional phase: return rule and accelerometer check (pending decision)

Only if you adopt the proposals in section 9 of the analysis:

- **Return rule:** a run of fixes that leaves the track and returns within 50 m of the point before it, within 10 minutes, is marked wrong.
- **Accelerometer check:** a fix is marked possibly faulty when the GPS-implied acceleration is far above the sensor peak, using the noise floor and the thresholds in analysis section 9.2.
- **Combination:** a run is marked wrong only when its entry and exit are both flagged by the accelerometer check (analysis section 9.3). Without accelerometer data the run stays unverified.
- The accelerometer data is already stored in the `motion` store (REQ-MOT-1 to REQ-MOT-14). Readings are missing while the screen is off on the APK (REQ-MOT-13), so the check only covers screen-on time.

### 3.6 CSV format version 2 (decision D-S7)

REQ-EXP-14 and REQ-EXP-22 require a new format version for the new information. Version 2 appends four columns after `z_mps2`. The first twelve columns keep their positions, so readers that use column positions still work.

| Column | Filled for | Values |
|---|---|---|
| `satellites` | fix | Integer satellite count. Empty where not reported, which is always the case on the PWA. |
| `provider` | fix | `gps`, `network` or `fused`. Empty where not reported. Any other value is written empty. |
| `flags` | fix | Codes separated by `;`, for example `ACC_HIGH;SPEED_GATE`. Empty when no code applies. |
| `segment` | fix and motion | Integer from 0. Incremented at each gap over 60 s between consecutive records. |

Flag codes in version 2:

- `ACC_HIGH`: horizontal accuracy above the limit (method 1).
- `SRC_NON_GNSS`: fix not from satellites (method 2). APK only.
- `SAT_LOW`: satellite count below the minimum (method 2). APK only.
- `SPEED_GATE`: failed the time-aware speed gate (method 4).
- `STOP`: part of a stop period (section 3.7). An annotation, not an error.
- `STALE`: part of a run of identical positions (section 3.7).
- `STOP_CHECK`: GPS holds still but the accelerometer shows motion (section 3.7).

Notes:

- **Separator.** `;` keeps the no-quoting rule (REQ-EXP-17), since no code contains a comma.
- **Raw record.** Flagged fixes stay in the file. The CSV is the raw record, and the flags show what the cleaned statistics left out.
- **Motion rows.** `satellites`, `provider` and `flags` stay empty. `segment` is filled from the time, so both streams can be grouped the same way.
- **Segment computed at export.** `segment` is calculated when the file is written, from the same gap rule as the statistics, so the two never disagree. It is not stored.
- **Older logs.** Logs recorded before version 2 have their flags computed on first open, as phase 3 describes, so every version 2 export carries evaluated flags.
- **Identifying the version.** There are no comment lines (decision D-9). A version 1 header has 12 columns, and a version 2 header has 16.

### 3.7 Stationary and stale fixes (accepted 2026-12-30)

You accepted three parts: keep the stationary points and mark the stop; accept jitter, but treat a position that stays inside a reasonably large circle for the whole time as a stop; and use the accelerometer to check stops. The numbers below are proposals, to be calibrated in phase 7.

**Keep the points.** Every stationary fix stays stored and in the CSV (REQ-STO-2). Cleaning adds flags only.

**Stop circle.** Small wander around a fixed point is normal, and it is accepted without a flag. A stop is a run of accepted fixes that:
- lasts at least 60 s, and
- keeps every fix within 30 m of the run's centre (the median latitude and longitude of the run) for the whole run.

Because the accuracy gate (section 3.3, step 1) already rejects fixes with accuracy above 30 m, a 30 m circle covers the accuracy of every accepted fix. A drift beyond the circle ends the stop.

Every fix in a stop gets the flag `STOP`, which is an annotation, not an error. Inside a stop:
- Statistics use zero speed, whatever the device reports. Without this, a 5 m wander between fixes one second apart reads as 5 m/s, and it adds phantom distance over a long stop.
- Distance adds nothing.
- The time counts as stopped time, not moving time. Overall time still includes it, since only pauses are excluded there (REQ-STAT-15).

A gap over 60 s (section 3.3, step 4) between two fixes that are both within 30 m of each other counts as a stop, not as signal loss. The gap is still a segment break for drawing (section 3.6).

**Stuck fix (stale).** A stuck fix is a run of consecutive fixes with identical latitude and longitude, at the stored precision, while the timestamp advances. Real receivers do not repeat a position exactly for long. Proposed rule: three or more consecutive fixes with identical coordinates, spanning at least 10 s. These fixes get the flag `STALE` and are excluded from distance and speed. Time in a stale run is shown in the data-quality row, not as signal loss. A period with no fixes at all is not a stuck fix. It is a gap, and the gap rule applies.

**Accelerometer check.** The sensor confirms or contradicts a stop:
- **Confirmed:** over the stop, the accelerometer shows no motion. The check uses the spread of the acceleration magnitude across the stop, which must stay below a threshold set in phase 7. A phone held in the hand, or mounted in a running car, shows some vibration, so the threshold has to allow for it.
- **Contradicted:** the GPS holds still but the sensor shows motion. The stop is not applied. Those fixes keep their normal statistics and get the flag `STOP_CHECK`. The app does not hide motion the sensor reports.
- **No motion data:** when the screen is off on the APK (REQ-MOT-13), or there is no sensor, the stop rule uses GPS only. The data-quality row shows the share of stop time that the sensor confirmed.

This check does not depend on the optional phase 8.

## 4. Statistics display

### 4.1 What the panel shows

The panel keeps its current layout (REQ-STAT-1), with the first three metrics given the most weight. Proposed changes:

| Element | Proposal |
|---|---|
| Distance, overall time, time moving | Cleaned value only. |
| Maximum speed | Cleaned maximum as the only maximum, with the number of fixes excluded. No raw maximum (decisions D-S6 and D-S9). |
| Gained and dropped height | Cleaned value only. |
| Stopped time | New row: time in stop periods (section 3.7), shown beside moving time. |
| Signal loss | New row: total time in gaps over 60 s that are not stops, and the number of such gaps. |
| Data quality | New row: share of fixes accepted, median accuracy, the fix-rate indicator already in REQ-GPS-6, time in stale fixes, and the share of stop time confirmed by the sensor. |
| Live recording | Values marked "provisional", switching to final at Stop. |

Units are unchanged (REQ-SET-1, REQ-SET-2).

### 4.2 Activity-specific limits

The speed gate needs a limit that matches the activity. A single limit is wrong: REQ-GEN-2 gives car speeds up to 150 km/h and motorbikes up to 200 km/h, so a 30 km/h walking limit would reject real riding.

- **Performance logs** already have a vehicle setting (REQ-ACC-7), so the limit comes from it.
- **Route logs** have no activity setting. Proposal: add one, with options walking, bicycle, car and motorbike. Each sets a default `vmax`, and the user can change it. Decision D-S2.
- **Car and motorbike default `vmax`: 300 km/h** (set by you on 2026-12-30). This is above the 150 and 200 km/h in REQ-GEN-2, so REQ-GEN-2 has to change when the requirements are updated. Walking and bicycle limits are not set yet.

### 4.3 Performance analysis

The acceleration and deceleration results read `fix.spd` (`series.ts`). A spike creates a false peak. Proposal: the performance analysis uses the cleaned track, and excluded fixes are shown as excluded. The analysis does not alter the stored log (REQ-ACC-5). Decision D-S3.

## 5. Risks

| ID | Risk | Mitigation |
|---|---|---|
| R1 | Cleaning hides real events, for example a fast car or motorbike, if the limit is wrong. | Activity-specific limits (4.2). The raw positions stay in storage and in the CSV, so any figure can be checked. |
| R2 | Trap T2's mitigation assumes device speed is present. The Motorola data suggests it was missing. | Check what the app stores in `spd` for real rides. Gate the device speed too. Record the proportion of fixes with no speed. |
| R3 | Live statistics lag the final cleaned figures, and the return rule needs about 10 minutes of look-ahead. | Provisional label during recording. The return rule runs only at Stop. |
| R4 | The thresholds (30 m, 30 km/h, 50 m, 10 min) are tuned to two Motorola files and have no ground truth. | Validation gate (section 6, phase 7). Keep the thresholds in one module (REQ-ACC-110 pattern). |
| R5 | Cleaned values could be mistaken for the truth. | Show the number of excluded points beside the cleaned figures. |
| R6 | Web builds have no satellite count or provider, so the source filter is APK only. | Document it per build. Accuracy works on both. |
| R7 | A schema change (IndexedDB v3) could break existing logs. | Migration test with a v2 database, as done for v2 (`db.test.ts`). |
| R8 | The GPX export change alters a file format other tools read. | Accuracy as an extension, which standard readers ignore. Raw points unchanged. |
| R9 | Statistics for logs recorded before this change have no cleaned values. | Compute them on open, as the performance cache does. |
| R10 | The stop rule hides slow real movement inside 30 m, for example pacing or crawling in a queue. | Thresholds calibrated in phase 7. The raw positions stay in storage and in the CSV. The sensor check overrides a stop when it shows motion (`STOP_CHECK`). |

## 6. Phases

Each phase ends with tests and a review point.

**Phase 0 — Decisions and requirements (no code).** Resolve D-S1 to D-S5 and D-S8 in section 7; D-S6 and D-S7 are already decided. Amend REQ-GEN-3, REQ-STAT-8, REQ-STAT-18, REQ-STAT-19, REQ-EXP-8 and trap T2. Record the decisions in the §8 log of Requirements_Analysis.md.

**Phase 1 — Store more per fix.** Add `satellites`, `provider` and `flags` to `Fix`. Migrate IndexedDB to version 3. Populate satellites and provider from the APK source. Tests: migration keeps old logs; a v2 fixture is read correctly; the web build stores nulls.

**Phase 2 — Cleaning core (pure functions).** `src/core/cleaning.ts`: accuracy gate, time-aware speed gate with median reference, source filter, gap segmentation. Tests with synthetic tracks: a single far jump; a cluster of far points that repeats; a real 120 km/h drive (must not be flagged for a car); a 4-minute walk (must not be flagged); jitter at short gaps (must not be flagged); gaps over 60 s (segments); a 10-minute stop with ±5 m jitter (one `STOP` run, no distance added); a 60 s drift beyond 30 m (not a stop); three identical fixes (`STALE`); a 60 s gap between two fixes at the same place (a stop, not signal loss); sensor motion during a GPS stop (`STOP_CHECK`). Use a small anonymised excerpt as a fixture. Do not commit the full personal logs.

**Phase 3 — Statistics.** Compute the cleaned maximum speed in `src/core/statistics.ts` from the accepted fixes. Compute distance, time, gain and drop from accepted fixes too (D-S9). Add the data-quality fields. Cache with an algorithm version. Tests: on a track with no flagged fixes, the cleaned statistics equal today's values; the cleaned maximum on the synthetic far-jump track equals the largest speed among accepted fixes; a single far-off fix does not raise it; a version change triggers recomputation; inside a stop, distance and moving time add nothing and stopped time is reported.

**Phase 4 — Display.** Update `StatisticsPanel.tsx` and `format.ts` to show cleaned values and the excluded-point count, the signal-loss row, the data-quality row, and provisional values while recording. Tests: render snapshots for each state, including empty and provisional.

**Phase 5 — Export.** GPX accuracy extension, behind the REQ-EXP-8 amendment. CSV format version 2 (section 3.6). Tests: GPX stays valid against the schema; the first twelve CSV columns keep their positions; every version 2 row has 16 columns; flags use only the defined codes; provider is empty or one of the three tokens; segment changes exactly where the gap rule says.

**Phase 6 — Performance analysis.** Feed the cleaned track to `series.ts`. Tests: a synthetic 1-second spike does not create an acceleration peak; existing performance tests still pass.

**Phase 7 — Validation gate (decision needed).** Walk or drive a known route with a second receiver. Compare the cleaned statistics and track with the reference. Check that the far-off clusters are removed, that real movement is kept, and that the cleaned maximum is plausible for the activity. Not accepted in the analysis; without it, the thresholds stay unverified.

**Phase 8 — Optional: return rule and accelerometer check.** Only if you decide to adopt section 9 of the analysis. Calibrate thresholds on Phase 7 data. Tests with synthetic accelerometer streams and a known excursion.

## 7. Decisions for review

| ID | Question | Recommendation |
|---|---|---|
| D-S1 | Should the cleaning rules be on by default, or should the user switch them on per log? | **Accepted 2026-12-30: on by default**, with the excluded points counted. A switch per log adds complexity without clear benefit. |
| D-S2 | Add an activity setting to route logs (walking, bicycle, car, motorbike) that sets the speed limit? | **Accepted 2026-12-30: yes.** A single limit is wrong for at least one activity (REQ-GEN-2). The default activity is car (REQ-SET-13). |
| D-S3 | Should the performance analysis use the cleaned track? | **Accepted 2026-12-30: yes**, and show the excluded points. |
| D-S4 | Should the GPX export include flags, or only the accuracy extension? | **Accepted 2026-12-30: accuracy only.** Flags are internal, and the raw points stay unchanged in GPX. |
| D-S5 | Adopt the return rule and accelerometer check (phase 8) now, or after a field test? | **Accepted 2026-12-30: after a field test** (phase 7). Phase 8 does not start until phase 7 has been run. They need calibration, and their value is not yet shown on app data. |
| D-S6 | **Decided 2026-12-30 by you:** keep only the cleaned maximum speed, with no raw maximum. | Applied in section 2, sections 3.4 and 4.1, and phase 3. |
| D-S7 | **Decided 2026-12-30 by you:** add the new information to the CSV as format version 2. | Applied in section 3.6, phase 5 and the requirements table in section 2. |
| D-S8 | Should a pause count as a gap when numbering segments? | **Accepted 2026-12-30: yes.** A pause ends the recorded track, so the segment break follows it. |
| D-S9 | **Decided 2026-12-30 by you:** all statistics show cleaned values only, with no raw statistics stored or shown. | Applied in section 2, sections 3.3, 3.4 and 4.1, and phases 3, 4 and 7. Raw positions stay in storage and in the CSV. |
| D-S10 | **Decided 2026-12-30 by you:** the default speed limit for car and motorbike is 300 km/h. | Applied in section 4.2. REQ-GEN-2 (150 and 200 km/h) has to change. Walking and bicycle limits are still open. |
| D-S11 | **Decided 2026-12-30 by you:** handle stationary fixes as in section 3.7: keep the points, mark stops, accept jitter, and check stops with the accelerometer. | Applied in sections 3.3, 3.6, 3.7 and 4.1, phases 2 and 3, risk R10 and section 8. The numbers (60 s, 30 m, three identical fixes, the sensor threshold) are proposals, to be calibrated in phase 7. |

Other decisions this plan depends on:

- **Trap T2** must be reopened, and the new decision recorded in the §8 log of Requirements_Analysis.md.
- **Validation (phase 7)** was not accepted in the analysis. Please confirm whether it is a release requirement.

## 8. Acceptance criteria

- Stored positions are never changed by cleaning. On a track with no flagged fixes, the cleaned statistics equal today's values.
- A single far-off fix does not set the cleaned maximum speed.
- A real 120 km/h drive in a car profile is not flagged.
- A 4-minute walk is not flagged by the speed gate.
- Jitter over gaps under 1 s is not flagged.
- A stop of at least 60 s within 30 m is flagged `STOP`. It adds no distance and no moving time, and jitter inside it is not counted as movement.
- Three or more consecutive identical fixes are flagged `STALE` and add no distance.
- Where the sensor shows motion during a GPS stop, the stop is not applied, and the fixes are flagged `STOP_CHECK`.
- Every flag has a reason code, and the UI shows the number of excluded fixes.
- Existing logs open after the IndexedDB migration, with their statistics recomputed from accepted fixes.
- A version 2 CSV has 16 columns in its header, and a version 1 file keeps its first 12 positions.
- All existing tests still pass, and the new tests cover each rule above.
- Phase 7 has been run on at least one known route before the thresholds are called validated.

## 9. Order of work

Phases 0 to 6 in order. Phases 1 and 2 can be reviewed separately. Phase 7 is needed before the thresholds are considered validated. Phase 8 is optional, and starts only after a decision.

## 10. Implementation status

| Phase | Status | Notes |
|---|---|---|
| 0. Decisions and requirements | Done 2026-12-30 | Requirements.md draft 5: §6.5, §12 (REQ-CLN-1 to 15), REQ-STAT-20 to 22, REQ-EXP-24, and the amended requirements from section 2. REQ-ACC-122 added. Traps T1 to T3 reopened in Requirements_Analysis.md §8. D-S1 to D-S5 and D-S8 accepted as recommended. |
| 1. Store more per fix | Done 2026-12-30, with one blocker | Fix has `satellites`, `provider` and `flags` (optional for older records, filled on read by `withFixDefaults`). Storage version 3, with no store change. Tests: a v2 database keeps its logs; the recorder stores the fields. **Blocker:** the APK plugin does not expose satellites or provider, so they are null on the APK (see 3.1). |
| 2. Cleaning core | Done 2026-12-30 | `src/core/cleaning/` (constants, clean, sensor, provisional) with 31 tests. The speed gate uses a lag allowance (REQ-CLN-4) that the plan did not have: a median of ten fixes lags a moving vehicle, so a plain gate rejects a steady 120 km/h drive. A far-off fix that the gate accepts at car speed is still possible (one fix in a cluster, after about 24 s), so the maximum speed can reach 300 km/h from one such fix. Decide in phase 7. |
| 3. Statistics | Done 2026-12-30 | `src/core/trackStats.ts`: distance, time, moving and stopped time, maximum speed, height, signal loss and data quality from accepted fixes. Stored with the rules version and activity (`statsAreCurrent`). Flags written back on Stop, on recovery, and on the startup refresh (`src/app/trackStatsCache.ts`). Live panel uses the causal gate (`ProvisionalGate`). Route activity setting added (REQ-SET-13). Tests: clean track equals the raw figures; far fix excluded; stop adds no distance; sensor override; gaps and pauses. |
| 4. Display | Done 2026-12-30 | Panel: stopped time in the grid; a data-quality block (signal loss, excluded fixes, median accuracy, stale time, stops confirmed); the live figures are labelled "Provisional until Stop". Map draws one line per segment (`src/core/segments.ts`, REQ-CLN-12). Route speed check setting in Settings (REQ-SET-13); changing it recalculates the stored statistics at once. |
| 5. Export | Done 2026-12-30 | GPX: `<gpsl:acc>` extension (namespace `urn:gpslogger:ext:1`), omitted where accuracy is missing; one track segment, as REQ-GPS-4. CSV: format version 2, 16 columns, with satellites, provider, flags and segment. Segments are numbered while the rows are merged, using the same break rule as the map (`isBreak` in `segments.ts`), so a reading in a gap keeps the segment before it. Tests: header and version 1 positions; new columns; segment at a gap and at a pause; GPX extension present, absent, and one track segment. Not checked against the official GPX schema, because no validator is available here. |
| 6. Performance analysis | Done 2026-12-30 | `analysePerformance` reads the accepted fixes only, and a fix in a stop has zero speed. Summary shows fixes excluded by cleaning. Results carry the cleaning version, and `ANALYSIS_VERSION` is 2, so older caches are recalculated. Test: a 1 km spike reading 60 m/s makes a phantom 60 m/s phase when unflagged, and none once the cleaning excludes it. |
| 7. Validation gate | Waiting for you | Needs a field test on a known route with a second receiver, and the thresholds set from it (REQ-CLN-15). Not run here. |
| 8. Optional return rule and accelerometer check | Not started | Waits for phase 7 (D-S5). |

### Deviations and open points from the implementation (2026-12-30)

- **APK satellites and provider (phase 1, REQ-CLN-5).** The background-geolocation plugin exposes neither (its `Location` type has no satellite count or provider). Both stay null on the APK, so the source filter has no input there. Filling them needs an Android-side change. Until then the satellite and provider rules only run where the data exists.
- **Speed gate lag (phase 2, REQ-CLN-4).** The gate has an allowance for the lag of the median reference. Without it, a steady 120 km/h drive is rejected. The lag is estimated from the window's own step speeds, so one far fix cannot widen it.
- **Far fix at car speed (phase 2, open).** A fix 2 km away is reachable at 300 km/h after about 24 s, so the gate can accept one such fix. Its speed then sets the maximum. The field test (phase 7) should decide whether the maximum needs a confirmation rule, or a lower limit for the statistic.
- **Accuracy limit (phase 2).** 30 m for cleaning, against the 5 m performance start check. The reason is in REQ-CLN-3.
- **Source filter (phase 2).** Only `network` is flagged as SRC_NON_GNSS. `fused` mixes GNSS and other sources, so it is not flagged.
- **Provisional values (requirements §12, REQ-CLN-15).** Walking 30 km/h and bicycle 60 km/h are provisional. The accelerometer spread threshold is 0.5 m/s² and the satellite minimum is 4 (from the acquisition gate). All of them wait for the field test.
- **Route activity (phase 3, REQ-SET-13).** A single setting, default car. Changing it recalculates the stored statistics at once. Performance logs use their vehicle instead.
- **When stored statistics refresh (phase 3, R9).** At app start, for every log whose stored version or activity does not match. Logs are not recalculated on each open, but the performance analysis is still cached per log as before.
- **Map (phase 4, REQ-CLN-12).** One line per segment, using the same break rule as the CSV, so a gap or a pause is never drawn across.
