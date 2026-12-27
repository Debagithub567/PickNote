# S2 capture feasibility test results

## Shared floating-widget preservation — 2026-12-27

The shared content UI now has a draggable/collapsible widget with explicit-only history/preview and compact capture/delivery feedback. Standalone S2 is version **0.0.3**; the integrated physical-test target is **combined 0.1.1**. The preceding shared S2 fixture suites pass **12/12 Chromium** (17.5 s) and **12/12 Brave** (18.9 s), including direct pixel comparison and hidden-widget screenshot fallback. Final combined widget/error regressions pass **2/2** per browser. Full shared S2 suites were preserved rather than repeated in the final profiling handoff. Existing detailed S2 permission/reliability gaps are not closed by the user's 11 basic combined physical passes. See [current refinement report and reload instructions](COMBINED-REFINEMENTS.md).

Progression update (2026-12-14): the user explicitly authorized the combined feasibility experiment after core S2 physical success. This does not close the original ERR investigation, permission-mode retests or detailed S2 acceptance. Independent S2 remains preserved; [combined automated evidence](COMBINED-TEST-RESULTS.md) is separate.

Date: **2026-12-13**. Status: **BASIC BRAVE/macOS YOUTUBE CAPTURE USER-CONFIRMED; permission patch requires manual retest**. S1 progression is user-approved. No actual Chrome/YouTube or real toolbar-authorized fallback pass is claimed. S3 and the combined experiment are not implemented.

## Actual physical result supplied by the user

Brave/macOS YouTube testing succeeded: floating Pick frame, direct-video capture and temporary history work. Reported output is **1280 × 720**, **847,926-byte PNG**, **58.6 ms** processing. The user confirms readable lecture content and exclusion of surrounding YouTube controls and PickNote UI. This is one user-reported capture observation below the provisional 200 ms target, not a performance distribution or blanket compatibility result. No browser version, repeat count, playback state, lecture URL/time or additional acceptance rows were supplied.

Initially ERR and a missing Pick button were observed. Changing site access from **On youtube.com** to **When You Click the Extension** preceded success. This is a reported workaround, not proof of the cause. Controlled tests reproduce a missing-listener recovery defect; code inspection and new browser tests establish stale badge behavior. The original session's exact cause remains unresolved. See [permission investigation](S2-PERMISSION-INVESTIGATION.md) for evidence, the minimum 0.0.2 patch, permissions, timing/lifecycle analysis and both-mode retest procedure.

The original automation measurements below are historical fixture evidence and remain separate from this physical result.

## Follow-up verification — 2026-12-14

The workspace already contained extension 0.0.2, the permission recovery patch and the physical-result records when this follow-up began. Re-inspection found no additional reproducible defect requiring a source or permission change. The earlier pre-patch reproduction below is historical evidence from the existing investigation, not a new reproduction of the user's original permission-menu sequence. This follow-up changed S2 documentation only; S0/S1 runtime, tests and protocols were preserved.

| Command                                     | Result in this follow-up                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------- |
| `pnpm test`                                 | **52/52 PASS**, 12 files, including all 10 permission/startup unit regressions. |
| `pnpm typecheck`                            | **PASS**.                                                                       |
| `pnpm build`                                | **PASS**, S0, S1 and extension 0.0.2.                                           |
| `pnpm test:s2:browser`                      | **12/12 PASS**, Chromium fixtures, 13.3 s; no skipped or flaky tests.           |
| `env S2_BROWSER=brave pnpm test:s2:browser` | **12/12 PASS**, Brave 151.1.93.138 fixtures, 22.0 s; no skipped or flaky tests. |
| `pnpm test:browser`                         | **7/7 PASS**, S0, 25.7 s.                                                       |
| `pnpm test:s1:browser`                      | **7/7 PASS**, S1, 13.9 s, using its normal preview configuration.               |

