# Combined feasibility test results

## Reset Notebook — 2026-12-30

Implemented as a separate change above the user-approved 13/13 lasso baseline. [Behavior, storage/queue barriers, limits and physical retest](../RESET-NOTEBOOK.md). Toolbar reset requires a native modal confirmation with the settled page count and Export PDF & Reset / Reset Without Exporting / Cancel. Export/save failure prevents deletion; an aborted reset transaction preserves pages. Successful reset atomically replaces the default IndexedDB notebook and clears all page/image/ink/placement data, selections, clipboard, bounded histories and notices. Settings and the live paired connection remain intact; the next capture becomes Page 1.

Persisted capture generations, initial channel synchronization, a reset acknowledgement, host queue generation snapshots and same-laptop timestamp barriers reject stale saves, descriptors, queued captures and old extension payloads. Partial descriptors are invalidated; no image bytes use signaling. Normal reconnect still reads notes. The existing signaling server's in-memory pairing sessions require fresh pairing after an actual server restart; reset itself does not.

Validation:

- `pnpm test`: **100/100 PASS**, 20 files, including new validated state/acknowledgement checks and bounded outstanding-wait cleanup.
- `pnpm typecheck`, root `pnpm build`, changed-file formatting and `git diff --check`: **PASS**. Existing bundle-size advisory remains (combined JS 844.75 kB / 307.26 kB gzip).
- `pnpm test:combined:browser`: **29/29 PASS (1.8m)**. Includes all approved lasso/ink/image/paper/backup/PDF regressions and three new reset cases: multi-page count and cancel; export failure and failed book-write rollback; real rendered PDF before reset; unchanged settings/connected peers; empty editor, cleared clipboard/history/placement; subsequent capture Page 1; held host queue and stale payload rejection; refresh and ordinary reconnection; serialized pending saves/captures and persisted epoch with stale save/replay rejection after reopening storage.
- `env COMBINED_RESTART_TEST=1 pnpm exec playwright test --config playwright.combined.config.ts -g 'reset without export'`: **1/1 PASS (6.4s)** with an actual local server stop/start and the existing fresh-pairing procedure. Deleted pages stay absent; fresh capture/ink persists through another normal refresh.

- `env COMBINED_BROWSER=brave pnpm exec playwright test --config playwright.combined.config.ts -g 'reset|lasso'`: **5/5 PASS (39.3s)**, including all three reset cases and the two approved lasso regression workflows. The stale-save store probe explicitly targets the deleted page ID on this final run.
- Rebuilt app restarted with the existing `personal-launcher.ts` on **https://localhost:5190/** and **https://192.168.1.34:5190/**. Both certificate-validating `/api/config` checks passed using the existing CA. The production asset `/assets/index-DHjtrbg3.js` contains both Reset Notebook and lasso. The server remains running for physical testing; health checks did not access/reset any personal notebook data.

Initial focused reset run exposed a first-capture/reconnect race before generation synchronization. Added immediate state exchange, bounded waits and reset acknowledgement; the corrected focused run passed **3/3 (10.0s)** and the final full run above passed. A subsequent stale-rejection assertion was updated to accept the more specific reset-barrier message. No earlier failed run is counted as a pass. Final Brave and HTTPS startup results are recorded above.

PDF success means generation and download request succeeded; browser APIs do not prove disk completion. The explicit PDF download fallback survives Export PDF & Reset. Reset physical acceptance remains pending; desktop automation makes no new Samsung compatibility claim. No S3, redesign, new dependency, commit or push.

## Lasso physical approval — 2026-12-30

The user reports **all 13 lasso physical acceptance tests passed**. Lasso selection/editing and the previously approved notebook functionality are now the baseline to preserve. Device/browser versions and measured latency were not supplied; no extra hardware matrix result is inferred. Reset Notebook is separately authorized and awaits physical approval. No S3, commit or push.

## Handwriting lasso — 2026-12-30

