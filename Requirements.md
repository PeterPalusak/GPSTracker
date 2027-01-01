# GPS Logger — Requirements

**Status:** draft 5
**Date:** 2026-12-30
**Related:** [AppType_Analysis.md](AppType_Analysis.md), [Requirements_Analysis.md](Requirements_Analysis.md)

> Draft 2 incorporates the decisions taken on blockers B1–B3, traps T1–T4,
> ambiguities A1–A8 and gaps G1–G9. See
> [Requirements_Analysis.md](Requirements_Analysis.md) §8 for the decision log.
>
> Draft 3 adds accelerometer logging. Every log, route and performance, records the device's accelerometer alongside its GPS fixes (§11).
>
> Draft 4 adds a CSV export of both streams (§4.3, REQ-EXP-11 to REQ-EXP-23). GPX and KML are unchanged.
>
> Draft 5 adds track cleaning (§12), decided on 2026-12-30. Every fix is still stored unchanged. The app now flags suspect fixes and computes all statistics from the accepted fixes only, so stationary drift is no longer counted as distance. The CSV goes to format version 2 (REQ-EXP-24), and GPX carries the fix accuracy (REQ-EXP-8).

---

## 1. Platform

| ID | Requirement |
|---|---|
| REQ-PLAT-1 | The app shall be built as a PWA (HTML / TypeScript), installable from a web page. |
| REQ-PLAT-2 | The PWA shall subsequently be wrapped with Capacitor and distributed as an Android APK. |
| REQ-PLAT-3 | Both builds shall share one codebase. |
| REQ-PLAT-5 | The recorder shall obtain positions through a single location-source interface, with one implementation per build (browser geolocation for the PWA, background plugin for the APK). The rest of the app shall not depend on which is in use. |
| REQ-PLAT-6 | The location-source interface shall deliver positions as **batches** (an array of fixes per callback), since native background providers may deliver several fixes at once. The browser implementation shall deliver single-element batches. |
| REQ-PLAT-7 | The accelerometer shall be obtained through a motion-source interface, parallel to REQ-PLAT-5. Both builds read the same browser motion events, so one implementation serves both, and the rest of the app shall not depend on the source. |
| REQ-PLAT-4 | Recording with the screen off and the app in the background is required for real use. This is provided by the APK build (REQ-PLAT-2) only; the PWA build is a development and testing stage and is not expected to record with the screen off. Behaviour for each build is specified in §10. |

## 2. Purpose

| ID | Requirement |
|---|---|
| REQ-GEN-1 | The app shall record GPS position tracks while the user is driving a car, riding a motorbike, cycling, or engaged in any other form of movement. |
| REQ-GEN-2 | Expected speed ranges: bicycle 10–30 km/h, car 30–150 km/h, motorbike 30–200 km/h. These are expected values. The plausibility limits used by track cleaning are in REQ-CLN-11. |
| REQ-GEN-3 | The app records every fix unchanged (REQ-STO-2). It also flags suspect fixes and computes its statistics from the accepted fixes (§12). Altitude noise is not filtered, and is left to other tools. |

## 3. Recording controls

The GPS Tracker screen shall provide three recording controls: a combined **Start / Stop** button, a combined **Pause / Re-Start** button, and **Cancel**.

### 3.0 Initial state

| ID | Requirement |
|---|---|
| REQ-REC-0 | When the app is opened, it shall show the Home screen (REQ-NAV-21) and no recording shall start. When the GPS Tracker screen is entered with no route log open, a new log starts (REQ-NAV-23, REQ-NAV-27). If the log cannot start (for example, location is refused), the combined button shall show **Start**, not highlighted, and the Pause and Cancel buttons shall be disabled. |

### 3.1 Start / Stop button

A single button serves both functions. Its label and appearance indicate whether a log is open.

| ID | Requirement |
|---|---|
| REQ-REC-1 | Pressing **Start** shall begin GPS logging. |
| REQ-REC-2 | The new log shall be named using the pattern `yyyymmdd-hhmm` (year, month, day, hour, minute) in **UTC**. |
| REQ-REC-3 | After **Start** is pressed, the button shall change its label to **Stop** and shall become highlighted. It remains enabled. The highlight indicates that a log is open, including while the app is still waiting for the first satellite fix (REQ-GPS-1). |
| REQ-REC-4 | After **Start** is pressed, the Pause and Cancel buttons shall be enabled. |
| REQ-REC-5 | Pressing **Stop** shall finish GPS logging and save the log to local storage (see §7). No file is written to the filesystem at this point; files are produced by Export (see §4.3). |
| REQ-REC-6 | After **Stop** is pressed, the button shall revert to **Start** and shall lose its highlight. The Pause and Cancel buttons shall be disabled. |
| REQ-REC-6a | **Stop** shall be available from both the recording and the paused state. Pressing it while paused finishes the log in the same way. |

### 3.3 Pause / Re-Start

