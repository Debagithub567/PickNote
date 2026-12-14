# S2 MacBook / Chrome / YouTube checklist

Progression update (2026-12-14): the user explicitly authorized the combined feasibility experiment after core S2 physical success. This does not close the original ERR investigation, permission-mode retests or detailed S2 acceptance. Independent S2 remains preserved; [combined automated evidence](COMBINED-TEST-RESULTS.md) is separate.

Status: **BASIC BRAVE/macOS YOUTUBE CAPTURE USER-CONFIRMED; detailed matrix and 0.0.2 permission retests pending**. The user reports working floating Pick frame, direct-video capture and temporary history: 1280 × 720, 847,926-byte PNG, 58.6 ms; readable content with surrounding controls/PickNote UI excluded. Individual playback states, repeat counts and other rows below remain unverified. Automated fixtures are separate evidence.

Initially an ERR badge and unavailable Pick button preceded a successful run after changing **On youtube.com** to **When You Click the Extension**. The change is a workaround observation, not proof of cause. The [permission investigation](S2-PERMISSION-INVESTIGATION.md) records the unresolved original cause, reproduced code defects and minimum fix.

## Install and first capture

1. Record date, MacBook model, macOS version, installed Chrome version, screen/display scaling and extension version. Use an ordinary unprotected lecture you are permitted to capture. Record its YouTube watch URL, title and available quality settings; do not share credentials or browser profile files.
2. In the repository root run `pnpm build:s2`.
3. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave), turn on **Developer mode**, choose **Load unpacked**, and select `/Users/debajitroul/PickNote/experiments/S2-youtube-capture/dist`. Verify its name/version and absence of manifest/runtime errors. Do not select the fixture-only extension under `test-results-s2`.
4. Pin PickNote S2 using Chrome's Extensions menu. Open or refresh the lecture's standard `/watch?v=` page. Wait for playback data and the floating **Pick frame** button. The S1 tablet notebook is separate and will not receive these images.
5. While the lecture plays, click **Pick frame**. Open the preview/history if needed. Check `method: direct-video`, source URL/title/video ID, video timestamp, wall-clock capture time, PNG bytes, processing duration and dimensions. Confirm playback continues without an unwanted pause or jump. The duration excludes preview/download time; `currentTime` is not guaranteed exact frame presentation time.
6. Click **Download PNG**, open it in an image viewer at 100%, and compare fine slide text, thin lines, colors and crop with the source video. Compare intrinsic source/output dimensions with the decoded quality available at that moment. Do not infer 4K output merely because the quality menu offers 4K; wait until it is actually decoded.
7. If direct extraction reports a cross-origin error for unprotected content, keep the full video visible and click the pinned toolbar icon. That explicit invocation authorizes `activeTab`. Verify a `visible-tab-crop` result, inspect timestamp uncertainty/display-limited resolution, and note captions/controls inside the crop. If it fails, record the page message and ERR badge/title; do not broaden permissions or circumvent protection. Wait at least 600 ms between visible crops.

## Permission-mode retest for extension 0.0.2

As of the 2026-12-14 follow-up, the existing patch passes fresh Chromium/Brave fixture regressions, but none of the four real permission-mode rows below has newly been completed. Keep these rows pending until tested through the actual browser UI on YouTube. The reported original workaround remains the only supplied permission-menu observation.

Rebuild with `pnpm build:s2`, reload the unpacked extension, confirm version 0.0.2, and refresh the video tab once to remove the old bundle. It now requests only activeTab + scripting; scripting is needed to initialize a missing content script after user activation. No all-sites access is required.

| Browser / mode                        | Required observation                                                                                                                                         | Result                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Brave / On current YouTube site       | Refresh with the actual page host granted; wait for automatic Pick UI, capture, verify stale ERR clears.                                                     | NOT RETESTED on 0.0.2                             |
| Brave / When You Click the Extension  | Refresh, invoke toolbar to grant access, wait for Pick, capture. Missing-listener recovery initializes only; an already-ready toolbar retains crop behavior. | Original workaround succeeded; 0.0.2 NOT RETESTED |
| Chrome / On current YouTube site      | Repeat automatic startup and direct capture separately from Brave.                                                                                           | NOT RUN on actual YouTube                         |
| Chrome / When You Click the Extension | Repeat click authorization, startup and capture separately from Brave.                                                                                       | NOT RUN on actual YouTube                         |

Before click-only activation, no Pick button may be expected because access is withheld. LOAD means initialization/access is pending; its tooltip gives retry/refresh instructions. ERR means an actual capture attempt failed; record its exact tooltip/console text. A subsequent successful direct capture should clear it. Test immediate activation while loading, repeated clicks, SPA navigation, and an idle-worker wake with worker DevTools closed. Verify one UI/history entry per Pick. Do not change access modes as a substitute for recording the failure.

