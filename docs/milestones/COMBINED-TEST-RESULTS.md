# Combined feasibility test results

## v0.1.1 refinement handoff — 2026-12-27

Final handoff validation: fresh typecheck and combined build PASS; generated extension **0.1.1** verified; trusted LAN launcher restarted and left running at the URLs in the refinement report. Script syntax and diff whitespace checks pass.

**READY FOR FOCUSED PHYSICAL RETEST.** The draggable/collapsible widget and layered incremental Canvas ink are preserved and implemented; see [complete refinement report, corrected timings and checklist](COMBINED-REFINEMENTS.md). Earlier user-reported acceptance of all 11 combined physical retests remains recorded below; it does not certify the new widget/ink refinements or unperformed extended reliability checks. S3 remains unstarted.

The isolated profiler's signaling failure was resolved on the first focused attempt by retaining the real HTTPS document/config/TLS path and substituting only the preserved baseline JavaScript. Prototype connectivity was not modified. Measurement version 2 uses an independent RAF monitor only while the pen is down, excluding intentional idle/save periods. Equivalent 1/10-page workloads, each with 1,000 strokes/50,000 points per page and a concurrent synthetic capture, produced drawing p95 **12.9/12.6 → 0.1/0.1 ms**, event-to-Canvas submission p95 **12.8/12.7 → 0.4/0.4 ms**, and **zero active-pen gaps >25 ms in both runs**. This is same-Mac software timing, not actual S Pen/display latency. Full replay p95 remains **26.8/25.3 ms** after refinement. Clone-to-IDB commit is **30.2/33.6 → 38.4/44.4 ms** (one save per case), with an intentional approximately **180 ms** quiet-period delay after refinement. Persistence was deferred, not made cheaper. Initial dropped-frame estimates are superseded; no physical dropped-frame claim is made.

Preserved preceding results: **63/63 unit tests**, typecheck/root build PASS; combined **17/17 Chromium** (40.7 s) and **17/17 Brave** (52.0 s); shared S2 **12/12 Chromium** (17.5 s) and **12/12 Brave** (18.9 s). Final focused widget/error cases after the latest edits: **2/2 Chromium** (6.7 s), **2/2 Brave** (7.3 s), including oversized stored-position rejection. Full suites were not repeated during this handoff. The current focused JSON reports and preserved full-suite summary copies are ignored artifacts. Rebuild/restart uses `pnpm build:combined` then `pnpm dev:combined:lan`; reload extension **0.1.1** and refresh host/YouTube tabs, reusing the trusted CA and existing notebook data.

## User-reported physical acceptance — 2026-12-27

The user reports completing **all 11 combined physical retests successfully** on **MacBook Brave and a Samsung tablet**: pairing/WebRTC, multiple actual YouTube captures and tablet reception, page navigation, S Pen handwriting, preservation of previous annotations, notebook recovery after refresh, and PDF export/download. This closes the previously pending combined basic physical gate, including multi-slide visibility and PDF download. Browser/device versions and individual measurements were not supplied. Extended network interruption, hotspot/iPad, idle-worker/permission matrices, long-session resource limits and physical latency targets remain unverified; they are not marked passed. The user requests a movable capture widget and evidence-supported handwriting responsiveness refinements before S3; S3 remains unstarted.

## Pairing visibility follow-up — 2026-12-27

Status: **READY FOR PHYSICAL RETEST; no new Samsung physical pass claimed.** The user clarified that Samsung Chrome showed **Signaling online, Peer idle**. Earlier certificate-validated probes passed HTTPS, WSS upgrades/ping-pong, current-IP configuration and fresh QR/approval/WebRTC startup. The confirmed stopping stage was before host-approved pairing, not failed WSS. The old tablet join action was inside bounded diagnostics and laptop approval followed the QR; the UI did not clearly explain that signaling alone does not connect the peer. The exact missed action in the original physical session was not instrumented.

The interrupted work contained startup/socket diagnostics in `main.tsx` and `session.ts`; these were preserved. The completed patch moves tablet **Request to join** above the notebook and laptop **Approve/Reject** above the QR. Visible guidance distinguishes creating a session, requesting entry, waiting for laptop approval, negotiation, connected and disconnected states. Duplicate pending requests are disabled. Existing protocol schemas validate pairing credentials before sending; incomplete links and server-rejected/unavailable links receive fresh-QR guidance without logging credentials. Opening the LAN base without a session explains how to pair instead of allowing a tablet to create a host session. Tablet pairing controls disappear after connection so the writing workspace retains its previous layout.

