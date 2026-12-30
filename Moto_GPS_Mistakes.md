# Motorola GPS logs: position jumps

**Status:** analysis, read-only. No code was changed.
**Date:** 2026-12-30
**Files:** `C:\Users\z003pjvf\Documents\20261221-0856.gpx` and `C:\Users\z003pjvf\Documents\20261222-0837.gpx`

---

## 1. Summary

Both logs contain the mistake you described. A point lands far from the track, then the track returns to normal. The distances are real, but they are smaller than "a few miles": the largest single jump is about 1.3 km (0.8 mile) in the first log, and 196 m in the second.

### 20261221-0856.gpx

| Item | Value |
|---|---|
| Points | 25,519 |
| Time span (UTC) | 2026-12-21 08:56:35 to 16:37:18 |
| Median speed between points | 2.3 km/h |
| Intervals at or below 7 km/h (walking) | 89.9 % |
| Highest speed (position-based) | 2015.0 km/h, between points 16873->16874 |
| Intervals over 100 km/h | 85 |
| of which far jump (>= 100 m) | 45 |
| of which medium (20-100 m) | 21 |
| of which GPS jitter (< 20 m) | 19 |
| Far-off points (> 100 m from neighbours) | 103 |
| Far-off episodes | 37 |
| Largest single displacement | 1340 m in 5.3 s, between points 23398->23399 |
| Time gaps over 30 s (signal loss, not errors) | 3 |

### 20261222-0837.gpx

| Item | Value |
|---|---|
| Points | 15,590 |
| Time span (UTC) | 2026-12-22 08:37:40 to 13:10:28 |
| Median speed between points | 2.4 km/h |
| Intervals at or below 7 km/h (walking) | 91.7 % |
| Highest speed (position-based) | 1898.3 km/h, between points 8322->8323 |
| Intervals over 100 km/h | 59 |
| of which far jump (>= 100 m) | 23 |
| of which medium (20-100 m) | 32 |
| of which GPS jitter (< 20 m) | 4 |
| Far-off points (> 100 m from neighbours) | 24 |
| Far-off episodes | 24 |
| Largest single displacement | 196 m in 9.0 s, between points 15213->15214 |
| Time gaps over 30 s (signal loss, not errors) | 1 |

## 2. Findings

1. **Far-off points are the real mistake.** In both logs, single points or short runs land 100 m to about 1 km from the track and return within seconds to minutes (Table A). Walking speed between the points around them is normal, so the jump is in the position, not in the movement.
2. **The 100 km/h rule catches three kinds of interval.** Of the 85 intervals over 100 km/h in the first log, 45 are far jumps of 100 m or more, 21 are hops of 20 to 100 m, and 19 are GPS jitter under 20 m. In the second log the counts are 23, 32 and 4 out of 59. The short hops and the jitter are noise amplified by very short time gaps. The far jumps are the ones that matter (Table B).
3. **The maximum speeds come from single intervals.** The 2015 km/h maximum is a 251 m move in 0.45 s, at 13:49:05 UTC. The 1898.3 km/h maximum is an 86 m move in 0.16 s, at 11:19:43 UTC. Both are position noise over a very short time.
4. **The app's figures match position differences.** The position-based maxima reproduce the app's numbers exactly (2015.0 and 1898.3 km/h). The app uses the phone's speed value when one is present, so this suggests the phone supplied no speed for those points. The GPX has no speed field, so this cannot be confirmed from the file alone.
5. **The same wrong positions recur.** Far-off points cluster on a few spots. In the second log, 16 far points sit at 51.5263, -0.1140, roughly 170 to 250 m north of the walking positions at 51.5240, -0.1140. In the first log, the most common far spots are 51.5073, -0.0801 (18 points) and 51.5096, -0.0772 (13 points). A phone reporting the same wrong place again and again suggests a fallback position source, such as Wi-Fi or cell, or a stale fix.
6. **Walking pace is normal otherwise.** About 90 % of intervals are at or below 7 km/h. The median of about 2.3 km/h includes stops, which is expected.
7. **Gaps are not mistakes.** Gaps over 30 seconds total 9 minutes in the first log and 16 minutes in the second. They are signal loss, for example indoors, and are not treated as errors.

## 3. Method

- **Distance:** great-circle (haversine) distance between consecutive points, Earth radius 6371 km.
- **Speed:** distance divided by the time between the two points. Points are already in time order in both files.
- **Speed rule:** any interval over 100 km/h is listed in Table B, as you asked.
- **Far-off point:** a point more than 100 m from the median position of the 10 points before it and the 10 after it. Consecutive far-off points form one episode (Table A).
- **Categories for Table B:** far jump (100 m or more), medium (20 to 100 m), GPS jitter (under 20 m). The 100 m and 20 m cut-offs are my choice. They are not from the requirements.
- **Limits:** the GPX has no accuracy, speed or positioning-source fields, so the position quality of each point cannot be checked. Times are UTC, as stored in the file.

## 4. Table A: far-off episodes

Columns: time (UTC) of the episode, point indices, number of points, largest distance from the surrounding track, position of that point, and seconds until the track is back near its path. Indices are zero-based.

### 20261221-0856.gpx

