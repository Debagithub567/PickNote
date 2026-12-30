# Reset Notebook — 2026-12-30

Status: implemented, awaiting physical approval. The user explicitly reports all **13/13 lasso physical acceptance tests passed**; that functionality is the approved baseline. No S3, redesign, dependency addition, commit or push.

## Behavior and safety

The tablet notebook toolbar exposes **Reset Notebook**. Its modal displays the settled page count and offers **Export PDF & Reset**, **Reset Without Exporting**, and **Cancel**. Cancel/Escape preserves pages and editor state. The modal blocks editing/navigation; captures arriving while confirmation/reset is active receive retry guidance. Reset cannot run during a pen/image gesture, another export, backup or paper change.

Export PDF & Reset first flushes handwriting and uses the existing vector PDF generation/download path. Generation, image-read or save failure prevents reset. The browser does not report that a file has finished writing to disk: export success means PDF generation and download request succeeded. The explicit Download PDF fallback remains available after this option; verify the downloaded file before refreshing/closing. Reset Without Exporting clears older PDF/backup links. Downloaded files and external backups are not deleted.

`NotebookStore.reset()` serializes with pending writes, then atomically clears the IndexedDB `pages` store and replaces only the default notebook record in `books`, with a fresh ID and capture generation. In-memory data changes only after transaction completion. Failed deletion rolls back the whole transaction. The database version remains 1; existing notebooks without a generation field still load normally. No localStorage/sessionStorage, browser settings, certificates or pairing records are cleared.

After success the editor unmounts, its image URL is revoked, and all pages, notebook images, ink, placements, selections, in-app clipboard, page history and new-slide notices are cleared. The page count becomes **Page 0 of 0**. The next accepted capture starts **Page 1 of 1**. Reset is irreversible through Undo.

## Pending work and stale captures

Existing writes are drained/serialized ahead of reset. Late saves refer to deleted page IDs and cannot recreate pages. Receivers check the notebook generation both before decoding and inside the serialized add operation; a result from an older generation cannot repopulate the UI. Explicit backup restore remains an independently confirmed user action and preserves the local reset generation.

Reset uses the existing WebRTC control channel, without closing the peer or signaling connection. The tablet announces its persisted capture generation; the laptop acknowledges it before the reset dialog completes. Initial channel setup also synchronizes generations. Waits are bounded to two seconds/four waiters; retry announcements stop after acknowledgement. If connectivity fails during reset, deletion stays durable and the UI reports pending capture synchronization; normal reconnect advertises the persisted generation again.

Laptop queue entries retain their enqueue generation. Stale descriptors, retries and previously captured extension payloads are rejected after reset. The laptop's capture timestamps and generation barrier timestamps originate on the same computer, avoiding a tablet/laptop clock comparison. A restarted laptop document rejects payloads captured before its new channel opened. Partial incoming descriptors are discarded at reset. Images still use binary WebRTC transfers, never signaling.

Normal reconnection reads existing IndexedDB notes; it does not trigger reset. The existing development signaling server keeps pairing sessions in memory: a real server restart still requires its normal fresh pairing, independently of reset. Tests distinguish that from reset itself, which keeps the already paired connection active.

## Physical retest

1. Wait for **Saved**, refresh both app tabs on their existing origins/profile, and pair once after the requested server restart. Confirm old notes, lasso, image placements and Ruled/Blank paper. Keep an editable backup for any data you intend to retain.
2. Open Reset Notebook; check the page count and Cancel. Confirm pages, ink, lasso selection and clipboard remain intact.
3. Choose Export PDF & Reset on disposable notes. Confirm PDF download/viewing, zero pages, empty editor, and both peers still connected. Verify the fallback Download PDF link if Android blocks the automatic download.
4. Capture a new slide without re-pairing. Confirm it is Page 1, old clipboard/undo/placements are unavailable, and new handwriting/lasso still work.
5. Repeat Reset Without Exporting on disposable notes. Capture during confirmation/reset, then retry a fresh capture after completion. Deleted pages must never return; a fresh capture must start Page 1.
6. Refresh/reconnect and check the reset/new notes remain correct. A normal reconnect without reset must retain notes. After a separate server stop/start, pair normally and verify deleted notes remain absent. Record physical results; desktop automation does not certify Samsung behavior.

Actual automated results and startup evidence: [combined results](milestones/COMBINED-TEST-RESULTS.md).
