# S0 — Cross-device connectivity feasibility

> Status update — 2026-12-13: User confirms physical MacBook → Samsung trusted LAN HTTPS, QR pairing, signaling online, peer connected and image transfer. S0 is approved for progression to S1 with remaining acceptance explicitly deferred. The capture control was not visible during physical testing; inspection found it already wired in the tablet role, with root cause unresolved and physical diagnosis deferred to S10. Historical pending statements below describe earlier runs. See [current results](../milestones/S0-TEST-RESULTS.md).

Validate temporary, host-approved pairing, WebRTC image transfer, commands and recovery before production architecture. Only S0 is authorized.

## Execution log

- S0.1 inspected: empty Git repository; macOS 26.0.1 arm64, Node 22.23.2, npm 10.9.8, pnpm 10.17.1, Git 2.50.1. en0 has a private LAN address; 5173/8787 unused at inspection. No mkcert. Google Chrome.app was absent at the default /Applications path; locate/install physical Desktop Chrome for the required manual matrix. Browser caches available. Parent instruction files absent. A broad parent-directory search hit macOS Trash permissions; no project files were blocked.
- S0.2 foundation created; exact dependency resolution and validation pending.
- S0.2 dependency install and initial typecheck passed. Vite 8.4.2, Vitest 5.1.2, React 19.3.1, Zod 4.6.7, ws 8.23.2, Playwright 1.66.0; TypeScript 5.9.3 deliberately retained for established ecosystem compatibility. Registry engine requirements checked against Node 22.23.2. Lockfile is authoritative. esbuild install script blocked by pnpm; execution checked in subsequent steps.

## Protocol v1

All JSON envelopes contain `v: 1`, `requestId` UUID, and strict explicit `type`. Unknown keys are rejected. Signaling client: session-create, join(sessionId, 256-bit token, name), approve/reject(joinId), resume(sessionId, separate role secret), offer/answer(SDP), ice(candidate), restart, ping, terminate. Server: session-created, join-pending, waiting, approved, rejected, resumed, peer-status, offer/answer/ice/restart, pong, ended, error. Only authenticated host sends offer; only approved tablet sends answer. One pending join at a time; rejection releases it.

Peer JSON: image-meta, image-ack, transfer-error, command(CAPTURE_REQUEST), command-ack, test-message, ping/pong, status. Binary chunks: 48-byte header: ASCII PN01 (4), transfer UUID ASCII (36), big-endian uint32 chunk index (4), big-endian uint32 payload length (4), then bytes. Image metadata declares MIME, dimensions, size, digest, chunk size/count. Bounded to 16 MiB, 16 megapixels, 8192 per dimension, and 16 KiB per chunk. Sender additionally honors SCTP maxMessageSize including header. Each transfer has a fresh UUID. Ack follows complete byte count, digest and decoded dimension validation. No image metadata or bytes travel over signaling.

- S0.3: 3 schema/binary framing tests passed; typecheck passed.
- S0.4: in-memory server implemented. 256-bit pairing token and independent role resume secrets; one pending join and one approved tablet; 10-minute absolute expiry, 30-second disconnect grace and pending-approval timeout; 64 sessions, 128 sockets, 16 sockets/IP, 120 messages/10s/socket, 64 KiB signaling payload cap. Origin allowlist, WS heartbeat, strict role routing and bounded request deduplication. Server binds loopback; Vite is the only LAN-facing service. No persistence: restart loses all sessions. Signaling loss beyond grace requires a new session even if a peer channel was previously healthy. Tests use real loopback WS; sandbox socket restriction required an escalated local test run. Initial close-event test raced client/server close events; assertion corrected to wait for server-observed state.
- S0.4: all 8 tests passed after the asynchronous test correction; typecheck passed.
- S0.5: minimal host/tablet UI and configurable QR pairing link created. 1920×1080 PNG fixture is 188,634 bytes. Build and typecheck passed after correcting a UI message-body type annotation. Transfer controls initially disabled pending S0.7/S0.8.

## Local access and trusted HTTPS (S0.6)