| Time (UTC) | Points | Count | Max distance off track | Position of furthest point | Back to track after |
|---|---|---|---|---|---|
| 2026-12-21 10:11:32-10:11:32 | 6878-6878 | 1 | 302 m | 51.50923, -0.08014 | 13 s |
| 2026-12-21 10:11:57-10:11:57 | 6882-6882 | 1 | 101 m | 51.50742, -0.08050 | 14 s |
| 2026-12-21 10:12:59-10:12:59 | 6892-6892 | 1 | 305 m | 51.50923, -0.08014 | 13 s |
| 2026-12-21 11:04:37-11:04:37 | 8004-8004 | 1 | 335 m | 51.50923, -0.07904 | 10 s |
| 2026-12-21 11:17:08-11:17:08 | 8140-8140 | 1 | 191 m | 51.50825, -0.08051 | 10 s |
| 2026-12-21 11:24:20-11:28:15 | 8333-8340 | 8 | 216 m | 51.50825, -0.07977 | 323 s |
| 2026-12-21 11:35:29-11:35:34 | 8363-8364 | 2 | 104 m | 51.50726, -0.08014 | 293 s |
| 2026-12-21 12:00:51-12:00:51 | 10334-10334 | 1 | 451 m | 51.50956, -0.07721 | 11 s |
| 2026-12-21 12:01:12-12:01:12 | 10338-10338 | 1 | 111 m | 51.50669, -0.08182 | 10 s |
| 2026-12-21 12:01:28-12:01:49 | 10341-10345 | 5 | 148 m | 51.50857, -0.07978 | 31 s |
| 2026-12-21 12:02:00-12:03:29 | 10347-10359 | 13 | 264 m | 51.50956, -0.07721 | 100 s |
| 2026-12-21 12:03:44-12:03:50 | 10362-10363 | 2 | 221 m | 51.50726, -0.08014 | 16 s |
| 2026-12-21 12:04:05-12:04:42 | 10366-10373 | 8 | 431 m | 51.50529, -0.08307 | 47 s |
| 2026-12-21 12:04:58-12:05:13 | 10376-10379 | 4 | 376 m | 51.50956, -0.07721 | 26 s |
| 2026-12-21 12:06:55-12:06:55 | 10453-10453 | 1 | 126 m | 51.50627, -0.08344 | 11 s |
| 2026-12-21 12:20:37-12:20:37 | 11244-11244 | 1 | 255 m | 51.50825, -0.08051 | 15 s |
| 2026-12-21 13:12:28-13:12:38 | 15785-15787 | 3 | 158 m | 51.50726, -0.07647 | 21 s |
| 2026-12-21 13:26:40-13:26:40 | 16380-16380 | 1 | 101 m | 51.50726, -0.07647 | 14 s |
| 2026-12-21 13:43:30-13:43:30 | 16793-16793 | 1 | 104 m | 51.50726, -0.07647 | 11 s |
| 2026-12-21 13:43:51-13:43:51 | 16797-16797 | 1 | 104 m | 51.50726, -0.07647 | 8 s |
| 2026-12-21 13:44:02-13:44:02 | 16799-16799 | 1 | 104 m | 51.50726, -0.07647 | 16 s |
| 2026-12-21 13:48:55-13:48:55 | 16871-16871 | 1 | 104 m | 51.50726, -0.07647 | 10 s |
| 2026-12-21 13:49:05-13:49:05 | 16873-16873 | 1 | 251 m | 51.50660, -0.07867 | 10 s |
| 2026-12-21 13:49:16-13:49:16 | 16875-16875 | 1 | 251 m | 51.50660, -0.07867 | 15 s |
| 2026-12-21 14:03:41-14:04:02 | 17447-17451 | 5 | 148 m | 51.50936, -0.07758 | 31 s |
| 2026-12-21 14:17:56-14:17:56 | 18445-18445 | 1 | 156 m | 51.50890, -0.07868 | 6 s |
| 2026-12-21 14:54:33-14:54:38 | 20310-20311 | 2 | 110 m | 51.50693, -0.07518 | 16 s |
| 2026-12-21 15:47:11-15:47:21 | 23185-23186 | 2 | 158 m | 51.51318, -0.07612 | 16 s |
| 2026-12-21 15:49:26-15:49:31 | 23208-23209 | 2 | 278 m | 51.51449, -0.07575 | 21 s |
| 2026-12-21 15:51:21-15:51:42 | 23229-23233 | 5 | 826 m | 51.52006, -0.09744 | 32 s |
| 2026-12-21 15:52:40-15:53:05 | 23244-23249 | 6 | 750 m | 51.51739, -0.08331 | 36 s |
| 2026-12-21 15:54:27-15:54:27 | 23279-23279 | 1 | 183 m | 51.52006, -0.09854 | 13 s |
| 2026-12-21 15:56:40-15:56:40 | 23353-23353 | 1 | 202 m | 51.52268, -0.10737 | 21 s |
| 2026-12-21 15:57:01-15:57:21 | 23355-23358 | 4 | 418 m | 51.52891, -0.11658 | 31 s |
| 2026-12-21 15:57:48-15:58:18 | 23364-23369 | 6 | 292 m | 51.53022, -0.11990 | 37 s |
| 2026-12-21 15:58:55-15:59:15 | 23376-23380 | 5 | 785 m | 51.53022, -0.11990 | 31 s |
| 2026-12-21 16:00:49-16:00:54 | 23398-23399 | 2 | 1023 m | 51.52296, -0.15480 | 16 s |

### 20261222-0837.gpx

