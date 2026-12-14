# S1 handwriting feasibility

> Closure update — 2026-12-13: User confirms Samsung/S Pen handwriting works and saves locally on the tablet; absence on the laptop is expected because S1 has no sync. User approves progression to isolated S2. Continue the browser/PWA approach; native tablet work is not currently required. Individual pressure, offline recovery, extended performance, palm/gesture and iPad checks remain unverified unless explicitly reported. Earlier pending statements below describe the original test record.

Date: 2026-12-13. Status: closed for progression based on user-confirmed basic Samsung handwriting and local saving. The user explicitly approved S1 after reporting S0 Samsung HTTPS/pairing/image success, with remaining S0 acceptance deferred. S2 is now a separate authorized experiment, outside this S1 implementation.

The experiment asks whether browser ink on Samsung Chrome with S Pen is sufficiently natural, responsive and reliable for a future notebook. No additional detailed physical case is claimed. Future iPad Safari compatibility remains untested.

Implementation: `experiments/S1-handwriting` contains the React/Vite UI, local lecture SVG, two Canvas layers, pen/touch event handling, diagnostics and offline build plugin. `packages/handwriting` contains pressure fallback, smoothing, coordinate transforms, stroke rendering, segment hit testing, bounded undo/redo, versioned validation and IndexedDB operations. See [ADR-002](../decisions/ADR-002-HANDWRITING.md) for library evaluation and tradeoffs.

Implemented controls: pen/whole-stroke eraser, thickness 1–30 world units, color, undo/redo, clear (undoable), stylus-only default and reset view. Finger input is exclusively navigation. Write over the lecture image or pan down to the lined blank area. One finger pans, two fingers zoom; mouse wheel zooms around the cursor. Pen coordinates remain in notebook space at every zoom. Browser toolbar page zoom is disabled by the experimental viewport; use notebook gestures.

## Startup

From the repository root with the existing installed dependencies:

```sh
pnpm start:s1:lan
```

This builds only the S1 workspace, reuses `.certs` and the existing trusted public CA, selects a private LAN address, and serves built S1 over HTTPS on port 5174. The launcher prints the exact `https://<selected-IP>:5174/` URL. Open that URL directly on the tablet, with no session or QR required. S0 :5173/:8787 is independent. Vite strict-port mode fails on collisions. Stop any S1 preview before running S1 browser tests because Vite also enforces a per-project preview lock. Stop with Ctrl+C. No public binding, tunnel, trust-store changes or signaling service is introduced.

`LAN_HOST` / `LAN_INTERFACE` select a current private interface; `S1_PORT` overrides the port. `CERT_FILE`, `KEY_FILE`, `CA_FILE` support the existing certificate setup. The existing certificate helper can renew the leaf certificate for a changed LAN IP, retaining the same CA. Follow [S0 certificate instructions](S0-PHYSICAL-CHECKLIST.md#certificate-installation) if trust is not already installed. Changing origin (IP/port/protocol) creates a separate IndexedDB notebook; notes do not migrate automatically. The host-only verification on 2026-12-13 printed `https://192.168.0.101:5174/`; use the current launcher output if the LAN address changes.

Development: `pnpm dev:s1` starts loopback HTTP :5174; `pnpm dev:s1:lan` starts private LAN HTTPS :5174. Development supports continued offline writing after load, but offline reload requires built mode. Stop the prior S1 process before changing modes. A service worker installed by built mode on the same origin must be unregistered in browser developer tools before switching that origin to development; preserve IndexedDB to keep notes. Normally localhost development and LAN HTTPS are separate origins.

## Persistence, diagnostics and targets

Use one S1 tab and wait for **Saved to IndexedDB** before refresh. The built app also reports **Offline app cached** after the service worker is ready. Completed edits are saved after a short debounce; unfinished ink and unsaved changes can be lost on immediate termination. IndexedDB, service worker and cache failures are visible. Storage denial, quota limits, eviction and private-browser behavior need hardware testing. No server or cloud copy exists.

Diagnostics display last pointer type/raw pressure/tilt, input sample frequency, RAF callback FPS, latest software event-to-Canvas-submission estimate, last draw work duration, full notebook replay and stroke commit work, point/stroke totals, zoom, feature availability and storage status. Tilt field presence does not prove that a device supplies meaningful tilt. Frequency includes coalesced samples and is a recent sampling-window estimate; synthetic input is not a digitizer-rate measurement.

Aim for smooth 60 FPS and event processing/submission within 16.67 ms where practical. RAF callback rate does not prove displayed-frame rate. The latency estimate uses the most recent input timestamp and ends at Canvas command submission; it excludes scanout, compositor/display scheduling and physical pen sensing. It is not physical pen-to-display latency. A single draw snapshot is not a p95 frame-time guarantee. At least 1,000 stored strokes must remain usable, including writing, navigation and editing. Actual fast-line gaps, palm handling and subjective quality require physical testing.

## Files and commands

New implementation: `experiments/S1-handwriting/{package.json,index.html,vite.config.ts,public/lecture.svg,src/main.tsx,src/style.css,src/env.d.ts}`, `packages/handwriting/{package.json,src/index.ts,src/storage.ts,src/index.test.ts}`, `scripts/dev-s1-lan.ts`, `playwright.s1.config.ts`, `tests/s1-browser/handwriting.spec.ts`, this S1 document, test results, physical checklist and ADR-002.

Modified infrastructure: root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, and S0 `src/env.d.ts` (standard Vite types so the new workspace can share root typechecking). Modified documentation: README, scope, roadmap, S0 results, checklist, feasibility, LAN fix and ADR-001. No S0 communication/protocol behavior changed. Existing repository source was already untracked at inspection; no commit or push was made.

| Command executed                                                                | Purpose                                                                                                     |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Repository file reads, `rg`, `git status --short`                               | Inspect conventions, scope and existing capture implementation without printing secrets.                    |
| `pnpm install --offline`; `CI=true pnpm install --offline --no-frozen-lockfile` | Attempt workspace linking; first required noninteractive mode, second lacked cached package data.           |
| `CI=true pnpm install --no-frozen-lockfile`                                     | Successfully link seven workspaces and update lockfile; approved registry access, no new rendering library. |
| `pnpm test`                                                                     | Model, storage-boundary and existing S0 unit/socket tests.                                                  |
| `pnpm typecheck`                                                                | All workspace TypeScript and browser tests.                                                                 |
| `pnpm build`                                                                    | Typecheck and build both experiments.                                                                       |
| `pnpm test:browser`                                                             | Existing seven S0 Chromium regressions, including capture and 100 transfers.                                |
| `pnpm test:s1:browser`                                                          | Built S1 Chromium tests, IndexedDB, offline, gestures and large notebook workload.                          |
| `pnpm test:s1:browser --grep 'cached app'`                                      | Investigate and resolve offline cache Vary matching.                                                        |
| `pnpm exec prettier --write ...`; `pnpm format:check`                           | Format edited source/docs and verify repository formatting.                                                 |
| `curl --cacert .certs/rootCA.crt --fail --silent ...`                           | Host-side TLS-validated GET checks for the app and service worker, both HTTP 200; not a tablet test.        |
| `pnpm start:s1:lan`                                                             | Validate the documented private HTTPS launcher and exact URL; host-only verification, not tablet testing.   |

Tests run local socket/browser services; sandboxed networking required approved escalation. No public service or GitHub push was used. See [real results and limitations](S1-TEST-RESULTS.md) and [physical procedures](S1-PHYSICAL-CHECKLIST.md). S1 progression is approved; detailed physical acceptance remains unverified. S2 is authorized separately.