The initial sandboxed unit run passed 44 tests but failed eight S0 socket tests because loopback listen returned `EPERM`. The complete rerun with approved local-server access passed all 52; this was an execution restriction, not a product failure. Browser runs used approved local servers and temporary profiles. Generated extension builds, fixture reports/profiles, node_modules and certificates remain ignored. No commit, remote push or public exposure occurred.

Both permission paths remain covered by the implementation and controlled regressions: existing content readiness for persistent site access, and missing-listener initialization after toolbar activation for click-only access. Neither fixture automation nor mocked API calls verifies actual browser permission-menu grants. **Both-mode physical retests in Brave and Chrome, actual toolbar-authorized fallback, idle-worker suspend/wake, and the detailed playback/resolution/layout/long-session matrix remain pending.** The user's reported 720p result and workaround are retained unchanged. No S3 or combined experiment was started.

## Version 0.0.2 regression results

| Check                                       | Actual result                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm test`                                 | **52/52 PASS** across 12 files, including 10 new startup/permission tests.                            |
| `pnpm typecheck` / `pnpm build`             | **PASS**, including preserved S0/S1 and unpacked extension 0.0.2.                                     |
| `pnpm test:s2:browser`                      | **12/12 PASS** in bundled Chromium, 13.7 s.                                                           |
| `env S2_BROWSER=brave pnpm test:s2:browser` | **12/12 PASS** in installed Brave, 18.3 s; fresh temporary profile, no normal user-profile access.    |
| `pnpm test:browser`                         | S0 **7/7 PASS**, 25.9 s.                                                                              |
| Isolated built S1 regression                | S1 **7/7 PASS**, 13.4 s; existing HTTPS preview was not stopped.                                      |
| Formatting / ignored artifacts              | **PASS**: `pnpm format:check`; generated builds, fixtures, reports and certificates verified ignored. |

Installed Brave bundle version: **151.1.93.138**, read from its app metadata for this controlled run. It is not assumed to be the browser version in the earlier user-reported YouTube session. Both local suites use generated video fixtures, not actual YouTube. Reports remain separately ignored under `test-results-s2/results.json` and `test-results-s2/brave-results.json`.

Full-frame pixel comparison: Chromium has **0 mismatched channels**. Brave recorded **744 mismatched RGBA channels out of 921,600**, maximum channel difference **1**, alpha difference **0**. The first Brave run failed exact-equality checks; the final Brave-only assertion allows a maximum one-unit difference, unchanged alpha and at most 0.2% mismatched channels. Chromium remains exact. This is a test readback tolerance, not a product/permission/security change. No privacy settings were changed; see [investigation](S2-PERMISSION-INVESTIGATION.md) for the documented Canvas-randomization caveat.

New real-browser checks prove ready/direct-success messages clear a seeded stale ERR and repeated isolated-world initialization preserves a single UI/history. Missing-listener injection, static-race timing, denied access, unresponsive messages, sender validation and cold worker logic are covered by controlled unit tests. Actual permission-menu toggling and an authorized toolbar click are still manual cases. The DevTools force-stop probe timed out without observing worker closure and is inconclusive; it was removed from the deterministic suite, not counted as a pass. A first Brave attempt hit the occupied fixture port while that probe ran; the subsequent complete runs above are the results.

## Original automated baseline (before permission patch)

| Check                         | Actual result                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test`                   | 42 tests pass across 11 files: preserved 36 S0/S1 tests plus 6 S2 model tests.                                                                                           |
| `pnpm typecheck`              | PASS, including extension and browser-test TypeScript.                                                                                                                   |
| `pnpm build`                  | PASS; preserved S0/S1 builds and unpacked MV3 extension.                                                                                                                 |
| `pnpm test:s2:browser`        | 10/10 fixture scenarios pass, final run 12.3 seconds, zero retries/skips.                                                                                                |
| `pnpm test:browser`           | Preserved S0: 7/7 scenarios pass, 27.6 seconds, including 100 transfers and commands/recovery.                                                                           |
| S1 regression                 | Preserved S1: same 7/7 scenarios pass, 13.5 seconds, using an isolated static copy of built assets. Existing user S1 preview stayed running.                             |
| Preview / manifest inspection | Captured fixture UI screenshot visually inspected. Distributable manifest is YouTube-only with `activeTab`; fixture build is loopback-only with no extra API permission. |
| Ignore checks                 | Build output, fixture videos, profiles, reports, screenshots, certificates and node_modules verified ignored.                                                            |
| `pnpm format:check`           | **PASS**, all matched repository files.                                                                                                                                  |