Implemented within the authorized combined experiment; Samsung physical acceptance pending. [Implementation, limits and exact physical retest](../LASSO-SELECTION.md). Dedicated lasso mode uses pressure-sensitive rendered geometry, whole-stroke selection, isolated previews, proportional corner resize, move, copy/cut/paste across pages, duplicate/delete/deselect and the existing save/PDF model. Tiny selections have a padded 48 CSS-pixel minimum box. Per-page undo/redo survives navigation, bounded to 30 shared past/future steps across up to 40 cached pages. No notebook migration, new dependency, connectivity change, S3, commit or push.

Final-code validation:

- `pnpm test`: **97/97 PASS**, 20 files, including **16 new selection tests and 3 history-cache tests**. Cases cover crossing/contained/partial strokes, concave/irregular boundaries, rendered curves/caps, dots, colour/pressure/width/relative geometry, clamping, proportional anchors, invalid input, immutable copies, all editing operations, independent cross-page undo/redo and shared history bounds.
- `pnpm typecheck`, root `pnpm build`, formatting and `git diff --check`: **PASS**. Builds include independent S0/S1/S2 and combined app/extension. Existing combined chunk-size advisory remains (838.68 kB minified / 305.63 kB gzip); no unrelated bundle work was added.
- `pnpm test:combined:browser`: **26/26 PASS (1.6m)** on the final application code. Includes full existing regressions for handwriting, image move/resize, Ruled/Blank backgrounds, delivery during writing, capture navigation, atomic storage failures, backup recovery and rendered/offline PDF. New lasso cases cover immutable preview storage, incoming capture during selection movement, move/resize, copy/cut/paste/duplicate/delete, undo/redo on both pages after navigation, refresh, actual transformed PDF pixels, DPR 2 zoom/pan, stylus-only/palm rejection, cancellation, and selecting/moving/undoing an individual dot.
- `pnpm test:s1:browser`: **7/7 PASS (14.7s)** after the final shared-history change; pressure/history/eraser, input modes, palm/two-finger navigation, offline recovery, invalid storage and 1,000-stroke workload.

- `env COMBINED_BROWSER=brave pnpm exec playwright test --config playwright.combined.config.ts -g 'lasso'`: **2/2 PASS (29.6s)** on the final code, including cross-page undo/redo, transformed PDF pixels, cancelled gestures and tiny-stroke movement. The full Brave suite was not run in this task.
- Rebuilt with `pnpm build` and relaunched using the existing `personal-launcher.ts` (`stop` before final testing, `start` after). The final app remains running at **https://localhost:5190/** and the existing **https://192.168.1.34:5190/** tablet origin. Read-only HTTPS smoke checks to both `/api/config` endpoints passed with the existing CA and normal certificate validation; the served production lasso asset is `/assets/index-Ctk0wn4n.js`. The smoke did not create a pairing session or read/write notebook data.

Earlier runs and corrections: initial sandbox unit invocation failed 8 listener tests with `EPERM`; all passed with local socket access. First full combined Chromium run passed 25/26: a stale test clicked the disabled host retry button after baseline ready-host discovery rejected an unpaired capture before the notebook host received it. Updated only that test to pair and capture again; the scenario passes in the final full run. Initial tiny-stroke Brave run passed 4/5 but read the box before its animation-frame paint; the test now waits for visibility. The subsequent focused Brave run passed 5/5 (39.2s), and Chromium lasso passed 2/2 (24.4s), before the final history-cache addition. Final Brave and startup evidence are recorded above.

No new physical pass is inferred. Existing 2026-12-29 acceptance remains the approved baseline; lasso and the previously separate image-placement changes require Samsung testing. Clipboard and undo are tab-session state and reset on refresh; saved strokes remain ordinary version-1 notebook data. Maximum-size selection performance on Samsung and existing extended hardware/network checks remain unverified.

## Personal-use checkpoint — 2026-12-29

The user approved all 10 latest physical tests, including handwriting and Ruled/Blank paper. Minor handwriting refinement is deferred. The approved baseline is committed separately from **new image placement, which awaits physical approval**. No S3, cross-network feature or public deployment.