Validation:

- `pnpm test`: **60/60 PASS**, 14 files.
- `pnpm typecheck`: **PASS**; `pnpm build`: **PASS**, including corrected combined app/extension. The existing large-bundle advisory remains.
- `pnpm test:combined:browser`: **15/15 PASS**, Chromium, **31.5 s**. Two new scenarios cover visible join/approval with rejection/retry and automatic two-slide delivery, plus incomplete/unavailable credentials. All original 13 scenarios pass, including ten slides, receive-during-stroke, duplicate/quota handling, refresh persistence, ink save barriers and rendered/offline PDF downloads. The shared pairing helper also checks join/approval controls are in the viewport.
- Targeted Prettier check and `git diff --check`: **PASS**.
- Restarted production-build HTTPS smoke: **PASS** with normal browser certificate validation, current-IP QR, LAN-base pairing guidance, visible join/approval, WSS/WebRTC connection and two synthetic PNGs durably saved/navigable in an isolated browser context. This is same-Mac automation, not a physical Samsung or actual YouTube result. A detached launch did not remain running and the first smoke attempt consequently received connection refused; the managed-terminal launch reported READY and the smoke then passed. The corrected app remains running for physical retesting.
- The first browser run passed 14 scenarios but its new invalid-link case timed out: changing only the URL fragment preserves the existing browser document. The test now explicitly reloads to initialize the replacement link; the final full run above passes without retries.

The rebuilt app was restarted using `pnpm dev:combined:lan` on **https://localhost:5190/** and **https://192.168.1.34:5190/**. The normal combined extension remains **0.1.0**, at `experiments/combined-feasibility/dist-extension`; its source/permissions are unchanged, so an extension reload is unnecessary for this patch. Refresh the app and use a fresh pairing session. Existing CA, notebook schema, image transport, handwriting and PDF implementation are preserved. No dependency install, notebook deletion, TLS bypass, commit or push was performed.

Physical retest: wait for Saved before closing the old tablet editor; keep one laptop host at localhost in the YouTube browser/profile. Create a session, scan the new QR into Samsung Chrome, tap the prominent Request to join, then Approve on the laptop. Both peers must become connected before Pick frame. Verify two distinguishable captures, Next/Latest/Previous navigation, existing ink and Export PDF/Download PDF. Record actual results without pairing credentials. Notes remain tied to their original IP/hostname/port and browser profile; the changed LAN origin does not migrate older notes. Corrected Samsung pairing UX, multi-slide/PDF behavior and all previously pending hardware checks remain unverified; S3 is not started.

Date: **2026-12-14**. Status: **BASIC COMBINED PHYSICAL FLOW USER-CONFIRMED; corrected UI/PDF build awaits physical retest**. No S3 or public release decision is made. [Implementation/architecture](COMBINED-FEASIBILITY.md), [ADR-004](../decisions/ADR-004-COMBINED-FEASIBILITY.md), [physical checklist](COMBINED-PHYSICAL-CHECKLIST.md).

## Current physical follow-up

The user now confirms combined MacBook/Samsung pairing, actual YouTube capture, automatic first-slide appearance and S Pen handwriting on the image and attached blank area. The reported subsequent-slide/PDF UI issues were investigated; [the fix report](COMBINED-PHYSICAL-FIXES.md) records the reproduced visibility cause, unchanged delivery pipeline, screenshots and retest instructions. Corrected multi-slide navigation, Android download/viewer behavior, full workflow durability and physical latency remain unverified. No physical retest of this patch has been performed.

## Current tablet UI/PDF regression run

| Check                                                   | Actual follow-up result                                                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                                             | **60/60 PASS**, 14 files.                                                                                                                                        |
| `pnpm typecheck` / `pnpm build`                         | **PASS**, all preserved experiments and the corrected combined app. Vite's existing bundle advisory remains (approximately 807 kB / 296 kB gzip combined entry). |
| `pnpm test:combined:browser`                            | **13/13 PASS**, Chromium, **28.3 s**, no skipped/flaky tests.                                                                                                    |
| `env COMBINED_BROWSER=brave pnpm test:combined:browser` | **13/13 PASS**, Brave, **31.8 s**, no skipped/flaky tests.                                                                                                       |
| `pnpm test:browser`                                     | **7/7 PASS**, S0, **26.6 s**.                                                                                                                                    |
| `pnpm test:s1:browser`                                  | **7/7 PASS**, S1, **14.3 s**.                                                                                                                                    |
| `pnpm test:s2:browser`                                  | **12/12 PASS**, Chromium, **13.1 s**.                                                                                                                            |
| `env S2_BROWSER=brave pnpm test:s2:browser`             | **12/12 PASS**, Brave, **17.9 s**.                                                                                                                               |