| Time (UTC) | Points | Count | Max distance off track | Position of furthest point | Back to track after |
|---|---|---|---|---|---|
| 2026-12-22 08:37:40-08:37:40 | 0-0 | 1 | 168 m | 51.52562, -0.11456 | n/a (start of log) |
| 2026-12-22 11:15:36-11:15:36 | 8279-8279 | 1 | 167 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:15:55-11:15:55 | 8282-8282 | 1 | 170 m | 51.52629, -0.11400 | 12 s |
| 2026-12-22 11:16:05-11:16:05 | 8284-8284 | 1 | 173 m | 51.52629, -0.11400 | 11 s |
| 2026-12-22 11:16:16-11:16:16 | 8286-8286 | 1 | 173 m | 51.52629, -0.11400 | 11 s |
| 2026-12-22 11:20:14-11:20:14 | 8328-8328 | 1 | 101 m | 51.52563, -0.11400 | 11 s |
| 2026-12-22 11:20:24-11:20:24 | 8330-8330 | 1 | 101 m | 51.52563, -0.11400 | 10 s |
| 2026-12-22 11:20:35-11:20:35 | 8332-8332 | 1 | 193 m | 51.52300, -0.11435 | 12 s |
| 2026-12-22 11:22:22-11:22:22 | 8350-8350 | 1 | 101 m | 51.52563, -0.11400 | 14 s |
| 2026-12-22 11:22:53-11:22:53 | 8356-8356 | 1 | 173 m | 51.52629, -0.11400 | 12 s |
| 2026-12-22 11:23:04-11:23:04 | 8358-8358 | 1 | 172 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:23:14-11:23:14 | 8360-8360 | 1 | 171 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:23:25-11:23:25 | 8362-8362 | 1 | 171 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:23:43-11:23:43 | 8365-8365 | 1 | 170 m | 51.52629, -0.11400 | 12 s |
| 2026-12-22 11:23:53-11:23:53 | 8367-8367 | 1 | 170 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:24:04-11:24:04 | 8369-8369 | 1 | 170 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:24:14-11:24:14 | 8371-8371 | 1 | 170 m | 51.52629, -0.11400 | 11 s |
| 2026-12-22 11:24:24-11:24:24 | 8373-8373 | 1 | 171 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:24:35-11:24:35 | 8375-8375 | 1 | 171 m | 51.52629, -0.11400 | 10 s |
| 2026-12-22 11:24:45-11:24:45 | 8377-8377 | 1 | 172 m | 51.52629, -0.11400 | 11 s |
| 2026-12-22 11:27:04-11:27:04 | 8408-8408 | 1 | 170 m | 51.52629, -0.11400 | 6 s |
| 2026-12-22 11:38:39-11:38:39 | 9218-9218 | 1 | 120 m | 51.52727, -0.11584 | 11 s |
| 2026-12-22 11:38:49-11:38:49 | 9220-9220 | 1 | 118 m | 51.52760, -0.11547 | 9 s |
| 2026-12-22 12:37:12-12:37:12 | 15214-15214 | 1 | 189 m | 51.52593, -0.13679 | 10 s |

## 5. Table B: every interval over 100 km/h

Columns: index pair (zero-based), time (UTC) of the first point, time gap, distance, speed (position-based), category, and whether the interval touches a far-off episode.

### 20261221-0856.gpx (85 intervals)