## Compatibility matrix

Fill each row with video URL/time, strategy, actual output dimensions/bytes, processing duration and observations. Use NOT RUN for skipped cases; use UNSUPPORTED or BLOCKED where appropriate.

| Case                           | Procedure                                                                                                                                                                                                        | Result  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Playing lecture                | Capture five distinct moments while playing; listen/watch for pauses or visible disruption.                                                                                                                      | NOT RUN |
| Paused lecture                 | Pause, capture, compare the exact displayed still and fractional time.                                                                                                                                           | NOT RUN |
| Resolution changes             | Test 360p, 720p, 1080p and 1440p/2160p where available. Wait for new decoded dimensions; capture and inspect text.                                                                                               | NOT RUN |
| Normal / theatre               | Capture in each layout, checking floating-button position and clean output.                                                                                                                                      | NOT RUN |
| Fullscreen                     | Enter YouTube fullscreen, capture, inspect, exit and capture again. Record OS/native behavior separately from player-container fullscreen. If toolbar fallback is inaccessible, exit fullscreen before using it. | NOT RUN |
| Seek                           | Seek to beginning/middle/end, including a timestamp past one hour in a long lecture. Wait for seek completion before capture.                                                                                    | NOT RUN |
| Playback speed                 | Capture at 0.5×, 1×, 1.5× and 2×. Note frame blur, timestamp alignment and continuity.                                                                                                                           | NOT RUN |
| SPA navigation                 | Follow a recommendation/playlist next-video link without refreshing; verify new ID/title/URL/frame. Repeat back/forward separately; old saved history must remain correctly labeled.                             | NOT RUN |
| Repeated capture               | Make 30 direct captures at a comfortable cadence. Count attempts/successes/failures and inspect unique frames. Check history caps at 20 and clear it.                                                            | NOT RUN |
| Long lecture                   | Test near different time regions and continue using the extension for at least 10 minutes. Report title/timestamp mistakes or growing stalls.                                                                    | NOT RUN |
| Browser zoom                   | Use Chrome's actual 80%, 100%, 125% and 150% zoom controls; test button position and direct dimensions, then fallback crop if needed. Restore 100%.                                                              | NOT RUN |
| Captions                       | Enable/disable captions. Direct captures should exclude DOM captions; burned-in captions remain. Visible crops may include captions.                                                                             | NOT RUN |
| Player overlays                | Show/hide settings, seek bar and controls. Confirm direct capture remains clean; document all visible-crop overlays.                                                                                             | NOT RUN |
| Loading / unavailable          | Try while buffering/seeking or before video data is ready; report clear errors and successful retry, without crashes.                                                                                            | NOT RUN |
| Ad boundary                    | Wait for an ordinary ad break if encountered. Common ad markers should block capture; report undetected ads without assuming general coverage.                                                                   | NOT RUN |
| Live stream                    | Optional unprotected permitted stream: record output, time semantics and errors. No live support is established.                                                                                                 | NOT RUN |
| Protected content              | Do not circumvent protection. Record a refusal or black/unsupported output if encountered; stop testing that content.                                                                                            | NOT RUN |
| Visible crop clipping/movement | Try with a partially scrolled-off player and resize/move it during the request. Expect an error/retry instead of misleading crop metadata.                                                                       | NOT RUN |

## Performance and quality record

For ordinary direct captures, copy each duration/size/dimension row. Summarize median, p95 and max over at least 30 captures at a representative source resolution. Provisional target: <200 ms processing where practical; report every miss and the resolution/strategy. Separately report human-perceived delay until preview appears. Compare direct and fallback results without equating displayed crop resolution with source resolution.

Record attempts, successes, failure messages and any unexpected pauses/jumps. Optionally compare Chrome Task Manager memory before/after 30 captures and after clearing history; state that this includes tab/extension/browser overhead and does not isolate image memory. Watch/listen for dropped frames or audio interruption; DevTools video-quality counters may help, but subjective smoothness and counters should be reported separately. No automated fixture result establishes playback quality on YouTube.

Return device/browser details, completed matrix rows, duration/size/dimension samples, representative downloaded PNGs if desired, any extension console errors, and a verdict: reliable, usable with issues, or unsuitable. Extension history is temporary; save needed PNGs before refreshing/closing the tab.

## Disable or remove

Open `chrome://extensions` or `brave://extensions`. Toggle PickNote S2 off or click **Remove** and confirm. Refresh the YouTube tab to remove its injected UI. No cloud data or account exists to delete; manually downloaded PNGs remain in your Downloads folder until you remove them. S0 and S1 remain independent.
