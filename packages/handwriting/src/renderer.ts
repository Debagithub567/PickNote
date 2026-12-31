import { drawCurve } from "./curves";
import { drawSegment, drawStroke, type Stroke, type View } from "./index";
export class InkTimings {
  enabled = false;
  private values: Record<string, number[]> = {};
  add(name: string, ms: number) {
    if (!this.enabled || !Number.isFinite(ms)) return;
    const values = (this.values[name] ??= []);
    if (values.length === 240) values.shift();
    values.push(ms);
  }
  count(name: string, n = 1) {
    if (this.enabled) this.counters[name] = (this.counters[name] ?? 0) + n;
  }
  private counters: Record<string, number> = {};
  snapshot() {
    return {
      softwareOnly: true,
      counters: { ...this.counters },
      sampleLimit: 240,
      budgetMs: 16.67,
      ...Object.fromEntries(
        Object.entries(this.values).map(([key, values]) => {
          const sorted = [...values].sort((a, b) => a - b),
            at = (p: number) =>
              +(
                sorted[
                  Math.min(sorted.length - 1, Math.floor(sorted.length * p))
                ] ?? 0
              ).toFixed(2);
          return [
            key,
            {
              samples: sorted.length,
              median: at(0.5),
              p95: at(0.95),
              max: at(1),
              ...(key.endsWith("Ms")
                ? { overBudget: values.filter((v) => v > 16.67).length }
                : {}),
            },
          ];
        }),
      ),
    };
  }
}
// Three bounded Canvas 2D layers share the exact editor/PDF world coordinates.
export class InkRenderer {
  private contexts: CanvasRenderingContext2D[];
  private ratio = 1;
  private inkDirty = true;
  private backgroundDirty = true;
  private current?: Stroke;
  private painted = 0;
  constructor(
    private canvases: HTMLCanvasElement[],
    private image: HTMLImageElement,
    private geometry: { width: number; imageHeight: number; height: number },
    private timings: InkTimings,
  ) {
    this.contexts = canvases.map((c) => c.getContext("2d")!);
  }
  private clipPage = false;
  setGeometry(
    value: { width: number; imageHeight: number; height: number },
    clipPage = false,
  ) {
    this.geometry = value;
    this.clipPage = clipPage;
    this.invalidate(true);
  }
  private imagePlacement?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  setImagePlacement(value: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) {
    this.imagePlacement = value;
    this.backgroundDirty = true;
  }
  private background: "ruled" | "blank" = "ruled";
  setBackground(value: "ruled" | "blank") {
    if (this.background !== value) {
      this.background = value;
      this.backgroundDirty = true;
    }
  }
  resize(width: number, height: number, dpr: number) {
    // At most 4M pixels per layer (48 MiB for three RGBA buffers, excluding browser copies).
    this.ratio = Math.min(
      dpr || 1,
      2,
      5120 / Math.max(1, width),
      3200 / Math.max(1, height),
      Math.sqrt(4194304 / Math.max(1, width * height)),
    );
    for (const cv of this.canvases) {
      cv.width = Math.max(1, Math.round(width * this.ratio));
      cv.height = Math.max(1, Math.round(height * this.ratio));
    }
    this.invalidate(true);
  }
  invalidate(background = false) {
    this.inkDirty = true;
    this.backgroundDirty ||= background;
  }
  private clear(index: number) {
    const ctx = this.contexts[index],
      cv = this.canvases[index];
    ctx.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
  }
  private transform(index: number, v: View) {
    const ctx = this.contexts[index];
    ctx.restore();
    ctx.save();
    const d = this.ratio;
    this.contexts[index].setTransform(
      d * v.scale,
      0,
      0,
      d * v.scale,
      d * v.x,
      d * v.y,
    );
    if (this.clipPage) {
      ctx.beginPath();
      ctx.rect(0, 0, this.geometry.width, this.geometry.height);
      ctx.clip();
    }
  }
  private active(v: View, stroke?: Stroke) {
    if (stroke !== this.current) {
      this.clear(2);
      this.current = stroke;
      this.painted = 0;
    }
    if (!stroke) return;
    if (stroke.rendering === "continuous-v1") {
      // Only immutable, look-ahead-complete curves enter the committed layer.
      this.transform(1, v);
      while (this.painted < stroke.points.length - 2)
        drawCurve(this.contexts[1], stroke, this.painted++);
      // The latest curve is provisional, so replace it instead of stamping over it.
      this.clear(2);
      this.transform(2, v);
      for (let i = this.painted; i < Math.max(1, stroke.points.length - 1); i++)
        drawCurve(this.contexts[2], stroke, i);
      return;
    }
    this.transform(2, v);
    for (let i = this.painted; i < stroke.points.length; i++)
      drawSegment(
        this.contexts[2],
        stroke.points[Math.max(0, i - 1)],
        stroke.points[i],
        stroke,
      );
    this.painted = stroke.points.length;
  }
  paint(v: View, strokes: Stroke[], stroke?: Stroke) {
    if (this.backgroundDirty) {
      this.clear(0);
      this.transform(0, v);
      const ctx = this.contexts[0],
        g = this.geometry;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, g.width, g.height);
      ctx.strokeStyle = "#e1e6ed";
      ctx.lineWidth = 1;
      for (
        let y = g.imageHeight + 50;
        !this.clipPage && this.background === "ruled" && y < g.height;
        y += 40
      ) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(970, y);
        ctx.stroke();
      }
      if (this.image.complete && this.image.naturalWidth) {
        const p = this.imagePlacement ?? {
          x: 0,
          y: 0,
          width: g.width,
          height: g.imageHeight,
        };
        ctx.drawImage(this.image, p.x, p.y, p.width, p.height);
      }
      this.backgroundDirty = false;
    }
    if (this.inkDirty) {
      const began = performance.now();
      this.clear(1);
      this.transform(1, v);
      for (const s of strokes) drawStroke(this.contexts[1], s);
      this.clear(2);
      this.current = undefined;
      this.painted = 0;
      this.inkDirty = false;
      this.timings.add("fullInkReplayMs", performance.now() - began);
    }
    this.active(v, stroke);
  }
  previewSelection(
    v: View,
    strokes: Stroke[],
    t: { scale: number; x: number; y: number },
  ) {
    this.clear(2);
    this.transform(2, v);
    const ctx = this.contexts[2];
    ctx.translate(t.x, t.y);
    ctx.scale(t.scale, t.scale);
    for (const stroke of strokes) drawStroke(ctx, stroke);
  }
  commit(v: View, strokes: Stroke[], stroke: Stroke) {
    if (this.inkDirty || this.backgroundDirty) {
      this.paint(v, strokes);
      return;
    }
    this.active(v, stroke);
    this.contexts[1].setTransform(1, 0, 0, 1, 0, 0);
    this.contexts[1].drawImage(this.canvases[2], 0, 0);
    this.cancel(false);
  }
  cancel(replay = true) {
    if (replay && this.current?.rendering === "continuous-v1")
      this.inkDirty = true;
    this.clear(2);
    this.current = undefined;
    this.painted = 0;
  }
}