| Points | Time (UTC) | Gap (s) | Distance (m) | Speed (km/h) | Category | In far-off episode |
|---|---|---|---|---|---|---|
| 138->139 | 08:57:43 | 1.00 | 30 | 108 | medium (20-100 m) | no |
| 242->243 | 08:58:36 | 0.23 | 24 | 376 | medium (20-100 m) | no |
| 622->623 | 09:02:04 | 0.61 | 31 | 185 | medium (20-100 m) | no |
| 1405->1406 | 09:09:55 | 0.24 | 18 | 277 | GPS jitter (<20 m) | no |
| 1646->1647 | 09:12:08 | 0.33 | 12 | 128 | GPS jitter (<20 m) | no |
| 2295->2296 | 09:17:26 | 0.42 | 16 | 137 | GPS jitter (<20 m) | no |
| 2296->2297 | 09:17:26 | 1.00 | 34 | 123 | medium (20-100 m) | no |
| 2669->2670 | 09:21:05 | 0.52 | 30 | 207 | medium (20-100 m) | no |
| 2670->2671 | 09:21:05 | 0.30 | 13 | 150 | GPS jitter (<20 m) | no |
| 4296->4297 | 09:35:30 | 0.98 | 28 | 105 | medium (20-100 m) | no |
| 5636->5637 | 09:55:16 | 0.21 | 6 | 104 | GPS jitter (<20 m) | no |
| 5704->5705 | 09:55:58 | 1.00 | 28 | 101 | medium (20-100 m) | no |
| 6229->6230 | 10:03:17 | 1.00 | 34 | 121 | medium (20-100 m) | no |
| 6877->6878 | 10:11:26 | 6.34 | 305 | 173 | far jump (>=100 m) | yes |
| 6878->6879 | 10:11:32 | 6.19 | 256 | 149 | far jump (>=100 m) | yes |
| 6891->6892 | 10:12:53 | 6.24 | 306 | 177 | far jump (>=100 m) | yes |
| 6892->6893 | 10:12:59 | 6.26 | 256 | 147 | far jump (>=100 m) | yes |
| 8003->8004 | 11:04:32 | 5.04 | 335 | 239 | far jump (>=100 m) | yes |
| 8004->8005 | 11:04:37 | 5.30 | 335 | 227 | far jump (>=100 m) | yes |
| 8139->8140 | 11:17:03 | 5.05 | 191 | 136 | far jump (>=100 m) | yes |
| 8140->8141 | 11:17:08 | 5.34 | 191 | 129 | far jump (>=100 m) | yes |
| 8494->8495 | 11:38:17 | 0.35 | 16 | 165 | GPS jitter (<20 m) | no |
| 8704->8705 | 11:40:24 | 0.43 | 15 | 122 | GPS jitter (<20 m) | no |
| 8865->8866 | 11:42:08 | 0.19 | 6 | 113 | GPS jitter (<20 m) | no |
| 10333->10334 | 12:00:46 | 5.02 | 451 | 324 | far jump (>=100 m) | yes |
| 10334->10335 | 12:00:51 | 5.99 | 451 | 271 | far jump (>=100 m) | yes |
| 10338->10339 | 12:01:12 | 5.48 | 164 | 108 | far jump (>=100 m) | yes |
| 10357->10358 | 12:03:18 | 5.50 | 178 | 117 | far jump (>=100 m) | yes |
| 10363->10364 | 12:03:50 | 5.34 | 148 | 100 | far jump (>=100 m) | yes |
| 10365->10366 | 12:04:00 | 5.37 | 431 | 289 | far jump (>=100 m) | yes |
| 10367->10368 | 12:04:10 | 5.50 | 299 | 195 | far jump (>=100 m) | yes |
| 10369->10370 | 12:04:21 | 5.48 | 242 | 159 | far jump (>=100 m) | yes |
| 10373->10374 | 12:04:42 | 5.49 | 327 | 214 | far jump (>=100 m) | yes |
| 10375->10376 | 12:04:52 | 5.52 | 327 | 213 | far jump (>=100 m) | yes |
| 10379->10380 | 12:05:13 | 5.21 | 438 | 303 | far jump (>=100 m) | yes |
| 10456->10457 | 12:07:10 | 0.17 | 5 | 113 | GPS jitter (<20 m) | no |
| 11244->11245 | 12:20:37 | 5.38 | 255 | 171 | far jump (>=100 m) | yes |
| 12942->12943 | 12:35:12 | 0.36 | 12 | 118 | GPS jitter (<20 m) | no |
| 12943->12944 | 12:35:12 | 0.19 | 7 | 127 | GPS jitter (<20 m) | no |
| 13137->13138 | 12:36:49 | 0.55 | 15 | 101 | GPS jitter (<20 m) | no |
| 15784->15785 | 13:12:23 | 5.02 | 168 | 121 | far jump (>=100 m) | yes |
| 16097->16098 | 13:17:53 | 0.98 | 31 | 114 | medium (20-100 m) | no |
| 16797->16798 | 13:43:51 | 0.44 | 103 | 832 | far jump (>=100 m) | yes |
| 16871->16872 | 13:48:55 | 0.45 | 104 | 828 | far jump (>=100 m) | yes |
| 16873->16874 | 13:49:05 | 0.45 | 251 | 2015 | far jump (>=100 m) | yes |
| 16875->16876 | 13:49:16 | 5.43 | 251 | 166 | far jump (>=100 m) | yes |
| 18045->18046 | 14:11:28 | 0.21 | 6 | 111 | GPS jitter (<20 m) | no |
| 18291->18292 | 14:15:06 | 0.50 | 24 | 171 | medium (20-100 m) | no |
| 18444->18445 | 14:17:51 | 5.03 | 159 | 114 | far jump (>=100 m) | yes |
| 18445->18446 | 14:17:56 | 1.26 | 159 | 456 | far jump (>=100 m) | yes |
| 18962->18963 | 14:25:03 | 0.36 | 11 | 113 | GPS jitter (<20 m) | no |
| 19865->19866 | 14:46:29 | 0.39 | 14 | 126 | GPS jitter (<20 m) | no |
| 20145->20146 | 14:51:47 | 0.16 | 5 | 123 | GPS jitter (<20 m) | no |
| 20561->20562 | 14:58:45 | 1.00 | 31 | 112 | medium (20-100 m) | no |
| 23184->23185 | 15:47:10 | 0.72 | 57 | 283 | medium (20-100 m) | yes |
| 23185->23186 | 15:47:11 | 9.99 | 315 | 114 | far jump (>=100 m) | yes |
| 23202->23203 | 15:48:45 | 0.83 | 51 | 219 | medium (20-100 m) | no |
| 23208->23209 | 15:49:26 | 5.03 | 543 | 389 | far jump (>=100 m) | yes |
| 23229->23230 | 15:51:21 | 5.01 | 1093 | 785 | far jump (>=100 m) | yes |
| 23233->23234 | 15:51:42 | 5.42 | 596 | 395 | far jump (>=100 m) | yes |
| 23243->23244 | 15:52:34 | 5.39 | 457 | 305 | far jump (>=100 m) | yes |
| 23248->23249 | 15:53:00 | 5.38 | 1259 | 843 | far jump (>=100 m) | yes |
| 23249->23250 | 15:53:05 | 5.01 | 182 | 130 | far jump (>=100 m) | yes |
| 23257->23258 | 15:53:47 | 0.39 | 19 | 175 | GPS jitter (<20 m) | no |
| 23279->23280 | 15:54:27 | 4.91 | 286 | 210 | far jump (>=100 m) | yes |
| 23288->23289 | 15:54:54 | 0.85 | 35 | 146 | medium (20-100 m) | no |
| 23335->23336 | 15:55:47 | 1.00 | 29 | 103 | medium (20-100 m) | no |
| 23354->23355 | 15:56:56 | 5.22 | 537 | 370 | far jump (>=100 m) | yes |
| 23356->23357 | 15:57:06 | 5.03 | 299 | 214 | far jump (>=100 m) | yes |
| 23357->23358 | 15:57:11 | 10.14 | 576 | 205 | far jump (>=100 m) | yes |
| 23363->23364 | 15:57:47 | 0.85 | 282 | 1194 | far jump (>=100 m) | yes |
| 23364->23365 | 15:57:48 | 9.63 | 282 | 105 | far jump (>=100 m) | yes |
| 23365->23366 | 15:57:58 | 5.41 | 310 | 206 | far jump (>=100 m) | yes |
| 23375->23376 | 15:58:50 | 5.02 | 357 | 256 | far jump (>=100 m) | yes |
| 23379->23380 | 15:59:10 | 5.02 | 1300 | 932 | far jump (>=100 m) | yes |
| 23398->23399 | 16:00:49 | 5.30 | 1340 | 911 | far jump (>=100 m) | yes |
| 23399->23400 | 16:00:54 | 5.37 | 789 | 529 | far jump (>=100 m) | yes |
| 24746->24747 | 16:16:12 | 2.29 | 78 | 123 | medium (20-100 m) | no |
| 24754->24755 | 16:16:43 | 0.38 | 62 | 591 | medium (20-100 m) | no |
| 24794->24795 | 16:19:49 | 0.41 | 71 | 616 | medium (20-100 m) | no |
| 25130->25131 | 16:25:49 | 0.41 | 21 | 189 | medium (20-100 m) | no |
| 25215->25216 | 16:28:58 | 0.30 | 11 | 137 | GPS jitter (<20 m) | no |
| 25251->25252 | 16:29:49 | 1.00 | 32 | 114 | medium (20-100 m) | no |
| 25383->25384 | 16:33:38 | 0.20 | 10 | 179 | GPS jitter (<20 m) | no |
| 25502->25503 | 16:36:03 | 0.82 | 73 | 322 | medium (20-100 m) | no |

