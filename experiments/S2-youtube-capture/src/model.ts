export const bounds = {
  pixels: 16777216,
  dimension: 8192,
  imageBytes: 24 * 1024 * 1024,
  historyBytes: 64 * 1024 * 1024,
  historyCount: 20,
};
export type Rect = { x: number; y: number; width: number; height: number };
export type Metadata = {
  version: 1;
  method: "direct-video" | "visible-tab-crop";
  videoId: string;
  title: string;
  sourceUrl: string;
  videoTimeSeconds: number;
  capturedAt: string;
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
  imageBytes: number;
  processingMs: number;
  paused: boolean;
  playbackRate: number;
  timingNote: string;
};
export type Capture = { blob: Blob; metadata: Metadata };
export function videoId(url: string, fixture = false): string {
  const u = new URL(url);
  if (
    !(
      u.protocol === "https:" &&
      ["www.youtube.com", "youtube.com"].includes(u.hostname)
    ) &&
    !(fixture && u.protocol === "http:" && u.hostname === "127.0.0.1")
  )
    throw Error("Only YouTube watch pages are supported");
  const id = u.pathname === "/watch" ? u.searchParams.get("v") : null;
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id))
    throw Error(
      "Open a standard YouTube /watch?v=… video; Shorts and embedded players are outside S2",
    );
  return id;
}
export function dimensions(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > bounds.dimension ||
    height > bounds.dimension ||
    width * height > bounds.pixels
  )
    throw Error("Frame unavailable or exceeds the 16-megapixel capture limit");
  return { width, height };
}
export function timestamp(value: number) {
  if (!Number.isFinite(value) || value < 0)
    throw Error("Video timestamp unavailable");
  return value;
}
export function containRect(
  box: Rect,
  sourceWidth: number,
  sourceHeight: number,
): Rect {
  dimensions(sourceWidth, sourceHeight);
  if (
    ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
    box.width <= 0 ||
    box.height <= 0
  )
    throw Error("Player geometry unavailable");
  const scale = Math.min(box.width / sourceWidth, box.height / sourceHeight),
    width = sourceWidth * scale,
    height = sourceHeight * scale;
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}
export function screenshotCrop(
  rect: Rect,
  viewport: { width: number; height: number },
  image: { width: number; height: number },
): Rect {
  if (
    ![
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      viewport.width,
      viewport.height,
      image.width,
      image.height,
    ].every(Number.isFinite) ||
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    rect.x < 0 ||
    rect.y < 0 ||
    rect.x + rect.width > viewport.width + 0.5 ||
    rect.y + rect.height > viewport.height + 0.5
  )
    throw Error("Keep the complete video visible for a cropped-tab capture");
  const sx = image.width / viewport.width,
    sy = image.height / viewport.height;
  if (sx <= 0 || sy <= 0 || Math.abs(sx / sy - 1) > 0.03)
    throw Error(
      "Screenshot viewport changed; retry without resizing or zooming",
    );
  const x = Math.max(0, Math.round(rect.x * sx)),
    y = Math.max(0, Math.round(rect.y * sy));
  return {
    x,
    y,
    width: Math.min(image.width - x, Math.round(rect.width * sx)),
    height: Math.min(image.height - y, Math.round(rect.height * sy)),
  };
}
export class CaptureHistory {
  entries: (Capture & { url: string })[] = [];
  constructor(
    private create: (b: Blob) => string = URL.createObjectURL,
    private revoke: (s: string) => void = URL.revokeObjectURL,
  ) {}
  get bytes() {
    return this.entries.reduce((n, c) => n + c.blob.size, 0);
  }
  add(c: Capture) {
    if (c.blob.size > bounds.imageBytes)
      throw Error("Encoded image exceeds the 24 MiB limit");
    const entry = { ...c, url: this.create(c.blob) };
    this.entries.unshift(entry);
    while (
      this.entries.length > bounds.historyCount ||
      this.bytes > bounds.historyBytes
    ) {
      const old = this.entries.pop()!;
      this.revoke(old.url);
    }
    return entry;
  }
  clear() {
    for (const entry of this.entries) this.revoke(entry.url);
    this.entries = [];
  }
}
