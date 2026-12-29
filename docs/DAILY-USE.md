# PickNote daily use

The user approved all 10 latest physical tests on 2026-12-29, including handwriting and Ruled/Blank paper. Minor pen refinement is deferred. New image placement awaits its own physical approval.

## Start, study, stop

1. Keep MacBook and Samsung on the same trusted Wi-Fi. Double-click **Start PickNote.command** in this folder (make a Finder alias on the Desktop if convenient). It starts the existing built app and opens **https://localhost:5190/** in Brave. Keep using the browser/profile with the existing combined extension. No daily install or build is needed.
2. Create a session, scan the new QR into the tablet's **existing Chrome profile**, tap **Request to join**, then **Approve** on Mac. Wait for both peers to connect. Pick frames on YouTube; write after delivery confirmation. Sessions expire, so create a fresh session when needed; saved notebooks remain.
3. Wait for **Saved to IndexedDB**, then double-click **Stop PickNote.command**. Closing the laptop host tab alone does not stop the server. Closing the launcher Terminal window after successful startup is safe.

Start detects the assigned private LAN IP (normally en0), reuses dependencies/extension/trusted CA, and reissues only the development leaf certificate if the IP or certificate validity changed. It does not replace the trusted CA. Simultaneous starts are serialized and reuse one managed server. It does not kill arbitrary port owners; if an older manual `pnpm dev:combined:lan` server is running, stop that original terminal with Control-C first. Runtime control/log files are local and gitignored in `.picknote-runtime`; startup logs are capped/rotated between starts. The app listens only on loopback and the chosen private address. No cross-network support or public deployment.

If startup fails, read the Terminal message and `.picknote-runtime/server.log`. Keep this project at a writable local path; Node 22+ and the existing installed dependencies are required. After source updates, rebuild once with `pnpm build:combined`. If multiple interfaces are ambiguous, use the existing `pnpm lan` / `LAN_INTERFACE` procedure; no TLS bypass is needed.

## Editable backup and recovery

On the tablet, open **Connection and diagnostics → Notebook backup and recovery → Download editable backup**. If Android does not start the download, tap **Save editable backup**. Verify the JSON exists in Downloads, and copy it somewhere outside browser storage (for example, your Mac). Keep dated copies, especially before Wi-Fi/IP changes. It contains original images, page order, annotations, backgrounds and image placement. The file is unencrypted personal data; store it privately. PDF is a useful reading copy but cannot restore editable annotations.

To recover, open the app in the desired tablet profile/origin, expand the same section, choose **Restore editable backup**, review the confirmation, and wait for completion. Import validates bounds and image hashes, then writes atomically. It adds missing pages and skips identical existing IDs; conflicting IDs are rejected without overwriting/deleting current pages. To inspect an older conflicting snapshot, restore it in an empty separate browser profile. Download a current backup before recovery; retain both files. No automatic replacement, clearing or migration is performed.

**LAN-origin limitation:** IndexedDB belongs to the tablet's exact scheme + IP/hostname + port + browser profile. A new DHCP IP can show an empty notebook even though the old origin's data still exists. Prefer a router DHCP reservation for the Mac. The launcher uses the current IP, but does not migrate browser data. Restore a verified editable backup at the new origin. Without a backup, keep all browser data; an already-loaded old tab can still export, or restore the Mac's previous assigned address safely through the same router and reopen the old origin to export. Do not delete site data or assume PDF is a complete backup. Reuse the trusted `.certs` locally; certificates/private keys and backups must never be committed.

Limits remain: one notebook/editor tab, 40 pages, 64 MiB image data, bounded stroke/point counts; no cloud sync, offline reload/app-shell caching, cross-network access or large-library manager. See [image placement](IMAGE-PLACEMENT.md) and [validation record](milestones/COMBINED-TEST-RESULTS.md).
