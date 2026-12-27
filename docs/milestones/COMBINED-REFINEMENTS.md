# Combined feasibility v0.1.1 refinements

Date: **2026-12-27**. Status: **implemented; ready for focused physical retesting**. S3 is not started. All pre-existing uncommitted work is preserved; no dependency installation, commit, push, notebook migration/deletion or TLS bypass was performed.

The user reported **all 11 combined physical retests passed** on MacBook Brave and Samsung: pairing/WebRTC, multiple YouTube captures and tablet reception, navigation, S Pen handwriting, previous annotations, refresh recovery, and PDF export/download. That is acceptance of the earlier combined workflow, not a physical pass for these new refinements. Extended reliability, iPad/hotspot, suspension/network interruption, permission/idle-worker matrices and measured physical pen latency remain unverified.

## Implemented refinements

- **Capture widget:** initially collapsed PickNote button; explicit expansion for Pick frame/History; a separate drag handle works in both states; normalized position remembered in bounded, validated localStorage; placement clamped within the visible video/viewport on normal, theatre and player-fullscreen layouts. Dragging suppresses accidental clicks; arrow keys can move the handle. Capture shows compact confirmation/error feedback. Large history/preview renders only when requested; capture does not open it. Direct extraction still reads video pixels and the screenshot fallback hides PickNote before capture. Existing capture/history resource limits remain.
- **Handwriting:** preserve Canvas 2D, pressure/smoothing and editor/PDF world coordinates. Reusable `packages/handwriting/src/renderer.ts` separates background, committed ink and active ink into three bounded layers. Active frames draw only new segments; stroke completion composites active ink into committed ink. View/history changes still replay committed strokes. RAF work is requested on demand rather than running an idle draw loop. Coalesced input remains supported, with one layout read per batch. Active ink remains outside React's render cycle. Saving waits for a quiet period and does not start while the pen is down; PDF export retains its explicit save barrier.
- **Optional diagnostics:** open **Ink timings · software only** on the tablet. It samples pointer batches, rendering, event-to-Canvas submission, replay and save completion, retaining at most 240 samples per metric. The display updates once per second without a React render per pointer event. Closing it disables sampling. It is not physical pen-to-display instrumentation.

The identified main cost was full background/committed-stroke replay on every ink update. Page cloning/persistence also occupies the main thread. Coalesced events and drawing outside React already existed, and smoothing had no deliberate wait; these were not replaced. Incoming-capture handling and storage validation were preserved.

## Corrected equivalent-workload profile

`scripts/profile-combined-ink.mjs` runs in a disposable Chromium context with normal certificate validation and generated images. No user browser profile or notebook is opened. Both runs use Chromium **160.0.8195.19**, viewport **1280×800**, DPR **2**, identical canvas space with optional diagnostics hidden, **90 CDP pen moves**, and one synthetic capture received while writing. Cases contain **1 or 10 pages**, each with **1,000 strokes × 50 points** (50,000 points per page; 500,000 across the larger book). The baseline substitutes the preserved `InkSurface.tsx` from commit `1440388` only in this isolated browser; the running prototype and working tree are not reverted.

**Profiler fix:** its previous baseline routing fulfilled the top-level HTTPS document as well as assets, and signaling failed in that harness. Keeping the real document/config/TLS requests and substituting only the baseline JavaScript restored WSS, approval and WebRTC on the **first focused attempt**. No production/prototype connectivity change was made. A specific Chromium network-policy error was not retained, so a more detailed browser-policy cause is not claimed.

An independent native RAF monitor now counts callback gaps **only while the pen is down**. Renderer inactivity and post-lift save pauses are excluded from missed-callback estimates. The initial before/after dropped-frame estimates were invalid and are superseded by measurement version **2** below. These are software callback/Canvas command submission times; GPU completion, compositor scanout and actual S Pen latency are not measured.

| Metric (ms unless stated)                                  | 1 page: before → after    | 10 pages: before → after  |
| ---------------------------------------------------------- | ------------------------- | ------------------------- |
| Drawing frame median / p95                                 | 12.2 / 12.9 → <0.1 / 0.1  | 12.3 / 12.6 → <0.1 / 0.1  |
| Event-handler observation → Canvas submission median / p95 | 12.2 / 12.8 → 0.3 / 0.4   | 12.3 / 12.7 → 0.3 / 0.4   |
| Full replay median / p95                                   | 22.2 / 27.3 → 18.0 / 26.8 | 12.7 / 20.7 → 15.4 / 25.3 |
| Drawing frames over 16.67 ms                               | 1/92 → 0/91               | 1/92 → 0/91               |
| Active-pen RAF gaps >25 ms / estimated missed callbacks    | 0 / 0 → 0 / 0             | 0 / 0 → 0 / 0             |
| Synchronous clone, one sample                              | 9.1 → 25.6                | 9.1 → 27.8                |
| IndexedDB put call maximum (4 calls)                       | 3.7 → 4.7                 | 3.6 → 4.7                 |
| Ink clone-start → IDB commit, one save                     | 30.2 → 38.4               | 33.6 → 44.4               |
| Save-start delay after pen lift                            | 0.5 → 185.3               | 0.4 → 182.2               |
| Concurrent synthetic capture confirmation, one capture     | 30.1 → 34.6               | 60.2 → 28.3               |