### 20261222-0837.gpx (59 intervals)

| Points | Time (UTC) | Gap (s) | Distance (m) | Speed (km/h) | Category | In far-off episode |
|---|---|---|---|---|---|---|
| 0->1 | 08:37:40 | 1.00 | 144 | 519 | far jump (>=100 m) | yes |
| 8279->8280 | 11:15:36 | 0.38 | 173 | 1657 | far jump (>=100 m) | yes |
| 8282->8283 | 11:15:55 | 0.37 | 167 | 1603 | far jump (>=100 m) | yes |
| 8284->8285 | 11:16:05 | 0.44 | 166 | 1352 | far jump (>=100 m) | yes |
| 8286->8287 | 11:16:16 | 0.83 | 173 | 746 | far jump (>=100 m) | yes |
| 8306->8307 | 11:18:20 | 0.38 | 68 | 654 | medium (20-100 m) | no |
| 8308->8309 | 11:18:30 | 0.36 | 85 | 845 | medium (20-100 m) | no |
| 8310->8311 | 11:18:41 | 0.42 | 85 | 728 | medium (20-100 m) | no |
| 8312->8313 | 11:18:51 | 0.44 | 85 | 699 | medium (20-100 m) | no |
| 8314->8315 | 11:19:02 | 0.39 | 84 | 773 | medium (20-100 m) | no |
| 8316->8317 | 11:19:12 | 0.37 | 70 | 695 | medium (20-100 m) | no |
| 8318->8319 | 11:19:22 | 0.41 | 70 | 611 | medium (20-100 m) | no |
| 8320->8321 | 11:19:33 | 0.45 | 70 | 557 | medium (20-100 m) | no |
| 8322->8323 | 11:19:43 | 0.16 | 86 | 1898 | medium (20-100 m) | no |
| 8324->8325 | 11:19:53 | 2.32 | 85 | 131 | medium (20-100 m) | no |
| 8326->8327 | 11:20:04 | 0.42 | 28 | 240 | medium (20-100 m) | yes |
| 8328->8329 | 11:20:14 | 0.87 | 100 | 415 | far jump (>=100 m) | yes |
| 8330->8331 | 11:20:24 | 0.85 | 99 | 418 | medium (20-100 m) | yes |
| 8332->8333 | 11:20:35 | 2.67 | 193 | 260 | far jump (>=100 m) | yes |
| 8336->8337 | 11:20:56 | 0.82 | 81 | 358 | medium (20-100 m) | no |
| 8338->8339 | 11:21:06 | 0.39 | 81 | 744 | medium (20-100 m) | no |
| 8343->8344 | 11:21:43 | 0.92 | 51 | 199 | medium (20-100 m) | no |
| 8345->8346 | 11:21:53 | 0.38 | 51 | 483 | medium (20-100 m) | no |
| 8347->8348 | 11:22:04 | 0.85 | 51 | 215 | medium (20-100 m) | no |
| 8350->8351 | 11:22:22 | 1.87 | 101 | 194 | far jump (>=100 m) | yes |
| 8356->8357 | 11:22:53 | 2.26 | 169 | 270 | far jump (>=100 m) | yes |
| 8358->8359 | 11:23:04 | 1.26 | 172 | 492 | far jump (>=100 m) | yes |
| 8360->8361 | 11:23:14 | 1.27 | 174 | 496 | far jump (>=100 m) | yes |
| 8362->8363 | 11:23:25 | 1.30 | 172 | 478 | far jump (>=100 m) | yes |
| 8365->8366 | 11:23:43 | 1.34 | 171 | 458 | far jump (>=100 m) | yes |
| 8367->8368 | 11:23:53 | 1.33 | 172 | 465 | far jump (>=100 m) | yes |
| 8369->8370 | 11:24:04 | 0.92 | 171 | 668 | far jump (>=100 m) | yes |
| 8371->8372 | 11:24:14 | 1.83 | 170 | 335 | far jump (>=100 m) | yes |
| 8373->8374 | 11:24:24 | 1.34 | 173 | 466 | far jump (>=100 m) | yes |
| 8375->8376 | 11:24:35 | 1.23 | 170 | 496 | far jump (>=100 m) | yes |
| 8377->8378 | 11:24:45 | 1.78 | 169 | 342 | far jump (>=100 m) | yes |
| 8380->8381 | 11:25:03 | 0.81 | 65 | 291 | medium (20-100 m) | no |
| 8407->8408 | 11:26:59 | 5.03 | 174 | 125 | far jump (>=100 m) | yes |
| 8408->8409 | 11:27:04 | 0.89 | 174 | 709 | far jump (>=100 m) | yes |
| 8572->8573 | 11:29:47 | 0.20 | 8 | 146 | GPS jitter (<20 m) | no |
| 8636->8637 | 11:30:17 | 0.40 | 31 | 282 | medium (20-100 m) | no |
| 8637->8638 | 11:30:17 | 0.34 | 10 | 106 | GPS jitter (<20 m) | no |
| 8893->8894 | 11:32:13 | 0.40 | 12 | 106 | GPS jitter (<20 m) | no |
| 9068->9069 | 11:35:06 | 0.73 | 30 | 151 | medium (20-100 m) | no |
| 9218->9219 | 11:38:39 | 2.31 | 133 | 207 | far jump (>=100 m) | yes |
| 9220->9221 | 11:38:49 | 0.47 | 95 | 721 | medium (20-100 m) | yes |
| 12617->12618 | 12:08:11 | 0.19 | 6 | 110 | GPS jitter (<20 m) | no |
| 15214->15215 | 12:37:12 | 0.83 | 171 | 741 | far jump (>=100 m) | yes |
| 15239->15240 | 12:39:30 | 0.84 | 29 | 124 | medium (20-100 m) | no |
| 15248->15249 | 12:40:19 | 0.81 | 29 | 131 | medium (20-100 m) | no |
| 15309->15310 | 12:45:50 | 0.82 | 30 | 131 | medium (20-100 m) | no |
| 15311->15312 | 12:46:00 | 0.84 | 32 | 137 | medium (20-100 m) | no |
| 15335->15336 | 12:48:02 | 0.83 | 31 | 135 | medium (20-100 m) | no |
| 15338->15339 | 12:48:20 | 0.86 | 33 | 139 | medium (20-100 m) | no |
| 15377->15378 | 12:51:33 | 0.89 | 33 | 134 | medium (20-100 m) | no |
| 15386->15387 | 12:52:24 | 0.81 | 31 | 136 | medium (20-100 m) | no |
| 15395->15396 | 12:53:14 | 0.80 | 48 | 214 | medium (20-100 m) | no |
| 15397->15398 | 12:53:24 | 0.88 | 33 | 136 | medium (20-100 m) | no |
| 15441->15442 | 12:57:04 | 1.27 | 80 | 227 | medium (20-100 m) | no |