`pnpm format:check`: **PASS**. Generated screenshots/PDFs, builds and certificates were verified ignored; no combined test listener remains on port 5190.

The five added scenarios exercise ten distinct captures with current/total/Previous/Next/Latest controls at six portrait/landscape sizes; PDF generation/download after disconnecting the laptop session and setting browser networking offline; visible progress/generation errors and an explicit download link when auto-download is suppressed; immediate undo-to-export save flushing; and failed ink persistence refusing export followed by successful save/export retry. All exports originate from the visible UI and produce actual browser download events. Downloaded two-, six- and ten-page files are parsed/rendered through PDF.js; ordering, image paint, vector drawing operators and image/blank-area ink alignment are checked. Existing duplicate, failure recovery, receive-during-stroke and refresh cases pass.

The reproduced original layout saved two unique pages but scrolled navigation/counter/PDF controls out of the writing viewport. No transfer loss was reproduced. See [root causes, changed files and exact physical retest](COMBINED-PHYSICAL-FIXES.md). Corrected screenshots: [portrait](../../test-results-combined/tablet-chromium-portrait.png), [landscape](../../test-results-combined/tablet-chromium-landscape.png); Brave equivalents are also generated. They contain no pairing QR/link and remain ignored artifacts.

Commands included a temporary baseline visibility probe, focused development reruns, final full combined suites in both browsers, `pnpm test`, `pnpm typecheck`, `pnpm build`, preservation suites, Prettier and artifact checks. No dependency install, certificate change, storage migration, extension reload or permission change was needed. An initial JSX edit error, a transient six-page download timeout, and harness assumptions about hidden diagnostic text and IndexedDB key order were caught during development; final runs pass without retries. Temporary PDF diagnostics were removed. The older measurements/results below remain historical evidence from the initial implementation.

## Preserved physical evidence

S0's Mac-to-Samsung trusted HTTPS/QR/WebRTC/image transfer and S1's basic Samsung S Pen/local persistence remain user-confirmed prerequisites. S2's user-confirmed Brave/macOS direct YouTube PNG is **1280 × 720, 847,926 bytes, 58.6 ms**, readable with surrounding YouTube/PickNote UI excluded and temporary history working. Its original permission workaround and unresolved ERR cause remain unchanged. None of these proves the combined workflow or closes the existing detailed acceptance matrices. The user has authorized combined progression explicitly; S3 remains unstarted.

## Original implementation automated results (historical)

| Command/check                                           | Actual final result                                                                                                                                                           |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                                             | **60/60 PASS**, 14 files: preserved 52 plus six notebook/delivery/PDF tests and two combined activation/sender tests.                                                         |
| `pnpm format:check`                                     | **PASS**, repository formatting.                                                                                                                                              |
| `pnpm typecheck`                                        | **PASS**.                                                                                                                                                                     |
| `pnpm build`                                            | **PASS**: S0, S1, standalone S2, combined app and combined production extension 0.1.0. Vite reports an advisory for the approximately 804 kB combined JS entry (294 kB gzip). |
| `pnpm test:combined:browser`                            | **8/8 PASS**, Chromium, **16.8 s**, no skipped/flaky tests.                                                                                                                   |
| `env COMBINED_BROWSER=brave pnpm test:combined:browser` | **8/8 PASS**, Brave **151.1.93.138**, **22.1 s**, no skipped/flaky tests; fresh temporary profile.                                                                            |
| `pnpm test:browser`                                     | **7/7 PASS**, S0, **26.7 s**, including binary integrity/interruption and 100 consecutive transfers.                                                                          |
| `pnpm test:s1:browser`                                  | **7/7 PASS**, S1, **14.0 s**, using its normal preview configuration.                                                                                                         |
| `pnpm test:s2:browser`                                  | **12/12 PASS**, standalone S2 Chromium, **12.5 s**.                                                                                                                           |
| `env S2_BROWSER=brave pnpm test:s2:browser`             | **12/12 PASS**, standalone S2 Brave, **17.9 s**.                                                                                                                              |
| Trusted HTTPS/WSS local smoke                           | **PASS** on localhost and selected private LAN listener with the public development CA explicitly supplied; WSS ping/pong and canonical LAN pairing base checked.             |
| Built-host Chromium HTTPS smoke                         | **PASS**, secure context and Signaling online, **without ignoring certificate errors**. No physical tablet was involved.                                                      |

