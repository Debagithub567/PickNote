# S2 permission and startup investigation

Date: 2026-12-13. Patch: extension 0.0.2. Scope: S2 only; preserve S0/S1, no S3 or combined experiment.

## Follow-up audit — 2026-12-14

Extension 0.0.2 and this investigation were already present at the start of this follow-up. Inspected the manifest, worker action/message handlers, bounded readiness probes, initialization/controller disposal and existing unit/browser regressions. No additional source change was necessary. Rechecked the official Chrome activeTab, scripting, content-script and worker-lifecycle references linked below, plus Brave's Chromium-extension support statement. They support the implementation's permission model; they do not establish the cause of the user's original ERR.

Fresh results: 52/52 unit tests; typecheck/build pass; S2 fixtures 12/12 in Chromium and 12/12 in Brave; S0 and S1 browser regressions each 7/7. Full commands and execution restrictions are recorded in [S2 results](S2-TEST-RESULTS.md). The prior pre-patch reproduction remains historical evidence. This audit did not reproduce the original menu sequence or grant activeTab through a real toolbar click. Actual permission-mode, idle-worker and YouTube acceptance checks remain pending in the [physical checklist](S2-PHYSICAL-CHECKLIST.md).

## Physical evidence supplied by the user

Actual YouTube capture succeeded on Brave/macOS. The floating Pick frame button and direct-video method work. Reported output: **1280 × 720**, **847,926-byte PNG**, **58.6 ms** processing. Lecture content is readable, surrounding YouTube controls and PickNote UI are excluded, and temporary history works. Browser/OS versions, lecture URL/time, repeat count and original error tooltip/console were not supplied. The installed Brave version used for new local fixture tests is not assumed to identify the earlier user session.

Initially the user saw an ERR badge and no floating Pick button. Site access was changed from **“On youtube.com”** to **“When You Click the Extension”**, after which capture worked. This sequence is recorded as a workaround, not a causal proof. Refreshes, extension activation, route/video readiness, exact www/apex grant, worker state and timing during the original sequence were not captured. Do not conclude that persistent site access is broken, that click-only access is required, or that Brave caused the problem.

## What was reproduced and what was not

A controlled pre-patch test made the original toolbar handler's `tabs.sendMessage` fail with **“Could not establish connection. Receiving end does not exist.”** The handler set ERR, did not initialize any content script, and did not capture. This reproduces the code defect under a missing-listener condition; it does not reproduce the browser's original permission-menu sequence or establish why that listener was absent on the user's YouTube page.

Code inspection also established that pre-patch successful direct captures never sent badge-reset information to the worker. ERR was only cleared after a successful toolbar crop. An old toolbar failure could therefore leave ERR visible while direct capture subsequently worked. New browser regressions verify both direct-success and initialization badge resets through actual extension messaging.

The old content bundle had no repeated-initialization guard. Duplicate injection was a risk, not an observed cause of the original failure. New actual isolated-world re-evaluation tests preserve one UI and its history across repeated initialization.

The exact physical root cause remains **unresolved** without the original error detail or a repeatable sequence. The reproduced missing-listener recovery gap and stale badge behavior are concrete defects addressed by this patch.

## Permission model and browser differences

Static `content_scripts.matches` scopes automatic isolated-world injection to YouTube. There is no broad `host_permissions` or `<all_urls>` declaration. Browser site-access controls can withhold or grant that access; a matching URL in a manifest does not prove a script is already initialized in a pre-existing tab. `document_idle` injection can also lag a toolbar action or require refreshing a tab after extension installation/reload.

`activeTab` is a transient grant associated with invoking the extension action. It is separate from persistent site access and does not by itself execute the content bundle. Recovery through `scripting.executeScript` requires the `scripting` permission plus host access; this patch uses the toolbar's `activeTab` grant, validates the current active URL, targets only frame 0, and injects only the bundled `content.js` into the isolated world. The one added permission is necessary for this on-demand recovery path. It adds no persistent access to other sites.

