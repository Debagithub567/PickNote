# S1 physical handwriting checklist

> Closure update — 2026-12-13: User confirms Samsung/S Pen handwriting works and saves locally on the tablet; absence on the laptop is expected because S1 has no sync. User approves progression to isolated S2. Continue the browser/PWA approach; native tablet work is not currently required. Individual pressure, offline recovery, extended performance, palm/gesture and iPad checks remain unverified unless explicitly reported. Earlier pending statements below describe the original test record.

Status: **Basic Samsung handwriting/local saving user-confirmed; detailed matrix UNVERIFIED; iPad NOT RUN**. S0 user-reported connectivity success does not establish S1 handwriting acceptance. Record actual observations; leave unperformed rows pending.

## Samsung tablet / S Pen / Chrome

1. On the Mac, run `pnpm start:s1:lan` in the repository root. Keep the Mac awake and both devices on the same trusted LAN. Open the exact printed HTTPS URL in Samsung Chrome; reuse the already trusted CA. No pairing is needed. Keep one S1 tab open. Record Mac model, tablet model, Android/One UI version, Chrome version, S Pen type, display refresh-rate setting, network, exact app origin and test date. Do not record private keys or pairing tokens.
2. Wait for **Saved to IndexedDB** and **Offline app cached**. Verify diagnostics show Pointer Events and IndexedDB availability. Pen-down should report `pen`; note pressure/tilt behavior while moving, not just after lift. Zero tilt can mean unavailable. Save the diagnostic text during writing and at idle.
3. With **Stylus only** checked, use a finger on the page: it should pan without marking. Use two fingers to zoom. Reset view. Test pen input before resting the palm, then with the palm already resting, and with multiple fingers touching. Note accidental page movement as well as ink. Repeat left/right hand posture as appropriate. The mitigation blocks touch during pen contact and for 350 ms afterward; it does not classify all palms before pen-down.
4. Perform every writing row below over the lecture image and, where relevant, in the lined area below it. To reach that area, drag the page upward with one finger. Record visible gaps, wobble, rounding, jump on pen lift, missed dots and accidental marks.
5. Change thickness/color and erase across thin, thick, short and long strokes. Eraser removes complete strokes. Undo the eraser gesture, redo, clear and undo clear. Verify the lecture image is preserved.
6. Write at 25%, 70%, 100%, 200% and 400% notebook zoom. Pan between strokes and pinch around the writing area. Confirm old ink remains aligned to the image, new ink lands under the tip, and a stroke does not jump when a palm touches the display. Rotate the tablet and repeat alignment checks.
7. Write for at least five continuous minutes, lifting the pen normally between strokes. Include fast strokes and dense equations. Build toward 1,000 strokes (read total in diagnostics); check writing, erasing, undo and navigation at that count. Record draw-time/RAF/latency snapshots, elapsed writing time, long pauses, heat or visible degradation. A single stroke is capped at 4,096 input points; a very long unlifted line will end and require lifting the pen.
8. Wait for **Saved**, refresh, and verify exact visible ink position, pressure shape and colors. The default view returns after refresh; undo history resets. Re-navigate to compare the same region. Close/reopen Chrome and verify again. Record any browser storage warning.
9. After the app reports cached and saved, disconnect tablet Wi-Fi or use airplane mode. Keep the Mac server running. Write, erase and undo while offline; wait for **Saved**. Refresh offline and write again. Reconnect, refresh, and verify both old and new strokes. Report continued writing and offline refresh separately.
10. Write the same paragraph, small letters and equations in Samsung Notes on the same display settings. Compare perceived lag, ink shape, pressure, palm behavior and fatigue. Optional high-speed external camera measurement must state camera FPS, method and uncertainty. Do not describe software diagnostics as physical latency.

| Task                                                  | Result / observations |
| ----------------------------------------------------- | --------------------- |
| Slow handwriting, dots, crossings                     | NOT RUN               |
| Fast handwriting, long swoops and zigzags             | NOT RUN               |
| Small letters, counters and tight corners             | NOT RUN               |
| Equations, fractions, integrals, subscripts           | NOT RUN               |
| Straight lines, circles and curves                    | NOT RUN               |
| Light-to-heavy pressure variation and pen-up ends     | NOT RUN               |
| Palm before/during/after pen contact                  | NOT RUN               |
| One-finger pan, two-finger pinch, no touch ink        | NOT RUN               |
| Pan/zoom/rotation alignment and new ink coordinates   | NOT RUN               |
| Eraser, undo/redo and undoable clear                  | NOT RUN               |
| Ink over lecture and blank space below                | NOT RUN               |
| Five minutes of continuous use                        | NOT RUN               |
| At least 1,000 stored strokes, editing and navigation | NOT RUN               |
| Refresh and browser restart recovery after Saved      | NOT RUN               |
| Loaded app offline editing / offline refresh          | NOT RUN / NOT RUN     |
| Subjective Samsung Notes comparison                   | NOT RUN               |

Return the completed rows, device/browser details, diagnostics and a short subjective verdict: usable, usable with issues, or unsuitable. Record loss/gaps and target misses without rounding them into passes. Physical 60 FPS, pen latency and palm rejection remain unverified until these tests are performed.

## Separate iPad / Apple Pencil / Safari procedure

Status: **NOT RUN**. Do not infer Safari or Pencil behavior from Chromium or Samsung.

Use the same built HTTPS URL on an iPad on the trusted LAN. Install/trust only the public local CA using the existing iPad certificate instructions. Record iPad/Pencil models, iPadOS/Safari versions and display settings. Repeat every handwriting, zoom/pan/alignment, long-session, pressure, history, 1,000-stroke, refresh and offline row above. Additionally:

- Confirm Pencil events are reported as `pen`, with useful pressure and no unexpected browser gestures.
- Record feature availability. Test normal ink with the dispatched-event fallback when coalesced input is unavailable; no unsupported method is required.
- Check Safari page gestures, edge swipes, double-tap/tool behavior and orientation changes. Pencil double-tap is not implemented as an app feature.
- Test palm-resting contact, Safari suspension, tab switching, screen lock and return. Interrupted unfinished ink may be discarded; completed saved strokes must remain.
- Verify IndexedDB and offline cache behavior in ordinary Safari. Report private-mode/storage restrictions separately; do not assume durable local retention.
- Compare subjectively to Apple Notes if available, keeping it separate from the Samsung Notes comparison.

All iPad result rows remain pending until the user supplies hardware evidence. Browser-specific fixes remain S1 feasibility scope only; no production compatibility promise is made.
