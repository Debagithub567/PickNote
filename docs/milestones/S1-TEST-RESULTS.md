# S1 feasibility test results

Date: **2026-12-13**. Status: **CLOSED FOR PROGRESSION by explicit user approval; detailed acceptance remains unverified**. S2 is now authorized as an isolated experiment.

## User-confirmed physical Samsung results

The user reports physically testing S1 on a Samsung tablet with S Pen: handwriting “works perfectly fine” and saves locally on the tablet. The handwriting does not appear on the laptop, which is expected because this experiment has no cross-device sync: IndexedDB is local to the browser/device and origin. The user explicitly approves progression to S2. Device/OS/Chrome versions, measured pen latency, pressure data, individual palm/gesture cases, offline recovery, long-session or 1,000-stroke hardware testing, and iPad compatibility were not supplied; none is marked passed.

Engineering decision: continue the browser-based PWA direction. Native tablet development is not currently required. The detailed physical checklist remains a record of unverified checks, not a blocker to the explicitly approved S2 feasibility work. Historical automated results below are retained with their original measurement scope.

## Final automated results

| Check                  | Actual result                                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`            | 36 tests pass across 10 files: existing 28 S0 unit/socket tests plus 8 handwriting model tests.                                                                              |
| `pnpm typecheck`       | Pass across packages, experiments, launchers and browser tests; also repeated by `pnpm build`.                                                                               |
| `pnpm build`           | Pass; builds preserved S0 and isolated S1 Vite apps.                                                                                                                         |
| `pnpm test:browser`    | All 7 existing S0 Chromium scenarios pass, including capture after pairing/refresh, 100 exact transfers and recovery. Final run 24.9 seconds.                                |
| `pnpm test:s1:browser` | All 7 S1 Chromium scenarios pass. Final run 14.4 seconds.                                                                                                                    |
| Private LAN startup    | `pnpm start:s1:lan` built S1 and printed `https://192.168.0.101:5174/`; HTTPS app and `/sw.js` returned 200 with `.certs/rootCA.crt` certificate verification from this Mac. |
| Shutdown               | Ctrl+C stopped the manual S1 launcher; `lsof -nP -iTCP:5174 -sTCP:LISTEN` found no remaining listener.                                                                       |
| Formatting             | `pnpm format:check`: PASS across the repository.                                                                                                                             |

Environment: macOS development host, Node 22.23.2, pnpm 10.17.1, Playwright 1.66.0, bundled Chromium, headless with sandbox enabled. Browser tests use local HTTP secure-context exceptions. CDP injects pen pressure/tilt and touch contacts into Chromium; this is not an actual digitizer, S Pen, Samsung Chrome or Safari test. A captured screenshot of the experimental interface was visually inspected; generated traces/screenshots/reports remain ignored.

S1 model coverage: stroke creation, actual-pressure normalization and zero/invalid/mouse fallback, causal smoothing, inverse transforms and anchor-preserving clamped zoom, clear/undo/redo/redo invalidation, sparse-segment/crossing erasure, one undo per eraser gesture, exact serialization round trip, malformed/versioned storage validation, stroke/point/history caps, and operations over 1,000 strokes.

S1 browser coverage:

1. Pen-created strokes, pressure values, chosen thickness/color, whole-stroke erase, undo/redo/clear, IndexedDB transaction completion, refresh recovery with exact stored points.
2. Default stylus-only mode rejects mouse marks; touch pans without creating ink; stored coordinates survive navigation and further writing.
3. Missing coalesced-event method falls back; mouse input uses constant fallback pressure when explicitly enabled; blur discards unfinished ink.
4. Offline edits commit to IndexedDB; the cached built app reloads offline with exact prior strokes and accepts additional offline input.
5. A seeded 1,000-stroke / 50,000-point notebook restores, renders and accepts stroke 1,001 with diagnostics attached.
6. Invalid persisted notebook version is reported, editing is blocked, and corrupt storage is not silently overwritten.
7. Two-finger zoom, writing in blank space below the image and touch contact during pen-down. Synthetic palm contact does not prove real palm rejection.

## Measured software workload

The final browser performance attachment is in ignored `test-results-s1/results.json` (attachment `s1-performance`). The deterministic fixture contains 1,000 strokes × 50 points. A 17-point pen stroke is then added using timed CDP events. The final diagnostic snapshot reports:

| Metric                                           | Observed result               | Meaning / limitation                                                                                                                                                              |
| ------------------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Refresh → first diagnostic showing 1,000 strokes | 882 ms                        | Includes page reload, IndexedDB read, drawing, 500 ms diagnostic cadence and Playwright polling; not pure renderer time.                                                          |
| RAF callback rate                                | 60/s                          | One recent window on this Mac; does not prove displayed FPS or sustained target attainment.                                                                                       |
| Latest event-to-Canvas submission estimate       | 13.6 ms                       | Most recently painted active sample only; not p95, not physical latency, no compositor/scanout measurement.                                                                       |
| Last frame drawing work                          | 0.1 ms                        | Incremental ink command submission snapshot, timer resolution applies; GPU completion excluded.                                                                                   |
| Last complete notebook replay                    | 28.0 ms                       | A single 50,000-point replay exceeds the 16.67 ms provisional 60 Hz frame budget. Pan/zoom, erase and history replay can stutter. Sustained 60 FPS navigation is not established. |
| Last stroke commit drawing                       | 0.1 ms                        | Appends the new 17-point stroke to the existing base; does not replay all 1,000 strokes.                                                                                          |
| Total after edit                                 | 1,001 strokes / 50,017 points | Confirmed stored/editable workload. Does not establish the same performance for 1,000 maximal-length strokes.                                                                     |
| Injected sample rate in snapshot                 | 26/s                          | Scripted test pacing and sampling window; not a hardware input rate.                                                                                                              |

