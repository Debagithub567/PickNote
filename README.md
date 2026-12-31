# PickNote — feasibility experiments

Each page now offers **Extra writing area — On/Off**, with a remembered default for new slides. Existing pages retain On; hidden ink is preserved and PDF omission requires confirmation. [Validation and physical retest](docs/milestones/COMBINED-TEST-RESULTS.md#optional-extra-writing-area--2026-12-31). Physical approval is pending.

New [handwriting lasso selection](docs/LASSO-SELECTION.md) passed all **13/13 user-reported physical acceptance tests** on 2026-12-30. [Reset Notebook](docs/RESET-NOTEBOOK.md) is a separate change awaiting physical approval. Existing saved notebooks use the same storage format.

Daily personal use: double-click **Start PickNote.command**, pair from the laptop QR, and wait for **Saved** before double-clicking **Stop PickNote.command**. [Daily workflow, editable backup and LAN-origin recovery](docs/DAILY-USE.md). All 10 latest physical tests, including handwriting and Ruled/Blank paper, were approved by the user on 2026-12-29; minor handwriting refinement is deferred. [New image placement](docs/IMAGE-PLACEMENT.md) awaits separate physical approval. No S3/public deployment.

Current scope: preserved S0 connectivity, S1 handwriting, S2 YouTube capture, and the authorized combined feasibility experiment. On 2026-12-27 the user reported all 11 combined physical retests passed on MacBook Brave and Samsung, including multiple captures, navigation, handwriting, refresh recovery and PDF download. A movable widget and handwriting responsiveness refinements are authorized before S3; extended reliability remains unverified and S3 remains unstarted. See [current results](docs/milestones/COMBINED-TEST-RESULTS.md).

GitHub publication in separate milestone commits was authorized on 2026-12-14. Earlier milestone records retain their original no-push authorization and validation snapshots. Certificates, credentials, dependencies and generated test artifacts remain excluded from Git.

Free, local-first student notebook project. The preserved S0 implementation is a desktop/tablet connectivity feasibility harness: expiring host-approved pairing, WebRTC binary images, tablet capture requests, latency diagnostics, and bounded recovery.

```sh
# Node 22.12+ within 22, or a supported compatible newer even major; pnpm 10.17.1
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
# Host browser: http://localhost:5173 (same-Mac testing)
```

Create session → open QR/link on tablet → Request to join → Approve → Send image → verify SHA-256 → tablet Capture request → receive another image → Interrupt signaling / Close DataChannel → verify recovery.

For physical tablets, stop the loopback dev server and run:

```sh
pnpm dev:lan
```

This detects a private LAN interface, creates/reuses ignored local development certificates, starts Vite HTTPS on that address, and keeps signaling on loopback behind `/signal`. The output prints the exact Mac/tablet HTTPS URL, WSS endpoint, ports and CA certificate. Install **`.certs/rootCA.crt` on both devices** using the [Mac/Samsung certificate instructions](docs/milestones/S0-PHYSICAL-CHECKLIST.md#certificate-installation); no trust-store changes happen automatically. Open the printed Desktop host URL, create a fresh session, scan its HTTPS QR on the tablet, request join and approve. `pnpm dev --host ...` is not a supported LAN startup.

`LAN_HOST`, `LAN_INTERFACE`, `LAN_PORT` and `SIGNAL_PORT` allow manual configuration; custom certificates use `CERT_FILE`, `KEY_FILE` and `CA_FILE`. See [LAN setup](docs/milestones/S0-FEASIBILITY.md#local-access-and-trusted-https-s06) and the [diagnosis/fix report](docs/milestones/S0-LAN-FIX.md). No tunnel, account, database, external STUN/TURN or paid service is required. The user reports successful physical Samsung HTTPS/pairing/image receipt; remaining Samsung and iPad acceptance is deferred.

```sh
pnpm test             # schemas, sessions, binary transfer, commands, lifecycle
pnpm test:browser     # two isolated Chromium contexts; includes 100 transfers
pnpm typecheck
pnpm build
pnpm format:check
# While dev:lan is running (certificate-validated HTTPS/WSS transport check):
pnpm test:lan
```

- [Scope](docs/PROJECT_SCOPE.md) and [roadmap S0–S14](docs/ROADMAP.md)
- [Architecture, protocol, startup, security and limitations](docs/milestones/S0-FEASIBILITY.md)
- [Actual test results and measured performance](docs/milestones/S0-TEST-RESULTS.md)
- [Physical-device checklist — please run on iPad and Samsung](docs/milestones/S0-PHYSICAL-CHECKLIST.md)
- [Provisional connectivity decision](docs/decisions/ADR-001-DEVICE-CONNECTIVITY.md)

`experiments/S0-connectivity/web` contains the React/Vite test UI; `signaling` contains the ephemeral Node/ws coordinator. `packages/shared-types` owns strict protocol schemas; `packages/connection` owns signaling clients, WebRTC, image framing/reassembly and commands. Image bytes never travel through signaling. Signaling is an in-memory development service; restart discards sessions. S1 is approved for progression based on user-reported Samsung ink/local-save success. Isolated S2 capture feasibility is authorized; S3 and later implementation remain unauthorized. GitHub source publication is authorized; no deployment is included.

## S1 handwriting experiment

```sh
pnpm start:s1:lan
# Builds S1 and serves trusted HTTPS on the detected private LAN IP, port 5174.
# Open the exact tablet URL printed by the launcher. S0 ports are unaffected.
```

Uses the existing `.certs` CA; no pairing/signaling is needed for this local notebook. Keep one S1 tab open. Wait for **Offline app cached** and **Saved to IndexedDB** before disconnecting Wi-Fi or refreshing.

For development use `pnpm dev:s1` (loopback HTTP :5174) or `pnpm dev:s1:lan` (LAN HTTPS :5174); offline reload is available in the built mode above. `pnpm test:s1:browser` runs Chromium at loopback :5175.

See [S1 feasibility and startup](docs/milestones/S1-FEASIBILITY.md), [results](docs/milestones/S1-TEST-RESULTS.md), [Samsung/iPad checklists](docs/milestones/S1-PHYSICAL-CHECKLIST.md), and [handwriting decision](docs/decisions/ADR-002-HANDWRITING.md). The user confirms Samsung/S Pen handwriting and tablet-local saving work and approves progression. Detailed hardware cases and iPad remain unverified. Continue the browser/PWA approach.

## S2 YouTube frame capture experiment

```sh
pnpm build:s2
```

In Chrome, open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose `experiments/S2-youtube-capture/dist`. Open or refresh a normal YouTube lecture watch page. Use the floating **Pick frame** button for direct video pixels; use the pinned extension toolbar icon only for a permission-authorized visible-player crop fallback. Inspect the temporary preview/metadata and download PNGs. No tablet transfer, notebook integration or cloud storage is included.

`pnpm test:s2:browser` runs local synthetic fixtures with an unpacked fixture-only extension; FFmpeg with libvpx must be installed. Stop any existing fixture server on :5180/:5181 first. These fixture tests remain separate from the user-confirmed basic Brave/macOS YouTube capture. Detailed compatibility remains unverified.

See [capture strategy and setup](docs/milestones/S2-FEASIBILITY.md), [actual measurements](docs/milestones/S2-TEST-RESULTS.md), [MacBook YouTube checklist](docs/milestones/S2-PHYSICAL-CHECKLIST.md), and [ADR-003](docs/decisions/ADR-003-YOUTUBE-CAPTURE.md).

S2 physical follow-up: the user reports clean readable 1280×720 direct capture on Brave/macOS (847,926-byte PNG, 58.6 ms) and working history. Version 0.0.2 fixes missing-listener startup recovery and stale ERR badges. It requests only `activeTab` + `scripting`; no all-sites grant. Rebuild, reload the unpacked extension and refresh the video tab. Both site-access modes are intended; see the [permission investigation and retest](docs/milestones/S2-PERMISSION-INVESTIGATION.md). The original reported setting switch is a workaround, not a proven root cause. This standalone S2 record preceded the later combined experiment authorization below; S3 remains unstarted.

## Combined end-to-end feasibility (authorized 2026-12-14)

```sh
cd /Users/debajitroul/PickNote
pnpm build:combined
pnpm dev:combined:lan
```

Open **https://localhost:5190/** on the laptop. Load unpacked **experiments/combined-feasibility/dist-extension** (combined 0.1.2), disable independent S2 during this test, and open YouTube in that same browser/profile. Create a session, scan its printed LAN HTTPS QR on Samsung, request to join and approve. Pick frame transfers automatically; tablet pages support ink, IndexedDB recovery and local PDF export. Existing trusted CA is reused. S0/S1/S2 remain independently runnable. The user reports all 11 combined physical retests passed. Version 0.1.1 adds a draggable/collapsible widget and incremental layered ink; these refinements were subsequently physically approved on 2026-12-29. Reload the combined extension and refresh the app/YouTube tabs. See [refinements, measurements and retest](docs/milestones/COMBINED-REFINEMENTS.md). S3 remains unstarted.

See [combined architecture/startup](docs/milestones/COMBINED-FEASIBILITY.md), [automated results/measurements](docs/milestones/COMBINED-TEST-RESULTS.md), [exact MacBook/Samsung procedure](docs/milestones/COMBINED-PHYSICAL-CHECKLIST.md), and [ADR-004](docs/decisions/ADR-004-COMBINED-FEASIBILITY.md). `pnpm test:combined:browser` runs deterministic local fixtures; the Brave variant is `env COMBINED_BROWSER=brave pnpm test:combined:browser`. Run S2/combined suites sequentially because their fixture ports overlap.