## 6. Notes for the app (not implemented)

These are suggestions for later. No code was changed.

- **Accuracy is lost in export.** The app stores horizontal accuracy for each fix, but GPX export writes only latitude, longitude, altitude and time (REQ-EXP-8). Adding accuracy, for example as a GPX extension, would let these jumps be filtered afterwards, as REQ-GEN-3 expects.
- **Max speed trusts single intervals.** The app's maximum speed takes the highest value of any single interval (REQ-STAT-8). One bad point sets the whole maximum. A sanity limit, or a rule that ignores intervals with a very short time gap, would stop single points from setting it.
- **Far-off clusters.** The recurring wrong positions are worth checking on the phone itself, for example whether these happen indoors or with Wi-Fi scanning on.

## 7. Standard methods for these mistakes

The standard approach has two parts: prevent bad fixes where the device can report quality, and detect and handle the rest afterwards. The methods below are the usual ones. They are listed in the order a cleaning pipeline would normally apply them.

### 7.1 Methods

| # | Method | How it works | Needs from each point | Applies to these logs? |
|---|---|---|---|---|
| 1 | **Accuracy threshold** | Discard a fix when its reported horizontal accuracy is above a limit, commonly 20 to 30 m. | Accuracy | Not testable here. The app stores accuracy, but the GPX does not include it (see section 6). |
| 2 | **Source and satellite filter** | Keep satellite-based (GNSS) fixes only, and drop network or Wi-Fi fallback fixes. Require a minimum satellite count. | Provider, satellite count | Not testable here. The repeated wrong spots look like this kind of fallback, but this is not proven. |
| 3 | **Device-speed cross-check** | Reject a fix when the position moves far but the device reports near-zero speed, or the position-derived speed is far above the device speed. | Device speed | Not testable here. The app stores device speed. |
| 4 | **Plausibility (speed) gate** | Reject a fix when the speed from the last accepted point is above a limit. The allowance should grow with the time gap: allowed distance = limit x time gap + slack, so jitter over short gaps is not rejected. | Time and position | Tested, see 7.2. |
| 5 | **Spike filter (median or Hampel)** | Compare each point with the median of its neighbours. Flag it when the offset exceeds k times the median absolute deviation. | Position and time | Tested, see 7.2. |
| 6 | **Kalman filter with innovation gating** | Predict the next position from recent velocity. Reject a measurement that falls outside a statistical gate (for example chi-square), and smooth the rest. This is the standard in navigation and tracking. | Accuracy, to set measurement noise | Not run here. It needs accuracy values and tuning. |
| 7 | **Map matching** | Snap the track to a road or path network, using a hidden-Markov model (Newson and Krumm, 2009 is the usual reference). Off-network spikes are removed. Works well for cars and bicycles. For walking it needs footpath data. | Position, and a map | Not run here. It needs map data, and an online service would conflict with the offline requirement REQ-STO-6 unless the map is stored locally. |
| 8 | **Split at gaps** | Start a new segment when the time gap exceeds a limit, for example 60 s, instead of drawing a straight line across it. | Time | Relevant. The gaps total 9 and 16 minutes (section 2, finding 7). |
| 9 | **Flag, do not delete** | Keep every raw point and add a quality flag. Cleaned output is a separate file or view. This is standard practice in surveying and GIS, and it fits REQ-GEN-3, which leaves cleaning to other tools. | Flags | Recommended for all methods. |
| 10 | **Smoothing after cleaning** | Moving average, Savitzky-Golay or Douglas-Peucker simplification, used for display and charts only. They must not be used for maximum speed. | Cleaned track | Not relevant to the mistakes themselves. |
| 11 | **Limits per activity** | Use a limit that matches the activity, rather than one figure for all modes. Walking is around 10 km/h. REQ-GEN-2 gives 10 to 30 km/h for bicycles, 30 to 150 km/h for cars and 30 to 200 km/h for motorbikes. | Activity type | Relevant. A single 100 km/h limit would wrongly reject real car and motorbike speeds. |