| ID | Requirement |
|---|---|
| REQ-REC-7 | **Pause** shall pause GPS logging and accelerometer logging, and switch off the GPS receiver, so that no power is consumed while paused. |
| REQ-REC-8 | While paused, the button label shall change to **Re-Start**. |
| REQ-REC-9 | Pressing **Re-Start** shall resume logging into the same log, and the button label shall change back to **Pause**. |
| REQ-REC-9a | Because the receiver was switched off (REQ-REC-7), resuming requires the satellite fix to be reacquired. REQ-GPS-1 and REQ-GPS-2 apply again on resume: no positions are recorded until a fix is available, and the "acquiring signal" indication is shown. |
| REQ-REC-9b | The Pause / Re-Start button may be pressed any number of times within a single log. |
| ~~REQ-REC-10~~ | *Withdrawn 2026-11-19 — superseded by the combined Start / Stop button; there is no separate Start button while a log is open.* |
| ~~REQ-REC-10a~~ | *Withdrawn 2026-11-19 — superseded for the same reason.* |
| REQ-REC-11 | While paused, the combined button shall continue to show **Stop**, remain highlighted and remain enabled. The Cancel button shall remain enabled. |

### 3.4 Cancel

| ID | Requirement |
|---|---|
| REQ-REC-12 | **Cancel** shall stop GPS logging and discard the log. |
| REQ-REC-12a | **Cancel** shall require explicit confirmation before the log is discarded. The action is destructive and cannot be undone. |
| REQ-REC-13 | The log's stored record, all its recorded positions and all its accelerometer readings shall be deleted. Any file previously produced by Export and handed to another app is outside the app's control and is not affected. |
| REQ-REC-14 | After **Cancel** is pressed, the combined button shall revert to **Start** and lose its highlight, and the Pause and Cancel buttons shall be disabled. |

### 3.5 Interrupted recordings

| ID | Requirement |
|---|---|
| REQ-REC-15 | If the app is terminated while a log is open, that log shall be closed automatically the next time the app is started. |
| REQ-REC-16 | A log closed in this way shall be retained with all positions recorded up to the interruption, and shall be marked **"unfinished"** in the list of logs. |
| REQ-REC-17 | After such a recovery the app shall be in the normal initial state (REQ-REC-0). Recording shall not resume automatically. |

### 3.6 Button state summary

| State | Start / Stop button | Pause / Re-Start button | Cancel |
|---|---|---|---|
| Idle (no log open) on the GPS Tracker screen, REQ-REC-0 | **Start**, enabled, not highlighted | Disabled | Disabled |
| Recording | **Stop**, enabled, highlighted | **Pause**, enabled | Enabled |
| Paused | **Stop**, enabled, highlighted | **Re-Start**, enabled | Enabled |

The highlight on the combined button means *a log is open*. Whether that log is currently recording or paused is shown by the second button's label (**Pause** vs **Re-Start**) and by the signal indication (REQ-GPS-2, REQ-GPS-6).

## 4. Additional screens

### 4.0 Home screen and navigation

The app opens on a Home screen. Every other screen is reached from Home and left through its Home icon or the Android back button. Only the Home icon and the Android back button move between screens, and both go to Home. On Home, the back button asks whether to shut down. (Added with Add_Home_Screen_Plan.md, 2026-12-31. Back button added with Back_Button_Functionality_Plan.md, 2027-01-01.)

