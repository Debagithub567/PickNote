// Development-only PDF rendering probe; excluded from the production entry.
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdfjs.GlobalWorkerOptions.workerSrc = worker;
(globalThis as any).renderNotebookPDF = async (base64: string) => {
  const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    doc = await pdfjs.getDocument({ data }).promise;
  const output = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i),
      viewport = page.getViewport({ scale: 1 }),
      canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    document.body.append(canvas);
    const ctx = canvas.getContext("2d")!;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const text = await page.getTextContent();
    const operators = await page.getOperatorList();
    const vectorPaints = operators.fnArray.filter((op) =>
      [
        pdfjs.OPS.stroke,
        pdfjs.OPS.fill,
        pdfjs.OPS.eoFill,
        pdfjs.OPS.fillStroke,
        pdfjs.OPS.eoFillStroke,
      ].includes(op),
    ).length;
    const imagePaints = operators.fnArray.filter((op) =>
      [pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject].includes(
        op,
      ),
    ).length;
    output.push({
      width: canvas.width,
      vectorPaints,
      imagePaints,
      height: canvas.height,
      text: text.items.map((item: any) => item.str).join(" "),
    });
  }
  await doc.destroy();
  return output;
};
