import { describe, it, expect } from "vitest";
import {
  History,
  pressure,
  smooth,
  toWorld,
  zoom,
  serialize,
  deserialize,
  validate,
  limits,
  type Stroke,
} from "./index";
const stroke = (): Stroke => ({
  color: "#123456",
  width: 4,
  points: [
    { x: 10, y: 10, p: 0.2 },
    { x: 100, y: 10, p: 0.8 },
  ],
});
describe("handwriting model", () => {
  it("creates strokes and handles pressure fallbacks", () => {
    const h = new History();
    h.add(stroke());
    expect(h.strokes).toHaveLength(1);
    expect(pressure(0.8, "pen")).toBe(0.8);
    expect(pressure(2, "pen")).toBe(1);
    for (const p of [0, -1, NaN]) expect(pressure(p, "pen")).toBe(0.5);
    expect(pressure(0.9, "mouse")).toBe(0.5);
    expect(smooth({ x: 0, y: 0, p: 0.2 }, { x: 4, y: 8, p: 1 })).toEqual({
      x: 3,
      y: 6,
      p: 0.8,
    });
  });
  it("inverts pan and zoom and preserves the anchor at clamped zoom", () => {
    const v = { x: 40, y: -30, scale: 2 };
    expect(toWorld(60, 10, v)).toEqual({ x: 10, y: 20, p: 0.5 });
    for (const factor of [0.01, 1.4, 100]) {
      const z = zoom(v, 200, 300, factor);
      expect(toWorld(200, 300, z).x).toBeCloseTo(toWorld(200, 300, v).x);
      expect(toWorld(200, 300, z).y).toBeCloseTo(toWorld(200, 300, v).y);
      expect(z.scale).toBeGreaterThanOrEqual(0.25);
      expect(z.scale).toBeLessThanOrEqual(4);
    }
  });
  it("undoes, redoes, clears and invalidates redo on edits", () => {
    const h = new History();
    h.add(stroke());
    h.clear();
    h.undo();
    expect(h.strokes).toHaveLength(1);
    h.redo();
    expect(h.strokes).toHaveLength(0);
    h.undo();
    h.add(stroke());
    h.redo();
    expect(h.strokes).toHaveLength(2);
  });
  it("erases through sparse segment interiors and supports undo", () => {
    const h = new History();
    h.add(stroke());
    h.erase({ x: 50, y: 10, p: 1 }, { x: 50, y: 10, p: 1 }, 2);
    expect(h.strokes).toHaveLength(0);
    h.undo();
    expect(h.strokes).toHaveLength(1);
    h.erase({ x: 500, y: 500, p: 1 }, { x: 600, y: 500, p: 1 }, 2);
    expect(h.strokes).toHaveLength(1);
  });
  it("erases crossing segments and groups a gesture as one undo", () => {
    const h = new History();
    h.add(stroke());
    h.add({
      ...stroke(),
      points: [
        { x: 10, y: 50, p: 1 },
        { x: 100, y: 50, p: 1 },
      ],
    });
    h.beginGroup();
    h.erase({ x: 50, y: -20, p: 1 }, { x: 50, y: 30, p: 1 }, 1);
    h.erase({ x: 50, y: 30, p: 1 }, { x: 50, y: 80, p: 1 }, 1);
    h.endGroup();
    expect(h.strokes).toHaveLength(0);
    h.undo();
    expect(h.strokes).toHaveLength(2);
  });
  it("round trips exact points and rejects malformed storage", () => {
    expect(deserialize(serialize([stroke()])).strokes).toEqual([stroke()]);
    for (const bad of [
      null,
      {},
      { version: 2, strokes: [] },
      { version: 1, strokes: [{ ...stroke(), width: Infinity }] },
      {
        version: 1,
        strokes: [{ ...stroke(), points: [{ x: NaN, y: 0, p: 0.5 }] }],
      },
      { version: 1, strokes: [{ ...stroke(), color: "red" }] },
    ])
      expect(() => validate(bad)).toThrow();
    expect(() => deserialize("{")).toThrow();
  });
  it("bounds resources and undo history", () => {
    const h = new History();
    for (let i = 0; i < 40; i++) h.add(stroke());
    for (let i = 0; i < 40; i++) h.undo();
    expect(h.strokes).toHaveLength(10);
    expect(() =>
      validate({
        version: 1,
        strokes: Array.from({ length: limits.strokes + 1 }, stroke),
      }),
    ).toThrow();
    expect(() =>
      validate({
        version: 1,
        strokes: [
          {
            ...stroke(),
            points: Array(limits.perStroke + 1).fill({ x: 0, y: 0, p: 1 }),
          },
        ],
      }),
    ).toThrow();
  });
  it("handles 1000 strokes with serialization, erasing and history", () => {
    const h = new History();
    for (let i = 0; i < 1000; i++) h.add(stroke());
    const raw = serialize(h.strokes);
    expect(deserialize(raw).strokes).toHaveLength(1000);
    h.erase({ x: 50, y: 10, p: 1 }, { x: 50, y: 10, p: 1 }, 2);
    expect(h.strokes).toHaveLength(0);
    h.undo();
    expect(h.strokes).toHaveLength(1000);
  });
});

it("keeps protected hidden strokes when erasing and retains undo/redo", () => {
  const h = new History(),
    visible = stroke(),
    hidden = stroke();
  h.replace([visible, hidden]);
  h.erase(
    { x: 10, y: 10, p: 1 },
    { x: 100, y: 10, p: 1 },
    12,
    (s) => s === visible,
  );
  expect(h.strokes).toEqual([hidden]);
  h.undo();
  expect(h.strokes).toHaveLength(2);
  h.redo();
  expect(h.strokes).toEqual([hidden]);
});
