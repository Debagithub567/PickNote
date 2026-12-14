# S0 physical connectivity fix

> Status update — 2026-12-13: User confirms physical MacBook → Samsung trusted LAN HTTPS, QR pairing, signaling online, peer connected and image transfer. S0 is approved for progression to S1 with remaining acceptance explicitly deferred. The capture control was not visible during physical testing; inspection found it already wired in the tablet role, with root cause unresolved and physical diagnosis deferred to S10. Historical pending statements below describe earlier runs. See [current results](../milestones/S0-TEST-RESULTS.md).

Date: 2026-12-12. Status: **software ready for physical retest after explicit certificate installation**. Overall S0 remains **PARTIAL**. Samsung acceptance has not passed; the user reported an HTTP connection-refused attempt and has not yet retested the fixed HTTPS path.

## Exact diagnosis

1. The observed root process was `node scripts/dev.mjs --host 0.0.0.0`. That script spawned workspace commands without reading or forwarding arguments. Vite's configuration therefore retained its default `127.0.0.1` binding. The tablet's connection to the Mac's LAN address could not reach that listener. This is a transport/access failure before WebRTC or image transfer.
2. No relevant DEV_HOST/CERT_FILE/KEY_FILE/SIGNAL_PORT/VITE_PAIRING_BASE_URL/ALLOWED_ORIGINS settings were set in the inspected Vite process. There were no project `.env` files or `.certs` directory. Listener inspection, including elevated process inspection, showed Vite at 127.0.0.1:5173 and signaling at 127.0.0.1:8787, with **no HTTPS listener**. No Caddy/nginx setup was found in the checked standard locations. The separately mentioned HTTPS service could not be located/reused from this evidence; its configuration was requested from the user.
3. The UI independently guessed `${location.protocol}//${firstLanAddress}:5173` while the host was open over HTTP localhost. Consequently it advertised HTTP :5173 regardless of whether Vite was LAN-bound or another HTTPS service existed on another port. Starting a separate HTTPS service cannot automatically configure that guessed URL.
4. The WS client already correctly derives ws/wss and host/port from the current page. It was not an independent hardcoded-localhost bug. Once the tablet loads the canonical HTTPS page, it uses WSS on that same endpoint. The signaling Origin allowlist must include that exact HTTPS origin, especially for custom ports.
5. Signaling online on the Mac demonstrated only the loopback path, not tablet reachability. The restored-session UI could also report negotiating when the other participant was offline; it now reports disconnected in that case. No physical WebRTC success is inferred from either label.
6. Mac en0 was active with private address 192.168.0.101/24. The macOS application firewall reported disabled; it was not changed. Whether the Samsung is actually on the same non-isolated Wi-Fi remains a physical check.

## Implemented architecture

Retain the repository's existing TLS-capable Vite server and its signaling proxy. No working external HTTPS reverse proxy was found to preserve, so no extra proxy/gateway dependency was introduced. The HTTPS frontend binds only to the selected private interface; the internal signaling server remains localhost-only. No public exposure or security override was added.

```mermaid
flowchart LR
  M[Mac browser] -->|HTTPS selected LAN IP:5173| V[Vite TLS + WS proxy]
  T[Samsung Chrome] -->|HTTPS selected LAN IP:5173| V
  M <-->|WSS /signal via same origin| V
  T <-->|WSS /signal via same origin| V
  V <-->|internal WS 127.0.0.1:8787| S[Existing signaling + session authorization]
  M <-->|WebRTC DataChannel: exact image bytes and commands| T
```

`pnpm dev:lan` discovers a private IPv4 address, preflights ports, creates/reuses ignored local CA/leaf certificates with OpenSSL, configures one canonical HTTPS origin in both app and signaling config, adds exact allowed WS origins, and starts the existing dev supervisor. It prints URL/ports/certificate instructions and validates HTTPS/configuration before announcing READY. No system trust is installed automatically. The same CA is retained when a DHCP address change requires a new leaf certificate.