Combined browser tracing is disabled so QR/session-link credentials are not recorded in trace logs; temporary failure trace archives from initial harness debugging were removed. Browser reports, profiles, downloaded PDFs and rendered screenshots are ignored under `test-results-combined`; Chromium and Brave have separate output directories/reports. Standalone S2 reports remain separate. No generated artifact/certificate/credential/node_modules was committed. Existing project files were all untracked at inspection; no commit or GitHub push was made.

## What the eight combined scenarios exercised

1. Real unpacked extension content capture on deterministic 640×360 video, local worker/host bridge, actual S0 binary WebRTC, metadata equality and SHA-256, six ordered pages, image/blank-area ink, navigation and refresh persistence, tablet PDF download, PDF.js rendering and timestamp/page-order/pixel checks.
2. Same-ID duplicate delivery on a live channel and after refresh, preserving exactly one stable page.
3. Receipt during an active pen stroke, retaining the selected page and completed stroke, then undo/redo.
4. Missing peer failure, explicit retry after pairing, and refusal to report success after session termination.
5. Invalid image geometry rejected before notebook creation; a second editing tab cannot overwrite the notebook.
6. Simulated synchronous quota failure after the book write was enqueued: transaction abort leaves no partial page, notebook receipt is negative, and retry of the same ID succeeds and survives refresh.
7. Pen/eraser controls, whole-stroke undo/redo, stylus-only mouse rejection, optional mouse ink, and touch pan/wheel zoom without changing stored ink geometry.
8. Corrupt persisted book reported after refresh without silently replacing it or deleting its stored page.

Unit tests additionally cover fragmented metadata reassembly, invalid image hash/geometry, receipt ID ordering and delayed persistence, negative receipts/disconnection, PDF world geometry/order, invalid duplicate page records, exact host activation/denial, and rejecting other-extension/subframe/unrelated-origin senders. Existing S0 tests retain bounded backpressure, session expiry and incomplete transfer coverage. These tests do not imply every hardware interruption/performance case passed.

PDFs were rendered through PDF.js, not merely checked for a `%PDF` header. Tests locate red annotation pixels over the first image and in blank space, distinguish image content from white note area, and verify first/last footer ordering. The rendered Brave screenshot was visually inspected and shows six distinct frames, ink on image/blank area and ordered footers. Canvas is only the test renderer; exported handwriting consists of vector PDF operators. Brave's one-unit white-pixel readback allowance follows the already documented S2 Canvas caveat; no privacy setting was changed.

## Original same-device fixture measurements (historical)

Six captures per browser, all **640×360 generated local fixtures on one Mac**, using loopback HTTP for the test build. These are not YouTube, Samsung, Wi-Fi or physical display measurements. First-page confirmation waits for Canvas image submission plus UI preparation and return receipt. Subsequent pages are decoded/persisted/notified with display intentionally deferred. Values are min–max milliseconds, rounded to one decimal; six samples are not a stable latency distribution.

| Stage                                                 | Chromium (6 captures) | Brave (6 captures) |
| ----------------------------------------------------- | --------------------- | ------------------ |
| Video capture processing                              | 3.3–8.1               | 4.0–21.1           |
| Base64 bridge encoding                                | 0.2–1.1               | 0.3–4.2            |
| Extension-to-host arrival                             | 1.0–5.0               | 2.0–6.0            |
| Host queue/preparation                                | 1.1–3.3               | 1.1–8.6            |
| Host binary transfer acknowledgement                  | 5.8–7.1               | 4.2–9.7            |
| Receiver transfer, including integrity                | 4.2–6.4               | 3.7–8.0            |
| SHA-256/header verification within receiver           | 0.1–0.6               | 0.3–0.9            |
| Tablet-role image decoding                            | 0.6–3.9               | 0.6–1.6            |
| Durable notebook page creation                        | 1.3–3.9               | 1.8–3.6            |
| Capture-to-notebook-ready confirmation                | **35.2–94.4**         | **34.8–136.5**     |
| First-page display confirmation estimate (one sample) | **94.4**              | **136.5**          |
| Six-page PDF generation (one export)                  | **115.4**             | **155.5**          |
| PDF bytes / pages                                     | 461,986 / 6           | 467,521 / 6        |

