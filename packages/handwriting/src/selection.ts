import { validate, type Stroke } from "./index";
import { curvePoints, inkRadius, ribbon } from "./curves";
export type XY = { x: number; y: number };
export type Bounds = XY & { width: number; height: number };
export type Transform = { scale: number; x: number; y: number };
export type Corner = "nw" | "ne" | "sw" | "se";
const identity: Transform = { scale: 1, x: 0, y: 0 };
const cross = (a: XY, b: XY, c: XY) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function distance(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function onSegment(p: XY, a: XY, b: XY) {
  return distance(p, a, b) < 1e-7;
}
function intersects(a: XY, b: XY, c: XY, d: XY) {
  return (
    (cross(a, b, c) * cross(a, b, d) < 0 &&
      cross(c, d, a) * cross(c, d, b) < 0) ||
    onSegment(a, c, d) ||
    onSegment(b, c, d) ||
    onSegment(c, a, b) ||
    onSegment(d, a, b)
  );
}
export function contains(p: XY, polygon: XY[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (onSegment(p, a, b)) return true;
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
function overlaps(a: Bounds, b: Bounds) {
  return (
    a.x <= b.x + b.width &&
    b.x <= a.x + a.width &&
    a.y <= b.y + b.height &&
    b.y <= a.y + a.height
  );
}
function pointBounds(points: XY[], radius = 0): Bounds {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const p of points) {
    x = Math.min(x, p.x);
    y = Math.min(y, p.y);
    right = Math.max(right, p.x);
    bottom = Math.max(bottom, p.y);
  }
  return {
    x: x - radius,
    y: y - radius,
    width: right - x + radius * 2,
    height: bottom - y + radius * 2,
  };
}
export function selectionBounds(strokes: Stroke[]): Bounds {
  if (!strokes.length) throw Error("Select handwriting first");
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const s of strokes) {
    // Continuous curves stay inside their endpoint coordinate extents.
    const b = pointBounds(s.points, s.width / 2);
    x = Math.min(x, b.x);
    y = Math.min(y, b.y);
    right = Math.max(right, b.x + b.width);
    bottom = Math.max(bottom, b.y + b.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}
/** Intersect the actual rendered ribbons/caps (or legacy round segments), not stroke boxes. */
export function selectStrokes(strokes: Stroke[], polygon: XY[]): number[] {
  if (
    polygon.length < 3 ||
    polygon.length > 512 ||
    polygon.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    return [];
  const bounds = pointBounds(polygon);
  const edges = polygon.map((p, i) => {
    const end = polygon[(i + 1) % polygon.length];
    return { a: p, b: end, bounds: pointBounds([p, end]) };
  });
  function disk(p: XY, r: number) {
    const box = pointBounds([p], r);
    return (
      contains(p, polygon) ||
      edges.some((e) => overlaps(box, e.bounds) && distance(p, e.a, e.b) <= r)
    );
  }
  function shape(points: XY[]) {
    const box = pointBounds(points);
    if (!overlaps(bounds, box)) return false;
    // A polygon intersection requires a contained vertex or crossing boundaries.
    // One vertex per polygon suffices after all crossing edges are checked.
    if (contains(points[0], polygon) || contains(polygon[0], points))
      return true;
    const nearby = edges.filter((e) => overlaps(box, e.bounds));
    return points.some((a, i) => {
      const b = points[(i + 1) % points.length],
        segment = pointBounds([a, b]);
      return nearby.some(
        (e) => overlaps(segment, e.bounds) && intersects(a, b, e.a, e.b),
      );
    });
  }
  const selected: number[] = [];
  strokes.forEach((s, index) => {
    if (!overlaps(bounds, selectionBounds([s]))) return;
    for (let i = 0; i < Math.max(1, s.points.length - 1); i++) {
      if (s.rendering === "continuous-v1") {
        const a = s.points[i],
          b = s.points[Math.min(i + 1, s.points.length - 1)];
        if (!overlaps(bounds, pointBounds([a, b], s.width / 2))) continue;
        const points = curvePoints(s, i);
        if (
          shape(ribbon(s, points)) ||
          disk(points[0], inkRadius(s, points[0])) ||
          disk(points.at(-1)!, inkRadius(s, points.at(-1)!))
        ) {
          selected.push(index);
          break;
        }
      } else {
        const a = s.points[i],
          b = s.points[Math.min(i + 1, s.points.length - 1)],
          r = (s.width * (0.2 + (0.8 * (a.p + b.p)) / 2)) / 2;
        if (!overlaps(bounds, pointBounds([a, b], r))) continue;
        if (
          contains(a, polygon) ||
          contains(b, polygon) ||
          edges.some(
            ({ a: c, b: d }) =>
              intersects(a, b, c, d) ||
              Math.min(
                distance(a, c, d),
                distance(b, c, d),
                distance(c, a, b),
                distance(d, a, b),
              ) <= r,
          )
        ) {
          selected.push(index);
          break;
        }
      }
    }
  });
  return selected;
}
export function transformBounds(b: Bounds, t: Transform): Bounds {
  return {
    x: b.x * t.scale + t.x,
    y: b.y * t.scale + t.y,
    width: b.width * t.scale,
    height: b.height * t.scale,
  };
}
export function moveSelection(
  b: Bounds,
  dx: number,
  dy: number,
  page: { width: number; height: number },
): Transform {
  return {
    scale: 1,
    x: Math.max(-b.x, Math.min(page.width - b.x - b.width, dx)),
    y: Math.max(-b.y, Math.min(page.height - b.y - b.height, dy)),
  };
}
export function resizeSelection(
  b: Bounds,
  corner: Corner,
  dx: number,
  dy: number,
  page: { width: number; height: number },
  strokes: Stroke[],
): Transform {
  const ax = corner.endsWith("w") ? b.x + b.width : b.x,
    ay = corner.startsWith("n") ? b.y + b.height : b.y;
  const vx = corner.endsWith("w") ? -b.width : b.width,
    vy = corner.startsWith("n") ? -b.height : b.height;
  const requested = ((vx + dx) * vx + (vy + dy) * vy) / (vx * vx + vy * vy);
  const max = Math.min(
    vx < 0 ? ax / b.width : (page.width - ax) / b.width,
    vy < 0 ? ay / b.height : (page.height - ay) / b.height,
    ...strokes.map((s) => 30 / s.width),
  );
  const min = Math.max(...strokes.map((s) => 1 / s.width));
  if (max < min) return identity;
  const scale = Math.max(min, Math.min(max, requested));
  return { scale, x: ax * (1 - scale), y: ay * (1 - scale) };
}
export function transformStrokes(strokes: Stroke[], t: Transform): Stroke[] {
  if (
    !Number.isFinite(t.scale) ||
    t.scale <= 0 ||
    !Number.isFinite(t.x) ||
    !Number.isFinite(t.y)
  )
    throw Error("Invalid handwriting transform");
  return validate({
    version: 1,
    strokes: strokes.map((s) => ({
      ...s,
      width: s.width * t.scale,
      points: s.points.map((p) => ({
        ...p,
        x: p.x * t.scale + t.x,
        y: p.y * t.scale + t.y,
      })),
    })),
  }).strokes;
}
/** Clone a bounded in-app clipboard; never share notebook references. */
export function copyStrokes(strokes: Stroke[]) {
  validate({ version: 1, strokes });
  return structuredClone(strokes);
}
export function pasteStrokes(
  strokes: Stroke[],
  page: { width: number; height: number },
  target: XY,
): Stroke[] {
  const b = selectionBounds(strokes),
    scale = Math.min(1, page.width / b.width, page.height / b.height);
  const x = Math.max(0, Math.min(page.width - b.width * scale, target.x)),
    y = Math.max(0, Math.min(page.height - b.height * scale, target.y));
  return transformStrokes(strokes, {
    scale,
    x: x - b.x * scale,
    y: y - b.y * scale,
  });
}