| ID | Requirement |
|---|---|
| REQ-NAV-21 | The app shall open on a **Home** screen. It shall show four buttons: **GPS Tracker**, **Performance**, **Logs** and **Settings**. Nothing else is required on the Home screen. |
| REQ-NAV-22 | Every screen other than Home shall have a **Home** icon in its header that returns to the Home screen. Together with the Android back button (REQ-NAV-37), it is the only way to move between screens. Pressing it shall not stop, pause or resume a log. |
| REQ-NAV-23 | The **GPS Tracker** button shall open the GPS Tracker screen (§3). If no route log is open, it shall also start a route log at once, as the Start control does (REQ-REC-1). If a route log is already open (running or paused), it shall only open the screen and leave the log unchanged (REQ-NAV-27). Subject to REQ-NAV-28, REQ-NAV-29 and REQ-NAV-32. |
| REQ-NAV-24 | The **Performance** button shall open the Performance screen. If no performance log is open, it shall also start a performance log at once, as the Start control does (REQ-ACC-10). If a performance log is already open (running or paused), it shall only open the screen and leave the log unchanged (REQ-NAV-27). Subject to REQ-NAV-28, REQ-NAV-29 and REQ-NAV-32. |
| REQ-NAV-25 | The **Logs** button shall open the list of logs. The list shall include both route logs and performance logs, each row labelled **GPS** or **Performance** (REQ-NAV-2, REQ-ACC-107). |
| REQ-NAV-26 | The **Settings** button shall open the Settings screen (REQ-NAV-7). |
| REQ-NAV-27 | Entering a tracking screen from another screen shall act on that screen's log as follows: (a) if no log of that screen's type is open, a new log starts; (b) if a log of that type is open and running, the log continues unchanged; (c) if it is open and paused, the log stays paused and is not resumed. Starting shall not happen on app open, on re-render, or when the screen is already showing. After the user presses Stop, the screen does not start a new log until the user leaves and re-enters it. |
| REQ-NAV-28 | At most one recording shall be active at a time. If a log is already open, entering a tracking screen shall not start a second one. The screen shall show a notice that names the open log and says where it can be stopped. This is a safety check: the Home screen (REQ-NAV-32) already prevents the case from the UI. |
| REQ-NAV-29 | A tracking screen shall show **Permit Location** (REQ-PERM-1) while location is not granted, unless a log is open. A log shall start only when location is granted. |
| REQ-NAV-30 | Leaving a tracking screen shall not stop, pause or resume its log, whether running or paused. Recording continues under §10. When the user returns to the screen, it shall show the current state of the log, not the initial state. |
| REQ-NAV-31 | The Performance screen shall stay mounted while hidden, so that readiness, the wake lock and the wanted-speed alert keep running during a run. |
| REQ-NAV-32 | While a route or performance log is open (recording or paused), the Home screen shall disable the other tracker's button and show the reason in its text: **Performance (stop GPS Tracker first)** when a route log is open, and **GPS Tracker (stop Performance first)** when a performance log is open. The open log's button stays enabled. When no log is open, both are enabled. **Logs** and **Settings** stay enabled while a log is open. |
| REQ-NAV-33 | The Home screen shall show the title "GPS Logger", which is not a control. Each other screen shall show its own name as its title: **GPS Tracker**, **Performance**, **Logs** or **Settings**. The Home icon and the Android back button return to the Home screen (REQ-NAV-22, REQ-NAV-37). |
| REQ-NAV-34 | On the Home screen, the button of an open log shall end with its state: **GPS Tracker (started)** or **GPS Tracker (paused)**, and likewise **Performance (started)** or **Performance (paused)**. While a log is open, the Home screen shall also show a status line naming it. |
| REQ-NAV-35 | Exported files of a route log shall have `_tracker` added to the file name, before the extension. Exported files of a performance log shall have `_performance` added, including its PNG charts. This applies to every export format (GPX, KML, CSV, PNG). The stored log name is unchanged. |
| REQ-NAV-36 | Location permission shall be checked when the app starts and kept up to date while it runs. While location is not granted, the Home screen shall show that location is needed, offer **Permit Location**, and disable its four buttons. When location is granted the buttons are enabled. This applies whether or not a log is open. |
| REQ-NAV-37 | On every screen other than Home, the Android back button shall do what the Home icon does (REQ-NAV-22): it shall show the Home screen. It shall not stop, pause or resume a log (REQ-NAV-30). If a confirmation dialog is open on that screen (for example Discard ride or Delete log), the back button shall first close the dialog without its action, as the dialog's dismiss button does. The next back press then shows Home. This applies to the APK build only; the browser's back is unchanged. |
| REQ-NAV-38 | On the Home screen, the Android back button shall open a dialog that asks **"Do you want to shut down?"** and offers two buttons: **Cancel**, which is the default option, and **Shutdown**. The question is asked every time, whether or not a log is open. |
| REQ-NAV-39 | **Cancel** shall close the dialog and leave the app on the Home screen. It shall not start, stop, pause or change any log. The dialog is also closed without effect by the Android back button and by a tap outside it. The dialog's Cancel is not the recording Cancel control (REQ-REC-12). |
| REQ-NAV-40 | **Shutdown** shall first stop the open log, if there is one, as the Stop control does (REQ-REC-5). The log is saved, not discarded (REQ-REC-12). Only after the log is saved shall the app close. While the log is being saved, the dialog's buttons and the Android back button shall have no effect. If the log cannot be saved, the app shall not close; it shall show an error on the Home screen and stay open. |

### 4.1 List of logs

| ID | Requirement |
|---|---|
| REQ-NAV-1 | The **Logs** button on the Home screen shall open the list of logs (REQ-NAV-25). |
| REQ-NAV-2 | The screen shall list all recorded logs and allow the user to scroll through them. |
| REQ-NAV-3 | The user shall be able to select a log to view. |
| REQ-NAV-4 | The selected log shall be displayed in the dedicated area at the bottom of the screen, using the tabbed view defined in §4.4. |
| REQ-NAV-5 | The screen shall provide an **Export** button and an **Export CSV** button. |
| REQ-NAV-6 | **Export** shall export the selected log in the format configured in Settings (KML or GPX), with the file-name suffix of REQ-NAV-35. |
| REQ-NAV-8 | Each log in the list shall have a **Delete** button that deletes that log, all its recorded positions and all its accelerometer readings. |
| REQ-NAV-8a | **Delete** shall require explicit confirmation before the log is removed. The action is destructive and cannot be undone. |
| REQ-NAV-9 | Logs closed by the recovery process (REQ-REC-16) shall be visibly marked **"unfinished"** in the list. |

### 4.2 Settings

| ID | Requirement |
|---|---|
| REQ-NAV-7 | The **Settings** button on the Home screen shall open the Settings screen, on which the settings in section 6 can be changed (REQ-NAV-26). |

