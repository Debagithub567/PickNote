import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { sha256 } from "@picknote/connection";
import { blankNotebook } from "./index";
import { notebookBackup, readNotebookBackup, mergeBackup } from "./backup";
it("round-trips a legacy notebook with original image bytes and ink, and rejects corruption/conflicts without mutation", async () => {
  const bytes = new Uint8Array(
      readFileSync(
        new URL(
          "../../../experiments/S0-connectivity/web/public/sample-1920x1080.png",
          import.meta.url,
        ),
      ),
    ),
    book = blankNotebook();
  const image = new Blob([bytes], { type: "image/png" }),
    now = new Date().toISOString();
  book.pages = [
    {
      id: crypto.randomUUID(),
      image,
      sha256: await sha256(bytes),
      strokes: [],
      createdAt: now,
      modifiedAt: now,
      metadata: {
        version: 1,
        method: "direct-video",
        videoId: "abcdefghijk",
        title: "Test",
        sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        videoTimeSeconds: 1,
        capturedAt: now,
        sourceWidth: 1920,
        sourceHeight: 1080,
        width: 1920,
        height: 1080,
        imageBytes: bytes.length,
        processingMs: 1,
        paused: true,
        playbackRate: 1,
        timingNote: "snapshot",
      },
    },
  ];
  const file = await notebookBackup(book),
    restored = await readNotebookBackup(file);
  expect(new Uint8Array(await restored.pages[0].image.arrayBuffer())).toEqual(
    bytes,
  );
  expect(restored.pages[0].imagePlacement).toBeUndefined();
  expect(mergeBackup(book, restored).pages).toHaveLength(1);
  const layoutConflict = structuredClone(restored);
  layoutConflict.pages[0].extraWritingArea = false;
  expect(() => mergeBackup(book, layoutConflict)).toThrow("conflicts");
  const conflict = structuredClone(restored);
  conflict.pages[0].background = "blank";
  expect(() => mergeBackup(book, conflict)).toThrow("conflicts");
  expect(book.pages[0].background).toBeUndefined();
  const corrupt = JSON.parse(await file.text());
  corrupt.notebook.pages[0].sha256 = "0".repeat(64);
  await expect(
    readNotebookBackup(new Blob([JSON.stringify(corrupt)])),
  ).rejects.toThrow("integrity");
  book.pages[0].extraWritingArea = false;
  book.pages[0].background = "blank";
  book.pages[0].imagePlacement = { x: 100, y: 200, width: 400, height: 225 };
  book.pages[0].strokes = [
    { color: "#123456", width: 4, points: [{ x: 100, y: 100, p: 0.3 }] },
  ];
  const placed = await readNotebookBackup(await notebookBackup(book));
  expect(placed.pages[0].extraWritingArea).toBe(false);
  expect(placed.pages[0].background).toBe("blank");
  expect(placed.pages[0].imagePlacement).toEqual(book.pages[0].imagePlacement);
  expect(placed.pages[0].strokes).toEqual(book.pages[0].strokes);
});
