import { describe, it, expect } from "vitest";
import { History, type Stroke } from "./index";
import {
  selectStrokes,
  selectionBounds,
  transformStrokes,
  moveSelection,
  resizeSelection,
  pasteStrokes,
  copyStrokes,
  transformBounds,
  contains,
} from "./selection";
const stroke = (points: number[][], continuous = true, width = 4): Stroke => ({
  color: "#aa2244",
  width,
  ...(continuous ? { rendering: "continuous-v1" as const } : {}),
  points: points.map(([x, y], i) => ({ x, y, p: i % 2 ? 0.9 : 0.3 })),
});
const square = [
  { x: 40, y: 40 },
  { x: 60, y: 40 },
  { x: 60, y: 60 },
  { x: 40, y: 60 },
];
describe("whole stroke lasso geometry", () => {
  for (const continuous of [false, true]) {
    it(`selects crossing segments, enclosed strokes, taps and multiple strokes (${continuous})`, () => {
      const strokes = [
        stroke(
          [
            [0, 50],
            [100, 50],
          ],
          continuous,
        ),
        stroke(
          [
            [45, 45],
            [55, 55],
          ],
          continuous,
        ),
        stroke([[50, 50]], continuous),
        stroke([[70, 70]], continuous),
      ];
      expect(selectStrokes(strokes, square)).toEqual([0, 1, 2]);
      expect(strokes[0].points).toHaveLength(2);
    });
    it(`rejects box-only overlap and respects concave indentations (${continuous})`, () => {
      expect(
        selectStrokes(
          [
            stroke(
              [
                [0, 0],
                [100, 100],
              ],
              continuous,
            ),
          ],
          [
            { x: 70, y: 10 },
            { x: 90, y: 10 },
            { x: 90, y: 30 },
            { x: 70, y: 30 },
          ],
        ),
      ).toEqual([]);
      const concave = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 20 },
        { x: 20, y: 20 },
        { x: 20, y: 100 },
        { x: 0, y: 100 },
      ];
      expect(
        selectStrokes(
          [
            stroke(
              [
                [50, 50],
                [70, 70],
              ],
              continuous,
            ),
            stroke(
              [
                [5, 50],
                [15, 60],
              ],
              continuous,
            ),
          ],
          concave,
        ),
      ).toEqual([1]);
    });
    it(`includes pressure-sensitive edge tangency and collinear boundary contact (${continuous})`, () => {
      const s = stroke(
        [
          [20, 39],
          [80, 39],
        ],
        continuous,
        10,
      );
      expect(selectStrokes([s], square)).toEqual([0]);
      expect(
        selectStrokes(
          [
            stroke(
              [
                [40, 40],
                [60, 40],
              ],
              continuous,
            ),
          ],
          square,
        ),
      ).toEqual([0]);
      expect(
        selectStrokes(
          [
            stroke(
              [
                [20, 35],
                [80, 35],
              ],
              continuous,
              1,
            ),
          ],
          square,
        ),
      ).toEqual([]);
    });
  }
  it("uses rendered curve geometry rather than control point lines", () => {
    const s = stroke(
      [
        [0, 0],
        [40, 10],
        [80, 50],
        [100, 90],
      ],
      true,
      1,
    );
    // Curve between (40,10) and (80,50) bends away from its straight chord.
    const at = { x: 49.37, y: 15.63 };
    expect(
      selectStrokes(
        [s],
        [
          { x: at.x - 1, y: at.y - 1 },
          { x: at.x + 1, y: at.y - 1 },
          { x: at.x + 1, y: at.y + 1 },
          { x: at.x - 1, y: at.y + 1 },
        ],
      ),
    ).toEqual([0]);
  });
  it("rejects malformed and oversized paths", () => {
    expect(selectStrokes([stroke([[50, 50]])], [])).toEqual([]);
    expect(
      selectStrokes([stroke([[50, 50]])], [...square, { x: NaN, y: 0 }]),
    ).toEqual([]);
    expect(
      selectStrokes([stroke([[50, 50]])], Array(513).fill(square[0])),
    ).toEqual([]);
    expect(contains({ x: 40, y: 50 }, square)).toBe(true);
  });
});
describe("selection transforms and bounded history", () => {
  const original = [
      stroke([
        [100, 100],
        [200, 120],
      ]),
      stroke(
        [
          [150, 150],
          [170, 180],
        ],
        false,
        8,
      ),
    ],
    page = { width: 1000, height: 1500 };
  it("moves without mutating colours, pressure, rendering or thickness; clamps page edges", () => {
    const before = structuredClone(original),
      b = selectionBounds(original),
      t = moveSelection(b, 100, 200, page),
      moved = transformStrokes(original, t);
    expect(original).toEqual(before);
    expect(moved[0]).toMatchObject({
      color: original[0].color,
      width: 4,
      rendering: "continuous-v1",
    });
    expect(moved[0].points[0]).toEqual({ x: 200, y: 300, p: 0.3 });
    const clamped = transformBounds(b, moveSelection(b, 1e8, -1e8, page));
    expect(clamped.x + clamped.width).toBeCloseTo(1000);
    expect(clamped.y).toBe(0);
  });
  for (const corner of ["nw", "ne", "sw", "se"] as const)
    it(`resizes proportionally from ${corner}, preserves opposite corner and respects page/width limits`, () => {
      const b = selectionBounds(original),
        t = resizeSelection(b, corner, 25, 40, page, original),
        next = transformStrokes(original, t),
        n = selectionBounds(next);
      expect(n.width / n.height).toBeCloseTo(b.width / b.height);
      expect(next[0].points.map((p) => p.p)).toEqual(
        original[0].points.map((p) => p.p),
      );
      const anchor = (bounds: typeof b) => ({
        x: bounds.x + (corner.endsWith("w") ? bounds.width : 0),
        y: bounds.y + (corner.startsWith("n") ? bounds.height : 0),
      });
      expect(anchor(n).x).toBeCloseTo(anchor(b).x);
      expect(anchor(n).y).toBeCloseTo(anchor(b).y);
      const tiny = transformStrokes(
        original,
        resizeSelection(b, corner, 1e9, -1e9, page, original),
      );
      expect(tiny.every((s) => s.width >= 1 && s.width <= 30)).toBe(true);
    });
  it("copies independently and fits cross-page paste without changing relative geometry", () => {
    const copied = copyStrokes(original);
    copied[0].points[0].x = 101;
    expect(original[0].points[0].x).toBe(100);
    const pasted = pasteStrokes(
      original,
      { width: 60, height: 80 },
      { x: 999, y: 999 },
    );
    const b = selectionBounds(pasted);
    expect(b.x + b.width).toBeCloseTo(60);
    expect(b.y + b.height).toBeLessThanOrEqual(80.00001);
    expect(pasted[1].color).toBe(original[1].color);
  });
  it("records one history step per move/resize, then duplicate, delete, cut and paste undo/redo", () => {
    const history = new History();
    history.strokes = original;
    const b = selectionBounds(original),
      moved = transformStrokes(original, moveSelection(b, 100, 50, page));
    const snapshots = [
      original,
      moved,
      transformStrokes(
        moved,
        resizeSelection(selectionBounds(moved), "se", 40, 40, page, moved),
      ),
    ];
    snapshots.push([
      ...snapshots[2],
      ...pasteStrokes(snapshots[2], page, { x: 400, y: 500 }),
    ]);
    snapshots.push(snapshots[3].slice(2));
    snapshots.push([]);
    snapshots.push(copyStrokes(original));
    snapshots.slice(1).forEach((s) => history.replace(s));
    for (let i = snapshots.length - 2; i >= 0; i--) {
      history.undo();
      expect(history.strokes).toEqual(snapshots[i]);
    }
    for (let i = 1; i < snapshots.length; i++) {
      history.redo();
      expect(history.strokes).toEqual(snapshots[i]);
    }
  });
  it("rejects invalid transforms and legacy schema violations before modification", () => {
    for (const scale of [NaN, Infinity, 0, -1])
      expect(() => transformStrokes(original, { scale, x: 0, y: 0 })).toThrow();
    expect(() =>
      transformStrokes(original, { scale: 100, x: 0, y: 0 }),
    ).toThrow();
    expect(() =>
      transformStrokes(original, { scale: 1, x: 1e9, y: 0 }),
    ).toThrow();
  });
});
