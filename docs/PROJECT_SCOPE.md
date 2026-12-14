# PickNote scope

Current authorization (2026-12-14): the user approved an isolated **combined end-to-end feasibility experiment**, integrating S0/S1/S2 through local notebook persistence and PDF export. This supersedes earlier isolated-only exclusions below. S3, production architecture, public deployment and remote push remain unauthorized. See [combined feasibility](milestones/COMBINED-FEASIBILITY.md). Earlier scope entries remain historical records.

PickNote is intended to be a free, open-source, local-first student notebook integrating lecture video stills and tablet handwriting.

Eventual workflow: Watch → Pick → Transfer → Annotate → Organize → Export. Cross-device connectivity and good stylus handwriting are core requirements. No mandatory account, paid API, cloud database, or permanent notebook storage on a server.

The current authorization is **Phase I, S0 only**: experimentally validate host-approved device pairing, reliable WebRTC binary images, bidirectional commands, diagnostics, and bounded recovery. All UI here is a feasibility harness. Tablet CAPTURE_REQUEST sends the selected sample; it does not capture video.

Excluded: YouTube integration, extension code, handwriting, notebooks, storage/sync, PDFs, final UI, production deployment, and S1 or later implementation. S0 remains PARTIAL until required physical hardware testing is recorded. See [roadmap](ROADMAP.md), [experiment](milestones/S0-FEASIBILITY.md), [test evidence](milestones/S0-TEST-RESULTS.md), and [connectivity decision](decisions/ADR-001-DEVICE-CONNECTIVITY.md).

## Authorized S1 scope (2026-12-13)

The user has explicitly approved S0 progression with unperformed acceptance deferred, superseding the earlier S0-only restriction above. S1 is an isolated handwriting feasibility experiment in `experiments/S1-handwriting`, with reusable stroke/storage logic in `packages/handwriting`. S2, production notebook features, remote push and public deployment remain outside scope. See [S1 feasibility](milestones/S1-FEASIBILITY.md).

## Authorized S2 scope (2026-12-13)

The user confirmed basic physical Samsung handwriting and local persistence, approved S1 progression, and selected the browser/PWA direction. These instructions supersede earlier S0/S1-only restrictions. S2 is an isolated Manifest V3 capture experiment in `experiments/S2-youtube-capture`; it is not a YouTube downloader or production extension. Capture current frames, inspect metadata and download PNGs locally. Preserve S0/S1 without integration. Native tablet development, S3, cloud storage, remote push and public deployment remain outside scope. See [S2 feasibility](milestones/S2-FEASIBILITY.md).