Use **`pnpm dev:lan`** for physical testing. Plain `pnpm dev` is intentionally loopback-only for same-Mac tests and no longer invents a tablet pairing URL. `pnpm dev --host 0.0.0.0` now fails with an actionable message; root launcher arguments were previously ignored.

```sh
pnpm dev:lan
```

Stop an existing S0 dev terminal with Ctrl+C first. The command checks ports, selects a private IPv4 address (preferring en0), creates/reuses ignored development certificates using OpenSSL, starts **Vite HTTPS on that private address** and keeps signaling on **127.0.0.1:8787**. It prints desktop/tablet URLs, WSS endpoint, listening ports, CA path/fingerprint and certificate instructions. A READY message follows certificate-validated HTTPS and configuration checks. Use the printed **Desktop host URL**, not Vite's generic localhost hint: a listener bound to the private address is not bound to localhost.

At the 2026-12-12 inspection the printed URL was `https://192.168.0.101:5173/`. That is an observation, not a source-code constant. Both devices use this same HTTPS endpoint; Vite forwards same-origin `/signal` upgrades to internal `ws://127.0.0.1:8787`. Browser signaling automatically uses `wss://` with the page's exact host/port. No separate proxy or public tunnel is needed. Inspection found no active separate HTTPS listener, Caddy/nginx config or project certificate setup to reuse. The repository's existing Vite TLS termination + signaling proxy is retained; no additional gateway was introduced.

