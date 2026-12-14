# Combined physical-testing follow-up: pages and PDF controls

Date: 2026-12-14. Status: **READY FOR PHYSICAL RETESTING; 13/13 combined scenarios pass in Chromium and Brave**. No S3 or GitHub push. S0/S1/S2, the notebook database/version and the extension implementation are preserved.

## New physical evidence

The user confirms MacBook/Samsung pairing, actual YouTube capture, automatic appearance of the first slide, and S Pen handwriting over the image and attached blank note area. Multiple-page access and tablet PDF export were problematic. Browser/OS versions, original session transfer logs and capture IDs were not supplied. Do not infer that every subsequent capture in that original session was delivered, or that Android blocked a download.

## Reproduced page issue and complete lifecycle audit

A controlled original-UI run sent two real fixture captures through the unpacked extension, worker/host bridge and WebRTC, received successful durable acknowledgements, and found **two distinct persisted page IDs**. Page 1 stayed active intentionally. At a 1280×800 viewport, focusing the canvas scrolled the counter and navigation out of view; another ordinary 160-pixel scroll hid Export PDF too. Measured after that scroll: counter bottom **−227.1 px**, navigation bottom **−167.1 px**, PDF button bottom **−127.1 px**. The canvas remained available for writing. Before the extra scroll the PDF button was already partly clipped at top **−3.1 px**. The first visibility assertion assumed it was completely hidden and failed; the next probe measured the extra scroll explicitly and passed.

The reproducible cause is **received pages remaining unselected, combined with navigation/feedback that scroll away from the writing area**. It is not a reproduced UUID collision, corrupted transfer or missing IndexedDB append. The original Samsung sequence was not instrumented, so its complete delivery history remains unknown.

| Stage inspected      | Finding                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capture identity     | `extension/content.ts` calls `crypto.randomUUID()` once per captured output. New Picks get new IDs; host retry deliberately retains the original ID.                                              |
| Extension → host     | Same-extension/top-frame validation, exact localhost host discovery, bounded bridge requests and correlated replies remain intact.                                                                |
| Queue / WebRTC       | Host queue is bounded and serialized; capture ID becomes S0 transfer ID. No change to framing, backpressure, queueing or peer recovery was required.                                              |
| Integrity            | S0 SHA-256/dimension verification and notebook-level byte/hash/metadata checks precede page creation.                                                                                             |
| Persistence          | `NotebookStore.add` appends unique IDs atomically to page records and book order; matching duplicate IDs reuse the page. Saved ink remains attached to stable page IDs.                           |
| Durable receipt      | Host/extension success still waits for verified transport and a correlated notebook receipt after decode/save/UI preparation. Failed storage has a negative receipt and explicit retry.           |
| React state          | `setBook` receives the updated ordered notebook. The existing `if (!activeRef.current)` selects only the first page, protecting active handwriting.                                               |
| Navigation/rendering | Original controls lived in ordinary scrolling flow above metadata and the 75-vh canvas. No Previous/Next/Latest controls or persistent current/total indicator guided users back to saved frames. |

The final regression sends ten distinct captures, checks ten stable page IDs, accesses pages with real Previous/Next/Latest controls, and restores all ten after refresh. Receipt during a held pen stroke must leave canvas bounds, selected page and stroke geometry unchanged. No transfer-layer change was made for this fix.

## PDF issue: connected function, inaccessible control

The original Export PDF button was connected to `download()` and the full-book vector exporter. It was conditional on tablet role and disabled only without pages, while writing, or while exporting. There was no intentional PDF-button hiding rule. The same normal-flow layout made it disappear while using the canvas; raw metadata above the editor added vertical space. Existing desktop automation could scroll to and click the button, so its earlier successful download tests did not establish tablet discoverability.