Plain `pnpm dev` remains loopback-only and produces no invented default tablet QR. Unsupported `--host` flags fail explicitly with the correct command. The QR helper preserves scheme/port, rejects loopback URLs and credentials, keeps tokens in fragments, and refuses HTTPS downgrades in configured physical mode. Session approval, expiring tokens, role authorization, DataChannel transport and SHA-256 verification are preserved.

## Files changed and purposes

| Files                                                                              | Purpose                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `package.json`, `scripts/dev.mjs`                                                  | Add dev:lan/test:lan and reject silently ignored Vite flags                                                              |
| `scripts/dev-lan.ts`                                                               | LAN startup, port checks, coherent environment, startup output, trusted HTTPS readiness, shutdown                        |
| `scripts/lan-config.ts`, `scripts/lan-config.test.ts`                              | Private-address/interface selection, optional ports, launcher flag regression                                            |
| `scripts/lan-certificates.ts`, `scripts/lan-certificates.test.ts`                  | Local CA/leaf generation/reuse, SAN/key/expiry checks; no automatic trust-store edits or unmanaged-certificate overwrite |
| `tsconfig.json`, `vitest.config.ts`                                                | Typecheck and test the new TypeScript startup utilities                                                                  |
| `experiments/S0-connectivity/web/vite.config.ts`                                   | Honor the configured app port; retain existing TLS and WS proxy                                                          |
| `experiments/S0-connectivity/web/src/App.tsx`                                      | Use canonical runtime origin, suppress guessed QR, enforce configured HTTPS and show offline restored peer accurately    |
| `packages/connection/src/endpoints.ts`, `endpoints.test.ts`, `index.ts`            | Shared tested pairing URL composition/validation                                                                         |
| `experiments/S0-connectivity/signaling/src/main.ts`, `server.ts`, `server.test.ts` | Publish the canonical pairing endpoint without changing session authorization; test custom scheme/port                   |
| `experiments/S0-connectivity/signaling/src/lan-check.ts`                           | Certificate-validating HTTPS/WSS authorization and routing probe                                                         |
| `tests/browser/connectivity.spec.ts`                                               | QR origin/downgrade/no-default regressions; keep existing WebRTC/image/recovery coverage                                 |
| README and S0 feasibility/results/physical checklist, this report                  | Correct startup, certificate trust, exact workflow and honest test evidence                                              |

Generated `.certs` files are ignored and are not source changes. No dependency installation, notebook feature, S1 implementation, trust-store edit, firewall change, GitHub push or public tunnel was performed in this fix.

## Commands executed and purposes

| Command / inspection                                                    | Purpose and result                                                                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `cat`, `rg`, targeted file listings                                     | Inspect existing package/workspace scripts, Vite, signaling, URL code, docs, env-file and certificate/proxy locations before editing |
| `lsof -nP -iTCP -sTCP:LISTEN`, targeted `ps`/process checks             | Identify current bindings and S0 process tree; no HTTPS service found initially                                                      |
| Allowlisted process environment inspection                              | Confirm relevant S0 networking/TLS variables were absent; unrelated environment not dumped                                           |
| `ifconfig en0`, Node interface discovery                                | Confirm current private address; code discovers addresses rather than embedding this one                                             |
| `openssl version`, Node/pnpm version checks                             | Confirm prerequisites; OpenSSL 3.6.2, Node 22.23.2, pnpm 10.17.1 available                                                           |
| `/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate`      | Read-only firewall inspection: disabled; no changes                                                                                  |
| `kill -TERM` on identified S0 supervisors only                          | Stop the broken loopback startup and temporarily free ports for independent regression runs; no unrelated process stopped            |
| `pnpm dev:lan`                                                          | Generate ignored local certs, start real LAN HTTPS, validate readiness; restart reuses the same CA                                   |
| `curl --cacert .certs/rootCA.crt https://192.168.0.101:5173/api/config` | Validate TLS chain, IP SAN, endpoint access and canonical HTTPS origin from the Mac; no `-k`                                         |
| `pnpm test:lan`                                                         | Trusted HTTPS and WSS via real Vite TLS proxy; approval, unauthorized rejection, offer/answer routing and termination pass           |
| CA-validated request for private-key URL, body discarded                | Vite rejected private key file access with HTTP 403; no key contents printed                                                         |
| `pnpm test`                                                             | **28/28** unit/socket tests pass across nine files                                                                                   |
| `CI=1 pnpm test:browser`                                                | **7/7** isolated-Chromium scenarios pass; starts/stops fresh loopback services                                                       |
| `pnpm typecheck`, `pnpm build`                                          | All source typechecks; web build passes                                                                                              |
| Targeted Prettier and `pnpm format:check`                               | Format changed source/docs and verify consistent formatting                                                                          |
| `git check-ignore`                                                      | CA/leaf certs and private keys excluded by existing `.certs/` ignore rule                                                            |

