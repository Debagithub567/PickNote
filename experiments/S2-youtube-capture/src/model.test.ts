import { it, expect } from "vitest";
import {
  videoId,
  dimensions,
  timestamp,
  containRect,
  screenshotCrop,
  CaptureHistory,
  bounds,
  type Metadata,
} from "./model";
it("validates standard YouTube identity without accepting lookalike hosts", () => {
  expect(videoId("https://www.youtube.com/watch?v=abcdefghijk&t=4")).toBe(
    "abcdefghijk",
  );
  for (const url of [
    "https://www.youtube.com.evil.test/watch?v=abcdefghijk",
    "https://www.youtube.com/shorts/abcdefghijk",
    "https://www.youtube.com/watch?v=bad",
    "http://www.youtube.com/watch?v=abcdefghijk",
  ])
    expect(() => videoId(url)).toThrow();
  expect(videoId("http://127.0.0.1:5180/watch?v=abcdefghijk", true)).toBe(
    "abcdefghijk",
  );
  expect(() => videoId("http://127.0.0.1:5180/watch?v=abcdefghijk")).toThrow();
});
it("keeps fractional and long timestamps and rejects invalid values", () => {
  expect(timestamp(12345.678)).toBe(12345.678);
  for (const n of [-1, NaN, Infinity]) expect(() => timestamp(n)).toThrow();
});
it("preserves dimensions and bounds allocation", () => {
  expect(dimensions(3840, 2160)).toEqual({ width: 3840, height: 2160 });
  for (const [w, h] of [
    [0, 1080],
    [1920.5, 1080],
    [8192, 8192],
    [10000, 1],
  ])
    expect(() => dimensions(w, h)).toThrow();
});
it("removes contain letterboxing and maps CSS coordinates to screenshot pixels", () => {
  const rect = containRect(
    { x: 10, y: 20, width: 800, height: 600 },
    1920,
    1080,
  );
  expect(rect).toEqual({ x: 10, y: 95, width: 800, height: 450 });
  expect(
    screenshotCrop(
      rect,
      { width: 1200, height: 800 },
      { width: 2400, height: 1600 },
    ),
  ).toEqual({ x: 20, y: 190, width: 1600, height: 900 });
});
it("rejects clipped or changed screenshot viewports", () => {
  for (const rect of [
    { x: -1, y: 0, width: 100, height: 100 },
    { x: 0, y: 0, width: 1201, height: 100 },
  ])
    expect(() =>
      screenshotCrop(
        rect,
        { width: 1200, height: 800 },
        { width: 1200, height: 800 },
      ),
    ).toThrow();
  expect(() =>
    screenshotCrop(
      { x: 0, y: 0, width: 100, height: 100 },
      { width: 1200, height: 800 },
      { width: 800, height: 800 },
    ),
  ).toThrow();
});
it("bounds temporary history by count and bytes and revokes every evicted URL", () => {
  let index = 0;
  const revoked: string[] = [];
  const h = new CaptureHistory(
    () => `blob:${++index}`,
    (u) => revoked.push(u),
  );
  const metadata = {} as Metadata;
  for (let i = 0; i < 25; i++) h.add({ blob: new Blob(["test"]), metadata });
  expect(h.entries).toHaveLength(20);
  expect(revoked).toHaveLength(5);
  h.clear();
  expect(revoked).toHaveLength(25);
  const large = new Blob([new Uint8Array(bounds.imageBytes)]);
  h.add({ blob: large, metadata });
  h.add({ blob: large, metadata });
  h.add({ blob: large, metadata });
  expect(h.entries).toHaveLength(2);
  expect(h.bytes).toBeLessThanOrEqual(bounds.historyBytes);
  expect(() =>
    h.add({
      blob: new Blob([new Uint8Array(bounds.imageBytes + 1)]),
      metadata,
    }),
  ).toThrow();
  h.clear();
});
