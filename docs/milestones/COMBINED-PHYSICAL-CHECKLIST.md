# Combined MacBook / Samsung physical checklist

**Update 2026-12-27:** the user reports all 11 combined physical retests passed on MacBook Brave/Samsung, including multi-slide navigation, annotation recovery and PDF download. Extended reliability cases below remain unperformed. New widget/ink refinements use extension **0.1.1** and require an extension reload; follow [the current focused checklist](COMBINED-REFINEMENTS.md). The December 14 procedure below is historical; its earlier no-reload guidance applied only to the older UI/PDF patch.

Date: 2026-12-14. **BASIC PHYSICAL FLOW USER-CONFIRMED; UI/PDF PATCH NOT PHYSICALLY RETESTED.** The user confirms combined pairing, actual YouTube capture, automatic first-slide appearance and S Pen ink over image/blank area. Multiple-page navigation and Android PDF export remain pending corrected-build retest; the detailed matrix below is not a blanket pass. This checklist is the final feasibility gate before any S3 authorization.

## Corrected-build retest

Follow [the focused rebuild/retest procedure](COMBINED-PHYSICAL-FIXES.md#exact-rebuildrestart-and-physical-retest). Extension reload is not needed for this UI/PDF patch. Wait for Saved, stop/rebuild/restart the host, refresh the app, and pair a new session at the same tablet origin without clearing data. Verify Previous/Next, current/total, Latest slide, new-slide notices and Export PDF in portrait/landscape. Capture ten additional frames; export **PickNote-Lecture-Notes.pdf** from the visible toolbar, use **Download PDF** if Android does not start it, and repeat offline with the loaded app kept open. No corrected Samsung pass is claimed.

## Prepare and start

1. Put the MacBook and Samsung on the same ordinary private Wi-Fi without client isolation. Record model, OS, browser/version on both, S Pen model, Wi-Fi band/router, date and extension 0.1.0. Keep the same Samsung browser profile and tablet origin throughout. Existing S0/S1 ports are preserved; combined uses **5190** only.
2. On the MacBook:

   ```sh
   cd /Users/debajitroul/PickNote
   pnpm install --frozen-lockfile
   pnpm build:combined
   pnpm lan
   pnpm dev:combined:lan
   ```

   The launcher selects the private LAN interface. If needed, set `LAN_HOST` to an address printed by `pnpm lan`, e.g. `LAN_HOST=192.168.0.101 pnpm dev:combined:lan`. Port 5190 is fixed because the extension pins the host origin. If occupied, stop the other combined terminal with Ctrl+C; do not stop unrelated services or choose a different URL silently. The launcher refuses unavailable bindings and reports failure.

3. Confirm startup prints **Laptop host `https://localhost:5190/`** and the current **Tablet base**, currently detected as `https://192.168.0.101:5190/`. It prints the public CA path/fingerprint. Reuse the existing trusted `.certs/rootCA.crt` using [S0 certificate installation](S0-PHYSICAL-CHECKLIST.md#certificate-installation). Trust must be valid on Mac and Samsung; do not proceed through certificate warnings or change browser security flags. Share only the public CA certificate, never a private key. No trust changes happen automatically.
4. In the MacBook browser you will use for YouTube, open `brave://extensions` or `chrome://extensions`. Temporarily disable **PickNote S2** so two independent capture UIs do not overlap. Enable Developer mode, choose **Load unpacked**, select `/Users/debajitroul/PickNote/experiments/combined-feasibility/dist-extension`, verify **PickNote combined feasibility 0.1.0**, and pin it. Do not choose `test-results-combined/extension` or S2's independent `dist`. Reload the combined extension after rebuilding and refresh old YouTube/host tabs to discard older bundles.
5. Open exactly one host root tab at **`https://localhost:5190/`** in that same browser/profile. Use the localhost URL even though the tablet uses the LAN IP. The bridge's only added host permission is localhost; grant that site if withheld. In click-only mode, invoke the combined toolbar action once on the host to initialize it using activeTab. It should clear LOAD and show the ready tooltip. No all-sites grant is necessary. Open a permitted unprotected actual YouTube lecture in another tab and wait for its main player. Grant the current YouTube host or invoke the toolbar there if click-only access is withheld. A recovery click initializes UI; a later already-ready YouTube toolbar click retains visible-crop behavior. Use **floating Pick frame** for clean direct pixels.

## Perform the complete workflow

6. On the laptop host, wait for Signaling **online**, click **Create session**, and scan its QR with Samsung. Verify the scanned address is the printed LAN HTTPS address, not localhost. Do not share pairing links/tokens or include them in logs/screenshots intended for sharing. On Samsung click **Request to join**; on laptop click **Approve**. Both should show Peer **connected**. Keep one editing tablet tab open. If a session expires after 10 minutes, create/pair a fresh session; notebook pages should remain.
7. On YouTube click **Pick frame**. No manual PNG download/upload is needed. Expect the tablet's first page to appear with the correct image and timestamp. The extension should report **Saved on tablet**, and the host should report **Tablet saved capture** only after verified transfer and durable tablet confirmation. Record image bytes/dimensions, strategy and all diagnostic timing fields. Compare fine lecture text with YouTube at 100%; surrounding controls and PickNote UI should be excluded for direct-video capture.
8. With S Pen, write on the captured lecture image and in the blank area below. Try colors and thickness, whole-stroke erasing, undo and redo. Keep **Stylus only** enabled and confirm finger contacts do not draw. Pan with one finger, zoom with two, and verify handwriting stays aligned with the image. Wait for **Saved to IndexedDB** before refreshing or exporting.
9. Capture **at least nine additional frames (ten total)**, at distinguishable times. Record attempts, successes, failures, bytes and timings for every capture. While writing a continuous S Pen stroke on the first page, have the laptop capture another frame. Expect page count/notification to update, the current page/view to stay selected, and the active stroke to remain intact when lifted. A new saved page is intentionally not selected over existing notes.
10. Lift the pen and navigate among all ten or more pages. Check source IDs/title/URL/time, order, image quality, image-to-ink alignment, and earlier handwriting on both image/blank areas. Annotate another page and revisit the first. Page-view and undo history reset on a page switch; persisted strokes should not disappear.
11. Wait for **Saved**, refresh the Samsung browser, and verify the notebook's page count, original images, metadata, order and earlier handwriting recover locally. The first page is selected after refresh. Wait for peer recovery if the session is still valid; otherwise pair a new session without clearing site data. Changing LAN hostname/IP/port or browser profile changes the IndexedDB origin, so use the original origin for this check.
12. Click the toolbar **Export PDF** on Samsung after lifting the pen and waiting for Saved. Watch slide-by-slide progress; the filename is **PickNote-Lecture-Notes.pdf**. Use the retained **Download PDF** link if the automatic download does not appear. Accept the browser's ordinary download prompt if shown. Record PDF generation ms, bytes, page count and any browser error. No notebook is uploaded. Once the app is loaded, export runs locally; this experiment does not support offline refresh of the app shell.
13. Open the downloaded PDF on Samsung and, optionally, the MacBook. Inspect every page at 100% and zoomed in. Confirm capture ordering, readable source text, video-ID/time footers, colored ink over images, blank-area notes, pressure/thickness and alignment. Ink is vector; images retain original source pixels. Record device viewer and whether the save/open flow worked. Keep the PDF outside browser site data as an export; it is not an editable notebook backup.
14. Record the verdict and remaining failures. Stop the combined terminal with **Ctrl+C**. Disable/remove the combined extension and refresh YouTube to remove its UI; re-enable independent S2 if desired. Do not delete tablet site data until needed PDF exports are verified. No S3 work is implied by completing this procedure.

## Reliability and permission retests

After the primary workflow, record each additional case separately. All are currently **NOT RUN physically**:

| Case                                  | Expected observation                                                                                                                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persistent localhost + YouTube grants | Host bridge and Pick initialize automatically after refresh; clean direct transfer/save.                                                                                                        |
| Click-only localhost + YouTube        | Activate on host, then YouTube. Bounded recovery, no duplicate UI or unnecessary permission expansion. Test Brave and Chrome separately.                                                        |
| Missing/duplicate host tabs           | Extension reports an actionable error; never chooses an ambiguous recipient or reports success. Open one host and Pick again.                                                                   |
| Temporary connection loss             | Host status changes; no false success. Use Reconnect signaling/peer if bounded automatic recovery fails, then Retry failed capture with the same ID.                                            |
| Interrupted transfer/save             | Check tablet pages before retrying; a timeout can mean an acknowledgement was lost. Same capture ID must appear only once.                                                                      |
| Burst captures                        | Several Picks transfer in sequence. Overflow is explicit; no silent loss or duplicate pages. Only one failed capture is retained for explicit host retry.                                       |
| Expired session / host restart        | New pairing required; existing notebook/ink persists. Pending host retry does not survive host reload.                                                                                          |
| Worker idle/restart                   | Close worker DevTools, allow idle, then capture. Host discovery/ack should work without a persistent worker cache.                                                                              |
| Storage quota / download failure      | Visible failure and no false saved receipt. Existing pages remain; export or make room deliberately before retry. Do not simulate by deleting needed notes.                                     |
| Long session / larger images          | At least 30 captures and a 10-minute writing session where practical; assess stalls, playback interruption, memory, 1080p/4K and export time. Model limits do not establish hardware stability. |

S2's original ERR cause remains unresolved. If the issue recurs, record exact tooltip/error, browser/version, page hostname, access mode, refresh/activation steps and timing. Do not infer cause solely from changing permission mode.

## Measurement record

Use one row per capture; retain complete diagnostics without pairing credentials:

| Capture | Source time / resolution / PNG bytes | Capture ms | Bridge encoding / delivery ms | Host queue/prep ms | Binary ACK / receiver ms | SHA-256 ms | Decode ms | Page creation ms | Notebook-ready confirmation ms | Display deferred? | Result |
| ------- | ------------------------------------ | ---------- | ----------------------------- | ------------------ | ------------------------ | ---------- | --------- | ---------------- | ------------------------------ | ----------------- | ------ |
| 1–10+   | NOT RUN                              |            |                               |                    |                          |            |           |                  |                                |                   |        |

Also record PDF generation time/bytes/pages and failures. The provisional target is **under one second on ordinary local Wi-Fi for typical lecture images**. `captureToDisplayConfirmationMs` is available for initial auto-display and includes the return receipt/software Canvas submission, not physical display timing. Later pages intentionally defer display until selected; use notebook-ready timing plus human observations and do not call it actual new-page display latency. Never subtract unsynchronized laptop/tablet wall clocks. Summarize min/median/p95/max only with a stated sample count; six captures are a functional gate, not a stable performance distribution. Actual cross-device target, S Pen quality in this integrated surface, storage durability and PDF viewer acceptance remain unverified until this procedure is performed.