### 4.3 Export and sharing

| ID | Requirement |
|---|---|
| REQ-EXP-1 | Export shall generate a file from the selected log in the format configured in Settings (KML or GPX). |
| REQ-EXP-2 | The generated file shall be named after the log, with the appropriate extension (e.g. `20261119-0914.gpx`). |
| REQ-EXP-3 | Export shall offer a **Share file with…** action that passes the generated file to the operating system's share sheet. |
| REQ-EXP-4 | The share sheet shall allow the user to send the file to any destination installed on the device. This shall include cloud storage services — **Google Drive**, OneDrive, Dropbox and similar — as well as email, messaging apps and local file storage. |
| REQ-EXP-5 | The app shall not require a Google account, cloud sign-in, or any stored credentials. Cloud destinations are reached through the device's share sheet, not through a direct integration with any cloud provider's API. |
| REQ-EXP-6 | Where the share sheet is unavailable, Export shall fall back to a plain file download. |
| REQ-EXP-7 | Exporting shall not alter or delete the stored log; a log may be exported any number of times and in either format. |
| REQ-EXP-8 | GPX export shall write one `<trkpt>` per recorded position, each carrying `<ele>` and `<time>`, and an extension element `<acc>` (in the namespace `urn:gpslogger:ext:1`, declared on the root element) holding the fix's horizontal accuracy in metres. Standard readers ignore the extension. Flags and cleaning results are not exported to GPX (decision D-S4). |
| REQ-EXP-9 | KML export is a route export only. It is not required to carry timestamps or per-point data, and a plain `<LineString>` is acceptable. GPX (REQ-EXP-8) is the format that preserves the full log. |
| REQ-EXP-10 | Exported files shall always use the units defined by their file formats — decimal degrees for coordinates and **metres** for altitude — irrespective of the display units chosen in Settings. The unit setting (REQ-SET-1) affects the user interface only and shall not reach the export serialisers. |
| REQ-EXP-11 | Export shall offer a **CSV** export of the selected log, as a separate action from the format configured in Settings. GPX and KML are unchanged (REQ-EXP-8, REQ-EXP-9). Performance logs may also be exported as CSV (REQ-ACC-160). |
| REQ-EXP-12 | The CSV file shall contain one row for each stored position fix and one row for each stored accelerometer reading. |
| REQ-EXP-13 | Rows shall be in ascending time order, by each row's own time. Where a fix and a reading have the same time, the fix shall come first. The two streams need not be synchronised. |
| REQ-EXP-14 | The first row shall be a header naming the columns, in this order: `type`, `t_ms`, `time_utc`, `lat`, `lon`, `alt_m`, `acc_m`, `spd_mps`, `hdg_deg`, `x_mps2`, `y_mps2`, `z_mps2` (format version 1). Format version 2 appends four columns, defined in REQ-EXP-24. The first twelve columns keep their positions in version 2. |
| REQ-EXP-15 | Each row shall state its `type` (`fix` or `motion`) and its time as epoch milliseconds (`t_ms`) and as ISO 8601 UTC (`time_utc`). Cells that do not apply to the row's type shall be empty. Times are UTC only; the device's time zone shall not appear in the file. |
| REQ-EXP-16 | Numbers shall use a decimal point and the SI units of REQ-EXP-10, to fixed precision: coordinates to 7 decimal places; `alt_m`, `acc_m` and `hdg_deg` to 1; `spd_mps` to 2; accelerometer values to 3. A missing value shall be an empty cell, never zero. |
| REQ-EXP-17 | The file shall be named after the log with the extension `.csv` (REQ-EXP-2), shared with MIME type `text/csv`. Lines shall end with CRLF. No value shall be quoted, because none contains free text. |
| REQ-EXP-18 | Exporting CSV shall not alter or delete the stored log (REQ-EXP-7), and shall not require a network connection (REQ-STO-6). |
| REQ-EXP-19 | A log with no accelerometer readings shall export fix rows only, under the same header. |
| REQ-EXP-20 | The CSV shall be prepared when the log is selected, and the share button shall be enabled only once it is ready, so that the share sheet opens within the tap (REQ-EXP-3). |
| REQ-EXP-21 | The CSV file is intended for analysis by programs, including scripts and AI-generated tools, rather than for spreadsheet applications. No row limit applies to it: it holds every fix and reading of the log, however many there are. |
| REQ-EXP-22 | The column names, their order, their units, the time formats and the precision in REQ-EXP-14 to REQ-EXP-16 make up the file format. A change to any of them shall be recorded in these requirements as a new format version, and shall not be made silently. Version 2 (REQ-EXP-24) is the change recorded on 2026-12-30. |
| REQ-EXP-23 | The file has no fixed rate. Fixes and readings each arrive at the rate the device delivers, which varies, and the two streams are independent. Timing shall be read from `t_ms`, not from row position or an assumed interval. |
| REQ-EXP-24 | Format version 2 appends four columns after `z_mps2`, in this order: `satellites`, `provider`, `flags` and `segment`. (a) `satellites` is an integer count of satellites, empty where the device does not report it (always on the PWA). (b) `provider` is `gps`, `network` or `fused`, empty where not reported; any other value is written empty. (c) `flags` lists the cleaning codes that apply to the row, separated by `;`, from `ACC_HIGH`, `SRC_NON_GNSS`, `SAT_LOW`, `SPEED_GATE`, `STOP`, `STALE` and `STOP_CHECK`; empty when no code applies. (d) `segment` is an integer from 0, incremented at each gap over 60 s between consecutive records and at each pause (REQ-REC-7). Motion rows leave `satellites`, `provider` and `flags` empty, and fill `segment` from their time. `segment` is computed when the file is written and is not stored. The header has 16 columns in version 2 and 12 in version 1 (REQ-EXP-22). |

