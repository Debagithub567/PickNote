# Combined end-to-end feasibility experiment

Date: 2026-12-14. Status: **basic combined physical flow user-confirmed; tablet navigation/PDF fixes ready for physical retesting**. The user explicitly authorized this integration after S0/S1/S2 core physical results. S3 remains unstarted. Independent experiment entry points, databases, manifests and outstanding acceptance records are preserved.

## Physical-testing follow-up

The user confirms MacBook/Samsung pairing, actual YouTube capture, automatic first-slide appearance and S Pen writing over image/blank area. Subsequent-page accessibility and PDF discovery needed fixes. The reproduced issue was scrolling controls plus intentional first-page retention, not demonstrated image loss. The tablet now has bounded canvas layout, always-accessible Previous/Next/current-total/Latest/Export controls, new-slide notices, save flushing, PDF progress and a retained Download PDF link. See [investigation, screenshots and exact retest](COMBINED-PHYSICAL-FIXES.md). Corrected Samsung navigation/download behavior is not yet physically retested. Historical implementation details below remain applicable unless superseded here.

## Architecture and data flow

The design was recorded before implementation in [ADR-004](../decisions/ADR-004-COMBINED-FEASIBILITY.md).

```mermaid
flowchart LR
  Y[YouTube video] --> C[S2 direct-video PNG capture]
  C --> E[Combined extension worker]
  E --> B[Isolated localhost bridge]
  B --> H[Laptop host page]
  H -->|S0 binary chunks / SHA-256| T[Tablet notebook]
  T --> I[Atomic IndexedDB save]
  I -->|Correlated notebook receipt| H
  H --> E
  T --> A[S Pen annotations]
  A --> I
  I --> P[Local PDF with vector ink]
  S[In-memory signaling handler] -. pairing / SDP / ICE only .-> H
  S -. pairing / SDP / ICE only .-> T
```

The laptop runs the host in the **same Brave/Chrome browser profile** as the combined extension. Host URL is fixed at `https://localhost:5190/`. The QR uses the selected private LAN address at port 5190 so the tablet can reach it. The development CA and leaf validation are reused. The server binds separately to IPv4 loopback and that private address; it does not bind all interfaces. Existing S0 signaling request/upgrade handlers run in process on `/api/config` and `/signal`, without an extra TCP signaling port. No image bytes enter signaling or Node notebook storage.

The combined extension build reuses S2 capture, UI/history, content initialization and toolbar recovery. Two optional isolated-world hooks let this build deliver successful captures and activate the local host bridge. The independent S2 entry never installs these hooks, retains its original permissions/version, and still only keeps/downloads local captures.

The worker validates same-extension/top-frame YouTube senders, bounds PNG and metadata, finds exactly one host root tab, and forwards through a static isolated localhost content script. The host script uses same-origin window messages with capture-ID correlation. The main host revalidates messages and image geometry, computes SHA-256 and serializes delivery. Each capture rediscovers the host; worker suspension does not require a readiness registry. Denied permissions, missing/ambiguous host tabs and timeouts fail visibly. Runtime handlers require exact `https://localhost:5190` even though manifest match patterns cannot restrict ports.

Chrome's JSON extension messaging requires a base64 PNG on this local hop. Original PNG bytes are decoded before WebRTC; they are not resized, recompressed, put in signaling, or sent to a cloud service. This creates extra bounded memory copies. Added host access is only `https://localhost/*`, needed for host-tab discovery; existing YouTube content-script matches and `activeTab`/`scripting` remain. No broad tabs, storage, downloads, nativeMessaging, all-sites, externally_connectable, or remote backend permission was added. If localhost access is withheld, click the combined extension on the host first; its action injects an idempotent `host.js` using activeTab. Then activate on YouTube separately if required. Actual permission-menu behavior remains a physical acceptance item.

## Reuse and minimum new pieces

