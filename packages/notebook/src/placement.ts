import { z } from "zod";
import { geometry, type CaptureMetadata } from "./index";
export const imagePlacementSchema = z.strictObject({
  x: z.number().finite().min(0),
  y: z.number().finite().min(0),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});
export type ImagePlacement = z.infer<typeof imagePlacementSchema>;
export type ImageCorner = "nw" | "ne" | "sw" | "se";
type Meta = Pick<CaptureMetadata, "width" | "height">;
export function defaultPlacement(meta: Meta): ImagePlacement {
  const g = geometry(meta);
  return { x: 0, y: 0, width: g.width, height: g.imageHeight };
}
export function validatePlacement(value: unknown, meta: Meta): ImagePlacement {
  const p = imagePlacementSchema.parse(value),
    g = geometry(meta);
  if (
    p.x + p.width > g.width + 1e-6 ||
    p.y + p.height > g.height + 1e-6 ||
    Math.abs(p.width / p.height - meta.width / meta.height) > 1e-6
  )
    throw Error("Image placement must fit the page and preserve aspect ratio");
  return p;
}
export function moveImage(
  p: ImagePlacement,
  dx: number,
  dy: number,
  meta: Meta,
): ImagePlacement {
  const g = geometry(meta);
  return {
    ...p,
    x: Math.max(0, Math.min(g.width - p.width, p.x + dx)),
    y: Math.max(0, Math.min(g.height - p.height, p.y + dy)),
  };
}
export function resizeImage(
  p: ImagePlacement,
  corner: ImageCorner,
  dx: number,
  dy: number,
  meta: Meta,
): ImagePlacement {
  const g = geometry(meta),
    ratio = meta.width / meta.height;
  const sx = corner.endsWith("e") ? 1 : -1,
    sy = corner.startsWith("s") ? 1 : -1;
  const ax = sx === 1 ? p.x : p.x + p.width,
    ay = sy === 1 ? p.y : p.y + p.height;
  const max = Math.min(
    sx === 1 ? g.width - ax : ax,
    (sy === 1 ? g.height - ay : ay) * ratio,
  );
  const wanted =
    Math.abs(dx) >= Math.abs(dy * ratio)
      ? p.width + sx * dx
      : (p.height + sy * dy) * ratio;
  const width = Math.max(Math.min(40, max), Math.min(max, wanted)),
    height = width / ratio;
  return {
    x: sx === 1 ? ax : ax - width,
    y: sy === 1 ? ay : ay - height,
    width,
    height,
  };
}