### 4.4 Log view tabs

| ID | Requirement |
|---|---|
| REQ-NAV-10 | A selected log shall be presented in three tabs: **Statistics**, **Map** and **Elevation profile**. |
| REQ-NAV-11 | The **Statistics** tab shall show the metrics listed in §5. |
| REQ-NAV-12 | The **Map** tab shall draw the recorded track over a map background. |
| REQ-NAV-13 | The **Elevation profile** tab shall plot recorded altitude against distance travelled. |
| REQ-NAV-14 | The Statistics and Elevation profile tabs shall work with no network connection. The Map tab requires a network connection to fetch map tiles and shall display an explanatory message when offline. |
| REQ-NAV-15 | The Map tab shall be implemented with **Leaflet** using **OpenStreetMap** raster tiles. |
| REQ-NAV-16 | The map shall require no API key, account, or billing arrangement with any map provider. |
| REQ-NAV-17 | OpenStreetMap attribution shall be displayed on the map, as required by the OSM tile usage policy. |
| REQ-NAV-18 | The service worker shall not pre-fetch or bulk-cache map tiles. Tiles may be cached only incidentally as they are viewed, in line with the OSM tile usage policy. |
| REQ-NAV-19 | For display only, the track may be simplified (target ≈2,000 points) to keep map panning responsive. Simplification shall not alter the stored log or any exported file. |
| REQ-NAV-20 | The Elevation profile shall be rendered directly as SVG or canvas, without a charting library dependency. |

## 5. Statistics panel

| ID | Requirement |
|---|---|
| REQ-STAT-1 | The bottom portion of the GPS Tracker screen — at least half the screen height — shall display statistics. The GPS Tracker screen shows statistics only; the tabbed view of §4.4 applies to the log list screen. |
| REQ-STAT-2 | While logging is active, the panel shall show statistics for the current log. |
| REQ-STAT-3 | While logging is not active, the panel shall show statistics for the most recent log. |
| REQ-STAT-14 | Where no logs exist, the panel shall show an empty state and no statistics. |
| REQ-STAT-20 | Every statistic shown or stored shall be computed from the accepted fixes (§12). No raw statistic shall be shown or stored. The panel shall show the number of fixes excluded beside the statistics (REQ-CLN-13). |
| REQ-STAT-21 | The panel shall show, in addition to the statistics above: **stopped time** (time in stop periods, REQ-CLN-6); **signal loss** (total time in gaps over 60 s that are not stops, and the number of such gaps); and **data quality** (share of fixes accepted, median accuracy, fix rate as in REQ-GPS-6, time in stale fixes, and the share of stop time confirmed by the accelerometer). |
| REQ-STAT-22 | While a log is recording, the statistics shall be labelled **provisional**, and shall be shown as final when the log is stopped. |

The panel shall display:

| ID | Metric |
|---|---|
| REQ-STAT-4 | Total tracked distance |
| REQ-STAT-5 | Overall time |
| REQ-STAT-6 | Time while moving |
| REQ-STAT-7 | Average speed |
| REQ-STAT-8 | Maximum speed (cleaned, REQ-STAT-18) |
| ~~REQ-STAT-9~~ | *Withdrawn 2026-11-19 — average moving speed removed.* |
| REQ-STAT-10 | Minimum height |
| REQ-STAT-11 | Maximum height |
| REQ-STAT-12 | Gained height |
| REQ-STAT-13 | Dropped height |

### 5.1 Definitions

| ID | Definition |
|---|---|
| REQ-STAT-15 | **Overall time** is the elapsed time from Start to Stop, excluding any intervals during which the log was paused. |
| REQ-STAT-16 | **Time while moving** is the total time during which the cleaned speed was at least 0.5 m/s (1.8 km/h), outside stop periods (REQ-CLN-7). |
| REQ-STAT-17 | **Average speed** is total distance divided by overall time. |
| REQ-STAT-18 | **Maximum speed** is the highest speed among the accepted fixes (§12). Where the device reports a speed for an accepted fix, that speed is used; otherwise the speed between consecutive accepted fixes is used. No raw maximum is stored or shown. |
| REQ-STAT-19 | **Gained height** and **dropped height** are the sums of positive and negative altitude changes between consecutive accepted fixes, respectively. Altitudes are not filtered, so the figures include GPS altitude noise (REQ-GEN-3). |