| Existing component                                            | Reuse                                                                                                                                                                                                           |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0 `SignalLink`, `PeerLink`, coordinator, endpoint validation | Expiring approved QR pairing, WebRTC, diagnostics, bounded renegotiation and refresh recovery.                                                                                                                  |
| S0 `ChannelTransfers` / `ImageReceiver`                       | PNG dimension checks, binary framing/chunking, backpressure, SHA-256, transfer acknowledgements and interruption cleanup.                                                                                       |
| S1 `packages/handwriting`                                     | Pressure, smoothing, world/view transforms, stroke rendering, history, erasing, validation and resource limits. The combined surface is a smaller adapter for real image pages, using the same pen/touch rules. |
| S2 capture and content/worker modules                         | Main-video detection, direct PNG extraction, metadata, overlay exclusion, temporary history and permission recovery; a separate combined manifest/build.                                                        |
| Existing LAN scripts/certificates                             | Private-address selection and CA/leaf generation/validation; no automatic trust-store changes.                                                                                                                  |

New `packages/notebook` owns versioned capture/notebook validation, fragmented metadata/receipt controls, durable notebook delivery, IndexedDB and PDF export. New combined UI owns host status/QR/approval/retry and tablet page selection/pen controls. The isolated server, extension bridge, build scripts and test harness complete the experiment.

Shared transfer changes are backward compatible: an optional caller-supplied transfer UUID, optional received verification timing, and `retryReceived(id)` to forget a verified-byte cache entry after downstream save failure. Default S0 behavior and the wire schema are unchanged. Metadata and notebook receipts are fragmented within bounded, existing S0 `test-message` control envelopes. No tablet capture or playback control is exposed in the combined UI.

## Notebook and reliability

One version-1 notebook has a stable UUID/title, ordered stable page UUIDs, original PNG Blobs, full validated S2 metadata (video ID/title/URL/time, dimensions and capture timing), SHA-256, per-page strokes and creation/modification times. It lives in the separate `picknote-combined` IndexedDB database, in `books` and `pages`. The book stores page order; saving ink rewrites only its page. Book/page changes are atomic; synchronous write exceptions abort the transaction too. Invalid existing data is reported without replacement.

The capture UUID is also the transfer UUID and page UUID. Duplicate IDs with matching metadata/hash reuse one page, including after refresh. Conflicting duplicates fail. The binary image ACK confirms verified bytes only. A separate receipt confirms successful decode and IndexedDB commit, followed by UI preparation. The host waits for both acknowledgements and correlates IDs/hashes; unrelated/out-of-order receipts cannot complete another capture. If persistence fails, the receiver forgets that completed binary ID so explicit retry can actually redeliver it. A quota-failure regression exercises this path.

At most four captures may wait in the bridge/host; overflow fails explicitly. Each PNG is at most 16 MiB and 16,777,216 pixels, with dimensions at most 8192. Notebook image storage is capped at 40 pages/64 MiB, with S1's 2,000 strokes/250,000 points per page, 4,096 points per stroke and 1,000,000 points across the notebook. Partial metadata assemblies and receipts have bounded counts/timeouts. Local ink saves coalesce during erasing rather than queuing a database snapshot per point. These are encoded/model limits, not measured total native/browser memory limits.

New pages append without selecting over an existing page or replacing its history. The first received page opens only when the notebook is empty. Page navigation/export are disabled during a stroke; receipt itself leaves the pointer/view untouched. Pen cancellation discards the active unfinished stroke. Each completed stroke is saved locally; receiving during a stroke and switching/refreshing after Saved are tested. One tablet editing tab holds a Web Lock; a second editing tab is refused. Ink is not continuously sent to the laptop.

Host errors distinguish delivery not confirmed from saved. One failed capture is retained in host memory for **Retry failed capture**, using the same ID after reconnection/re-pairing. Retry is explicit; do not assume a timeout means the tablet has no page. If the host was absent and never received the image, open/pair it and Pick again. Reloading the host loses its pending retry, but tablet data remains. Sessions retain S0's 10-minute lifetime, 30-second signaling absence grace and bounded peer recovery. A new session is needed after expiration; notebooks survive it.

## PDF and measurements

pdf-lib 1.17.1 was selected for small client-side PNG embedding and vector drawing APIs. Original PNGs are embedded without downsampling. World width is 1000 units; image height preserves aspect ratio; 1000 units below it provide blank note space. Editor and PDF use the same geometry; export inverts Y and adds a 32-unit video-ID/time/page-number footer. Pressure-weighted line segments and endpoint circles are **vector handwriting**, not raster ink. Full Unicode titles remain in notebook metadata; the visible PDF footer uses ASCII video IDs/timestamps. Each notebook page becomes one PDF page in notebook order. Generation and download require no server/cloud round trip after the app is loaded.

