# S0 feasibility test results

## Optional extra writing area follow-up — 2026-12-31

Added per-page On/Off layout and a remembered future-capture default. Existing/missing flags retain On. Hidden strokes/placements persist without migration; UI warnings guard hiding/PDF omission, and PDF clips each selected layout. No connection, signaling or reset synchronization changes. Focused unit **47/47**, new Chromium layout/PDF workflows **2/2**, existing image/lasso-zoom/reset workflows **3/3**, typecheck, combined rebuild and HTTPS restart **PASS**. No full-suite rerun. [Actual results, corrected assertions, limitations and physical retest](COMBINED-TEST-RESULTS.md#optional-extra-writing-area--2026-12-31). User-approved lasso **13/13** remains recorded; new layout, Reset and extension activation await physical acceptance. No S3, commit or push.

## Extension activation follow-up — 2026-12-31

On-demand widget visibility is limited to shared extension scripts/build metadata and regression tests. No S0 signaling, notebook storage, handwriting, connection or Reset implementation changes. Unit **103/103**, shared S2 Chromium **12/12**, focused combined widget/lasso/reset **7/7**, real reset server-restart **1/1**, typecheck/build/formatting **PASS**. Rebuilt extension **0.1.2** and restarted the existing HTTPS app for physical testing. [Actual commands, corrections, reload instructions and pending hardware checks](COMBINED-TEST-RESULTS.md). User-reported lasso **13/13 physically approved**; Reset and new activation behavior await physical approval. No S3, commit or push.

## Reset Notebook follow-up — 2026-12-30

The user approves **13/13 lasso physical tests**. Reset Notebook adds explicit counted confirmation, export failure protection, atomic notebook-only deletion and persisted capture-generation barriers over the existing WebRTC control channel, preserving settings and pairing. No S0 signaling/image-transport change. Final unit **100/100**, combined Chromium **29/29**, focused Brave reset/lasso **5/5**, real server restart/reset persistence **1/1**, typecheck and root build **PASS**. [Full results and final startup evidence](COMBINED-TEST-RESULTS.md); [reset limitations and physical retest](../RESET-NOTEBOOK.md). Reset and existing deferred hardware/network checks remain pending. No S3, commit or push.

## Lasso physical approval — 2026-12-30

The user reports **all 13 lasso physical acceptance tests passed**. Lasso selection/editing and the previously approved notebook functionality are now the baseline to preserve. Device/browser versions and measured latency were not supplied; no extra hardware matrix result is inferred. Reset Notebook is separately authorized and awaits physical approval. No S3, commit or push.

## Combined handwriting lasso — 2026-12-30

No S0 protocol/connectivity change. The authorized combined editor adds whole-stroke geometric lasso selection, bounded move/resize/copy/cut/paste/duplicate/delete and per-page undo/redo across navigation, preserving existing storage/PDF compatibility. Final unit tests **97/97**, standalone S1 browser checks **7/7**, full combined Chromium **26/26**, final Brave lasso **2/2**, typecheck and root build **PASS**. [Complete actual browser results and HTTPS startup evidence](COMBINED-TEST-RESULTS.md); [implementation, limits and Samsung physical retest](../LASSO-SELECTION.md). Lasso hardware quality and previously deferred S0 hardware checks remain pending. No S3, storage deletion, commit, push or public deployment.

## Personal-use checkpoint — 2026-12-29

User-reported **10/10 latest physical acceptance tests PASS**, including updated S Pen handwriting and Ruled/Blank backgrounds. Minor handwriting refinement deferred. Preserve the approved baseline; new explicit image move/resize mode awaits physical approval and never moves page-anchored ink. Mac command launchers and safe editable backup/recovery are added. Focused **27/27 unit, 5/5 Chromium, 3/3 Brave PASS**, typecheck/build and concurrent-start/stop smoke PASS. No full suite, storage deletion, S3, cross-network support or public deployment. See [checkpoint evidence and limitations](COMBINED-TEST-RESULTS.md) and [daily workflow](../DAILY-USE.md). Existing extended hardware checks remain deferred.

## User-approved personal-study baseline — 2026-12-29

The user reports **all 10 latest physical acceptance tests passed**, including the updated S Pen handwriting and per-page Ruled/Blank backgrounds. Earlier delivery, recovery, annotations, compact widget and unrestricted dragging remain approved. This is user-reported physical acceptance, not inferred from automation. Minor handwriting refinement is deferred. Freeze this baseline; new image placement is separately awaiting physical approval. Existing extended reliability/device/network limitations remain unverified. S3 and public deployment remain out of scope.

## Samsung ink and page-paper follow-up — 2026-12-28

The user physically accepts delivery, recovery, annotations and compact/free-drag widget fixes; preserve them. New handwriting/paper changes address confirmed per-sample filtering, pressure-zero fallback, disconnected segment/cap geometry, fractional coordinate conversion and diagnostics layout/save scheduling weaknesses. New strokes use bounded time/speed-adaptive filtering and continuous interpolation; legacy ink retains original points/rendering. Per-page Ruled/Blank is validated and persisted without migration/deletion, with matching PDF paper. Focused unit tests **24/24 PASS**, typecheck and combined build **PASS**; focused browser evidence and final statuses are recorded in [combined results](COMBINED-TEST-RESULTS.md). Physical S Pen feel, accurate small writing and new paper/export behavior require retest; desktop tests do not establish Samsung Notes-level quality. Existing S0 deferred hardware checks remain unchanged. No connectivity redesign, full-suite benchmark, S3, commit, push or deployment.

## Compact viewport widget follow-up — 2026-12-28

Preserved the duplicate-host delivery hotfix; restricted this follow-up to widget layout, viewport dragging and focused regressions. Collapsed widget contains only handle/PickNote/arrow; feedback details, previews and diagnostic JSON require explicit expansion. Fixed dragging is independent of video geometry, persists position and clamps to the visual viewport including fullscreen. Precise CSS zoom measurement fixes a test-discovered fractional-width fullscreen edge error. Focused delivery/notebook unit tests **13/13 PASS**; final combined Chromium **3/3 PASS**, Brave **4/4 PASS**, shared capture Chromium **2/2 PASS**; typecheck and combined app/extension build **PASS**. Chromium receive-during-stroke also passed before the clamp correction. HTTPS launcher restored using the original CA/origins. [Evidence, commands and reload/retest instructions](COMBINED-TEST-RESULTS.md). Physical widget and delivery retest remains pending; deferred hardware checks remain unchanged. No full suite, storage deletion, S3, commit or push.

## Combined delivery hotfix — 2026-12-28

Confirmed duplicate localhost host tabs caused extension discovery to reject new captures before WebRTC despite connected peers. Added bounded/correlated ready-host discovery, bridge reinjection and wrapping delivery errors. Original-code browser regression reproduced the complete error. Focused bridge/notebook unit tests **13/13 PASS**, typecheck and root build **PASS**. Focused browser checks **5/5 Chromium and 5/5 Brave PASS**, including saved notebook/ink surviving actual server stop/start and fresh pairing with two new captures; see [full evidence, commands and physical retest](COMBINED-TEST-RESULTS.md). No S0 protocol or notebook storage changes; no storage deletion, commit, push or S3. Samsung hardware retest and previously deferred physical checks remain pending. Initial broad unit invocation encountered sandbox listener EPERM; only focused validation was repeated.

## Combined refinement handoff — 2026-12-27

The user reports all 11 basic combined physical retests passed; previously deferred extended S0 hardware checks remain unverified. Widget/layered-ink refinements are ready for a separate physical retest. The remaining isolated-profiler WSS issue was fixed solely in the benchmark harness, with no S0/shared connectivity runtime or protocol changes. Preserved refinement validation: 63/63 unit tests, typecheck/root build, combined 17/17 in Chromium and Brave, and shared S2 12/12 in both. Final focused widget/error checks pass 2/2 per browser. These existing full-suite results were not rerun during this handoff; the new corrected benchmark and focused browser checks add no physical compatibility claim. See [refinements and limitations](COMBINED-REFINEMENTS.md).

## Combined pairing-visibility preservation check — 2026-12-27

The combined prototype now exposes tablet join and laptop approval above notebook/QR content, explains online-but-idle pairing, validates join credentials and retains bounded startup/signaling diagnostics. No S0 runtime, shared signaling/transfer protocol, notebook schema or existing physical acceptance result changed. `pnpm test`: **60/60 PASS**; `pnpm typecheck` and root `pnpm build`: **PASS**; relevant combined Chromium browser suite: **15/15 PASS**, **31.5 s**, including approval-to-WebRTC-to-automatic-transfer and existing ink/persistence/PDF regressions. Independent S0/S1/S2 browser suites were not repeated for this combined-only patch. Samsung physical validation remains pending; no new hardware compatibility claim is made. See [combined results](COMBINED-TEST-RESULTS.md).

Date: **2026-12-13**. Overall S0 status: **CLOSED FOR PROGRESSION by explicit user approval; outstanding acceptance deferred**. This is not a complete physical-matrix PASS.

The user reports successful physical MacBook → Samsung tablet/S Pen testing: trusted LAN HTTPS, QR pairing, signaling online, peer connected, and successful image transfer. OS/browser versions, payload digest, physical latency and throughput were not supplied. S1 is explicitly authorized. iPad, hotspot, Wi-Fi interruption, suspension, repeated/large transfers and other unperformed acceptance checks remain deferred.

## Completed substeps

| Substep                     | Result                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| S0.1 Environment inspection | Completed; empty Git repo, macOS 26.0.1 arm64, Node 22.23.2, npm 10.9.8, pnpm 10.17.1, Git 2.50.1         |
| S0.2 Repository foundation  | Completed; five workspace packages, locked compatible dependencies, root scripts                          |
| S0.3 Communication protocol | Completed; strict versioned schemas and binary framing                                                    |
| S0.4 Signaling              | Completed and socket-tested; temporary approval sessions, isolation, expiry, limits and cleanup           |
| S0.5 Host/tablet UI         | Completed; QR/manual link, approval, samples, image display, commands and diagnostics                     |
| S0.6 Physical access        | User reports trusted LAN HTTPS access and successful Samsung pairing/image receipt                        |
| S0.7 WebRTC                 | Completed and Chromium-tested; reliable ordered channel, early ICE, lifecycle and route stats             |
| S0.8 Image transfer         | Completed and tested; exact PNG/JPEG, bounded framing, backpressure, digest, acknowledgements and cleanup |
| S0.9 Commands               | Completed and tested; tablet capture request/sample response, acknowledgements and ping/pong              |
| S0.10 Recovery              | Controlled automated cases passed; physical network interruption and sleep/wake **pending**               |
| S0.11 Tests                 | Automated suite completed; 100 consecutive transfers passed; required physical matrix **pending**         |

## Physical-access fix follow-up

The user attempted Samsung access using the generated HTTP LAN URL and reported connection refused. Investigation confirmed the dev launcher ignored --host flags, Vite remained loopback-only, and the QR guessed HTTP :5173 independently of any HTTPS service. This is now fixed with `pnpm dev:lan`, canonical HTTPS pairing config, certificate setup, exact WSS origins and a trusted HTTPS/WSS probe. **Current regression results: 28 unit/socket tests and 7 Chromium scenarios pass**, plus test:lan, typecheck/build and format check. Actual listeners are private-IP HTTPS :5173 and loopback signaling :8787. See [full diagnosis, files, commands and evidence](S0-LAN-FIX.md).

The original performance measurements below are retained from the earlier run; no physical performance result has been fabricated. The user subsequently confirmed trusted LAN HTTPS and physical Samsung pairing/image receipt. Original software results below describe that earlier baseline, not the expanded current suite.

## Automated validation (original baseline)

- **21 unit/socket tests pass** across six files: session creation, random token separation, expiry, approval/rejection, unauthorized access and role routing, session isolation, malformed/versioned messages, duplicate IDs, pending approval timeout, foreign Origin rejection, size/rate limits, binary framing, exact reassembly/digest, corruption detection, duplicate chunks/completed transfers, interrupted-transfer timeout and cleanup, image headers, negotiated message size, stalled backpressure, command acknowledgements/latency/timeouts, lifecycle transitions, queued early ICE and bounded reconnect/renegotiation attempts.
- **5 Chromium integration scenarios pass**: approved pairing and independent received-Blob digest/PNG decode; capture/ping/test message and signaling/channel/tablet-refresh recovery/termination; 100 sequential images; JPEG + large PNG + forced mid-transfer closure and resend; browser-offline simulation and host refresh.
- Type checking, production Vite build, and formatting check pass. The signaling service runs as TypeScript with tsx; build typechecks its source and builds the feasibility web app, not a production server bundle.
- Browser: Playwright 1.66.0, Chromium 160.0.8195.19, headless with Chromium sandbox enabled; two isolated browser contexts on one macOS machine, no STUN/TURN. This is not Desktop Chrome installed on physical hardware. Localhost uses the browser secure-context exception; trusted LAN HTTPS is not exercised.
- Local dev supervisor startup and shutdown checked; both 5173 and 8787 released after shutdown. Fresh-start Playwright validation starts both services automatically on loopback. No public service was exposed.

## Measured performance

These are real **same-Mac controlled measurements**, retained in [S0-MEASUREMENTS.json](S0-MEASUREMENTS.json) from the recorded measurement run. Browser automation approves promptly; it does not measure human QR scanning/approval delay. Sender timing excludes source read and initial hash, and ends after receiver integrity acknowledgement. Receiver timing excludes image rendering. See [metric definitions](S0-FEASIBILITY.md#transfer-measurement-and-resource-rules).

| Metric                                             | Measured result                                            | Target interpretation                                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Initial page-open → approved connected peer        | 239 ms                                                     | Under 10 s in automated local harness; physical target unmeasured                                           |
| 1920×1080 PNG size / payload bytes                 | 307,200 bytes (300 KiB; slightly more than decimal 300 KB) | Included reproducible sample                                                                                |
| Binary framed bytes                                | 308,112 bytes                                              | 19 chunks including 48-byte headers; excludes JSON/network overhead                                         |
| Initial sender ack duration / effective throughput | 24.0 ms / 102.4 Mbps                                       | Under 1 s in this local harness                                                                             |
| Initial receiver duration / throughput             | 22.0 ms / 111.71 Mbps                                      | Same-Mac only                                                                                               |
| 100 consecutive PNGs                               | 100/100 successful; 30,720,000 payload bytes               | Exact digest for every transfer; 100 distinct transfer IDs                                                  |
| 100-image sender min / median / p95 / max          | 11.6 / 21.2 / 22.9 / 24.8 ms                               | All 100 under 1 s in local harness                                                                          |
| 100-image receiver median / p95                    | 20.5 / 22.2 ms                                             | Same-Mac only                                                                                               |
| 100-image wall time                                | 8,483 ms                                                   | Includes Playwright/UI/counter checks, not just wire transfer                                               |
| Ping round trip                                    | 14.60 ms                                                   | Bidirectional command path works locally                                                                    |
| Capture-request acknowledgement RTT                | 15.00 ms                                                   | Ack is separate from subsequent image completion                                                            |
| DataChannel close → automatic reconnect            | 824 ms                                                     | Controlled closure; not radio interruption                                                                  |
| Tablet refresh → reconnected                       | 61 ms                                                      | Same-tab resume within grace, in this run                                                                   |
| Browser-offline simulation → resume                | 3,833 ms                                                   | Includes 2 s simulated outage and retries; does not turn off physical Wi-Fi                                 |
| JPEG, 1920×1080                                    | 1,712,444 bytes; 95.8 ms; 143.00 Mbps; exact digest        | Format coverage                                                                                             |
| Large PNG, 1920×1080                               | 7,134,829 bytes; 4,122.6 ms; 13.85 Mbps; exact digest      | No 1-second target was specified for this larger image; backpressure/transport variability affects duration |
| Selected candidate route                           | direct (host / host)                                       | Same-machine route only; no NAT/TURN claim                                                                  |

Fixture SHA-256: `b21a394da566f73e7033046cad199c715e71644ebac440a60e804b6ce999b86e`. The PNG contains valid ancillary padding for an exact 300 KiB fixture; it is not a representative lecture-compression benchmark. No stated target was missed within the automated 300 KiB harness; all physical-network performance targets remain unverified. No paid API, account, database or tablet installation was used by the automated experiment. Physical certificate setup can require explicit trust configuration.

## Physical test results

| Required test                                        | Result                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Physical desktop Chrome + iPad Safari                | NOT RUN                                                                                    |
| Physical desktop Chrome + Samsung browser            | User reports successful HTTPS, QR, signaling, peer and image receipt; versions unspecified |
| LAN tablet reachability, pairing and image receipt   | User-reported success; exact digest not supplied                                           |
| Trusted HTTPS on Samsung / iPad                      | Samsung user-reported success / iPad NOT RUN                                               |
| Mobile hotspot on each tablet                        | NOT RUN                                                                                    |
| Actual temporary Wi-Fi interruption                  | NOT RUN                                                                                    |
| Tablet sleep/wake and browser suspension             | NOT RUN                                                                                    |
| Physical page refresh and large/interrupted transfer | NOT RUN                                                                                    |

Outstanding physical checks in [S0-PHYSICAL-CHECKLIST.md](S0-PHYSICAL-CHECKLIST.md) are explicitly deferred by the user; they are not prerequisites for the authorized S1 experiment. They remain required before claiming complete S0 physical acceptance.

## Reproduce the demonstration

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm test
pnpm typecheck
pnpm build
pnpm format:check
pnpm test:browser
# Manual same-Mac UI:
pnpm dev
# Open http://localhost:5173
```

For the real laptop/tablet demonstration, use the [trusted HTTPS/LAN commands](S0-FEASIBILITY.md#local-access-and-trusted-https-s06), then: host creates session → tablet opens reachable QR/link → requests join → host approves → peer connected → host sends sample → both verify exact digest → tablet sends capture request → another image arrives → interrupt and recover → resend if a transfer was interrupted. QR uses current LAN configuration, never a hardcoded or tablet-local localhost address. Playwright automatically reproduces this flow using two same-Mac contexts and deliberately substitutes localhost for secure-context testing; it does not satisfy the two-physical-device gate.

## Failures encountered and resolved

- Restricted sandbox networking stalled the first registry query/socket run. Registry and local-loopback tests were then run through approved escalations. Test startup now rejects socket-listen errors explicitly.
- First signaling cleanup test raced client and server close events. It now waits for server-observed state before advancing the test clock.
- Initial UI message-body and ICE optional-field TypeScript errors were corrected; final typecheck passes.
- The socket-retry test initially compared a URL object to a string; corrected to compare the serialized URL.
- Formatting caught the final appended browser test; corrected and checked again.
- pnpm blocked esbuild's install script. No global enablement was needed: actual tsx/Vitest/Vite execution and builds passed with installed platform binaries.
- Previously cached browser builds did not match Playwright; matching Chromium was downloaded and used. Trusted HTTPS certificate setup remains intentionally unperformed because mkcert is absent and tablet trust requires user action.

## Remaining risks and architectural recommendations

Keep WebRTC + minimal signaling provisionally; do not promote it to production solely from these results. Complete the physical matrix first, especially iPad suspension/CA trust and Samsung browser behavior. Measure real LAN/hotspot latency, memory and battery under repeated large transfers. Evaluate self-hosted TURN on restrictive networks; default empty ICE servers cannot guarantee reachability. Design durable offline delivery/resume semantics and better pairing onboarding before production; current in-memory state, 10-minute expiry and 30-second grace deliberately lose continuity. Assess separate channels or prioritization for commands during image traffic; a single ordered stream may block them. Add explicit negotiation generations and broader race/stress coverage; bounded local dedupe is not durable idempotency. Review security, Origin limits, role-secret lifecycle, device clock skew and user-facing errors for production.

No remote push, public deployment or production compatibility claim has been made. User approval now permits isolated S1 work.

## Capture-control investigation (2026-12-13)

The user did not see a capture request option on the physical tablet. Inspection of `experiments/S0-connectivity/web/src/App.tsx` shows that the tablet role is selected by `session` in the pairing URL hash, and its section already renders **Capture request**, disabled until the peer is ready. The host section does not render that control. The existing browser regression explicitly exercises capture and capture after refresh. There is no evident missing callback or trivial wiring defect. The exact physical cause is unresolved: URL/role, stale served content or viewport state would need physical reproduction; none is established as the cause. No speculative S0 UI change was made. Physical diagnosis and remote capture UX are deferred to S10 remote study controls; S0 capture returns the selected sample image, not live screen capture.

Validation commands for closure: `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm test:browser`. Final results are recorded below.

## S0 closure regression validation (2026-12-13)

`pnpm test`: **36/36** pass across the repository (28 existing S0 tests and 8 S1 model tests). `pnpm typecheck` and `pnpm build`: **PASS**, including preserved S0. `pnpm test:browser`: **7/7 PASS**, 24.9 seconds, including tablet Capture request, capture after refresh, exact 100-transfer integrity and recovery. The first overlapping S0/S1 browser run hit a shared trace-output-directory collision; S1 output was isolated and this full S0 rerun passed. No S0 communication behavior changed. S0's ad hoc Vite environment declaration was converted to standard Vite client types for shared root typechecking.

User-reported physical Samsung results remain distinct from these automated regressions. Remaining physical integrity/performance, iPad, hotspot, suspension/interruption and capture-visibility diagnosis are deferred, not passed. S0 is closed for authorized progression, not certified as a complete acceptance-matrix PASS.

Repository `pnpm format:check`: **PASS**. Certificates, generated builds, node_modules and both browser artifact directories were verified ignored.

## S2 preservation regression (2026-12-13)

Preserved S0 browser suite: **7/7 PASS**, 27.6 seconds, including 100 image transfers and capture/recovery commands. Full repository tests: **42/42 PASS**, including the unchanged S0 unit/socket cases. Root typecheck/build pass. No S0 runtime source or protocol changed; this is regression evidence, not an additional physical hardware claim.

## S2 permission-patch preservation regression (2026-12-13)

S0 browser suite **7/7 PASS**, 25.9 s; full repository unit/socket suite **52/52 PASS** across 12 files. Root typecheck/build pass. S0 runtime and communication protocol remain unchanged; these are automated regressions, not additional physical compatibility evidence. S2's reported Brave/YouTube result and permission investigation are recorded separately.

## Combined feasibility preservation regression (2026-12-14)

User-authorized combined integration adds backward-compatible optional capture IDs, received verification timing and downstream-save retry cache invalidation to the shared transfer layer. Independent S0 runtime/UI and its earlier acceptance records are preserved. Full repository units **60/60 PASS** across 14 files; root typecheck/build **PASS**; independent S0 browser suite **7/7 PASS**, 26.7 s. This is automated preservation evidence, not a new physical compatibility result. See [combined results](COMBINED-TEST-RESULTS.md); all remaining hardware checks above remain pending/deferred.

## Combined tablet UI/PDF preservation check (2026-12-14)

The follow-up changes combined tablet layout/editor export flushing and optional PDF generation progress only. S0 runtime, transfer/signaling logic and schemas are unchanged. Its browser suite passes **7/7**, 26.6 s; full repository units **60/60** pass. Typecheck/build pass; remaining S0 physical acceptance records are preserved, with no new hardware claim. See [combined physical fixes](COMBINED-PHYSICAL-FIXES.md).