The automated workload test has a generous liveness guard rather than a 16.67 ms performance gate. It does not certify all provisional performance goals. No CPU throttling, memory/battery profiling, multi-minute physical writing or high-speed camera measurements were performed. Real Samsung input smoothness, fine lettering, pressure, fast-line continuity, palm rejection, thermal behavior and comparison to Samsung Notes remain unmeasured. If hardware replay navigation is unacceptable, revisit culling/caching or renderer selection before production; no such production work is included here.

## Investigation and failures resolved

- Offline dependency linking initially required noninteractive mode, then failed because the isolated store lacked a package. The approved install successfully reused the locked dependencies and linked seven workspaces. No perfect-freehand/Konva dependency was added.
- Root typechecking initially found a storage import path and incompatible ad hoc S0 Vite environment declaration. Storage now has a proper package export and both workspaces use standard Vite client types.
- Initial S0/S1 browser suites used the same artifact directory, producing missing trace-file errors when runs overlapped. S1 now uses ignored `test-results-s1`; the complete S0 rerun passed. No S0 protocol change was needed.
- Offline reload initially returned cached HTML but failed module/style cache matching because Vite serves assets with `Vary: Origin`. The static same-origin cache now ignores Vary during matching; full offline edit/reload tests pass.
- The first final replay after the manual HTTPS check was blocked by Vite's per-project preview lock, because the manual preview was still running. It was stopped; the full subsequent seven-test run passed. Stop the S1 preview before browser tests; S0 may run independently.

## Hardware status and remaining acceptance

| Acceptance                                              | Status                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| S0 Samsung LAN HTTPS/QR/signaling/peer/image            | User-reported success; outstanding S0 acceptance deferred by explicit approval. |
| S1 slow/fast ink, small letters, equations and pressure | NOT RUN on hardware.                                                            |
| S1 actual palm handling and finger gesture quality      | NOT RUN on hardware.                                                            |
| S1 image/blank-area alignment during navigation         | Automated only; physical NOT RUN.                                               |
| S1 five-minute handwriting and 1,000-stroke use         | Automated large fixture only; physical NOT RUN.                                 |
| S1 Samsung refresh/offline/cache/storage durability     | Automated Chromium only; physical NOT RUN.                                      |
| S1 subjective Samsung Notes comparison                  | NOT RUN.                                                                        |
| iPad/Pencil/Safari compatibility and suspension         | NOT RUN; separate checklist prepared.                                           |
| Actual pen-to-display latency / real display FPS        | NOT MEASURED.                                                                   |

Follow [S1-PHYSICAL-CHECKLIST.md](S1-PHYSICAL-CHECKLIST.md). Progression is approved by the user based on basic Samsung handwriting and local save success; a complete detailed hardware acceptance claim still requires the outstanding physical cases, especially any gaps, accidental palm movement, poor small-letter smoothing, replay stutter and lost notes. Safari/coalesced-event support and storage durability cannot be inferred from Chromium. No public exposure, GitHub push, credentials/certificates or generated test artifacts were committed. S2 is now explicitly authorized.

## S2 preservation regression (2026-12-13)

All 7 existing S1 browser scenarios passed in 13.5 seconds against an isolated static copy of the built S1 app. The original `pnpm test:s1:browser` attempt was blocked by the user's already-running Vite HTTPS preview project lock. That process was left running; an ignored temporary test config/server used :5175 instead. The full root build/typecheck and all 42 unit/socket tests also pass. S1 runtime source was not changed. This new automated regression adds no individual physical-device result beyond the user's reported basic ink/save success.

## S2 permission-patch preservation regression (2026-12-13)

The unchanged S1 browser suite passed **7/7**, 13.4 s, against the isolated built asset copy on :5175. The existing user HTTPS preview stayed running. Root unit/socket tests **52/52**, typecheck and build pass. S1 runtime code was not modified and no additional hardware result is inferred.

## Combined feasibility preservation regression (2026-12-14)

User-authorized combined integration adds backward-compatible optional capture IDs, received verification timing and downstream-save retry cache invalidation to the shared transfer layer. Independent S1 runtime/UI and its earlier acceptance records are preserved. Full repository units **60/60 PASS** across 14 files; root typecheck/build **PASS**; independent S1 browser suite **7/7 PASS**, 14.0 s. This is automated preservation evidence, not a new physical compatibility result. See [combined results](COMBINED-TEST-RESULTS.md); all remaining hardware checks above remain pending/deferred.