Install the public `.certs/rootCA.crt` on **both Mac and tablet** before using browsers. Startup does not modify trust stores. The detailed [Samsung/Mac setup](S0-PHYSICAL-CHECKLIST.md#certificate-installation) explains this required manual step. Never bypass certificate errors. Never share rootCA-key.pem or dev-key.pem. These files are ignored by Git and remain outside the web public directory. The development CA lasts one year, leaf certificates 30 days; the leaf is reissued under the same CA when the selected IP changes or it nears expiry. An incomplete/expired CA fails explicitly rather than silently replacing trust. Existing unmanaged certificate files are not overwritten.

Optional settings:

```sh
pnpm lan
# Set a currently assigned private address if automatic selection is wrong:
LAN_HOST=YOUR_PRIVATE_IP pnpm dev:lan
# Or choose the interface:
LAN_INTERFACE=en0 pnpm dev:lan
# Custom app and internal signaling ports:
LAN_PORT=5443 SIGNAL_PORT=8788 pnpm dev:lan
```

The default startup rejects unassigned/public/loopback LAN addresses and ambiguous interfaces. With multiple networks or a VPN, select the interface actually shared with the tablet. For an existing mkcert/development certificate, supply all three absolute paths: `CERT_FILE`, `KEY_FILE`, `CA_FILE`. The certificate must cover the selected private IP and localhost, be currently valid and match its key; startup's HTTPS check validates the issuing CA. No mkcert installation is needed for the default OpenSSL workflow. If an independently managed HTTPS reverse proxy is introduced later, it must forward HTTP plus WebSocket upgrades, preserve the browser Origin, and use an explicitly configured canonical HTTPS pairing URL and exact signaling allowed origins; opening an unrelated HTTPS service does not configure the QR or WS path automatically.

The complete tablet workflow requires a trusted secure context because `crypto.subtle` is a secure-context API. HTTP localhost remains valid for same-Mac automation. Do not infer physical secure-context or certificate compatibility from those tests. After trust setup: open the printed HTTPS URL on Mac, create a new session, scan its HTTPS QR/manual link on Samsung, Request to join, Approve on Mac, verify peer connected, then send/verify the sample and Capture request. Old HTTP pairing links and sessions from the previous server must be discarded.

Both devices need TCP access to the selected HTTPS app port and compatible peer UDP connectivity for local ICE; tablets never connect directly to 8787. Wi-Fi client isolation, guest SSIDs, enterprise policies, VPNs, managed-device CA restrictions and hotspot behavior still require physical checks. DHCP changes require restarting dev:lan so URLs and leaf SANs update. No public exposure, port forwarding, certificate-bypass flags or browser security overrides are used.

Sources checked: [Vite requirements](https://vite.dev/guide/), [WebRTC specification](https://www.w3.org/TR/webrtc/), [Web Crypto secure context](https://www.w3.org/TR/webcrypto/), [mkcert mobile setup](https://github.com/FiloSottile/mkcert#mobile-devices), [WebKit background](https://webkit.org/blog/7763/a-closer-look-into-webrtc/). Historical WebKit support does not prove current iPad behavior.

- S0.6: HTTP LAN binding and `/api/config` reachable from this Mac. Physical tablet reachability, trusted TLS, firewall behavior and browser permissions remain NOT RUN. Matching Playwright Chromium downloaded; installed caches were for older versions.
- S0.7: host-only reliable ordered channel negotiation, early ICE queue, role-specific SDP exchange, explicit state transitions, 15-second negotiation timeout and route diagnostics implemented. Initial ICE optional-field type mismatch corrected. Lifecycle tests passed.
- S0.8: bounded one inbound + one outbound image transfer, SHA-256, PNG/JPEG dimension-header checks, negotiated frame limits, 256 KiB high/64 KiB low bufferedAmount thresholds, 5-second backpressure timeout, 30-second transfer timeout, duplicate cache (128), and cleanup implemented. Included fixture padded with a valid ancillary PNG chunk to exactly 300 KiB (307,200 bytes), still 1920×1080, for reproducible target measurement. 14 tests across 4 files passed; typecheck and build passed. Binary bytes stay on DataChannel. Browser integration started; hardware untested.
- S0.8 browser test: actual Chromium WebRTC between isolated same-Mac contexts passed, including received PNG decode and independent SHA-256 comparison. This is not a physical-device test.
- S0.9: capture request/ack, selected-image response, test message and ping/pong implemented with bounded pending requests (16), 5-second timeouts and duplicate command suppression (256 IDs). 16 automated tests passed; typecheck/build passed.
- S0.10: signaling retries 3 times (0.5/1/2 seconds; manual reconnect resets budget), heartbeat detects unresponsive WS, role credentials stored only in same-tab sessionStorage for refresh, host attempts up to 2 renegotiations per outage, local absolute session-expiry timer, partial-transfer/command cleanup and manual recovery controls implemented. 16 unit/socket tests passed; build/typecheck passed. Browser recovery tests in progress.

## Recovery behavior

| Event                                                   | Automatic behavior                                                                | User fallback                                                     |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Brief signaling loss                                    | Existing DataChannel may continue; WS retries and resumes within 30-second grace  | Reconnect signaling, then Reconnect peer                          |
| DataChannel closes / ICE disconnects                    | Host retries negotiation up to twice while signaling is online                    | Reconnect peer; interrupted image must be resent                  |
| Peer page refresh in same tab                           | Resume secret from sessionStorage within grace; host renegotiates                 | Reopen pairing link / new session if storage or grace unavailable |
| Brief network interruption                              | Native ICE may recover; bounded host renegotiation if failure/disconnect observed | Reconnect signaling and peer after network returns                |
| Pending join refresh / rejection                        | No approved role secret exists                                                    | Request join again using original link                            |
| Expiry / explicit leave / server restart / >30s absence | Session terminated or unrecoverable; partial data discarded                       | Create a new session and approve again                            |
| Tablet sleep/wake                                       | Depends on actual browser suspension / network / grace                            | New session may be required; physical test pending                |

A command ack means accepted, not image completion. Only image-ack proves successful byte/digest validation. No automatic retry of partially sent images. Signaling and peer states are shown separately; signaling-offline is not hidden by a live DataChannel. Browser contexts do not model actual Wi-Fi/radio or iOS suspension.

## Architecture

```mermaid
flowchart LR
  H[Desktop host React] <-->|SDP / ICE / pairing only| V[Vite HTTPS / WSS proxy :5173]
  T[Tablet browser React] <-->|SDP / ICE / pairing only| V
  V <-->|loopback WS :8787| S[Node ws / in-memory sessions]
  H <-->|WebRTC reliable ordered DataChannel / DTLS: image bytes and commands| T
```

```mermaid
sequenceDiagram
  participant H as Host
  participant S as Signaling
  participant T as Tablet
  H->>S: session-create (requestId, v1)
  S-->>H: session-created (token, host resume secret, expiry)
  H-->>T: QR / link (token in fragment)
  T->>S: join (sessionId, token)
  S-->>H: join-pending (joinId)
  H->>S: approve (joinId)
  S-->>T: approved (tablet resume secret)
  S-->>H: approved
  H->>S: offer
  S->>T: offer
  T->>S: answer
  S->>H: answer
  H->>S: ICE candidates
  S->>T: ICE candidates
  T->>S: ICE candidates
  S->>H: ICE candidates
  H->>T: DataChannel image-meta + binary chunks
  T->>T: reassemble / size / dimension header / SHA-256
  T-->>H: image-ack
  T->>H: CAPTURE_REQUEST
  H-->>T: command-ack
  H->>T: selected sample as new image transfer
```

## Installation and commands

Node 22.12+ within Node 22, or compatible supported even major 24+, and pnpm 10.17.1. Versions are pinned/resolved in pnpm-lock.yaml. Commands from repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev                  # loopback-only by default, app :5173 / signaling :8787
pnpm lan                  # discover possible private IPv4 addresses
pnpm test                 # unit + loopback WebSocket tests
pnpm test:browser          # Chromium, two isolated same-Mac contexts
pnpm typecheck
pnpm build                # typecheck all packages, build Vite experiment
pnpm format:check
```

First browser setup: `pnpm exec playwright install chromium`. Automated browser tests can start services themselves; if another local HTTP loopback S0 dev server is running, Playwright reuses it. Stop dev:lan before running the loopback browser suite because the LAN service is HTTPS on a different binding and shares the internal signaling port. CI refuses to reuse a server. Browser tests use localhost for a secure context and assert the displayed QR URL itself is non-loopback; this substitution explicitly does not test tablet reachability.

Use `pnpm dev:lan` on a trusted private network for physical testing. Root `pnpm dev` remains loopback-only and runs both services; it exits if a child fails. SIGNAL_PORT changes the internal signaling port; LAN_PORT changes the HTTPS app port in LAN mode. Startup checks occupied ports rather than silently changing the QR URL. `pnpm test:lan` checks the running LAN endpoint using its CA and exercises WSS authorization; it is a transport test, not a physical-device test.

Configuration:

- `PAIRING_BASE_URL`: canonical endpoint returned by `/api/config`. `dev:lan` sets this and `VITE_PAIRING_BASE_URL` to the same HTTPS origin. The UI preserves its scheme and port instead of guessing HTTP :5173. Browser environment values are public; tokens remain in fragments. Manual QR overrides cannot downgrade configured HTTPS mode to HTTP.
- `ICE_SERVERS_JSON`: Node-side JSON array of RTCIceServer entries, e.g. an intentionally selected STUN URL, or your own TURN URL/short-lived credentials. Defaults to `[]`; no external STUN/TURN call by default. Exposed to the local browser through `/api/config` as needed by WebRTC. Never use long-lived production TURN credentials here.
- `ALLOWED_ORIGINS`: exact comma-separated browser origins if using a local hostname or custom proxy; default includes localhost and detected IPv4 origins on HTTP/HTTPS port 5173. Browser WS Origin checking is defense in depth, not client authentication. Nonbrowser clients can forge Origin; token and role authorization remain necessary.

## Transfer measurement and resource rules

The sender reads and hashes a bounded source, validates its image header, then starts timing immediately before metadata transmission. Sender duration ends on integrity acknowledgement; receiver duration runs from metadata allocation to digest/header validation. Timing excludes file read, initial hashing and browser image decode. Throughput = payload bytes × 8 / milliseconds / 1000, in decimal Mbps. `framedBytes` includes binary image bytes and 48-byte chunk headers; JSON metadata, acknowledgement, DTLS/SCTP/IP overhead are excluded. UI separately records original size, payload size, image dimensions and verification result. Browser integration independently hashes the received Blob; first PNG is also decoded to verify displayed dimensions.

At most one inbound and one outbound image per peer, each ≤16 MiB and ≤16 megapixels. Inbound async queue ≤17 MiB; control frames ≤64 KiB; completed transfer IDs bounded to 128 and command IDs to 256. Duplicate cache eviction permits an old transfer ID to be reused eventually, so this is bounded replay suppression rather than permanent deduplication. Reliable ordering allows strict sequential indices; identical duplicate chunks are ignored, conflicting duplicates fail. Buffers are released on completion, rejection, timeout, channel closure or session end; the latest preview remains until replaced or page closes. Old object URLs are revoked. These are logical buffer bounds, not an experimentally verified process-RSS ceiling: hashing, Blob creation, browser RTC queues and decoded pixels require extra memory. PNG/JPEG header validation is not a complete image-format security validator.

## Security and privacy

No account, persistent notebook store, image upload endpoint, analytics, public tunnel or external ICE service by default. Images/commands use encrypted WebRTC DTLS. Physical signaling uses trusted HTTPS/WSS so pairing tokens and SDP are protected in transit. Pairing and resume secrets are not logged; fragments avoid HTTP URL logs and referrer policy is no-referrer. Host approval is required even with a valid link. QR URLs and sessionStorage secrets are still sensitive; any script on the origin can access them. No third-party script is loaded. This is a locally bounded experiment, not a production security audit. Request deduplication is per socket and bounded, not durable; in-memory rate limits reset with connections and are unsuitable for a public service. Signaling sees timing, session data, SDP/ICE network information, and connection status, but not image bytes. There is no end-to-end identity verification against a compromised signaling/UI origin.

## Compatibility and unresolved risks

Only automated Chromium has been exercised. Desktop Chrome itself, iPad Safari, Samsung Internet / Chrome, user-CA trust, local-network permission prompts, NAT traversal, TURN, Wi-Fi isolation, radio interruption, device sleep, battery and memory behavior require real testing. Direct host/host candidate pairs on one Mac do not establish LAN/NAT success. A single ordered channel may delay commands during large transfers. Absolute client expiry uses the local clock and may be affected by device clock skew. Negotiation relies on ordered signaling and serialized operations; future production recovery needs explicit generation IDs and wider stress coverage. User-supplied local ICE settings are passed to browser validation; there is no credential provisioner. Server restart and >30-second suspension require a new session. Browser automation can toggle browser HTTP/WS availability but does not emulate physical Wi-Fi or all existing RTC UDP behavior.

## S0.11 final software validation

All 21 unit/socket tests and five Chromium integration scenarios pass. The browser suite includes 100 consecutive 300 KiB images, JPEG, a 7.13 MB PNG, independent digest checks, forced interrupted-transfer cleanup/resend, bidirectional commands, automatic channel/signaling recovery, both page refreshes and browser-offline simulation. Source and documentation are consistently formatted; typecheck and build pass. Review added a 5-second WS-open timeout, defensive stats-error logging and connection-count cleanup only after a successful upgrade. The development supervisor released both service ports when stopped; the final browser validation uses a fresh automatic loopback startup.

Final overall status is PARTIAL, with physical acceptance pending. See [full results](S0-TEST-RESULTS.md), [measurement evidence](S0-MEASUREMENTS.json), and [hardware checklist](S0-PHYSICAL-CHECKLIST.md). No S1 work was started.

## Physical-connectivity bug fix (2026-12-12)

The Samsung connection-refused report exposed two issues: root dev flags were silently ignored, leaving Vite at 127.0.0.1, and QR generation independently guessed HTTP plus port 5173. No HTTPS listener or certificate settings were active in the inspected process. The physical workflow now has a single coherent HTTPS configuration, trusted local certificate generation/reuse, exact allowed signaling origins, secure same-origin WebSockets, no misleading default QR and explicit offline status when a restored session has no online peer. See [fix report](S0-LAN-FIX.md) for files, commands and validation. Required Samsung/iPad acceptance remains pending.
