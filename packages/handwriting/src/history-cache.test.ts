import { it, expect } from "vitest";
import { InkHistoryCache } from "./history-cache";
import { limits, type Stroke } from "./index";
const ink: Stroke = {
  color: "#123456",
  width: 4,
  points: [{ x: 10, y: 20, p: 0.7 }],
};
it("retains cut/paste undo and redo independently across page navigation without aliasing saved ink", () => {
  const cache = new InkHistoryCache(),
    initial = [ink],
    a = cache.get("a", initial);
  expect(a.strokes).not.toBe(initial);
  expect(a.strokes[0]).not.toBe(ink);
  a.replace([]); // Cut from page a.
  const b = cache.get("b", []);
  b.add(structuredClone(ink));
  expect(cache.get("a", [ink])).toBe(a);
  a.undo();
  expect(a.strokes).toEqual([ink]);
  expect(b.strokes).toEqual([ink]);
  cache.get("b", []).undo();
  expect(b.strokes).toEqual([]);
  cache.get("a", []).redo();
  expect(a.strokes).toEqual([]);
  cache.get("b", []).redo();
  expect(b.strokes).toEqual([ink]);
});
it("bounds past and future snapshots to 30 shared steps, evicting older-page steps first", () => {
  const cache = new InkHistoryCache(),
    a = cache.get("a", []),
    b = cache.get("b", []);
  for (let i = 0; i < 20; i++) a.replace(i % 2 ? [ink] : []);
  for (let i = 0; i < 20; i++) b.replace(i % 2 ? [ink] : []);
  expect(a.retainedSteps).toBe(10);
  expect(b.retainedSteps).toBe(20);
  b.undo();
  b.undo();
  expect(a.retainedSteps + b.retainedSteps).toBe(limits.history);
  a.replace([ink]);
  expect(a.retainedSteps + b.retainedSteps).toBe(limits.history);
  expect(a.retainedSteps).toBe(11);
  expect(b.retainedSteps).toBe(19);
});
it("bounds cached pages and validates new history input before caching", () => {
  const cache = new InkHistoryCache(),
    first = cache.get("0", []);
  for (let i = 1; i <= 40; i++) cache.get(String(i), []);
  expect(cache.get("0", [])).not.toBe(first);
  expect(() => cache.get("bad", [{ ...ink, width: 0 }])).toThrow();
  expect(() => cache.get("", [])).toThrow();
});