Chrome documents these requirements in [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), and [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab). Its [site-access guide](https://support.google.com/chrome_webstore/answer/2664769) describes user-controlled click-only versus site grants. Brave [supports Chromium extensions](https://support.brave.app/hc/en-us/articles/360017909112-How-can-I-add-extensions-to-Brave), but that does not establish identical menu timing or behavior in every version. Local Brave/Chromium fixture results are kept separate from real YouTube and real permission-menu validation.

## Minimum patch

- Before toolbar fallback, probe the content listener using protocol 2. Wait briefly for automatic static initialization before doing anything else.
- If still missing after an explicit toolbar activation, inject the existing script once using `activeTab` + `scripting`, then probe with bounded retries/timeouts. Do not reload the video, request all-sites access, or inject on unrelated/changed active URLs.
- A recovery activation restores the UI only. If the listener was already ready, retain the existing toolbar visible-crop behavior. Use floating Pick frame for direct video pixels. If browser-native injection wins the timing race, avoid injecting a duplicate.
- If access is denied or initialization times out, show **LOAD** with an actionable tooltip to allow access, wait/retry or refresh. Preserve actual capture failures as **ERR**. Do not wait indefinitely for an error-notification reply.
- Initialization and successful direct captures clear stale badge/title state using same-extension, top-frame, supported-origin messages. Ignore other extensions, subframes and unrelated origins.
- Maintain one isolated-world controller. Repeated initialization refreshes the existing controller without clearing history or adding listeners/pollers/UI. Dispose resources when the page leaves or the extension context expires.

Manifest 0.0.2 requests exactly **activeTab + scripting**. It still has no all-sites access, broad tabs, downloads, storage, offscreen or tabCapture permission. Capture geometry, encoding, history bounds, S0/S1 runtime and physical measurement definitions are unchanged.

## Worker lifecycle findings

Listeners register synchronously at worker startup; no per-tab readiness cache must survive suspension. Each toolbar action rediscovers content readiness. Direct-success/ready messages can wake the worker through normal extension messaging. There is no keepalive timer, alarm or persistent worker assumption. Cold module restarts are covered by unit tests; the [Chrome lifecycle documentation](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) explains worker event startup and termination.

An attempted DevTools forced-termination probe timed out waiting for Playwright's worker-close event. It is **inconclusive**, not a lifecycle pass or evidence of the original physical cause. The unreliable diagnostic probe was removed from the regular suite. A real idle-worker suspend/wake case remains in the manual checklist.

## Regression evidence and limits

Ten new unit regressions cover existing-listener fallback, missing-listener recovery, automatic-injection timing races, denied access, never-replying listeners, badge reset, sender validation, cold startup, unrelated URLs and navigation before injection. The baseline reproduction was replaced with these expected-behavior tests after its result was recorded.

The S2 browser suite now adds real badge reset and duplicate isolated-world initialization/history checks to its ten original fixture cases. The duplicate test re-evaluates the bundle in its existing extension world through DevTools; it is not a fabricated grant of `activeTab`. API permission denial remains tested. Unit mocks exercise missing-listener and on-demand permission conditions; real permission-menu toggling and an actual authorized toolbar click remain manual acceptance.

See [S2 results](S2-TEST-RESULTS.md) for final run counts. The first Brave attempt was blocked while the diagnostic probe still occupied :5180; it was a test-server collision, not a Brave compatibility result. The subsequent isolated-profile suite is reported separately.

## Retest both supported modes

1. Run `pnpm build:s2`. In `brave://extensions` or `chrome://extensions`, reload the unpacked extension and confirm version **0.0.2** with `activeTab` and `scripting`. Refresh the lecture tab once to discard the older bundle; its already-running code cannot retroactively gain the new lifecycle guard.
2. With site access **On youtube.com** / the current YouTube site (labels vary), verify the grant matches the actual page host. Refresh once, wait for the player, verify the floating button appears and capture directly. Expect no stale ERR after initialization or success. Do not select all sites.
3. Choose **When You Click the Extension**, refresh, then invoke the toolbar action to authorize this page. Before invocation the absent button can be expected because access is withheld. After invocation, wait for Pick to appear and capture directly. A missing listener is initialized without an automatic screenshot. An already-ready listener retains toolbar crop behavior; use Pick for the direct method.
4. Repeat activation immediately during page loading and after a new video/SPA navigation. Wait for player data before capture. LOAD should explain unresolved initialization; an actual capture error's tooltip should identify the failure, and a subsequent successful Pick should clear it.
5. Click repeatedly and navigate between lectures; verify one floating UI and one new history entry per Pick. If testing idle suspend/wake, let the worker become inactive with its DevTools closed, then Pick and inspect badge/capture behavior.
6. Repeat in installed Chrome separately. Record browser/version, site-access mode, actual page hostname, whether the tab was refreshed, exact steps, badge/tooltip/console error, and result. Keep the Brave user result separate from Chrome fixture results. If persistent mode fails, report it rather than treating click-only mode as proof of its cause.

No new YouTube mode, long-session, repeated-count, live/protected, fullscreen, browser-zoom, or toolbar-fallback hardware pass is inferred from the single successful user capture. No S2 progression approval, S3 implementation, integration, public deployment or GitHub push is inferred.

## Brave Canvas comparison note

The first isolated Brave fixture run passed startup/badge/idempotence cases but failed two Chromium-specific byte-exact pixel assertions. One magenta pixel read back as [254,1,255,255] rather than [255,0,255,255]. Brave [documents Canvas randomization](https://brave.com/privacy-updates/4-fingerprinting-defenses-2.0/), which is consistent with small readback differences; the mechanism was not isolated in this run and is not asserted as the cause of the startup issue. No Shields/privacy settings were changed.

The Brave fixture assertions now record comparison statistics and permit at most one intensity unit per channel, no alpha error, and no more than 0.2% mismatched RGBA channels across the full 640×360 frame. Chromium still requires exact equality. The screenshot caption probe has the same one-unit Brave-only allowance. This is a strict browser-specific test tolerance, not a capture-code alteration or a claim of byte-identical Brave output.