PDF.js 4.10.38 is a development-only rendering check, not part of the shipped app entry. Browser tests export six pages, render them, verify footer order and colored pixels in the image/blank-note regions, and retain an ignored screenshot/PDF for inspection. The rendered Brave artifact was also visually inspected. Brave allows a one-unit white-pixel Canvas readback tolerance; Chromium remains exact for that assertion. No privacy setting or product image processing was changed.

Diagnostics measure capture, local base64 encoding, extension-to-host arrival (same-laptop wall clock), host queue/preparation, binary transfer ACK, receiver transfer/integrity, image decode, durable page creation and PDF generation. Capture-to-notebook-ready confirmation sums local elapsed stages and includes the return receipt. For the first displayed page, the ink adapter waits for image Canvas submission before confirming; `captureToDisplayConfirmationMs` is a software estimate including the return hop, not physical display/pen latency. Later pages have `displayDeferred: 1`: they are decoded/saved/notified without replacing the page being annotated, so actual new-page display waits for user selection. Do not label that waiting time as subsecond display latency.

See [actual results and measurement ranges](COMBINED-TEST-RESULTS.md). The under-one-second Wi-Fi target remains unverified physically.

## Files created and modified

Created: this document, combined results/checklist, ADR-004; `packages/notebook/{package.json,src/index.ts,src/storage.ts,src/delivery.ts,src/pdf.ts,src/notebook.test.ts}`; `experiments/combined-feasibility/{package.json,index.html,vite.config.ts,server.ts,build-extension.mjs,pdf-check.html,src/*,extension/*}`; `scripts/dev-combined.ts`, `scripts/dev-combined-lan.ts`; `playwright.combined.config.ts`; `tests/combined-browser/combined.spec.ts`.

Modified: root package/workspace/lock files and ignore rules; `packages/connection/src/transfer.ts`; optional hook calls in S2 `src/content.ts` and `src/background.ts`; README, scope/roadmap, S2 progression records and S0/S1 regression records. S0 coordinator/UI and S1 runtime source were not edited. Generated PDFs, profiles, reports, extension output, node_modules and certificates are ignored. The repository had no commits and all project files were already untracked; no baseline Git diff or commit is claimed.

## Startup and known limitations

```sh
cd /Users/debajitroul/PickNote
pnpm install --frozen-lockfile
pnpm build:combined
pnpm dev:combined:lan
```

Use the printed host/tablet URLs and [exact physical procedure](COMBINED-PHYSICAL-CHECKLIST.md). Current detected LAN IP at validation was `192.168.0.101`; it can change. Keep the same tablet origin/browser profile to recover local data. Install the **combined** unpacked extension from `experiments/combined-feasibility/dist-extension`, version 0.1.0, and disable independent S2 while testing to avoid two unrelated UIs. Do not load ignored fixture builds.

For deterministic automation only: `pnpm dev:combined` serves HTTP localhost :5190 with an explicitly test-only loopback pairing path. Production builds remove that path and retain normal LAN pairing validation. `pnpm test:combined:browser` builds its own fixture-only extension and starts :5190 plus media fixtures :5180/:5181. Do not run S2 and combined browser suites simultaneously because those fixtures share ports.

This is one notebook with no library/import/migration/cloud backup. Page selection/view and undo/redo history reset when switching pages or refreshing; saved strokes/images persist. Wait for Saved before refresh, navigation away, or export. The app must already be loaded to edit/export without a server; offline refresh/app-shell caching is not implemented here. The corrected built entry is about 807 kB (296 kB gzip) and produces Vite's chunk-size advisory; no production loading optimization is claimed. Full ink replay, long sessions, 4K/memory limits, mobile download behavior, permission modes and physical latency require hardware testing. Browser/host/certificate errors must be resolved, not bypassed. S2's unresolved original ERR and all independent detailed acceptance gaps remain open. No S3, public deployment or GitHub push occurred.