Environment: macOS MacBook development host, Node 22.23.2, pnpm 10.17.1, Vite 8.4.2, Playwright 1.66.0 with bundled Chromium/new headless extension support and sandbox enabled; FFmpeg 8.0.1 with libvpx. Tests launch a persistent isolated profile with the actual unpacked fixture extension. Loopback fixture origins are `http://127.0.0.1:5180` and `:5181`, with 12 FPS synthetic WebM media. They are not YouTube, an installed desktop Chrome session or representative lecture compression.

## What passed

Six model tests cover watch-page/host/video-ID validation, long/fractional timestamp handling, dimension/allocation caps, contain letterboxing and screenshot scaling, clipped/changed viewport rejection, and history count/byte eviction with URL cleanup.

Ten browser scenarios cover:

1. Real isolated content-script detection of the main video despite a hidden decoy; exact ID/title/URL/time/dimensions/PNG byte metadata; full decoded RGBA equality against a paused 640×360 source frame; working PNG download.
2. Intrinsic 640×360, 1920×1080 and 3840×2160 output despite the smaller on-page player.
3. Real SecurityError from cross-origin video without CORS, followed by success with an explicit CORS header.
4. Loading/missing video errors, common ad-marker refusal, and refusal of a synthetic encrypted indicator in both direct and fallback preparation. This is not an actual DRM test.
5. 25 successful captures while the fixture plays at 1.5×; multiple media timestamps; no observed pause events; history capped at 20 and successfully cleared.
6. Seek accuracy, theatre-like layout, CSS zoom, source replacement and SPA ID/title updates, plus container fullscreen with the extension UI reparented. Actual Chrome zoom and YouTube/OS fullscreen remain manual.
7. Navigation during asynchronous PNG encoding rejects stale metadata and stores no image.
8. Visible-crop processing maps a real viewport screenshot to the 640×360 video content rectangle and retains a known DOM caption pixel, demonstrating the overlay limitation.
9. Chrome's actual `captureVisibleTab` API refuses a call without action-granted `activeTab` permission. No `<all_urls>` grant or simulated authorization was used.
10. The visible-crop pipeline rejects a player moved after capture preparation rather than saving a misaligned image.

For scenario 8, Playwright supplies the screenshot through the extension worker's trusted message path; Chrome toolbar invocation/activeTab authorization and screenshot acquisition are not tested end to end. The installed extension's toolbar path must be exercised by the user on the MacBook. API permission denial, crop correctness and actual authorized capture are three separate evidence categories.

## Real fixture measurements

Raw attachments `s2-resolution-measurements` and `s2-repeat-measurements` remain in ignored `test-results-s2/results.json`. The table below records the final passing run, not estimates or target assumptions.

| Paused source/output resolution | PNG bytes | Processing duration |
| ------------------------------- | --------- | ------------------- |
| 640 × 360                       | 88,788    | 14.8 ms             |
| 1920 × 1080                     | 529,987   | 29.0 ms             |
| 3840 × 2160                     | 1,610,849 | 77.6 ms             |

Each row is one capture at fixture `currentTime = 0.5`. Intrinsic dimensions were preserved. These three local samples were below the provisional 200 ms target; they do not establish YouTube performance or a distribution across resolutions/content/GPUs. Processing starts before metadata/readback and ends after PNG encoding, excluding preview decoding, download time and human interaction.

