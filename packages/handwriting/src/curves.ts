import type { Point, Stroke } from "./index";
const midpointTangent = (a: Point, b: Point, c: Point) => {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = c.x - b.x,
    v = c.y - b.y;
  // Stop tangents at sharp turns; interpolate through every stored point.
  if (x * u + y * v <= 0.5 * Math.hypot(x, y) * Math.hypot(u, v))
    return { x: 0, y: 0 };
  return { x: (c.x - a.x) / 2, y: (c.y - a.y) / 2 };
};
export function curvePoints(s: Stroke, index: number): Point[] {
  const a = s.points[index],
    b = s.points[Math.min(index + 1, s.points.length - 1)];
  const t0 = index
    ? midpointTangent(s.points[index - 1], a, b)
    : { x: b.x - a.x, y: b.y - a.y };
  const t1 =
    index + 2 < s.points.length
      ? midpointTangent(a, b, s.points[index + 2])
      : { x: b.x - a.x, y: b.y - a.y };
  const clamp = (v: number, a: number, b: number) =>
    Math.max(Math.min(a, b), Math.min(Math.max(a, b), v));
  const c = {
    x: clamp(a.x + t0.x / 3, a.x, b.x),
    y: clamp(a.y + t0.y / 3, a.y, b.y),
  };
  const d = {
    x: clamp(b.x - t1.x / 3, a.x, b.x),
    y: clamp(b.y - t1.y / 3, a.y, b.y),
  };
  const count = Math.max(
    1,
    Math.min(32, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2)),
  );
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count,
      u = 1 - t;
    return {
      x:
        u * u * u * a.x +
        3 * u * u * t * c.x +
        3 * u * t * t * d.x +
        t * t * t * b.x,
      y:
        u * u * u * a.y +
        3 * u * u * t * c.y +
        3 * u * t * t * d.y +
        t * t * t * b.y,
      p: a.p + (b.p - a.p) * t,
    };
  });
}
export const inkRadius = (s: Stroke, p: Point) =>
  (s.width * (0.2 + 0.8 * p.p)) / 2;
export function ribbon(s: Stroke, points: Point[]) {
  const left: { x: number; y: number }[] = [],
    right: { x: number; y: number }[] = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1,
      r = inkRadius(s, p);
    const x = (-(b.y - a.y) / length) * r,
      y = ((b.x - a.x) / length) * r;
    left.push({ x: p.x + x, y: p.y + y });
    right.push({ x: p.x - x, y: p.y - y });
  });
  return [...left, ...right.reverse()];
}
export function drawCurve(
  ctx: CanvasRenderingContext2D,
  s: Stroke,
  index: number,
) {
  const points = curvePoints(s, index),
    outline = ribbon(s, points);
  ctx.fillStyle = s.color;
  ctx.beginPath();
  ctx.moveTo(outline[0].x, outline[0].y);
  for (const p of outline.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fill();
  for (const p of [points[0], points.at(-1)!]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, inkRadius(s, p), 0, Math.PI * 2);
    ctx.fill();
  }
}