## 6. Settings

### 6.1 Units

| ID | Requirement |
|---|---|
| REQ-SET-1 | The user shall be able to choose between **kilometres** (default) and **miles**. |
| REQ-SET-2 | The unit selection shall also govern height and speed units: kilometres → metres and km/h; miles → feet and mph. |
| REQ-SET-2a | The unit selection affects displayed values only. Stored positions and exported files are unaffected (REQ-EXP-10). |

### 6.2 GPS sampling frequency

| ID | Requirement |
|---|---|
| REQ-SET-3 | The app shall record position fixes at the rate the device delivers them. No sampling frequency setting shall be offered. |
| REQ-SET-4 | Every fix delivered by the device shall be recorded, subject to §8. |
| ~~REQ-SET-5~~ | *Withdrawn 2026-11-16 — user-selectable 0.5–20 Hz range removed.* |

### 6.3 Export format

| ID | Requirement |
|---|---|
| REQ-SET-6 | The user shall be able to choose the export format. |
| REQ-SET-7 | The available options shall be KML and GPX. |
| REQ-SET-8 | The default export format shall be GPX. |

### 6.4 Settings persistence

| ID | Requirement |
|---|---|
| REQ-SET-9 | Settings shall persist across app restarts. |
| REQ-SET-10 | In the PWA build, settings shall be stored in `localStorage`. |
| REQ-SET-11 | In the APK build, settings shall be stored using native preferences (`@capacitor/preferences`, backed by Android `SharedPreferences`) rather than `localStorage`, so that they survive a WebView data clear and are included in Android's app backup. |
| REQ-SET-12 | Settings shall be accessed through a single interface with one implementation per build, so that the rest of the app is unaware of which store is in use. |

### 6.5 Route activity

| ID | Requirement |
|---|---|
| REQ-SET-13 | The user shall choose the activity used for the speed checks of route logs (REQ-CLN-11): walking, bicycle, car or motorbike. The default is car. The choice is stored as a setting (REQ-SET-9) and applies to all route logs. Changing it recalculates their statistics (REQ-CLN-14). Performance logs keep their own vehicle selector (REQ-ACC-7). |

## 7. Storage

| ID | Requirement |
|---|---|
| REQ-STO-1 | Logs shall be stored locally on the device in IndexedDB. |
| REQ-STO-2 | Each position fix shall be committed to storage as it is received, not buffered until the log is stopped. Accelerometer readings are committed in batches, as §11 describes (REQ-MOT-5). Cleaning flags (§12) are written afterwards, as an update to the stored fix. They never change a stored position, time, speed or altitude. |
| REQ-STO-3 | Log metadata, position fixes and accelerometer readings shall be held in separate object stores, so that appending a fix or a reading does not require rewriting the whole log. |
| REQ-STO-4 | The app shall request persistent storage (`navigator.storage.persist()`) so stored logs are not evicted by the browser. |
| REQ-STO-5 | The Settings screen shall display current storage usage. |
| REQ-STO-6 | The app shall function fully offline. No network connection shall be required to record, view, or export a log. The Map tab (REQ-NAV-12) is the sole exception. |
| REQ-STO-7 | Upgrading the app shall keep every stored log, including its positions, and shall not require the user to export or re-record anything. |

## 8. GPS signal handling

| ID | Requirement |
|---|---|
| REQ-GPS-1 | After **Start** is pressed, the app shall wait for a valid satellite fix before recording any position. |
| REQ-GPS-2 | While waiting for a fix, the app shall display an "acquiring signal" indication. |
| REQ-GPS-3 | No position shall be recorded while there is no GPS signal. |
| REQ-GPS-4 | Loss and reacquisition of signal are not written into the track, which stays a single list of fixes. A gap over 60 s is marked as a segment in the CSV (REQ-EXP-24), counted as signal loss in the statistics (REQ-STAT-21), and not drawn as a line on the map (REQ-CLN-12). |
| REQ-GPS-5 | Speed shall be taken from the value reported by the device where available, rather than derived from successive positions. |
| REQ-GPS-6 | The app shall display a read-only indication of the rate at which position fixes are currently being received (e.g. "1.0 Hz"), so that a healthy or degraded signal is visible to the user. This is an indicator only and is not configurable (REQ-SET-3). |
| REQ-GPS-7 | Fixes that carry no altitude value require no special handling. Height statistics (REQ-STAT-10…13) reflect whatever altitudes were recorded. |

## 9. Permissions

| ID | Requirement |
|---|---|
| REQ-PERM-1 | Where location permission has not been granted, the app shall display a **Permit Location** button in place of the recording controls. |
| REQ-PERM-2 | In the APK build, **Permit Location** shall open the system location settings for the app. |
| REQ-PERM-3 | In the PWA build, where opening system settings is not possible, **Permit Location** shall re-request the permission and, if it has been permanently denied, display instructions for enabling it manually. |