Stage ranges overlap: receiver transfer includes its integrity check, and ACK/overall confirmation include network/processing already shown elsewhere. Do not add all columns as independent durations. Extension-to-host uses the same laptop clock; no laptop-minus-tablet wall-clock calculation is made. Whole-path confirmation is an additive software estimate with return receipt, excluding human delay before Pick and actual display scanout. Later page display waits for user navigation. The under-one-second **physical Wi-Fi** target is **NOT VERIFIED**. The earlier user-reported 720p/847,926-byte/58.6-ms capture is a separate standalone observation, not a combined performance sample.

## Investigation changes and initial failures

- The initial offline workspace-link attempt lacked a TTY; a subsequent offline relink found an incomplete package cache. Approved online install restored/linked the existing dependency set plus pinned pdf-lib and development PDF.js. No dependency install failure is counted as a product result.
- The first combined browser run could not create loopback pairing links because reused S0 validation correctly rejects localhost for physical pairing. Added an explicit test-only HTTP-localhost pairing path; the production build retains LAN URL validation and the fixture extension uses separate matches/output. No security bypass or fake activeTab grant was added.
- The next pen test aimed below the viewport; scrolling the real surface into view and waiting for committed ink corrected the harness. The following Chromium suite passed.
- The first Brave PDF probe read white as `[254,255,254]`. The final Brave-only test permits one intensity unit on that white sample; Chromium still requires `[255,255,255]`. Red ink and ordering assertions remain unchanged.
- Save-failure analysis found a genuine integration issue: S0 caches verified transfers before notebook storage. Added `retryReceived(id)` and invoke it after notebook rejection, allowing complete same-ID retry. The new atomic quota/retry test passes in both browsers. Existing S0 default transfer behavior remains intact.
- One formatting command included `.gitignore`, which has no inferred Prettier parser. It formatted the supported files but exited with that parser error. The final repository formatting check is recorded below.

## Commands and their purposes

| Command/operation                                                         | Purpose                                                                                                                               |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `cat`, `rg --files`, `rg`, `git status`, dependency/config reads          | Inspect existing packages, manifests, decisions, records and experiment boundaries before selecting integration.                      |
| Official Chrome messaging/tabs and pdf-lib documentation reads            | Verify JSON messaging, narrow host-tab discovery and client-side image/vector drawing APIs; links in ADR-004.                         |
| `pnpm install --offline --no-frozen-lockfile`; `CI=true pnpm install ...` | Attempt workspace linking, then restore/install pinned dependencies with approved network access after incomplete offline cache.      |
| `pnpm test`; `pnpm typecheck`; `pnpm build`                               | Validate all existing/new units and compile all preserved and combined experiments.                                                   |
| `pnpm --filter @picknote/combined-feasibility build:extension:test`       | Generate the ignored fixture-only extension, also automated by the combined Playwright configuration.                                 |
| `pnpm test:combined:browser`; Brave variant                               | Exercise capture-to-PDF workflow, failures and persistence using isolated profiles/local fixtures.                                    |
| `pnpm test:browser`; `pnpm test:s1:browser`; both S2 variants             | Verify independent experiments after shared transfer and optional S2 hook changes.                                                    |
| `pnpm lan`; app bundle metadata read                                      | Discover current private interface and record controlled-run Brave version, without assuming it identifies earlier physical sessions. |
| `pnpm dev:combined:lan`; CA-validated Node HTTPS/WSS probes               | Check the physical launcher, selected listeners, canonical pairing configuration and TLS/WSS without changing trust settings.         |
| Headless Chromium navigation to built HTTPS host                          | Confirm compiled app loads as a secure context and connects signaling with normal certificate checks.                                 |
| `lsof` / targeted `kill -TERM` of the smoke-test PID                      | Verify and stop only the test server started here, leaving other experiment services untouched.                                       |
| Prettier write/check; `git check-ignore`                                  | Verify readable source/docs and ignored generated output/certificates.                                                                |

## Remaining acceptance criteria

The user has now confirmed actual YouTube first-slide delivery to Samsung and basic ink over the image/blank area. Corrected multi-slide navigation, detailed S Pen/alignment/palm cases, ten physical frames, storage refresh/durability, Samsung PDF download/viewer quality and under-one-second ordinary Wi-Fi performance remain pending in [the physical checklist](COMBINED-PHYSICAL-CHECKLIST.md). Also pending: real permission-menu modes in Brave/Chrome for localhost and YouTube, actual activeTab-authorized toolbar fallback, worker idle/wake, real mid-transfer network failure/session expiry, repeated/large/long-session capture/memory and unsupported/protected media behavior. Existing S0/S1/S2 detailed acceptance gaps are preserved. No combined pass is inferred from automation or from individual milestone successes.
