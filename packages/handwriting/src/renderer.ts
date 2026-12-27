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
  snapshot() {
    return {
      softwareOnly: true,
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
              overBudget: values.filter((v) => v > 16.67).length,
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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
  }
  private transform(index: number, v: View) {
    const d = this.ratio;
    this.contexts[index].setTransform(
      d * v.scale,
      0,
      0,
      d * v.scale,
      d * v.x,
      d * v.y,
    );
  }
  private active(v: View, stroke?: Stroke) {
    if (stroke !== this.current) {
      this.clear(2);
      this.current = stroke;
      this.painted = 0;
    }
    if (!stroke) return;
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
      if (this.image.complete && this.image.naturalWidth)
        ctx.drawImage(this.image, 0, 0, g.width, g.imageHeight);
      ctx.strokeStyle = "#e1e6ed";
      ctx.lineWidth = 1;
      for (let y = g.imageHeight + 50; y < g.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(970, y);
        ctx.stroke();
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
  commit(v: View, strokes: Stroke[], stroke: Stroke) {
    if (this.inkDirty || this.backgroundDirty) {
      this.paint(v, strokes);
      return;
    }
    this.active(v, stroke);
    this.contexts[1].setTransform(1, 0, 0, 1, 0, 0);
    this.contexts[1].drawImage(this.canvases[2], 0, 0);
    this.cancel();
  }
  cancel() {
    this.clear(2);
    this.current = undefined;
    this.painted = 0;
  }
}