## 10. Continuous recording and screen state

The two builds achieve uninterrupted recording by different mechanisms. The recorder itself shall behave identically in both.

### 10.1 PWA build — screen stays on

| ID | Requirement |
|---|---|
| REQ-BG-1 | While a log is being recorded, the PWA shall hold a screen wake lock (`navigator.wakeLock.request('screen')`) so that the screen does not switch off and recording continues. |
| REQ-BG-2 | The wake lock shall be acquired when recording starts and released when the log is stopped or cancelled. |
| REQ-BG-3 | The browser releases a wake lock automatically whenever the page becomes hidden. The app shall re-acquire it on `visibilitychange` when the page becomes visible again and a log is still open. |
| REQ-BG-4 | The app shall indicate to the user that the screen is being kept on while recording. |
| REQ-BG-5 | Where the Wake Lock API is unavailable, recording shall still function while the app is in the foreground, and the user shall be warned that the log will stop if the screen switches off. |
| REQ-BG-6 | It is accepted that the PWA cannot record while the screen is off or the app is in the background. |

### 10.2 APK build — records with the screen locked

| ID | Requirement |
|---|---|
| REQ-BG-7 | The APK shall continue recording while the screen is off, the device is locked, and the app is in the background. |
| REQ-BG-8 | Recording shall be performed by an Android foreground service, so that the operating system does not suspend it under Doze or app standby. |
| REQ-BG-9 | A persistent notification shall be shown while recording, indicating that a log is in progress. |
| REQ-BG-10 | The APK shall not keep the screen on. No wake lock shall be held; the user is expected to lock the phone and pocket it. |
| REQ-BG-11 | Recording shall continue without loss of positions if the user interface is destroyed by the operating system while the service is still running. |
| REQ-BG-12 | When the app is reopened during an active recording, it shall restore the Recording state and bring the statistics panel up to date with all positions recorded while it was closed. This supersedes REQ-REC-0 for that case. |
| REQ-BG-13 | The app shall request the location permission required for background operation, and shall guide the user to grant "Allow all the time" where the system requires this to be set manually. |
| REQ-BG-14 | The app shall offer to request exemption from battery optimisation, and shall provide guidance for vendor-specific power management where recording is being terminated by the system. |

## 11. Accelerometer logging

Every log records the device's accelerometer alongside its GPS fixes: route logs from the main recorder, and performance logs from the Performance screen (REQ-ACC-116). The readings are a separate, time-stamped stream, so a reader can match each reading to a fix by time.

| ID | Requirement |
|---|---|
| REQ-MOT-1 | While a log is recording, the app shall record the device's accelerometer readings alongside the GPS fixes, for every log type. |
| REQ-MOT-2 | Each reading shall carry the time it was received, in epoch milliseconds UTC, and three values, x, y and z, in metres per second squared. The values include gravity and are in the device's own axes, not the vehicle's. A reading shall store null for any axis the device does not report. |
| REQ-MOT-3 | Readings are a stream of their own. They are not attached to fixes, because the accelerometer delivers readings many times more often than GPS delivers fixes. |
| REQ-MOT-4 | The accelerometer shall run at the rate the device delivers readings. No sampling-rate setting is offered, as for GPS (REQ-SET-3). |
| REQ-MOT-5 | Readings shall be committed to storage with each batch of GPS fixes, and also whenever 500 readings are waiting, so that they are never held in memory for the length of a log. |
| REQ-MOT-6 | Readings are recorded from **Start**, including while the app waits for a satellite fix. REQ-GPS-1 and REQ-GPS-3 apply to positions only. |
| REQ-MOT-7 | **Pause** shall switch the accelerometer off, and **Re-Start** shall switch it on again within the same log (REQ-REC-7, REQ-REC-9). Readings delivered while paused shall be discarded. |
| REQ-MOT-8 | Cancel shall discard the log's accelerometer readings with the log (REQ-REC-12, REQ-REC-13). |
| REQ-MOT-9 | Version 1 stores accelerometer readings and exports them in CSV (REQ-EXP-11 to REQ-EXP-20). It neither displays them nor includes them in GPX or KML (REQ-EXP-8, REQ-EXP-9). Their use in analysis is a later decision. |
| REQ-MOT-10 | Where the device reports no accelerometer values, the log shall be recorded from GPS alone, and the absence of readings shall not stop or fail the recording. |
| REQ-MOT-11 | A reading shall be timestamped when the app receives it, not by the sensor's own clock. The two differ by a few milliseconds, which is small against the one-second GPS interval. |
| REQ-MOT-12 | Recovery (REQ-REC-15, REQ-REC-16) shall keep the readings that were committed before the interruption. Readings still waiting in memory are lost, which is at most the readings since the last batch of fixes, or 500 readings. |
| REQ-MOT-13 | **Not met on the APK yet:** browsers stop delivering motion events while the page is hidden. Readings are therefore lost while the screen is off, even though GPS continues (REQ-BG-7). Logging readings with the screen off needs a native sensor, which is not part of this version. |
| REQ-MOT-14 | **Not met on iOS yet:** Safari requires a motion permission request, which the app does not make. No readings are recorded there. iOS is not a target of this version (REQ-PLAT-1, REQ-PLAT-2). |