Drawing statistics contain 90 move-to-submission observations and 91–92 paint callbacks per case; full replay has only 6–7 load/zoom samples. The independent monitor observed 169–179 active-pen frame intervals per case. No >50 ms long tasks were observed in these trials. This is one bounded trial per workload, not a stable hardware performance distribution or a physical Wi-Fi benchmark. CDP timing and Canvas timer resolution affect the scheduling result; a reported zero-duration median means below the timer's resolution.

**Interpretation:** incremental drawing creates substantial headroom under a 16.67 ms software frame budget. Full replay still exceeds that budget in some load/zoom cases. Persistence was **not made cheaper**: cloning and clone-to-commit costs increased in this run. The optimization defers that work until after writing pauses; Saved confirmation was approximately 224–227 ms after lift here, including the intentional debounce. Keep waiting for Saved before refreshing or switching away. Snapshots, validation, page loading and GPU/memory costs remain limitations; no universal 60 Hz or physical smoothness claim is made. Three raster layers add memory, with roughly 4M pixels per layer plus browser/GPU copies and decoded images.

Raw measurement-version-2 JSON remains ignored at `test-results-combined/ink-before.json` and `ink-after.json`. To reproduce against a running trusted combined server:

```sh
node scripts/profile-combined-ink.mjs before
node scripts/profile-combined-ink.mjs after
```

## Validation evidence

Previously completed refinement validation, preserved without rerunning full suites:

- `pnpm test`: **63/63 PASS**, 15 files, including three layered-renderer/timing tests.
- `pnpm typecheck` and root `pnpm build`: **PASS**. The existing large-entry bundle advisory remains.
- Combined scenarios: **17/17 PASS Chromium** (40.7 s), **17/17 PASS Brave** (52.0 s), including receive-during-stroke, ten-page navigation, pressure/coalesced events, undo/redo, storage failures/refresh, actual downloads and rendered/vector PDF checks.
- Shared S2 capture scenarios: **12/12 PASS Chromium** (17.5 s), **12/12 PASS Brave** (18.9 s), including clean-pixel comparison and hidden-widget screenshot fallback.

The final focused run passed **2/2 Chromium** (6.7 s) and **2/2 Brave** (7.3 s), covering the latest widget storage-length validation and feedback wording: dragging collapsed/expanded, position persistence, oversized saved-position rejection, theatre/fullscreen clamping, explicit-only preview, successful transfer and missing-peer failure/retry. Results are recorded in the current combined test-results file and summarized in COMBINED-TEST-RESULTS. Earlier full-suite summaries are retained as ignored `full-suite-results.json` and `full-suite-brave-results.json`. No physical acceptance is inferred from these desktop browser tests.

Final handoff checks: fresh `pnpm typecheck`, `pnpm build:combined`, benchmark-script syntax check and `git diff --check` **PASS**. The generated extension manifest is **0.1.1**. `pnpm dev:combined:lan` reports READY on localhost/current private LAN with the existing CA, and the server is left running for physical testing.

## Rebuild, reload and focused physical retest

```sh
cd /Users/debajitroul/PickNote
pnpm build:combined
pnpm dev:combined:lan
```

Stop an existing combined server with Ctrl+C in its terminal before restarting. Laptop: **https://localhost:5190/**. Current tablet base: **https://192.168.1.34:5190/**; the launcher prints the current address and the QR supplies session credentials. Existing CA trust is reused. Never clear site data; older notes remain tied to their original origin/profile.

1. Wait for Saved on Samsung. In MacBook Brave, reload **PickNote combined feasibility 0.1.1** at `brave://extensions`, using `/Users/debajitroul/PickNote/experiments/combined-feasibility/dist-extension`. No reinstall or broader permissions are required. Keep standalone S2 disabled. Refresh YouTube and the host app to replace old content scripts.
2. Keep one laptop host and one tablet editor. Create a fresh session, scan the QR into Samsung Chrome, Request to join, then Approve on the laptop. Confirm both peers connected.
3. Drag the collapsed button and expanded controls. Refresh/change lecture and test theatre/fullscreen. Confirm position persists/clamps, dragging never captures, and a capture never opens a large preview. Open History explicitly to inspect it.
4. Pick two distinct frames, including one while writing a continuous S Pen stroke. Confirm compact Saved feedback, page count/navigation, earlier ink and image/ink alignment. Compare short letters, long strokes, pressure, eraser, undo/redo and pan/zoom with the accepted build.
5. Optionally open Ink timings while writing; record displayed metrics and perceived stalls separately. Repeat with an existing larger notebook where practical. Do not treat software timings as measured physical latency.
6. Wait for Saved, refresh, verify recovery, then export/open the PDF and inspect all slides and image/blank-area ink. Use Download PDF if needed. Record device/browser versions, errors and remaining issues without pairing tokens.

Stop after this focused validation. Extended reliability remains pending, and beginning S3 still requires explicit approval.