The original download used an unattached anchor after asynchronous generation and revoked its Blob URL after ten seconds. No Android-specific download denial was reproduced. Async generation can outlast transient user activation, and browser download presentation varies; these remain separate from the reproducible missing-control cause. See [anchor download behavior](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#download), [user activation](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/User_activation), and [Blob URL lifetime](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static).

A second export issue found in inspection was that `store.settled()` alone does not flush the editor's pending 180-ms ink debounce. Rapid undo/redo followed by export could snapshot older stored ink. The current editor now exposes an explicit flush barrier; PDF generation waits for it. Failed ink persistence blocks export with storage guidance. A fresh Export click retries the pending ink after storage is repaired, rather than exporting stale saved notes or remaining permanently blocked by the earlier rejected promise.

## Minimum fixes

- Use a tablet viewport workspace with a toolbar outside the bounded canvas. Pen controls/save status render into that same toolbar; no floating layer covers the canvas. Diagnostics and raw metadata are in a collapsed, height-bounded Connection and diagnostics section after pairing.
- Show **Previous page**, **Next page**, **Page X of N**, **Latest slide** and **Export PDF** at all notebook positions. Controls remain visible at page ends with appropriate disabled states. New-slide notices update immediately after durable page creation. Incoming pages never auto-select over an existing page; navigation/export pause during active handwriting.
- Reserve status/notification space so a new-slide message cannot move the canvas under an active stroke. Retain stable page IDs and unchanged world/image geometry.
- Put a prominent Export PDF button in the notebook toolbar. It flushes ink, snapshots the entire current notebook and reports Saving, Generating slide X of N, Finishing and Ready/failure states. An older generated PDF is marked stale when new slides/edits arrive.
- Keep original PNG embedding and pressure-weighted vector ink. Page order, image/blank-note coordinates and footers are unchanged. Filename: **PickNote-Lecture-Notes.pdf**.
- Attach the automatic download anchor to the document, then retain an explicit **Download PDF** link for a fresh tap if the browser does not start the download. Keep one generated Blob URL until the next export or app unmount, not an arbitrary ten-second timeout. The app says download **requested**, because webpage JavaScript cannot confirm Android's filesystem/viewer result.
- Export uses already loaded local code, IndexedDB and Blob URLs, without a peer/session/server requirement. Offline refresh of the app shell remains unsupported; keep the notebook tab open for offline export.

## Automated coverage and screenshots

The existing eight combined scenarios are preserved with navigation assertions updated to the actual visible controls. Five added scenarios cover ten captures/six viewports; offline export after session termination; progress, generation failure and a suppressed automatic download with explicit-link recovery; rapid undo before export; and failed ink-save refusal followed by save/export retry. These are interaction tests through the visible controls and actual browser download events, not calls to the exporter alone.

The PDF.js probe now also inspects image paint and vector paint operators. Tests render exported pages, verify all slide footers in notebook order, distinguish pages with/without vector ink, and retain the original pixel checks over images and blank areas. Two-page, six-page and ten-page PDF downloads are exercised. No Android/physical claim follows from these desktop engines.

CSS viewport checks: **800×1280**, **1280×800**, **768×1024**, **1024×768**, **600×960**, **960×600**, in both controlled Chromium and installed Brave. Tests verify every required control's bounds, no horizontal overflow, a usable canvas below the toolbar, stable layout during receipt, and accessibility after attempted document scrolling. These are representative CSS viewports, not identified Samsung models or actual Android emulation.

Corrected screenshots are generated/ignored local artifacts (tablet content only, no QR or pairing link):

- [Chromium portrait](../../test-results-combined/tablet-chromium-portrait.png)
- [Chromium landscape](../../test-results-combined/tablet-chromium-landscape.png)
- [Brave portrait](../../test-results-combined/tablet-brave-portrait.png)
- [Brave landscape](../../test-results-combined/tablet-brave-landscape.png)

The Chromium portrait/landscape and Brave landscape images were visually inspected. Controls are above the canvas, Page 1 of 10 is clear, and portrait includes ink on the slide and blank note area. Final commands/results are in [COMBINED-TEST-RESULTS](COMBINED-TEST-RESULTS.md).

Initial implementation checks caught a JSX conditional edit error before final validation. An early six-page run timed out awaiting a download; an isolated rerun generated/downloaded/rendered the PDF successfully, then exposed a harness read of now-collapsed diagnostics (`innerText` was empty). Diagnostics now use `textContent`. The new ten-page test also initially read the first key-sorted IndexedDB record instead of retaining the first page's stable ID; that harness assumption was corrected. Temporary bounded PDF-stage logs were removed. These initial failures are not physical compatibility evidence or claimed causes of the original Samsung issue.

## Files modified

Runtime:

- `experiments/combined-feasibility/src/main.tsx`: page controls, new-slide notice, viewport workspace, PDF progress/fallback/error handling, local save barrier and collapsed diagnostics.
- `experiments/combined-feasibility/src/InkSurface.tsx`: toolbar portal and explicit ink-save flush/retry for export; geometry and pen/touch algorithms retained.
- `experiments/combined-feasibility/src/style.css`: bounded responsive tablet layout and accessible control sizing.
- `packages/notebook/src/pdf.ts`: optional progress callback and yielding between pages; existing vector/image export preserved.

Testing: `experiments/combined-feasibility/src/pdf-check.ts`, `tests/combined-browser/combined.spec.ts`.

Documentation: this investigation; combined feasibility/results/checklist; S0 preservation result entry. Extension source/manifest, connection protocol, storage schema, S0/S1/S2 runtime and dependencies were not modified in this follow-up. No migration, data clearing or extension permission change is required.

## Exact rebuild/restart and physical retest

1. On Samsung, lift the pen and wait for **Saved to IndexedDB** in the current app before reloading/closing it. Do not clear site data or change browser profile/origin. Stop the old combined server in its Mac terminal with Ctrl+C.
2. On the Mac:

   ```sh
   cd /Users/debajitroul/PickNote
   pnpm build:combined
   pnpm dev:combined:lan
   ```

3. Reload **https://localhost:5190/** on the laptop. Use the printed trusted LAN HTTPS origin on Samsung. Keep the same tablet IP/hostname/port as before to access its IndexedDB notebook. If the LAN origin changed, do not clear the old origin's data; original-origin recovery is a separate requirement.
4. **Extension reload is unnecessary for these fixes:** extension source, manifest, permissions and version 0.1.0 are unchanged. Keep the existing combined extension loaded, with independent S2 disabled during this test. If site access is withheld, use the existing host/YouTube activation procedure; do not broaden permissions.
5. Server restart discards signaling sessions. Create a fresh session, close the old Samsung editing tab only after Saved, scan the new QR, request to join and approve. Use one editing tab, or replace its URL instead of opening a second editor. The new tab should recover the existing notebook at the same origin. Verify the new toolbar is visible before proceeding.
6. Record the current page total. Capture two new distinguishable YouTube frames. Each successful capture must increase total by one; your current page and earlier ink should remain unchanged. Check the new-slide notice, use Next page and Latest slide, then Previous page. Confirm the actual images/timestamps change and existing ink stays attached to the correct slide.
7. Repeat until **ten additional successful captures** are recorded. Hold a continuous S Pen stroke while the laptop captures another frame. The stroke/view must not jump; after lifting, Latest slide should open the received frame. Try portrait and landscape and confirm all required controls remain accessible without scrolling the document to find them. Pan/zoom within the canvas for blank-area notes.
8. Wait for Saved, refresh the Samsung tab, and confirm all pages/annotations recover. Tap **Export PDF** from any page; watch generation status. Expect **PickNote-Lecture-Notes.pdf**. If Android does not start/show a download, tap the retained **Download PDF** link and inspect Chrome's Downloads or the OS download notification. Record any browser permission prompt/error rather than assuming a download succeeded.
9. Open the PDF and verify every old/new slide, order, over-image ink, blank-area ink and alignment at 100% and zoomed in. After Saved, disconnect laptop/Wi-Fi while keeping the already loaded tablet tab open and repeat Export PDF. Offline refresh is not part of this check.
10. Record browser/device versions, totals, errors and screenshot/viewer results without pairing tokens. Stop after retesting; S3 and remote push remain unauthorized.

Remaining unverified: corrected physical Samsung layouts/navigation, Android Blob download and PDF viewer behavior, integrated long-session/large-notebook memory and latency, real permission modes/idle workers and network interruption. The earlier S2 ERR cause and outstanding S0/S1/S2 acceptance records remain open.
