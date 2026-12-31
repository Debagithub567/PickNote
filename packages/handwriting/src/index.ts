import { drawCurve } from "./curves";
export { InkInput } from "./input";
export type Point = { x: number; y: number; p: number };
export type Stroke = {
  color: string;
  width: number;
  points: Point[];
  rendering?: "continuous-v1";
};
export type Notebook = { version: 1; strokes: Stroke[] };
export type View = { x: number; y: number; scale: number };
export const limits = {
  strokes: 2000,
  points: 250000,
  perStroke: 4096,
  history: 30,
};
export const pressure = (p: number, kind: string) =>
  kind === "pen" && Number.isFinite(p) && p > 0 ? Math.min(1, p) : 0.5;
export const toWorld = (x: number, y: number, v: View): Point => ({
  x: (x - v.x) / v.scale,
  y: (y - v.y) / v.scale,
  p: 0.5,
});
export function zoom(v: View, x: number, y: number, factor: number): View {
  const anchor = toWorld(x, y, v),
    scale = Math.max(0.25, Math.min(4, v.scale * factor));
  return { scale, x: x - anchor.x * scale, y: y - anchor.y * scale };
}
export function smooth(previous: Point, next: Point): Point {
  return {
    x: previous.x * 0.25 + next.x * 0.75,
    y: previous.y * 0.25 + next.y * 0.75,
    p: previous.p * 0.25 + next.p * 0.75,
  };
}
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
export function validate(value: unknown): Notebook {
  const n = value as Notebook;
  if (
    !n ||
    n.version !== 1 ||
    !Array.isArray(n.strokes) ||
    n.strokes.length > limits.strokes
  )
    throw Error("Invalid notebook");
  let count = 0;
  for (const s of n.strokes) {
    if (
      !s ||
      (s.rendering !== undefined && s.rendering !== "continuous-v1") ||
      typeof s.color !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(s.color) ||
      !finite(s.width) ||
      s.width < 1 ||
      s.width > 30 ||
      !Array.isArray(s.points) ||
      !s.points.length ||
      s.points.length > limits.perStroke
    )
      throw Error("Invalid stroke");
    count += s.points.length;
    for (const p of s.points)
      if (
        !p ||
        !finite(p.x) ||
        !finite(p.y) ||
        Math.abs(p.x) > 100000 ||
        Math.abs(p.y) > 100000 ||
        !finite(p.p) ||
        p.p < 0 ||
        p.p > 1
      )
        throw Error("Invalid point");
  }
  if (count > limits.points) throw Error("Notebook point limit reached");
  return n;
}
export const serialize = (strokes: Stroke[]) =>
  JSON.stringify(validate({ version: 1, strokes }));
export function deserialize(raw: string): Notebook {
  if (raw.length > 24000000) throw Error("Notebook too large");
  return validate(JSON.parse(raw));
}
function distance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function intersects(a: Point, b: Point, c: Point, d: Point) {
  const cross = (u: Point, v: Point, w: Point) =>
    (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
  return (
    cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
  );
}
export class History {
  strokes: Stroke[] = [];
  private past: Stroke[][] = [];
  private future: Stroke[][] = [];
  constructor(private readonly onChange?: () => void) {}
  get retainedSteps() {
    return this.past.length + this.future.length;
  }
  discardOldestStep() {
    if (this.past.length) this.past.shift();
    else this.future.shift();
  }
  private grouped = false;
  private groupSaved = false;
  beginGroup() {
    this.grouped = true;
    this.groupSaved = false;
  }
  endGroup() {
    this.grouped = false;
    this.groupSaved = false;
  }
  replace(next: Stroke[]) {
    validate({ version: 1, strokes: next });
    if (!this.grouped || !this.groupSaved) {
      this.past.push(this.strokes);
      if (this.past.length > limits.history) this.past.shift();
      this.groupSaved = true;
    }
    this.strokes = next;
    this.future = [];
    this.onChange?.();
  }
  add(s: Stroke) {
    this.replace([...this.strokes, s]);
  }
  clear() {
    this.replace([]);
  }
  undo() {
    const s = this.past.pop();
    if (s) {
      this.future.push(this.strokes);
      this.strokes = s;
      this.onChange?.();
    }
  }
  redo() {
    const s = this.future.pop();
    if (s) {
      this.past.push(this.strokes);
      this.strokes = s;
      this.onChange?.();
    }
  }
  erase(
    a: Point,
    b: Point,
    r: number,
    canErase: (stroke: Stroke) => boolean = () => true,
  ) {
    const next = this.strokes.filter(
      (s) =>
        !canErase(s) ||
        !s.points.some(
          (p, i) =>
            distance(p, a, b) <= r + s.width / 2 ||
            (i > 0 &&
              (distance(a, s.points[i - 1], p) <= r + s.width / 2 ||
                distance(b, s.points[i - 1], p) <= r + s.width / 2 ||
                intersects(a, b, s.points[i - 1], p))),
        ),
    );
    if (next.length !== this.strokes.length) this.replace(next);
  }
}
export function drawSegment(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  s: Stroke,
) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = s.width * (0.2 + (0.8 * (a.p + b.p)) / 2);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(b.x, b.y, ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.fill();
}
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  if (s.rendering === "continuous-v1") {
    for (let i = 0; i < Math.max(1, s.points.length - 1); i++)
      drawCurve(ctx, s, i);
    return;
  }
  s.points.forEach((p, i) =>
    drawSegment(ctx, s.points[Math.max(0, i - 1)], p, s),
  );
}