New behavior: one aspect-locked slide object per fixed-size page, explicit Select/Move image mode, four resize handles, page-bounded drag, backward-compatible optional placement fields and atomic release-save. Pen/Eraser mode cannot move the image. Ink remains page-anchored; images cover rules and ink stays above images, in both canvas and PDF. Cancellation/save failure reverts the preview. Existing pages retain their default full-width image without migration.

Personal packaging: executable Start/Stop PickNote.command files reuse the existing app build/dependencies/extension/trusted CA and detect the assigned private Wi-Fi IP. Concurrent launch requests are serialized; control is a private bounded Unix socket. No arbitrary PID is killed. A changed LAN IP uses the same CA but creates a different tablet browser origin; no automatic migration/deletion. Editable JSON backup validates image integrity and supports atomic merge-only recovery, refusing conflicting IDs. PDF remains a reading copy.

Focused validation:

- `pnpm test packages/notebook/src packages/handwriting/src`: **27/27 PASS**. Backup-specific test additionally rerun after adding non-default placement/background/ink round-trip assertions: **PASS**.
- `pnpm typecheck`, `pnpm build:combined`, command-file `zsh -n`, `git diff --check`: **PASS**. Existing bundle-size advisory only. No full suite or performance benchmark.
- Chromium: **5/5 PASS (22.3s)** — image move/resize vs legacy default, unchanged annotations, Pen-mode isolation, refresh persistence, placed-image PDF pixels; editable backup to a separate clean browser context, duplicate-ID conflict refusal and durable recovery; approved pen/background behavior and delivery during writing.
- Brave: **3/3 PASS (16.9s)** — image placement/PDF, editable backup recovery/conflict refusal, approved continuous ink/dots/persistence.
- Launcher smoke on this Mac: invoked two simultaneous Start command scripts with browser opening suppressed; both reused **one PID** on localhost/private-LAN HTTPS listeners. Stop command closed both listeners. Startup/stop status and return codes passed. Final restart uses the regular launcher with browser opening enabled.

Focused browser command: `COMBINED_RESTART_TEST=1 pnpm exec playwright test --config playwright.combined.config.ts -g 'image placement uses|editable backup round|continuous pen input|page background defaults|receiving a page during a pen stroke'`; Brave selection uses `COMBINED_BROWSER=brave` with the first three scenarios. Generated profiles, downloads, runtime socket/logs, credentials and build outputs are ignored and not committed.

Daily workflow and safeguards: [Daily use](../DAILY-USE.md). Image movement semantics and physical retest: [Image placement](../IMAGE-PLACEMENT.md). Remaining limits: new image interaction and new backup downloads still need Samsung retest; unchanged 40-page/64MiB/point budgets, one editor, expiring pairing, LAN-origin/profile-bound storage, no offline reload/cloud sync. Extended device/network/latency reliability remains deferred. No fresh hardware compatibility claim comes from these browser tests.

## User-approved personal-study baseline — 2026-12-29

The user reports **all 10 latest physical acceptance tests passed**, including the updated S Pen handwriting and per-page Ruled/Blank backgrounds. Earlier delivery, recovery, annotations, compact widget and unrestricted dragging remain approved. This is user-reported physical acceptance, not inferred from automation. Minor handwriting refinement is deferred. Freeze this baseline; new image placement is separately awaiting physical approval. Existing extended reliability/device/network limitations remain unverified. S3 and public deployment remain out of scope.

## Samsung ink and page paper — 2026-12-28

**Physical baseline accepted by the user:** capture delivery, notebook recovery, existing annotations, compact widget and unrestricted dragging work correctly. Preserve that acceptance. **New handwriting quality remains pending physical approval.** No new Samsung Notes-equivalent quality or physical latency claim is made.

Confirmed software issues before the renderer change:

