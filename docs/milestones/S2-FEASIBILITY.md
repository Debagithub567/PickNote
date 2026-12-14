# S2 YouTube capture feasibility

Current progression (2026-12-14): **user-authorized combined feasibility integration** follows the confirmed core Brave/YouTube result. The original ERR cause, actual permission-mode retests and detailed physical matrix remain unresolved/unverified. The independent S2 build is preserved; optional isolated-world hooks are installed only by the separate combined build. See [combined results](COMBINED-TEST-RESULTS.md). Historical status below describes the earlier isolated stage.

Date: 2026-12-13. Status: **basic Brave/macOS YouTube capture user-confirmed; 0.0.2 permission handling retest pending**. S1 is closed for progression based on user-confirmed Samsung handwriting/local save; detailed hardware checks remain unverified. Continue the browser/PWA direction. Preserve S0/S1; do not implement S3 or integrate the experiments.

S2 evaluates clean current-frame PNG extraction while a lecture plays normally. It is an isolated unpacked Chrome extension, not a YouTube downloader or production extension. No capture is sent to the tablet, signaling service or notebook. No cloud storage, remote push or public deployment was introduced.

## Physical validation and permission follow-up

Follow-up audit on 2026-12-14 retained the existing 0.0.2 patch without further code or permission changes. Fresh unit, typecheck/build and S0/S1/S2 browser regressions pass; see [current results](S2-TEST-RESULTS.md). Real permission-menu testing remains pending for both supported modes in Brave and Chrome. Fixture success does not close that acceptance criterion.

User reports direct-video capture at 1280 × 720, 847,926 PNG bytes and 58.6 ms on Brave/macOS. Content is readable, surrounding YouTube/PickNote UI is excluded, and temporary history works. Detailed cases and actual Chrome remain unverified. The reported site-access switch preceded success but does not prove causation. [The investigation](S2-PERMISSION-INVESTIGATION.md) documents the reproduced missing-listener gap, stale badge reset defect, 0.0.2 fix and both-mode retest.

Version 0.0.2 keeps automatic YouTube-scoped scripts and adds only `scripting` alongside `activeTab` for user-activated recovery. Toolbar activation probes readiness, waits briefly for static injection, then injects the bundled isolated main-frame script if necessary. Recovery activation initializes UI only; an already-ready toolbar retains crop behavior. LOAD explains denied/timed-out initialization; successful direct capture/readiness clears stale ERR. Initialization is idempotent and does not rely on a permanently running worker. No broader host access or S0/S1 integration was added.

## Implementation and selected approach

`experiments/S2-youtube-capture` contains a TypeScript MV3 extension bundled using the existing pinned Vite. Its floating **Pick frame** button captures direct video pixels into PNG at intrinsic video dimensions. The panel shows a local preview, downloadable PNG, capture time, fractional video timestamp, video ID/title/source URL, source/output dimensions, image byte count, processing time and playback state/rate. History is temporary, bounded to 20 images / 64 MiB encoded, and clears on refresh or **Clear history**. Click a history entry to inspect it. No persistence or notebook integration is included.

The pinned toolbar action is an explicit `activeTab`-authorized fallback using Chrome's visible-tab screenshot API and a player crop. It is labeled `visible-tab-crop`; it is not direct extraction and may include controls/captions. The floating button does not automatically invoke it after CORS failure. Known protected indicators and common ad markers are refused. No security, DRM or browser permission bypass is used. See [ADR-003](../decisions/ADR-003-YOUTUBE-CAPTURE.md) for all alternatives, evidence and resource rules.

## Build and install on the MacBook

```sh
cd /Users/debajitroul/PickNote
pnpm build:s2
```

Then:

1. Open `chrome://extensions` in desktop Chrome or `brave://extensions` in Brave.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `/Users/debajitroul/PickNote/experiments/S2-youtube-capture/dist` — the generated folder containing `manifest.json`.
4. Check that **PickNote S2 — frame capture experiment** loads without errors. Pin it using Chrome's Extensions menu so the fallback toolbar icon is accessible.
5. Open or refresh an ordinary `https://www.youtube.com/watch?v=…` lecture. Existing tabs must be refreshed after install/reload. Wait for the video to load, then use the floating **Pick frame** button.
6. Inspect preview, strategy, timestamp and dimensions; download the PNG. Playback should not be intentionally paused by the extension.
7. If direct extraction reports a cross-origin failure on unprotected content, keep the full video visible and click the extension toolbar icon. This grants temporary `activeTab` access for that invocation. If the content script was absent, the first recovery activation initializes Pick only; invoke again for the visible-crop fallback. Check `method: visible-tab-crop` and inspect overlays/resolution. An ERR badge/title and on-page message report failure; wait at least 600 ms between toolbar captures.
8. After code changes, rerun `pnpm build:s2`, click the extension's **Reload** in `chrome://extensions`, and refresh the YouTube tab. A Vite web server is not needed for actual YouTube use. No localhost URL is the S2 app.
9. Disable the extension with its toggle or choose **Remove** in `chrome://extensions` when finished. Refresh the video tab to remove any old content script/UI. Clear temporary history before sharing the browser with another user.

No certificates are needed for S2: YouTube already uses HTTPS. Do not load `test-results-s2/extension` for real YouTube use; it is explicitly fixture-only.