### 7.2 Tests on these two logs

Each row was run on both logs. "Far-off caught" counts how many of the far-off points from section 4 the method rejects. The Hampel and 15 km/h rows were not checked for overlap, so they show "not measured".

| Method | Log 20261221 rejects | Log 20261221 far-off caught | Log 20261222 rejects | Log 20261222 far-off caught |
|---|---|---|---|---|
| Speed gate, last accepted point, 100 km/h, re-accept after 3 consistent points | 98 | 29 of 103 | 61 | 2 of 24 |
| Speed gate, same rules, 15 km/h | 2,166 | not measured | 529 | not measured |
| Spike filter (local median, 3 x MAD, 30 m minimum) | 39 | not measured | 58 | not measured |
| Median of last 10 accepted points, 100 km/h, 30 m slack | 857 | 44 of 103 | 26 | 1 of 24 |
| Median of last 10 accepted points, 30 km/h, 30 m slack | 2,626 | 84 of 103 | 102 | 20 of 24 |
| Median of last 10 accepted points, 30 km/h, 15 m slack | 3,127 | 87 of 103 | 225 | 22 of 24 |

What the tests show:

- **The re-accept rule defeats the simple gate.** The far-off position in the second log repeats. Three consecutive far-off points agree with each other, so the gate accepts them as a new track. That is why it catches only 2 of 24.
- **A 100 km/h limit is too loose for the sparse far-off points.** They arrive 5 to 10 s apart, and at 100 km/h a 5 s gap allows about 140 m of movement. The 170 m jumps pass.
- **A walking-scale limit catches most far-off points, but rejects many other points.** At 30 km/h, 84 of 103 and 20 of 24 are caught. The remaining rejects, 2,542 in the first log and 82 in the second, are probably jitter. I cannot confirm that without a reference track, so these figures are an estimate.
- **The Hampel filter catches fewer points than the far-off analysis.** Far-off points that sit close together pull the local median towards them, so the filter misses them.
- **Nothing here is validated.** These two files have no ground truth, and the thresholds are tuned to them, so they may not hold for other rides.

### 7.3 Recommended approach for these logs

1. **Keep the raw GPX unchanged.** Write any cleaned result as a separate file, and mark rejected points with a flag rather than deleting them (method 9). **Accepted (2026-12-30).**
2. **Record more per point.** Add accuracy, provider and satellite count to the export, so methods 1 to 3 can be used on future logs (section 6). **Accepted (2026-12-30).**
3. **Apply a time-aware plausibility gate** (method 4), with the reference set to the median of the last 10 accepted points, a slack of about 30 m, and a limit that matches the activity (method 11). For these walking logs, a limit of about 30 km/h catches most far-off points. **Accepted (2026-12-30).**
4. **Split tracks at gaps over about 60 s** (method 8), so no straight line is drawn across them. **Accepted (2026-12-30).**
5. **Validate before trusting the result.** Walk or drive a known route with a second receiver, or compare with the phone's own satellite speed. Check that the far-off clusters disappear and that the walking points are kept. **Not accepted; validation still open.**
6. **Report the maximum speed after cleaning**, and keep the raw maximum next to it for comparison. **Accepted (2026-12-30).**

For the app itself, the maximum speed (REQ-STAT-8) currently takes the highest single interval, so one bad point sets it. If cleaning is added, the statistic should use the cleaned track, or use a limit per activity. That is a later decision, and this analysis does not change any code.

## 8. Using the accelerometer to check GPS plausibility

**Short answer:** yes, in principle. The accelerometer cannot check a position directly, but it limits how fast the speed can change. A GPS jump implies a change in speed that no vehicle or walker can produce, so the sensor can show that the GPS point is wrong.

### 8.1 The physical check

Take the two jumps from section 5:

| Jump | Distance | Time | Speed of the jump | Implied acceleration |
|---|---|---|---|---|
| 13:49:05 in the first log | 251 m | 0.45 s | about 558 m/s | about 1,240 m/s2, roughly 126 g |
| 11:19:43 in the second log | 86 m | 0.16 s | about 538 m/s | about 3,360 m/s2, roughly 340 g |

The walker was going at about 1.4 m/s before each jump. A change in speed of that size in less than a second cannot come from movement. The phone's accelerometer would show nothing close to it, so the GPS point is the one in error. For comparison, a hard car stop is about 1 g, which is roughly 10 m/s2.

### 8.2 How it can be used

1. **Plausibility per interval.** For each GPS interval, compare the speed change implied by the GPS positions with the peak linear acceleration the sensor measured over the same time. If the GPS implies much more, flag the point.
2. **Sensor fusion (method 6, accepted).** Predict the next position by integrating the accelerometer from the last accepted fix. Reject a GPS fix that falls outside the predicted gate, and use the fix to correct the drift. This is the usual GPS and inertial fusion, and it replaces the fixed speed limit in method 4 with a limit based on the measured motion.

### 8.3 Limits