Repeated-playing workload: **25/25 successful**, 640×360 fixture at 1.5×, **18.0 ms median / 18.6 ms p95 / 19.2 ms max**, zero observed `pause` events. The player was still playing afterward and timestamps advanced. This establishes no explicit pause in this fixture run, not absence of visually dropped frames or audio/video disruption on YouTube. Subjective playback quality and long-session reliability were not measured. The fixture has no audio track.

Chromium `Runtime.getHeapUsage` before/after the repeated workload:

| Metric (bytes)       | Before    | After     |
| -------------------- | --------- | --------- |
| usedSize             | 3,276,888 | 5,524,164 |
| totalSize            | 5,668,864 | 9,076,736 |
| embedderHeapUsedSize | 1,730,264 | 8,680,520 |
| backingStorageSize   | 30,418    | 63,186    |

These are renderer/isolate snapshots including page and extension worlds; GC was not forced. Encoded history, native Canvas/bitmap allocations, decoded images, browser process and GPU memory are not fully represented. Growth here is not a leak diagnosis, and clearing history was functionally checked without a post-clear full-memory measurement. No total-memory/battery/thermal claim is made. History has explicit per-page encoded count/byte bounds and URL eviction.

The fallback crop's pixel geometry was tested, but its true toolbar-authorized processing duration and behavior on YouTube were not measured. Screenshot output is viewport/display limited and may contain captions/controls. Do not compare it to direct intrinsic-resolution extraction as equivalent quality.

## Failures encountered and resolved

- Offline workspace installation could not resolve the incomplete local package cache. Approved regular installation restored the existing locked dependencies and linked eight workspaces; no capture framework dependency was introduced.
- The initial permission test tried dynamic import in a service worker. Chromium rejected that test-harness operation. The test now directly exercises the permission-gated API; production background code never used dynamic import.
- The ordinary S1 regression command built successfully but Vite refused another project preview while the user's HTTPS preview was running. The user process was preserved. A temporary isolated copy/static server ran the same suite; its first launch needed an explicit repository working directory, then all seven scenarios passed. Temporary harness files remain ignored.
- Fallback handler success reporting was tightened to honor failed crop responses. Crop checks were expanded to reject geometry/dimension changes after screenshot preparation. Full output-pixel equality strengthened the paused-frame test. Final suites pass on these implementations.

## Remaining actual YouTube acceptance

| Acceptance case                                                           | Status                                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Basic Brave/macOS Pick/direct capture/readable clean image/history        | USER-CONFIRMED: 1280×720, 847,926 bytes, 58.6 ms.                                   |
| Version 0.0.2 real permission modes on Brave and Chrome                   | NOT RETESTED; original setting-change workaround is not causal proof.               |
| Actual Chrome/YouTube install and capture                                 | NOT RUN; bundled Chromium fixtures are separate.                                    |
| Separate playing/paused, resolutions, repeat count and long lecture cases | Unreported beyond the basic user capture; detailed matrix pending.                  |
| Actual toolbar-authorized visible crop and permission grant               | NOT RUN.                                                                            |
| Captions, fullscreen, browser zoom, SPA variants, live/ad/protected cases | Detailed real YouTube cases NOT RUN.                                                |
| <200 ms ordinary conditions / subjective playback impact                  | One Brave sample is 58.6 ms; distribution and playback-impact measurement NOT RUN.  |
| Real idle worker suspend/wake                                             | NOT VERIFIED; cold-start unit logic passed, DevTools force-stop probe inconclusive. |

Basic Brave capture is user-confirmed. Outstanding cases and both-mode permission retests remain in [S2-PHYSICAL-CHECKLIST.md](S2-PHYSICAL-CHECKLIST.md). Return additional strategy/dimension/size/duration rows, reliability counts and exact error details. Stop at physical-test readiness: no S0/S1 integration, S3 architecture, cloud storage, GitHub push or public deployment was performed.
