import { expect, it } from "vitest";
import { InkInput } from "./input";
import { curvePoints } from "./curves";
import type { Stroke } from "./index";
const sample = (x: number, y: number, timeStamp: number, pressure = 0.2) => ({
  x,
  y,
  timeStamp,
  pressure,
  pointerType: "pen",
});
it("drops duplicate/backward/invalid samples without discarding a distinct equal-time endpoint", () => {
  const input = new InkInput();
  expect(input.push(sample(0, 0, 10))).toEqual({ x: 0, y: 0, p: 0.2 });
  expect(input.push(sample(0, 0, 10))).toBeUndefined();
  expect(input.push(sample(5, 0, 9))).toBeUndefined();
  expect(input.push(sample(NaN, 0, 12))).toBeUndefined();
  expect(input.push(sample(1, 0, 10))).toBeDefined();
  expect(input.stats).toMatchObject({
    duplicates: 1,
    outOfOrder: 1,
    invalid: 1,
    accepted: 2,
  });
});
it("damps stationary pressure/noise without medium-pressure blobs and finishes at the true pen endpoint", () => {
  const input = new InkInput();
  input.push(sample(0, 0, 0, 0.02));
  const values = Array.from({ length: 40 }, (_, i) =>
    input.push(sample(i % 2 ? 0.15 : -0.15, 0, (i + 1) * 4, i % 2 ? 0 : 0.02))!,
  );
  expect(Math.max(...values.map((p) => Math.abs(p.x)))).toBeLessThan(0.15);
  expect(values.every((p) => p.p <= 0.021)).toBe(true);
  input.push(sample(10, 2, 200));
  expect(input.push(sample(10, 2, 210, 0), true)).toMatchObject({
    x: 10,
    y: 2,
  });
  expect(input.stats.maxLagPx).toBeLessThanOrEqual(0.65000001);
});
it("bounds rapid-writing lag and retains corners, small letters and single-point dots", () => {
  for (const hz of [60, 120, 240]) {
    const input = new InkInput();
    for (let i = 0; i < 20; i++) {
      const p = input.push(sample(i * 5, 0, (i * 1000) / hz))!;
      expect(Math.abs(p.x - i * 5)).toBeLessThanOrEqual(0.65000001);
    }
    expect(input.push(sample(95, 5, (21 * 1000) / hz))).toMatchObject({
      x: 95,
      y: 5,
    });
  }
  const dot = new InkInput();
  expect(dot.push(sample(3, 4, 0))).toMatchObject({ x: 3, y: 4 });
  expect(dot.push(sample(3, 4, 10, 0), true)).toBeUndefined();
});
it("interpolates exactly through points without overshoot, preserves corners and finalizes curves independently of future points", () => {
  const s: Stroke = {
    rendering: "continuous-v1",
    color: "#123456",
    width: 4,
    points: [
      { x: 0, y: 0, p: 0.1 },
      { x: 2, y: 0, p: 0.2 },
      { x: 2, y: 2, p: 0.4 },
    ],
  };
  const first = curvePoints(s, 0);
  expect(first[0]).toEqual(s.points[0]);
  expect(first.at(-1)).toEqual(s.points[1]);
  for (const p of first) {
    expect(p.y).toBe(0);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(2);
  }
  s.points.push({ x: 0, y: 2, p: 0.3 });
  expect(curvePoints(s, 0)).toEqual(first);
  const dot = { ...s, points: [{ x: 1, y: 1, p: 0.5 }] };
  expect(curvePoints(dot, 0)).toEqual([dot.points[0], dot.points[0]]);
});