One newly added test-tool import initially failed because the signaling package does not depend on the connection package. It was corrected to import the test helper by its source path; type checking and test:lan subsequently passed. No application TLS failure was hidden by this correction.

## Verification and limits

Actual final listeners:

- `192.168.0.101:5173` — **HTTPS** Vite on private interface, not 127.0.0.1-only or wildcard.
- `127.0.0.1:8787` — internal signaling; tablet never accesses it directly.
- Browser endpoint: `wss://192.168.0.101:5173/signal`.

CA-validated HTTPS returned the canonical `https://192.168.0.101:5173` pairing base. test:lan passed session creation, wrong-token rejection, preapproval denial, approval, bidirectional signaling routing and termination over **WSS**. This verifies the real TLS/proxy path from this Mac, not from the tablet.

Browser tests demonstrate controlled WebRTC negotiation, exact PNG/JPEG integrity, 100 consecutive 300 KiB transfers, large/interrupted transfers, commands, refresh and recovery, plus canonical HTTPS QR scheme/port and downgrade/no-endpoint behavior. Browser regressions use the HTTP localhost secure-context exception and isolated same-Mac contexts. Their QR fixture deliberately substitutes localhost for peer simulation; they do **not** validate browser trust of the new CA or physical Samsung WebRTC. Trusted HTTPS/WSS was verified separately using explicit CA trust, with certificate validation enabled. No ignore-certificate, insecure-origin or disabled-security browser flags were used.

## Your exact next steps

The fixed LAN server has been started for handoff. If it is no longer running, stop an old S0 terminal and run **`pnpm dev:lan`** from the repository root. Stop LAN mode before running the loopback browser regression suite; `pnpm test:lan` is intended to run while LAN mode is active.

1. Install **`.certs/rootCA.crt`** on your Mac and Samsung using the [certificate steps](S0-PHYSICAL-CHECKLIST.md#certificate-installation). Confirm its fingerprint matches startup. Do not install/copy any private key.
2. On the **Mac**, open **`https://192.168.0.101:5173/`**. Use the printed Desktop host URL after future DHCP/port changes; localhost is not the configured LAN-mode listener.
3. Confirm the Samsung is on the same Wi-Fi rather than mobile data/guest isolation. Open **`https://192.168.0.101:5173/`** as a reachability check; there must be no certificate warning. Then create a fresh session on Mac and scan its **HTTPS QR** on Samsung. Do not reuse the old HTTP link.
4. Tap Request to join; approve on Mac; confirm both peers connected; send sample; compare SHA-256; send Samsung Capture request and verify another image. Follow the rest of the [physical checklist](S0-PHYSICAL-CHECKLIST.md).
5. Return Samsung/Android/Chrome versions, connection result, image/command metrics and interruption behavior. Do not mark Samsung passed until these tests are actually performed.

Certificate installation/trust, true tablet reachability, Wi-Fi client isolation, browser/OS network permissions, separate-device ICE success, hotspot, physical Wi-Fi interruption and sleep/wake remain hardware-dependent. A managed tablet may prohibit user CAs. Empty ICE servers still cannot guarantee every network; no TURN deployment was added. The app is ready for that physical retest once you explicitly install/trust the public CA. Overall S0 remains PARTIAL and S1 remains untouched.
