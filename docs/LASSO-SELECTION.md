# Handwriting lasso — 2026-12-30

Status: **13/13 lasso physical acceptance tests passed**, explicitly reported by the user on 2026-12-30. Preserve this approved baseline. Reset Notebook is a separate change awaiting physical acceptance. No S3, connectivity changes, new dependencies, storage migration, commit or push.

## Implementation

- `packages/handwriting/src/selection.ts`: whole-stroke intersection against the same continuous ribbons/rounded caps used by Canvas/PDF, with legacy round-segment support. Bounding boxes only prune candidates. Handles concave boundaries, crossing segments, pressure-dependent thickness, taps and boundary contact.
- `packages/handwriting/src/history-cache.ts`: session history shared across page mounts, retaining independent per-page undo/redo with one bounded step budget.
- `experiments/combined-feasibility/src/InkSurface.tsx`: dedicated Lasso mode, live dashed automatically closed boundary, selection box and four proportional corner handles. The visible box has a 48 CSS-pixel minimum with padding so dots/short strokes can be moved without overlapping handles. Context controls provide Copy, Cut, Paste, Duplicate, Delete and Deselect. Draw a new boundary to replace the selection; switching tools clears it.
- Page-space coordinates use the existing CSS-to-world conversion and view transform, independent of backing-canvas DPR. Existing touch pan/pinch and stylus-only/proximity guards remain in use. Lasso never creates ink, erases strokes or moves the image, including with the pen eraser button. Fingers remain navigation inputs.
- Move/resize cache selected geometry at gesture start and preview selected ink on the active canvas. The unselected ink/background stay cached. Pointer movement does not clone/persist the notebook or add history steps. Release validates and commits one transform/history entry; cancellation, lost capture and window blur restore the original ink. Per-page undo/redo survives navigation in this tab, with a shared 30-step budget across pages (older-page history is pruned first).
- Stroke colours, pressure samples, rendering version and relative geometry survive transforms. Proportional resize scales thickness too. Move/resize stay within page bounds; resize honours the existing stored width range of 1–30. Paste fits the destination page and refuses a fit that would violate existing stroke limits.
- Copy uses a single bounded, deep-cloned in-app clipboard shared across page mounts in this tab. Paste places content near the visible page's top-left; duplicate offsets it by 24 page units, constrained to the page. This is not the operating-system clipboard: it does not support other tabs/apps and clears on refresh.
- Existing version-1 stroke arrays, IndexedDB saving, backup validation and vector PDF export remain the storage/export paths. No image, paper-background or slide-placement fields are transformed. Existing capture receipt behavior stores new pages without switching the active page.

## Limits and pending hardware work

Lasso paths are limited to 512 vertices and decimated during very long gestures; the release point is retained. Notebook/stroke/point/history/canvas limits remain enforced. Large selections redraw only their selected vector ink during previews; maximum-size notebook latency and memory on Samsung are not measured. Undo history and clipboard are session UI state, not saved notebook data. Undo/redo survives page navigation in the tab, but refresh resets it. The shared 30-step budget includes redo steps; older-page steps are discarded first. Up to 40 page histories are cached, matching the notebook page limit.

Automated results are recorded in [combined results](milestones/COMBINED-TEST-RESULTS.md). Desktop Chromium/Brave results do not establish S Pen feel, palm rejection quality, physical latency, Samsung PDF viewer accuracy or Samsung Notes parity.

## Physical retest

1. Wait for **Saved to IndexedDB** in the current tablet tab. Download an editable backup before testing valuable notes. Use the same Samsung Chrome profile and existing HTTPS tablet origin; do not clear site data or install a new CA.
2. Refresh the rebuilt app on laptop and tablet. Keep one laptop host tab at `https://localhost:5190/`. Create a fresh session, scan its QR, Request to join on Samsung and Approve on the laptop. Check old pages, colours, handwriting, Ruled/Blank backgrounds and slide placements before editing.
3. Select **Lasso**. Circle one word, then several strokes with an irregular boundary. Cross only a short section of a long stroke and confirm the whole stroke is selected. Confirm dashed feedback, automatic closure and no accidental ink/image movement.
4. Drag inside the box; resize from all four corners. Check pen lift commits once, Undo/Redo restores the entire operation, and pressure/colour/relative placement remain correct. Try canceling a gesture by leaving the app and verify no partial edit is saved.
5. Exercise Copy, Cut, Paste, Duplicate, Delete and Deselect; paste onto a different notebook page, then Undo/Redo there. Pan/pinch at different zoom levels and repeat selection/drag/resize. Rest the palm during lasso gestures and confirm it does not move ink.
6. Send a capture while drawing a boundary and while moving a selection. The current page and active operation must remain intact; the new slide appears in navigation. Return to Pen/Eraser/Image modes and verify their previous behavior.
7. Wait for **Saved**, refresh, and verify exact transformed ink, old annotations, backgrounds and slide placements. Export PDF, open it on Samsung and check transformed ink shape, pressure/thickness, page order and image placement. Report observed results and any lag; lasso physical acceptance is now user-confirmed (13/13); subsequent feature changes need their own physical approval.
