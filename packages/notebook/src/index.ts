import { validatePlacement, type ImagePlacement } from "./placement";
export {
  defaultPlacement,
  validatePlacement,
  moveImage,
  resizeImage,
} from "./placement";
export type { ImagePlacement, ImageCorner } from "./placement";
import { z } from "zod";
import { selectionBounds } from "@picknote/handwriting/selection";
import { validate as validateInk, type Stroke } from "@picknote/handwriting";
export const LIMITS = {
  pages: 40,
  bytes: 64 * 1024 * 1024,
  image: 16 * 1024 * 1024,
  points: 1_000_000,
};
export const captureSchema = z
  .strictObject({
    version: z.literal(1),
    method: z.enum(["direct-video", "visible-tab-crop"]),
    videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    title: z.string().max(512),
    sourceUrl: z.string().url().max(2048),
    videoTimeSeconds: z.number().finite().min(0).max(1e9),
    capturedAt: z.iso.datetime(),
    sourceWidth: z.number().int().min(1).max(8192),
    sourceHeight: z.number().int().min(1).max(8192),
    width: z.number().int().min(1).max(8192),
    height: z.number().int().min(1).max(8192),
    imageBytes: z.number().int().min(1).max(LIMITS.image),
    processingMs: z.number().finite().min(0).max(60000),
    paused: z.boolean(),
    playbackRate: z.number().finite().min(0).max(16),
    timingNote: z.string().max(512),
  })
  .refine(
    (m) =>
      m.width * m.height <= 16_777_216 &&
      m.sourceWidth * m.sourceHeight <= 16_777_216,
    "Pixel limit",
  );
export type CaptureMetadata = z.infer<typeof captureSchema>;
export const descriptorSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("capture"),
  id: z.uuid(),
  metadata: captureSchema,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  epoch: z.uuid().optional(),
  upstreamMs: z.number().finite().min(0).max(120000),
});
export type Descriptor = z.infer<typeof descriptorSchema>;
export const receiptSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal("stored"),
  id: z.uuid(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  ok: z.boolean(),
  error: z.string().max(200).optional(),
  metrics: z.record(z.string(), z.number().finite().min(0)).optional(),
});
export type Receipt = z.infer<typeof receiptSchema>;
export type PageBackground = "ruled" | "blank";
export const pageBackgroundSchema = z.enum(["ruled", "blank"]);
export type Page = {
  extraWritingArea?: boolean;
  background?: PageBackground;
  imagePlacement?: ImagePlacement;
  id: string;
  image: Blob;
  metadata: CaptureMetadata;
  sha256: string;
  strokes: Stroke[];
  createdAt: string;
  modifiedAt: string;
};
export type Notebook = {
  captureEpoch?: string;
  version: 1;
  id: string;
  title: string;
  pages: Page[];
  createdAt: string;
  modifiedAt: string;
};
export function geometry(meta: Pick<CaptureMetadata, "width" | "height">) {
  const width = 1000,
    imageHeight = (width * meta.height) / meta.width;
  return { width, imageHeight, height: imageHeight + 1000 };
}
// Missing layout flags retain the approved slide-plus-writing-area layout.
export function pageGeometry(
  page: Pick<Page, "metadata" | "imagePlacement" | "extraWritingArea">,
) {
  const g = geometry(page.metadata);
  if (page.extraWritingArea === false)
    g.height =
      (page.imagePlacement?.y ?? 0) +
      (page.imagePlacement?.height ?? g.imageHeight);
  return g;
}
export function hiddenAnnotationCount(
  page: Page,
  height = pageGeometry(page).height,
) {
  return page.strokes.filter((s) => {
    const b = selectionBounds([s]);
    return b.y + b.height > height + 1e-6;
  }).length;
}
export function validateNotebook(value: unknown): Notebook {
  const n = value as Notebook;
  if (
    !n ||
    n.version !== 1 ||
    (n.captureEpoch !== undefined &&
      !z.uuid().safeParse(n.captureEpoch).success) ||
    !z.uuid().safeParse(n.id).success ||
    typeof n.title !== "string" ||
    n.title.length > 200 ||
    !Array.isArray(n.pages) ||
    n.pages.length > LIMITS.pages ||
    !z.iso.datetime().safeParse(n.createdAt).success ||
    !z.iso.datetime().safeParse(n.modifiedAt).success
  )
    throw Error("Invalid combined notebook");
  let bytes = 0,
    points = 0;
  const ids = new Set<string>();
  for (const p of n.pages) {
    if (
      !p ||
      (p.extraWritingArea !== undefined &&
        typeof p.extraWritingArea !== "boolean") ||
      (p.background !== undefined &&
        !pageBackgroundSchema.safeParse(p.background).success) ||
      !z.uuid().safeParse(p.id).success ||
      ids.has(p.id) ||
      !(p.image instanceof Blob) ||
      p.image.type !== "image/png" ||
      !p.image.size ||
      p.image.size > LIMITS.image ||
      !/^[a-f0-9]{64}$/.test(p.sha256) ||
      !z.iso.datetime().safeParse(p.createdAt).success ||
      !z.iso.datetime().safeParse(p.modifiedAt).success
    )
      throw Error("Invalid notebook page");
    captureSchema.parse(p.metadata);
    if (p.imagePlacement !== undefined)
      validatePlacement(p.imagePlacement, p.metadata);
    if (p.metadata.imageBytes !== p.image.size)
      throw Error("Image byte count mismatch");
    validateInk({ version: 1, strokes: p.strokes });
    ids.add(p.id);
    bytes += p.image.size;
    for (const s of p.strokes) points += s.points.length;
  }
  if (bytes > LIMITS.bytes || points > LIMITS.points)
    throw Error("Notebook resource limit reached");
  return n;
}
export function blankNotebook(): Notebook {
  const t = new Date().toISOString();
  return {
    version: 1,
    id: crypto.randomUUID(),
    title: "Lecture notebook",
    pages: [],
    createdAt: t,
    modifiedAt: t,
  };
}
