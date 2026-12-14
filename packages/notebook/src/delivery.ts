import {
  ChannelTransfers,
  sha256,
  imageDimensions,
  type TransferMetrics,
} from "@picknote/connection";
import { message, type AppMessage } from "@picknote/shared-types";
import { z } from "zod";
import {
  descriptorSchema,
  receiptSchema,
  type Descriptor,
  type Receipt,
} from "./index";
const fragment = z
  .strictObject({
    id: z.uuid(),
    index: z.number().int().min(0).max(15),
    parts: z.number().int().min(1).max(16),
    text: z.string().max(650),
  })
  .refine((p) => p.index < p.parts);
export function sendControl(transfers: ChannelTransfers, value: unknown) {
  const text = JSON.stringify(value);
  if (text.length > 10400) throw Error("Notebook control too large");
  const id = crypto.randomUUID(),
    parts = Math.ceil(text.length / 650);
  for (let index = 0; index < parts; index++)
    transfers.send(
      message({
        type: "test-message",
        text: JSON.stringify({
          id,
          index,
          parts,
          text: text.slice(index * 650, (index + 1) * 650),
        }),
      }),
    );
}
export class ControlReader {
  private pending = new Map<
    string,
    { parts: number; text: string[]; at: number }
  >();
  read(m: AppMessage): unknown | undefined {
    if (m.type !== "test-message") return;
    for (const [id, p] of this.pending)
      if (performance.now() - p.at > 5000) this.pending.delete(id);
    const f = fragment.parse(JSON.parse(m.text));
    let p = this.pending.get(f.id);
    if (!p) {
      if (this.pending.size >= 4) throw Error("Too many notebook controls");
      p = { parts: f.parts, text: [], at: performance.now() };
      this.pending.set(f.id, p);
    }
    if (
      p.parts !== f.parts ||
      (p.text[f.index] !== undefined && p.text[f.index] !== f.text)
    )
      throw Error("Conflicting notebook control");
    p.text[f.index] = f.text;
    if (
      Array.from({ length: p.parts }, (_, i) => p!.text[i]).some(
        (t) => t === undefined,
      )
    )
      return;
    this.pending.delete(f.id);
    return JSON.parse(p.text.join(""));
  }
}
export async function verifyImage(blob: Blob, d: Descriptor) {
  const bytes = new Uint8Array(await blob.arrayBuffer()),
    g = imageDimensions(bytes);
  if (
    blob.size !== d.metadata.imageBytes ||
    g.mime !== "image/png" ||
    g.width !== d.metadata.width ||
    g.height !== d.metadata.height ||
    (await sha256(bytes)) !== d.sha256
  )
    throw Error("Capture integrity or geometry mismatch");
}
export class NotebookDelivery {
  private descriptorTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private reader = new ControlReader();
  private descriptors = new Map<string, Descriptor>();
  private pending = new Map<
    string,
    {
      d: Descriptor;
      resolve: (r: Receipt) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  constructor(
    private transfers: ChannelTransfers,
    private receive: (
      blob: Blob,
      d: Descriptor,
      m: TransferMetrics,
    ) => Promise<Record<string, number>>,
    private report: (s: string) => void,
    private known?: (d: Descriptor) => boolean,
  ) {}
  control(m: AppMessage) {
    try {
      const value = this.reader.read(m);
      if (value === undefined) return;
      const receipt = receiptSchema.safeParse(value);
      if (receipt.success) {
        const r = receipt.data,
          p = this.pending.get(r.id);
        if (!p || p.d.sha256 !== r.sha256) return;
        clearTimeout(p.timer);
        this.pending.delete(r.id);
        if (r.ok) p.resolve(r);
        else p.reject(Error(r.error ?? "Notebook rejected capture"));
        return;
      }
      const d = descriptorSchema.parse(value),
        old = this.descriptors.get(d.id);
      if (
        old &&
        (old.sha256 !== d.sha256 ||
          JSON.stringify(old.metadata) !== JSON.stringify(d.metadata))
      )
        throw Error("Conflicting capture descriptor");
      if (!old && this.descriptors.size >= 4)
        throw Error("Capture descriptor queue full");
      this.descriptors.set(d.id, d);
      clearTimeout(this.descriptorTimers.get(d.id));
      this.descriptorTimers.set(
        d.id,
        setTimeout(() => {
          this.descriptors.delete(d.id);
          this.descriptorTimers.delete(d.id);
        }, 25000),
      );
      if (this.known?.(d))
        sendControl(this.transfers, {
          version: 1,
          kind: "stored",
          id: d.id,
          sha256: d.sha256,
          ok: true,
          metrics: { duplicate: 1, displayDeferred: 1 },
        });
    } catch (e) {
      this.report(e instanceof Error ? e.message : "Invalid notebook control");
    }
  }
  async received(blob: Blob, m: TransferMetrics) {
    const d = this.descriptors.get(m.transferId);
    if (!d) {
      this.report("Image arrived without capture metadata");
      return;
    }
    this.descriptors.delete(d.id);
    clearTimeout(this.descriptorTimers.get(d.id));
    this.descriptorTimers.delete(d.id);
    let r: Receipt;
    try {
      await verifyImage(blob, d);
      const metrics = await this.receive(blob, d, m);
      r = {
        version: 1,
        kind: "stored",
        id: d.id,
        sha256: d.sha256,
        ok: true,
        metrics,
      };
    } catch (e) {
      this.transfers.retryReceived(d.id);
      r = {
        version: 1,
        kind: "stored",
        id: d.id,
        sha256: d.sha256,
        ok: false,
        error: (e instanceof Error ? e.message : "Notebook save failed").slice(
          0,
          200,
        ),
      };
      this.report(r.error!);
    }
    try {
      sendControl(this.transfers, r);
    } catch {
      this.report(
        "Notebook receipt could not be delivered; retry the same capture",
      );
    }
  }
  async send(blob: Blob, d: Descriptor) {
    descriptorSchema.parse(d);
    if (this.pending.size)
      throw Error("Wait for the current notebook delivery");
    let resolve!: (r: Receipt) => void, reject!: (e: Error) => void;
    const stored = new Promise<Receipt>((r, j) => {
      resolve = r;
      reject = j;
    });
    void stored.catch(() => {});
    const timer = setTimeout(() => {
      this.pending.delete(d.id);
      reject(
        Error(
          "Notebook confirmation timed out; check tablet then retry same capture",
        ),
      );
    }, 20000);
    this.pending.set(d.id, { d, resolve, reject, timer });
    try {
      sendControl(this.transfers, d);
      const transfer = await this.transfers.sendImage(blob, `${d.id}.png`, {
        transferId: d.id,
      });
      return { transfer, receipt: await stored };
    } catch (e) {
      clearTimeout(timer);
      this.pending.delete(d.id);
      reject(e instanceof Error ? e : Error(String(e)));
      throw e;
    }
  }
  close() {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(Error("Connection interrupted; retry after reconnecting"));
    }
    this.pending.clear();
    this.descriptors.clear();
    for (const timer of this.descriptorTimers.values()) clearTimeout(timer);
    this.descriptorTimers.clear();
  }
}
