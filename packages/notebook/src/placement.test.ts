import { expect, it } from "vitest";
import {
  defaultPlacement,
  validatePlacement,
  resizeImage,
  moveImage,
} from "./placement";
const meta = { width: 640, height: 360 };
it("preserves legacy placement, aspect ratio, all corner anchors and fixed page bounds", () => {
  const original = defaultPlacement(meta);
  expect(original).toEqual({ x: 0, y: 0, width: 1000, height: 562.5 });
  for (const corner of ["nw", "ne", "sw", "se"] as const) {
    const p = { x: 200, y: 200, width: 400, height: 225 };
    for (const delta of [-10000, -50, 50, 10000]) {
      const next = resizeImage(p, corner, delta, delta, meta);
      expect(() => validatePlacement(next, meta)).not.toThrow();
      expect(corner.endsWith("e") ? next.x : next.x + next.width).toBeCloseTo(
        corner.endsWith("e") ? p.x : p.x + p.width,
      );
      expect(
        corner.startsWith("s") ? next.y : next.y + next.height,
      ).toBeCloseTo(corner.startsWith("s") ? p.y : p.y + p.height);
    }
  }
  expect(moveImage(original, 1000, 10000, meta)).toEqual({
    ...original,
    y: 1000,
  });
});
it("rejects malformed, distorted and off-page persisted placement", () => {
  for (const p of [
    { x: -1, y: 0, width: 100, height: 56.25 },
    { x: 900, y: 0, width: 200, height: 112.5 },
    { x: 0, y: 0, width: 0, height: 0 },
    { x: 0, y: 0, width: 100, height: 100 },
    { x: NaN, y: 0, width: 100, height: 56.25 },
  ])
    expect(() => validatePlacement(p, meta)).toThrow();
});