## 12. Track cleaning and stops

Introduced in draft 5 (decisions of 2026-12-30, from `GPS_statistics_improvement_plan.md`). The app keeps every fix unchanged, flags suspect fixes, and computes its statistics from the accepted fixes only. Values marked (provisional) are to be validated on a known route before they are called validated (REQ-CLN-15).

| ID | Requirement |
|---|---|
| REQ-CLN-1 | Every fix shall be stored unchanged (REQ-STO-2). Cleaning adds flags to the stored fix and never changes its position, time, speed or altitude. |
| REQ-CLN-2 | Cleaning shall run when a log is stopped, and when a stored log is opened and its cleaning version differs from the current one (REQ-CLN-14). |
| REQ-CLN-3 | **Accuracy gate.** A fix whose horizontal accuracy is above 30 m shall be flagged `ACC_HIGH`. The limit is 30 m, not the 5 m of the performance start check (`READY_ACCURACY_M`), because a 5 m limit would reject many ordinary phone fixes while driving. A fix with no accuracy value is not flagged, and the number of such fixes is reported. |
| REQ-CLN-4 | **Speed gate.** The reference position is the median latitude and longitude of the last 10 accepted fixes. A fix is accepted only if its distance from the reference is at most `vmax × Δt + L + 30 m`, where `vmax` is the limit for the route activity (REQ-CLN-11), Δt is the time between the newest accepted fix and the fix being tested, and `L` is the distance the median can lag the track, which is the median of the window's step speeds (capped at `vmax`) times the age of the window's median time. `L` keeps a steady drive from being rejected, and a single far-off fix cannot widen it. A fix that fails shall be flagged `SPEED_GATE`. |
| REQ-CLN-5 | **Source filter (APK only).** A fix whose provider is `network` shall be flagged `SRC_NON_GNSS`. A fix reporting fewer than 4 satellites shall be flagged `SAT_LOW` (provisional). A value that is not reported is not flagged. The filter is not applied on the PWA. |
| REQ-CLN-6 | **Stop.** A run of accepted fixes that lasts at least 60 s shall be a stop, provided every fix lies within 30 m of the median position of the fixes before it in the run (provisional). Each fix in the stop shall be flagged `STOP`. `STOP` is an annotation, not an error. |
| REQ-CLN-7 | **Inside a stop**, the statistics shall use zero speed whatever the device reports, distance shall add nothing, and the time shall count as stopped time, not moving time. Overall time is not affected (REQ-STAT-15). |
| REQ-CLN-8 | **Gap at the same place.** A gap over 60 s between two accepted fixes that are both within 30 m of each other shall count as a stop, not as signal loss. |
| REQ-CLN-9 | **Stale fix.** Three or more consecutive fixes with identical latitude and longitude, at the stored precision, spanning at least 10 s, shall be flagged `STALE` and excluded from distance and speed (provisional). A period with no fixes is not stale. It is a gap, and REQ-CLN-12 applies. |
| REQ-CLN-10 | **Accelerometer check.** Over a stop, the accelerometer shows motion when the spread of its acceleration magnitude is above a threshold set in the field test (phase 7). Where it shows motion, the stop shall not be applied: its fixes keep their normal statistics and shall be flagged `STOP_CHECK`. Where the screen is off on the APK (REQ-MOT-13), or no motion data exists, the stop rests on GPS alone, and the share of stop time confirmed by the accelerometer shall be reported (REQ-STAT-21). |
| REQ-CLN-11 | **Limits by activity.** The speed limit `vmax` is 30 km/h for walking (provisional), 60 km/h for bicycle (provisional), and 300 km/h for car and motorbike (decided 2026-12-30). The limits shall be held in one module (REQ-ACC-110 pattern). |
| REQ-CLN-12 | **Segments.** A gap over 60 s between consecutive accepted fixes ends a segment. No line shall be drawn across a gap on the map. The CSV records the segment (REQ-EXP-24). |
| REQ-CLN-13 | **Statistics.** Distance, overall time, moving time, maximum speed, gained and dropped height shall be computed from accepted fixes only (REQ-STAT-20). The number of fixes excluded, by flag, shall be shown beside the statistics. |
| REQ-CLN-14 | **Versions.** The stored statistics and performance results shall carry the cleaning algorithm version and the route activity used. When either differs from the current value, they shall be recalculated the next time the log is opened (as REQ-ACC-109). |
| REQ-CLN-15 | **Validation.** Every value marked (provisional) in this section, and the thresholds in REQ-CLN-3 to REQ-CLN-11, are unverified until the cleaning has been run on a known route with a second receiver. Until then they shall be kept in one module, so that they can be changed without touching the screen code. |

---

*Note: the source text for REQ-SET-7 / REQ-NAV-6 wrote "KLM"; recorded here as KML (Keyhole Markup Language).*
