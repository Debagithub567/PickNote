import { curvePoints, ribbon, inkRadius } from "@picknote/handwriting/curves";
import {
  PDFDocument,
  rgb,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from "pdf-lib";
import {
  pageGeometry,
  hiddenAnnotationCount,
  defaultPlacement,
  validateNotebook,
  type Notebook,
} from "./index";
export async function exportPDF(
  notebook: Notebook,
  onProgress?: (progress: { completed: number; total: number }) => void,
  options: { allowHiddenAnnotations?: boolean } = {},
) {
  validateNotebook(notebook);
  if (!notebook.pages.length)
    throw Error("Capture at least one page before export");
  if (
    !options.allowHiddenAnnotations &&
    notebook.pages.some(
      (p) => p.extraWritingArea === false && hiddenAnnotationCount(p),
    )
  )
    throw Error(
      "Hidden annotations would be omitted. Turn extra writing area On or explicitly confirm the cropped export.",
    );
  const start = performance.now(),
    pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setTitle(notebook.title);
  pdf.setProducer("PickNote combined feasibility");
  for (const [index, p] of notebook.pages.entries()) {
    onProgress?.({ completed: index, total: notebook.pages.length });
    // Yield between pages so tablet progress text can paint during generation.
    if (onProgress)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const g = pageGeometry(p),
      footer = 32,
      h = g.height + footer,
      page = pdf.addPage([g.width, h]);
    if (p.extraWritingArea === false)
      page.pushOperators(
        pushGraphicsState(),
        rectangle(0, footer, g.width, g.height),
        clip(),
        endPath(),
      );
    const image = await pdf.embedPng(await p.image.arrayBuffer());
    const placement = p.imagePlacement ?? defaultPlacement(p.metadata);
    if (p.extraWritingArea !== false && (p.background ?? "ruled") === "ruled") {
      for (let y = g.imageHeight + 50; y < g.height; y += 40)
        page.drawLine({
          start: { x: 30, y: h - y },
          end: { x: 970, y: h - y },
          thickness: 1,
          color: rgb(225 / 255, 230 / 255, 237 / 255),
        });
    }
    page.drawImage(image, {
      x: placement.x,
      y: h - placement.y - placement.height,
      width: placement.width,
      height: placement.height,
    });
    for (const s of p.strokes) {
      const color = rgb(
        parseInt(s.color.slice(1, 3), 16) / 255,
        parseInt(s.color.slice(3, 5), 16) / 255,
        parseInt(s.color.slice(5, 7), 16) / 255,
      );
      if (s.rendering === "continuous-v1") {
        for (let i = 0; i < Math.max(1, s.points.length - 1); i++) {
          const points = curvePoints(s, i),
            outline = ribbon(s, points);
          page.drawSvgPath(
            outline.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ") +
              " Z",
            { x: 0, y: h, color },
          );
          for (const point of [points[0], points.at(-1)!])
            page.drawCircle({
              x: point.x,
              y: h - point.y,
              size: inkRadius(s, point),
              color,
            });
        }
        continue;
      }
      s.points.forEach((b, i) => {
        const a = s.points[Math.max(0, i - 1)],
          thickness = s.width * (0.2 + (0.8 * (a.p + b.p)) / 2);
        page.drawLine({
          start: { x: a.x, y: h - a.y },
          end: { x: b.x, y: h - b.y },
          thickness,
          color,
        });
        page.drawCircle({ x: b.x, y: h - b.y, size: thickness / 2, color });
      });
    }
    if (p.extraWritingArea === false) page.pushOperators(popGraphicsState());
    page.drawText(
      `${notebook.pages.indexOf(p) + 1} | ${p.metadata.videoId} @ ${p.metadata.videoTimeSeconds.toFixed(3)}s`,
      { x: 20, y: 10, size: 12, font, color: rgb(0.15, 0.2, 0.3) },
    );
  }
  onProgress?.({
    completed: notebook.pages.length,
    total: notebook.pages.length,
  });
  if (onProgress) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return { bytes: await pdf.save(), generationMs: performance.now() - start };
}
