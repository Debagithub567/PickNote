# ADR-001 — Device connectivity

> Status update — 2026-12-13: User confirms physical MacBook → Samsung trusted LAN HTTPS, QR pairing, signaling online, peer connected and image transfer. S0 is approved for progression to S1 with remaining acceptance explicitly deferred. The capture control was not visible during physical testing; inspection found it already wired in the tablet role, with root cause unresolved and physical diagnosis deferred to S10. Historical pending statements below describe earlier runs. See [current results](../milestones/S0-TEST-RESULTS.md).

Date: 2026-12-12. Status: provisional for S0, not a production decision.

## Context

A desktop must deliver exact lecture stills to an installation-free tablet browser, and receive tablet commands, with no account or permanent server storage. Physical iPad Safari and Samsung browser behavior is not yet established.

## Decision

Use an in-memory Node/ws signaling service for expiring pairing and SDP/ICE exchange. Require a cryptographically random pairing token and explicit host approval. Use independent host/tablet secrets for short disconnect/refresh recovery. Carry application commands and binary image frames exclusively over a reliable ordered WebRTC DataChannel. Use small typed packages for protocol/runtime validation and connection behavior; keep React feasibility UI separate.

Use trusted HTTPS/WSS for physical testing. Expose one local Vite application port; proxy signaling to a loopback service. Local ICE uses no external service by default. STUN/TURN can be configured, never silently enabled. Do not expose this development service publicly.

## Evidence

Automated same-Mac Chromium tests demonstrate exact PNG/JPEG transfer, 100 consecutive images, commands and controlled recovery. See [actual results](../milestones/S0-TEST-RESULTS.md) for measured values and limitations. Physical tablets, NAT diversity, hotspot and sleep/wake remain untested. This evidence supports continued feasibility testing, not production readiness.

## Consequences and alternatives

WebRTC adds SDP/ICE and recovery complexity but keeps image traffic off signaling and provides DTLS encryption. Relaying images through WebSockets would simplify transport but would route payloads through a server and violate this experiment's architecture. Native tablet apps would change the installation-free requirement. LAN-only operation has no paid infrastructure requirement but cannot guarantee every network works without TURN. A self-hosted TURN server is a future evaluation option, not an S0 deployment.

In-memory state has no horizontal coordination or restart recovery. A 30-second grace is deliberately short; suspended tablets can require fresh pairing. There is no resume-from-offset, durable delivery queue, notebook sync, multi-tablet topology or identity verification. Host approval establishes consent but does not cryptographically authenticate a person's identity. SHA-256 proves received binary equality relative to metadata, not trusted provenance.

Before production: complete physical browser matrix; assess certificate/onboarding friction; evaluate TURN and network diversity; define durable offline/resume semantics and session lifetime; review threat model and denial-of-service limits; add session-bound negotiation generations to reject delayed SDP/ICE; validate browser memory under sustained transfers; evaluate command prioritization versus large image head-of-line blocking; review accessibility and user-facing error states. Never infer handwriting or extension feasibility from S0.
