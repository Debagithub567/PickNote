# Combined feasibility test results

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