- The old position/pressure blend (`25% previous + 75% next`) was per sample, with no timestamps. Its spatial lag therefore depended on event spacing/sampling frequency. It could not adapt the noise/lag balance to slow versus fast writing.
- Coalesced samples were consumed without duplicate/order/finite checks or sample-gap diagnostics. Actual Samsung duplicate/order faults have not yet been measured; they are now observable rather than assumed to be the hardware cause.
- A zero pressure during pen movement fell back to 0.5, which could thicken a very light stroke abruptly. Pointer-up already held pressure, so this defect concerned movement/initial readings.
- Every point became an independent straight line and circle using the adjacent average pressure. Changing widths at joins and no continuous interpolation could produce beads/caps and angular centerlines.
- Opening diagnostics allowed its text height to grow during writing, changing surface layout. Timings started after event handling began, hiding queued-input delay. Autosave was scheduled just 180ms after a stroke, potentially doing notebook work between rapid pen strokes.

Implementation:

- `packages/handwriting/src/input.ts`: bounded, finite sample processing with timestamp order and exact duplicate rejection. Coalesced batches include the parent endpoint, sort by timestamp and cap at 256; clips are counted. Time-based speed-adaptive low-pass filtering follows the [1€ filter principle](https://gery.casiez.net/publications/CHI2012-casiez.pdf), with conservative 12Hz minimum cutoff, speed adaptation and maximum displacement of **0.65 CSS px**. Larger sharp turns bypass position smoothing; final endpoints are exact. Pressure uses a separate 16Hz filter, preserves light values and holds the last pressure on zero readings instead of jumping to medium pressure. This is a bounded 2D adaptation, not a claim of calibrated Samsung tuning. [Pointer Events sample semantics](https://www.w3.org/TR/pointerevents/#coalesced-events) informed the batch handling. Predicted/raw-update streams are not mixed in, avoiding double sampling or persisted speculative points.
- `curves.ts`, `renderer.ts`: new strokes use interpolating cubic curves with bounded control points, corner tangents and continuous pressure ribbons. Curves pass through their stored points without overshoot. Immutable curves stream into the ink layer; only the newest provisional curve is replaced on the active layer. Cancellation invalidates/replays the prefix; commit/replay/PDF share geometry. Existing strokes keep their exact points and original rendering because only new strokes carry `rendering: continuous-v1`. Three bounded canvases remain; no extra full-stroke replay per pointer event.
- `InkSurface.tsx`: coordinate conversion uses fractional layout dimensions from ResizeObserver and client rectangle scaling; DPR only affects backing resolution. Pen gestures freeze pan/zoom as before. Save debounce is now 650ms, canceled on pen-down; explicit export/background changes still flush immediately. An already-running asynchronous save can finish during writing and is counted. Diagnostics stay fixed-height and refresh after lift. Opt-in diagnostics include accepted/duplicate/order/invalid/clipped counts, sample gaps, event/oldest-coalesced age, filter displacement, frame/submission/save timings, DPR, canvas dimensions and view. These are software observations, not physical display latency.
- Page background: a single **Page background → Ruled / Blank** selector, disabled during strokes. Optional validated per-page background preserves legacy records as Ruled without migration/deletion. Updates use the existing serialized atomic store transaction and preserve image/hash/ink/coordinates. Canvas background changes do not reset ink/history/view. PDF includes the selected paper with identical image/vector coordinates; legacy ruled pages now also have ruled PDF paper.

Focused validation:

- `pnpm test packages/handwriting/src packages/notebook/src/notebook.test.ts`: **24/24 PASS**. Includes timestamp/duplicate/invalid inputs, pressure dropout, jitter reduction, 60/120/240Hz lag bounds, sharp turns/dots/endpoints, interpolation/overshoot/immutable prefixes, cancellation, background-only redraw, legacy/invalid paper validation and existing notebook/receipt/PDF logic.
- `pnpm typecheck`, `pnpm build:combined`, `git diff --check`: **PASS**. Existing bundle-size advisory only. No full-suite or desktop performance benchmark rerun.
- Chromium final focused run: **6/6 PASS (24.5s)**, including the final CSS-scaled coordinate and physical diagnostics changes.
- Brave: all **six focused scenarios passed across final runs**: five passed in the last six-case selection, then paper/PDF passed separately (5.4s). Initial exact-white / all-RGBA-zero assertions were too strict for visible output; corrected assertions check near-white within two levels, a separate ruled-line contrast, and visible alpha. No production privacy/security setting was changed. The test for scaled pen placement verifies the saved dot stays within one world unit of its expected coordinate.
- Browser scope: capture during active stroke; pen/eraser/undo/redo/finger separation; coalesced pressure and diagnostic/save behavior; per-page legacy ruled→blank→refresh→ruled with stable original image/hash/ink; rendered two-page PDF with blank/ruled samples; dots and refresh recovery; live-vs-replayed raster at DPR 1/2, fractional pan/zoom, and cancellation. Command: `COMBINED_RESTART_TEST=1 pnpm exec playwright test --config playwright.combined.config.ts -g 'page background defaults|continuous pen input|continuous raster|coalesced pressure samples|receiving a page during a pen stroke|combined pen controls'` (add `COMBINED_BROWSER=brave`; stop physical launcher first).

Rebuilt app restarted with `pnpm dev:combined:lan` and left running. Both localhost and `192.168.1.34` `/health` endpoints returned `{"ok":true}` using `--cacert .certs/rootCA.crt`; normal certificate checks remain enabled.

Physical retest:

1. In the existing Samsung Chrome profile, wait for **Saved to IndexedDB**. Refresh laptop `https://localhost:5190/`, create a fresh session, open its QR in that same tablet profile/origin `https://192.168.1.34:5190/`, Request to join and Approve. Confirm old pages/annotations remain. Do not delete data or switch origins. The existing capture/widget extension remains usable.
2. With diagnostics closed and Stylus only enabled, use the S Pen to write tiny `minimum`, dotted `i/j`, fast connected words, slow diagonals/circles, and sharp `M/W/V` at normal size. Vary pressure lightly→firmly. Check nib alignment, missing marks, scattering, rounded-off corners and visible lag. Compare the same writing at the same size in Samsung Notes. Repeat after pinch zoom/pan and with palm resting normally.
3. Open **Ink timings · software only before writing**, then write another 20-second sample. Lift and wait one second for diagnostics to refresh. If problems persist, retain those diagnostics and describe slow/fast movement, zoom and whether the issue occurs only while receiving/saving. Repeat once with diagnostics closed; do not treat low frame timings as acceptance.
4. Switch one annotated page **Ruled → Blank → Ruled**. Confirm handwriting/image positions never move. Leave it Blank, keep another page Ruled, wait for Saved, refresh, and verify each selection. Export PDF and inspect both backgrounds plus old/new handwriting.
5. Write continuously while capturing another frame from YouTube, then check uninterrupted stroke, new page delivery, undo/redo and recovery after Saved/refresh. Acceptance requires your physical assessment of small letters/dots/corners, responsiveness and persistence. No commit/push until you approve the handwriting experience. Existing deferred hardware checks stay deferred; no S3 or deployment work.

## Compact viewport widget follow-up — 2026-12-28

Delivery remains first priority: the preceding duplicate-host readiness fix is preserved. Focused bridge/notebook tests passed **13/13** again, and the actual-server-restart/fresh-pairing regression still preserves three original pages/ink and delivers two new captures while a stale query host stays open.

Changes are limited to `experiments/S2-youtube-capture/src/content.ts`, `widget.ts`, focused browser checks and these results. The host explicitly resets inherited page layout/background. Collapsed content is only a drag handle, small PickNote button and expand arrow; no feedback/history panel can stretch it. Expand exposes Pick frame/History and compact feedback when available. Click feedback **Details** for the complete wrapping error or acknowledgement; opening History is required to render previews, and capture JSON is closed behind **Capture diagnostics**. Collapsing closes the feedback disclosure/history. Capture, delivery and notebook/ink implementations are unchanged in this follow-up.

Dragging uses fixed positioning and visual viewport bounds, independent of video location, object-fit and player size. Normalized bounded position retains the existing position preference key, survives refresh/navigation, and stays anchored through scrolling. Fullscreen still reparents the widget into the fullscreen element, with dragging/clamping throughout that viewport. Handle pointer capture, drag threshold and click suppression prevent accidental captures. A focused test caught fractional `offsetWidth` rounding pushing extreme placements outside the fullscreen edge; using precise computed CSS width for the zoom ratio fixed it. Initial failing widget checks are superseded by the passing runs below.

Validation (focused only):

- `pnpm test experiments/combined-feasibility/extension/background.test.ts packages/notebook/src/notebook.test.ts`: **13/13 PASS**.
- `pnpm typecheck`, `pnpm build:combined`, `git diff --check`: **PASS**; normal production extension rebuilt at `experiments/combined-feasibility/dist-extension`, version **0.1.1**. Existing app bundle-size advisory only; no full-suite run.
- Final combined Chromium selection: **3/3 PASS (9.5 s)** for compact/full-viewport widget, actual restart/fresh-pairing delivery, complete on-demand errors. Receive-during-stroke also passed in the initial focused run before the clamp correction.
- Combined Brave selection: **4/4 PASS (14.6 s)** for those three plus receive-during-stroke. Command: `COMBINED_RESTART_TEST=1 COMBINED_BROWSER=brave pnpm exec playwright test --config playwright.combined.config.ts -g 'connected host wins|delivery error is fully readable|floating widget stays compact|receiving a page during a pen stroke'` (omit browser variable for Chromium; stop the physical listener first).
- Shared S2 Chromium selection: **2/2 PASS (3.0 s)**, clean PNG capture/download and repeated isolated-world initialization preserving one widget/history. Command: `pnpm exec playwright test --config playwright.s2.config.ts -g 'isolated extension detects|duplicate isolated-world initialization'`. Its metadata test helper now explicitly opens the diagnostics disclosure.
- Widget checks verify collapsed dimensions below 170×45 CSS px; hidden default controls/history/feedback/JSON; actual placements beyond the player over sidebar/comments/header; scroll/refresh/navigation persistence; expanded controls; fullscreen movement/extreme clamps; zero captures from dragging; explicit-only preview/diagnostics; and successful automatic tablet delivery without preview.

Reload/retest: download unsent temporary History PNGs before refreshing if needed. In the same Brave profile, reload the existing unpacked PickNote extension at `brave://extensions` (path above), then refresh YouTube and `https://localhost:5190/`. The trusted HTTPS app was restarted and left running on localhost and the existing tablet origin `https://192.168.1.34:5190/`. Create a fresh pairing session, Request to join in the tablet's existing Chrome profile, then Approve on laptop; confirm old pages/ink, and two new Saved on tablet acknowledgements before checking the widget. Drag it onto sidebar, comments and header; scroll/refresh/navigate; expand/collapse and explicitly open History/Details; repeat dragging in fullscreen. Do not clear notebook storage or switch tablet origins. These widget changes and corrected physical delivery still require real-device retest; browser automation makes no new Samsung compatibility claim. No redesign, S3, commit or push.

## v0.1.1 delivery hotfix — 2026-12-28

Root cause confirmed: Brave contained two matching laptop host tabs, `https://localhost:5190/` and `https://localhost:5190/?utm_source=chatgpt.com`. The background worker required exactly one URL match, so it rejected captures before the host bridge or DataChannel despite an already connected peer. Complete production error: **Tablet delivery not confirmed: Open exactly one combined host tab at https://localhost:5190/ and pair the tablet**. The widget used nowrap/hidden/ellipsis. Original background code reproduced this same error in a real extension browser regression with connected peers and the extra query tab. Reading the existing tabs' page JavaScript was unavailable because Brave disables Apple Events JavaScript; live tab discovery plus the deterministic original-code reproduction establish the stopping stage, without claiming a new physical transfer.

Fix: same-origin root host candidates (including query strings, excluding tablet hash links) receive bounded, UUID-correlated readiness probes. Select exactly one connected/ready host; reject zero or multiple ready hosts with actionable errors. At most 16 candidates/four captures are handled. Reinject the idempotent host bridge to repair missing/invalidated extension contexts, using a live-runtime guard rather than a permanent boolean marker. No image bytes accompany probes or signaling. Errors now wrap visibly, including long URLs. Files: combined extension background/host, bridge schemas, host readiness response, shared widget CSS, focused unit/browser regressions and test launcher. No notebook/schema/handwriting/protocol changes.

Path traced: YouTube direct capture retains local history → extension message validates capture/source/UUID → host discovery/probe → selected host bridge → queued metadata/PNG verification → NotebookDelivery descriptor and binary WebRTC transfer → tablet PNG verification/decode → NotebookStore transaction commits pages/order in IndexedDB → notebook state/new-slide notification → matching ID/hash stored receipt → host result → widget Saved. A transport ACK alone is still insufficient; negative receipts, expired sessions, disconnected channels and duplicate IDs keep their existing handling. Host retry retains its original capture ID. No storage was deleted or migrated.

Validation:

- Focused `pnpm test experiments/combined-feasibility/extension/background.test.ts packages/notebook/src/notebook.test.ts`: **13/13 PASS**. Covers connected/stale/ambiguous/inaccessible/mismatched hosts, sender/origin restrictions, receipt ID/hash, delayed persistence, negative receipts and disconnects.
- `pnpm typecheck`, root `pnpm build`, `git diff --check`: **PASS**. Existing bundle-size advisory only.
- Focused browser checks: **5/5 Chromium PASS (12.4 s), 5/5 Brave PASS (16.3 s)**. They cover same-ID duplicates after refresh; capture while writing; floating widget movement/collapse/fullscreen; duplicate unpaired hosts with complete readable errors; three saved pages plus ink → actual server stop/start → fresh pairing while a stale query host remains → two new captures → all five stable IDs and original image hashes/metadata/ink intact → Latest slide navigation.
- Restart mode command: `COMBINED_RESTART_TEST=1 pnpm exec playwright test --config playwright.combined.config.ts -g 'connected host wins|delivery error is fully readable|duplicate delivery including|receiving a page during a pen stroke|floating widget'`. Add `COMBINED_BROWSER=brave` for Brave. Stop the physical launcher first because both use port 5190. Restart mode builds its own fixture extension and owns the server lifecycle; default test startup remains supported.
- Initial `pnpm test -- <paths>` did not filter Vitest: 60 passed and eight signaling tests failed solely with sandbox `listen EPERM`. Correctly filtered command above passed; broad suites were not repeated. Initial browser startup detected the occupied physical-app port; the authorized launcher was then stopped. New test synchronization/closed-diagnostics mistakes were corrected before final validation. Generated profiles/results remain ignored.

Rebuilt production app restarted with `pnpm dev:combined:lan` and left running at **https://localhost:5190/** and **https://192.168.1.34:5190/**. Both `/health` endpoints returned `{"ok":true}` with `curl --cacert .certs/rootCA.crt` and normal certificate validation. Existing CA and LAN origin retained.

Physical retest (pending; automation does not establish Samsung compatibility):

1. Before refreshing YouTube, download the two unsent PNGs from widget History if needed; its capture history is temporary and cannot survive refresh. Existing tablet notebooks/annotations are persistent.
2. In the same laptop Brave profile, open `brave://extensions` and reload the existing combined unpacked extension from `experiments/combined-feasibility/dist-extension` (version remains 0.1.1). Refresh the host at `https://localhost:5190/` and YouTube. Keep the extra unpaired localhost/query tab open to exercise the fix; do not pair a second host.
3. Keep the tablet in its existing Chrome profile and original LAN origin, `https://192.168.1.34:5190/`; do not clear data, switch origins or bypass certificate warnings. Close only duplicate tablet editor tabs. Create a fresh session on the laptop, open its QR link in that tablet profile, tap Request to join, then Approve on the laptop. Both peers must say connected. Confirm the three original pages and annotations remain.
4. Pick two distinguishable YouTube frames, waiting for each complete Saved on tablet acknowledgement. Check count increases from three to four to five, Latest slide shows each capture, Previous returns to the old annotated page, and new handwriting still saves. Refresh the tablet and confirm all five pages and annotations recover.
5. To check the failure UI, end the session and Pick frame once: the full no-connected-host guidance must be readable. Pair again and capture successfully. Do not delete data as a recovery step.

No redesign, S3 work, commit, push or public deployment. Real Samsung delivery/latency and existing deferred hardware checks remain pending.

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