- **The sensor sees changes, not positions.** A ghost position held steady for minutes causes no acceleration, so only its entry and exit jumps are caught. A segment bounded by two flagged jumps should be marked suspicious.
- **Drift.** Integrating twice grows the error quickly. A bias of 0.01 m/s2 gives about 0.5 m of error after 10 s and about 18 m after 60 s. Integration must be kept to short windows, or reset with GPS speed.
- **Orientation.** The phone's axes are not the vehicle's, and a phone in a pocket moves about. Gravity has to be removed with a low-pass filter, and the magnitude of the linear acceleration used, because it does not depend on orientation.
- **Noise.** Walking, road vibration and engine vibration add noise. Thresholds need calibrating on real rides.
- **Screen off on the APK.** Browsers stop motion events while the page is hidden (REQ-MOT-13). Readings are missing for any part of a log recorded with the screen off, so the check only covers the screen-on time.

### 8.4 Can it be tested here?

Not on these two logs. The Motorola GPX files have no accelerometer data. The CSV export added for the app does carry both streams (REQ-EXP-11 to REQ-EXP-20), so a test needs a log recorded with the app, ideally on a known route with a reference track.

Recommended next step: after the fixed-speed gate (accepted method 4), add the accelerometer as a second check (method 6), and test it on an app log with known ground truth before relying on it.

## 9. Wrong positions that last seconds or minutes

### 9.1 The return rule

Your idea is sound. If the track leaves its path, stays away, and comes back to the point it left, the points in between are wrong, however long they last. The rule is:

- **Entry:** a point is out of line when it fails the walking-scale gate (method 4: 30 km/h plus 30 m slack, using the last accepted point).
- **Excursion:** the run of points after an entry that does not return. The run is wrong when one of its later points lands within 50 m of the point before the entry, within 10 minutes of the entry.
- **Action:** the whole run is removed, and the points are flagged rather than deleted (method 9).
- **Otherwise:** a run that does not return within 10 minutes is treated as real movement.

This was tested on both logs, using GPS only:

| Log | Excursions | Points removed | Excursions of 60 s or more | Max speed after removal | Intervals over 100 km/h after removal | Intervals over 30 km/h after removal |
|---|---|---|---|---|---|---|
| 20261221-0856 | 25 | 480 (1.9 %) | 5 | 932 km/h | 47 | 229 |
| 20261222-0837 | 18 | 564 (3.6 %) | 3 | 282 km/h | 15 | 96 |

Findings:

- **The rule catches the long cases.** The longest is 1,022 m away for 89 s, on 15:51 in the first log. In the second log, 11:22:24 to 11:29:58 is 455 s with the track 155 m off.
- **It cannot tell a wrong position from a real walk on GPS alone.** The first log has a run of 250 s with 256 points, 93 m from the path, and it returns. That looks like a real walk out and back. It may equally be a wrong position that happens to end near the start. The GPS data cannot say which.
- **Fast intervals remain.** After removal, 47 intervals in the first log and 15 in the second are still over 100 km/h. Wrong runs that never return within 50 m are treated as real movement, and they likely set the reference to a wrong point. This is not verified.

So the return rule removes most of the long errors, but it is not enough on its own. The accelerometer has to decide the cases that GPS alone cannot.

### 9.2 The accelerometer check

This is the check you asked for. A GPS fix is marked possibly faulty when the acceleration implied by GPS is far above what the accelerometer measured over the same time.

**Steps, for each window of GPS fixes:**

1. **GPS acceleration.** Compute the velocity vector over each interval, v = change in position / change in time. Then a_gps = |v_k - v_(k-1)| / average interval.
2. **Noise floor.** Position noise alone produces apparent acceleration. The floor is a_noise = 2 x sqrt(2) x sigma / dt^2, where sigma is the horizontal accuracy in metres. When accuracy is not recorded, use a conservative default, such as 10 m.
3. **Sensor peak.** a_sensor = largest magnitude of the linear acceleration (gravity removed) over the same window. Remove gravity with a low-pass filter over about 1 s, then take the magnitude, which does not depend on the phone's orientation.
4. **Flag.** Mark the fixes as possibly faulty when a_gps > a_noise + k x a_sensor + a_floor. Starting values: k = 2, a_floor = 2 m/s2. These are to be calibrated on real rides.

**Example from section 5:** the 251 m jump in 0.45 s implies about 1,240 m/s2. With sigma = 10 m, the noise floor is about 140 m/s2. A walker's sensor peak is a few m/s2, so the jump is flagged clearly. A real car stop of about 10 m/s2 would need GPS-implied acceleration above roughly 160 m/s2 to be flagged, which a real stop never produces.

### 9.3 Combining the rules

- **Single fix:** a fix inside a flagged interval is marked "possibly faulty".
- **Excursion:** a run is marked "wrong" when both its entry and exit are flagged by the accelerometer check, the exit returns within 50 m of the point before the entry, and the run lasts 10 minutes or less.
- **GPS-only evidence:** a run that returns but has no sharp, flagged entry is marked "unverified" and kept. This covers the 250 s walk in the first log.
- **Runs longer than 10 minutes:** marked "unverified" and kept.
- **Output:** the raw GPX is never changed. Each fix carries a flag and a reason code.

The sharp entry and exit are what separate a wrong position from real movement. A real walk changes speed gradually, and the sensor sees that. A wrong position jumps. The duration of the run matters much less than its edges.

### 9.4 Status and limits

- **Not tested.** The Motorola GPX files have no accelerometer data, so the check cannot be run on them. Section 8.4 describes the test that is needed.
- **Accelerometer limits.** The sensor measures changes, not position, so it cannot confirm a long offset by integration: drift grows too quickly (section 8.3). It confirms the edges only.
- **Screen off on the APK.** There are no readings while the screen is off (REQ-MOT-13), so the check does not cover those parts of a log.
- **Thresholds.** The values in 9.1 and 9.2 are starting points. They have not been calibrated on any ride.

**Status of the rules:** the return rule (9.1) and the accelerometer check (9.2) are proposed, not accepted. The user has not yet decided on them.
