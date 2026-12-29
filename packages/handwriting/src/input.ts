import type { Point } from "./index";
export type InkSample = {
  x: number;
  y: number;
  pressure: number;
  timeStamp: number;
  pointerType: string;
};
const alpha = (cutoff: number, dt: number) =>
  1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
// Speed-adaptive 1€ filtering in CSS pixels: zoom/DPR never alter the noise threshold.
// A 0.65px displacement cap limits positional lag; corners and final endpoints stay exact.
export class InkInput {
  private raw?: InkSample;
  private filtered?: Point;
  private speed = 0;
  private direction?: { x: number; y: number };
  readonly stats = {
    accepted: 0,
    duplicates: 0,
    outOfOrder: 0,
    invalid: 0,
    maxLagPx: 0,
    maxGapMs: 0,
  };
  push(s: InkSample, final = false): Point | undefined {
    if (![s.x, s.y, s.pressure, s.timeStamp].every(Number.isFinite)) {
      this.stats.invalid++;
      return;
    }
    const previous = this.raw;
    if (previous && s.timeStamp < previous.timeStamp) {
      this.stats.outOfOrder++;
      return;
    }
    if (
      previous &&
      s.x === previous.x &&
      s.y === previous.y &&
      (final || s.pressure === previous.pressure)
    ) {
      this.raw = s;
      if (
        final &&
        this.filtered &&
        (this.filtered.x !== s.x || this.filtered.y !== s.y)
      ) {
        this.filtered = { x: s.x, y: s.y, p: this.filtered.p };
        this.stats.accepted++;
        return this.filtered;
      }
      this.stats.duplicates++;
      return;
    }
    if (previous)
      this.stats.maxGapMs = Math.max(
        this.stats.maxGapMs,
        s.timeStamp - previous.timeStamp,
      );
    const dt = Math.min(
      0.05,
      Math.max(
        0.001,
        (s.timeStamp - (previous?.timeStamp ?? s.timeStamp - 8)) / 1000,
      ),
    );
    const dx = s.x - (previous?.x ?? s.x),
      dy = s.y - (previous?.y ?? s.y),
      distance = Math.hypot(dx, dy);
    const penPressure =
      s.pointerType === "pen"
        ? s.pressure > 0
          ? Math.min(1, s.pressure)
          : (this.filtered?.p ?? 0.15)
        : 0.5;
    this.speed += alpha(1, dt) * (distance / dt - this.speed);
    const blend = alpha(12 + 0.08 * this.speed, dt);
    const corner =
      this.direction &&
      distance > 1.2 &&
      Math.hypot(this.direction.x, this.direction.y) > 1.2 &&
      (dx * this.direction.x + dy * this.direction.y) /
        (distance * Math.hypot(this.direction.x, this.direction.y)) <
        0.5;
    const p =
      !this.filtered || final
        ? (this.filtered?.p ?? penPressure)
        : this.filtered.p + alpha(16, dt) * (penPressure - this.filtered.p);
    let x =
      !this.filtered || final || corner
        ? s.x
        : this.filtered.x + blend * (s.x - this.filtered.x);
    let y =
      !this.filtered || final || corner
        ? s.y
        : this.filtered.y + blend * (s.y - this.filtered.y);
    const lag = Math.hypot(s.x - x, s.y - y);
    if (lag > 0.65) {
      x = s.x + ((x - s.x) * 0.65) / lag;
      y = s.y + ((y - s.y) * 0.65) / lag;
    }
    if (distance > 0.3) this.direction = { x: dx, y: dy };
    this.raw = s;
    this.filtered = { x, y, p };
    this.stats.accepted++;
    this.stats.maxLagPx = Math.max(
      this.stats.maxLagPx,
      Math.hypot(s.x - x, s.y - y),
    );
    return this.filtered;
  }
}
