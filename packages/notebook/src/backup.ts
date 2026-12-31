import {
  LIMITS,
  defaultPlacement,
  validateNotebook,
  type Notebook,
  type Page,
} from "./index";
import { verifyImage } from "./delivery";
export const BACKUP_MAX_BYTES = 192 * 1024 * 1024;
function encode(bytes: Uint8Array) {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 32768)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return btoa(chunks.join(""));
}
export async function notebookBackup(notebook: Notebook) {
  validateNotebook(notebook);
  const pages = [];
  for (const p of notebook.pages) {
    const { image, ...record } = p;
    pages.push({
      ...record,
      imageBase64: encode(new Uint8Array(await image.arrayBuffer())),
    });
  }
  const text = JSON.stringify({
    format: "picknote-notebook",
    version: 1,
    notebook: { ...notebook, pages },
  });
  const blob = new Blob([text], { type: "application/json" });
  if (blob.size > BACKUP_MAX_BYTES) throw Error("Backup exceeds size limit");
  return blob;
}
export async function readNotebookBackup(file: Blob): Promise<Notebook> {
  if (file.size > BACKUP_MAX_BYTES) throw Error("Backup exceeds size limit");
  const raw = JSON.parse(await file.text());
  if (
    raw?.format !== "picknote-notebook" ||
    raw.version !== 1 ||
    !Array.isArray(raw.notebook?.pages) ||
    raw.notebook.pages.length > LIMITS.pages
  )
    throw Error("Invalid notebook backup");
  const pages: Page[] = [];
  let bytes = 0;
  for (const p of raw.notebook.pages) {
    const { imageBase64, ...record } = p;
    if (
      typeof imageBase64 !== "string" ||
      imageBase64.length > Math.ceil(LIMITS.image / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)
    )
      throw Error("Invalid backup image");
    const binary = atob(imageBase64);
    bytes += binary.length;
    if (bytes > LIMITS.bytes) throw Error("Backup image limit exceeded");
    const image = new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], {
      type: "image/png",
    });
    pages.push({ ...record, image });
  }
  const notebook = validateNotebook({ ...raw.notebook, pages });
  for (const p of notebook.pages)
    await verifyImage(p.image, {
      version: 1,
      kind: "capture",
      id: p.id,
      metadata: p.metadata,
      sha256: p.sha256,
      upstreamMs: 0,
    });
  return notebook;
}
export function mergeBackup(current: Notebook, incoming: Notebook): Notebook {
  validateNotebook(current);
  validateNotebook(incoming);
  if (!current.pages.length) return incoming;
  const added: Page[] = [];
  for (const p of incoming.pages) {
    const old = current.pages.find((q) => q.id === p.id);
    if (!old) {
      added.push(p);
      continue;
    }
    const content = (v: Page) =>
      JSON.stringify({
        metadata: v.metadata,
        sha256: v.sha256,
        strokes: v.strokes,
        background: v.background ?? "ruled",
        extraWritingArea: v.extraWritingArea ?? true,
        imagePlacement: v.imagePlacement ?? defaultPlacement(v.metadata),
      });
    if (content(old) !== content(p))
      throw Error(
        "Backup conflicts with an existing page. Existing data was kept. Restore into an empty browser profile instead.",
      );
  }
  return validateNotebook({
    ...current,
    pages: [...current.pages, ...added],
    modifiedAt: new Date().toISOString(),
  });
}