## Automated validation

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm test:s2:browser
pnpm test:browser
# Stop an existing S1 preview before the ordinary S1 browser command:
pnpm test:s1:browser
pnpm format:check
```

`env S2_BROWSER=brave pnpm test:s2:browser` runs the same fixtures in installed Brave with a fresh ignored profile and separate report. It does not access the user profile or exercise the real permission menu.

S2 browser tests require locally installed FFmpeg with libvpx, Node/pnpm and the Playwright Chromium installation. The test launcher generates deterministic synthetic WebM fixtures at 640×360, 1920×1080 and 3840×2160 under ignored `.fixtures`, builds a separate local-match extension, and starts loopback-only servers on :5180/:5181 for same-origin/CORS/taint experiments. It launches the unpacked extension in a temporary isolated profile. It never opens or exercises a real YouTube video.

The fallback crop pipeline is exercised with a Playwright viewport screenshot delivered by trusted extension messaging; the true `captureVisibleTab` API is tested for denial without an action-granted permission. A real toolbar-authorized screenshot on YouTube remains manual acceptance. Tests do not fake a permission grant or request `<all_urls>`. CSS zoom and container fullscreen fixture results do not establish Chrome toolbar zoom or YouTube/OS fullscreen compatibility.

## Current limitations

Standard desktop `/watch?v=` pages only; Shorts, embeds, mobile sites and non-YouTube pages are excluded. Chrome 116+ is declared; the user has confirmed basic Brave/macOS capture; installed Chrome/macOS and the detailed compatibility matrix remain to be tested. No Safari/iPad/Firefox extension support is claimed. Ad detection is heuristic; live streams, advertisements, captions, protected content, long lectures, miniplayers and YouTube DOM/SPA changes require the manual matrix. Direct captures retain burned-in captions; visible crops can retain DOM captions, player controls and overlays. Source dimensions are the decoded video available at capture, not a higher quality setting still buffering. No automatic quality selection, upscaling, playback pause, seeking, raw-media download or DRM handling is implemented.

A direct timestamp is a currentTime snapshot, not guaranteed presentation-time/frame-number accuracy. The fallback timestamp precedes screenshot completion. Unknown protected output may be black; do not attempt a workaround. History is not a backup: full page refresh/navigation, tab close or extension removal loses it. Encoded memory bounds do not describe total browser/native image memory. Real playback quality and long-session memory stability remain unmeasured.

## Files and commands

Created implementation files: `experiments/S2-youtube-capture/{package.json,manifest.json,build.mjs,src/browser.ts,src/model.ts,src/model.test.ts,src/capture.ts,src/content.ts,src/background.ts}`; `experiments/S2-youtube-capture/src/permission-investigation.test.ts`; `scripts/s2-fixtures.mjs`; `scripts/s2-fixture-server.mjs`; `playwright.s2.config.ts`; `tests/s2-browser/capture.spec.ts`; this document; S2 results/checklist/permission investigation; ADR-003.

Modified: root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, README, scope/roadmap, S1 feasibility/results/checklist and ADR-002 closure records, plus the S0 preservation regression entry. S0/S1 runtime source is unchanged. Their result documents also record preservation regressions. Existing repository files were already untracked at inspection; no commit was made.

| Executed command / operation                                                 | Purpose and outcome                                                                                                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `cat`, `rg`, `git status --short`, Node/FFmpeg version checks                | Inspect scope, existing conventions, available tools and unchanged experiment boundaries.                                                    |
| `CI=true pnpm install --offline --no-frozen-lockfile`                        | Attempt workspace linking; failed due to an incomplete environment package cache.                                                            |
| `CI=true pnpm install --no-frozen-lockfile`                                  | Approved install restored existing locked dependencies and linked eight workspaces. No capture framework added.                              |
| `pnpm test`                                                                  | Run all model/socket tests; includes bounded metadata/geometry/history checks.                                                               |
| `pnpm typecheck` and `pnpm build`                                            | Validate all TypeScript and build preserved experiments plus the distributable MV3 extension.                                                |
| `pnpm test:s2:browser`                                                       | Generate local fixtures, build fixture extension and run real isolated-world browser tests; reports are ignored.                             |
| `pnpm test:browser`                                                          | Preserve S0 pairing/image/command/recovery regressions.                                                                                      |
| `pnpm test:s1:browser`                                                       | Initial S1 regression command hit the user's already-running preview project lock. It was not stopped.                                       |
| `pnpm exec playwright test --config test-results-s2/s1-regression.config.ts` | Run the same S1 suite against an isolated temporary copy of its built assets on :5175. Temporary server/config are ignored.                  |
| `pnpm exec prettier --write ...`; `pnpm format:check`                        | Format changed source/docs and check repository formatting.                                                                                  |
| `git check-ignore ...` and distributable manifest reads                      | Verify fixtures, profiles, generated extension/builds and test artifacts are ignored, and test permissions do not leak into the deliverable. |

See [S2-TEST-RESULTS.md](S2-TEST-RESULTS.md) for real measurements/failures and [S2-PHYSICAL-CHECKLIST.md](S2-PHYSICAL-CHECKLIST.md) for the remaining MacBook YouTube procedure. Stop here for the user's actual YouTube results; S3 remains unauthorized.
