import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import {
  sha256,
  type ChannelTransfers,
  type TransferMetrics,
} from "@picknote/connection";
import { type AppMessage } from "@picknote/shared-types";
import {
  blankNotebook,
  geometry,
  pageGeometry,
  hiddenAnnotationCount,
  validateNotebook,
  type Descriptor,
} from "./index";
import {
  ControlReader,
  sendControl,
  NotebookDelivery,
  verifyImage,
} from "./delivery";
import { exportPDF } from "./pdf";
const bytes = new Uint8Array(
  readFileSync(
    new URL(
      "../../../experiments/S0-connectivity/web/public/sample-1920x1080.png",
      import.meta.url,
    ),
  ),
);
async function capture() {
  const blob = new Blob([bytes], { type: "image/png" }),
    id = crypto.randomUUID(),
    hash = await sha256(bytes);
  const d: Descriptor = {
    version: 1,
    kind: "capture",
    id,
    sha256: hash,
    upstreamMs: 10,
    metadata: {
      version: 1,
      method: "direct-video",
      videoId: "abcdefghijk",
      title: "講義 lecture",
      sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk",
      videoTimeSeconds: 75.25,
      capturedAt: new Date().toISOString(),
      sourceWidth: 1920,
      sourceHeight: 1080,
      width: 1920,
      height: 1080,
      imageBytes: blob.size,
      processingMs: 5,
      paused: true,
      playbackRate: 1,
      timingNote: "currentTime snapshot",
    },
  };
  return { blob, d };
}
it("fragments full metadata within existing control bounds and reassembles out of order", async () => {
  const { d } = await capture();
  d.metadata.sourceUrl += "&long=" + "x".repeat(1800);
  const messages: AppMessage[] = [];
  sendControl(
    {
      send: (m: AppMessage) => messages.push(m),
    } as unknown as ChannelTransfers,
    d,
  );
  expect(messages.length).toBeGreaterThan(2);
  const reader = new ControlReader();
  let result: unknown;
  for (const m of messages.reverse()) {
    expect(JSON.stringify(m).length).toBeLessThan(1200);
    const value = reader.read(m);
    if (value) result = value;
  }
  expect(result).toEqual(d);
});
it("checks original PNG hash, geometry and metadata byte count", async () => {
  const { blob, d } = await capture();
  await verifyImage(blob, d);
  await expect(
    verifyImage(blob, { ...d, sha256: "0".repeat(64) }),
  ).rejects.toThrow("integrity");
  await expect(
    verifyImage(blob, { ...d, metadata: { ...d.metadata, width: 640 } }),
  ).rejects.toThrow("geometry");
});
it("does not report a transport ACK as notebook success; ignores out of order receipt IDs", async () => {
  const { blob, d } = await capture();
  let left!: NotebookDelivery, right!: NotebookDelivery, finish!: () => void;
  const saved = new Promise<void>((r) => {
    finish = r;
  });
  const m = {
    transferId: d.id,
    width: 1920,
    height: 1080,
    originalBytes: blob.size,
    payloadBytes: blob.size,
    framedBytes: blob.size,
    durationMs: 1,
    throughputMbps: 1,
    integrity: true,
    sha256: d.sha256,
    direction: "sent",
  } as TransferMetrics;
  const tx = {
    send: (v: AppMessage) => right.control(v),
    sendImage: vi.fn(async () => {
      void right.received(blob, m);
      return m;
    }),
  } as unknown as ChannelTransfers;
  const rx = {
    send: (v: AppMessage) => left.control(v),
    retryReceived: vi.fn(),
  } as unknown as ChannelTransfers;
  left = new NotebookDelivery(
    tx,
    async () => ({}),
    () => {},
  );
  right = new NotebookDelivery(
    rx,
    async () => {
      await saved;
      return { pageCreationMs: 3 };
    },
    () => {},
  );
  let done = false;
  const pending = left.send(blob, d).then((r) => {
    done = true;
    return r;
  });
  await vi.waitFor(() => expect(tx.sendImage).toHaveBeenCalledOnce());
  sendControl(rx, {
    version: 1,
    kind: "stored",
    id: crypto.randomUUID(),
    sha256: d.sha256,
    ok: true,
  });
  await Promise.resolve();
  expect(done).toBe(false);
  finish();
  expect((await pending).receipt.metrics?.pageCreationMs).toBe(3);
  left.close();
  right.close();
});
it("propagates tablet persistence failure and connection interruption", async () => {
  const { blob, d } = await capture();
  let left!: NotebookDelivery, right!: NotebookDelivery;
  const tx = {
    send: (v: AppMessage) => right.control(v),
    sendImage: async () => {
      void right.received(blob, { transferId: d.id } as TransferMetrics);
      return {} as TransferMetrics;
    },
  } as unknown as ChannelTransfers;
  const rx = {
    send: (v: AppMessage) => left.control(v),
    retryReceived: vi.fn(),
  } as unknown as ChannelTransfers;
  left = new NotebookDelivery(
    tx,
    async () => ({}),
    () => {},
  );
  right = new NotebookDelivery(
    rx,
    async () => {
      throw Error("Quota exceeded");
    },
    () => {},
  );
  await expect(left.send(blob, d)).rejects.toThrow("Quota exceeded");
  right.close();
  left.close();
  const disconnected = new NotebookDelivery(
    {
      send: () => {},
      sendImage: async () => ({}),
    } as unknown as ChannelTransfers,
    async () => ({}),
    () => {},
  );
  const pending = disconnected.send(blob, d);
  disconnected.close();
  await expect(pending).rejects.toThrow("interrupted");
});
it("exports pages in notebook order at identical world geometry, retaining vector ink", async () => {
  const { blob, d } = await capture(),
    book = blankNotebook(),
    now = new Date().toISOString();
  book.pages = [0, 1].map((i) => ({
    id: crypto.randomUUID(),
    image: blob,
    metadata: { ...d.metadata, videoTimeSeconds: i + 10 },
    sha256: d.sha256,
    strokes: [
      {
        color: "#ff0000",
        width: 8,
        points: [
          { x: 100, y: 100, p: 0.7 },
          { x: 200, y: 200, p: 0.7 },
        ],
      },
    ],
    createdAt: now,
    modifiedAt: now,
  }));
  validateNotebook(book);
  const result = await exportPDF(book),
    pdf = await PDFDocument.load(result.bytes),
    g = geometry(d.metadata);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getSize()).toEqual({
    width: 1000,
    height: g.height + 32,
  });
  expect(result.generationMs).toBeGreaterThan(0);
  expect(result.bytes.length).toBeGreaterThan(blob.size);
});
it("rejects duplicate page IDs and invalid persisted strokes without altering the input", async () => {
  const { blob, d } = await capture(),
    book = blankNotebook(),
    now = new Date().toISOString(),
    page = {
      id: d.id,
      image: blob,
      metadata: d.metadata,
      sha256: d.sha256,
      strokes: [],
      createdAt: now,
      modifiedAt: now,
    };
  book.pages = [page, page];
  expect(() => validateNotebook(book)).toThrow("page");
  expect(book.pages.length).toBe(2);
});

it("treats missing background as legacy ruled without mutating stored data and rejects unknown backgrounds", async () => {
  const { blob, d } = await capture(),
    book = blankNotebook(),
    now = new Date().toISOString();
  book.pages = [
    {
      id: d.id,
      image: blob,
      metadata: d.metadata,
      sha256: d.sha256,
      strokes: [],
      createdAt: now,
      modifiedAt: now,
    },
  ];
  expect(validateNotebook(book).pages[0].background).toBeUndefined();
  for (const background of ["blank", "ruled"] as const) {
    book.pages[0].background = background;
    expect(validateNotebook(book).pages[0].background).toBe(background);
  }
  (book.pages[0] as any).background = "grid";
  expect(() => validateNotebook(book)).toThrow("page");
});

it("notebook state controls validate generation and leave persisted data ownership to the tablet", () => {
  const state = vi.fn(),
    sent: AppMessage[] = [];
  const transfers = {
    send: (m: AppMessage) => sent.push(m),
  } as unknown as ChannelTransfers;
  const receiver = new NotebookDelivery(
    transfers,
    vi.fn(),
    vi.fn(),
    undefined,
    { received: state },
  );
  const epoch = crypto.randomUUID();
  sendControl(transfers, { version: 1, kind: "notebook-state", epoch });
  sent.splice(0).forEach((m) => receiver.control(m));
  expect(state).toHaveBeenCalledWith(epoch);
  sendControl(transfers, {
    version: 1,
    kind: "notebook-state",
    epoch: "invalid",
  });
  sent.splice(0).forEach((m) => receiver.control(m));
  expect(state).toHaveBeenCalledTimes(1);
  receiver.close();
});
it("announces legacy and reset epochs without closing the transfer channel", () => {
  const sent: AppMessage[] = [],
    transfers = {
      send: (m: AppMessage) => sent.push(m),
    } as unknown as ChannelTransfers;
  let epoch: string | undefined;
  const delivery = new NotebookDelivery(
    transfers,
    vi.fn(),
    vi.fn(),
    undefined,
    { current: () => epoch },
  );
  delivery.announceNotebook();
  let reader = new ControlReader();
  expect(reader.read(sent.pop()!)).toEqual({
    version: 1,
    kind: "notebook-state",
    epoch: null,
  });
  epoch = crypto.randomUUID();
  delivery.invalidateIncoming();
  delivery.announceNotebook();
  reader = new ControlReader();
  expect(reader.read(sent.pop()!)).toEqual({
    version: 1,
    kind: "notebook-state",
    epoch,
  });
  delivery.close();
});
it("reset synchronization requires a matching acknowledgement and closes outstanding waits", async () => {
  const sent: AppMessage[] = [],
    transfers = {
      send: (m: AppMessage) => sent.push(m),
    } as unknown as ChannelTransfers;
  const epoch = crypto.randomUUID();
  const delivery = new NotebookDelivery(
    transfers,
    vi.fn(),
    vi.fn(),
    undefined,
    { current: () => epoch },
  );
  let completed = false;
  const ready = delivery.syncNotebook().then(() => {
    completed = true;
  });
  const wrong: AppMessage[] = [];
  sendControl(
    { send: (m: AppMessage) => wrong.push(m) } as unknown as ChannelTransfers,
    { version: 1, kind: "notebook-state-ack", epoch: crypto.randomUUID() },
  );
  wrong.forEach((m) => delivery.control(m));
  await Promise.resolve();
  expect(completed).toBe(false);
  expect(delivery.notebookConfirmed).toBe(false);
  const correct: AppMessage[] = [];
  sendControl(
    { send: (m: AppMessage) => correct.push(m) } as unknown as ChannelTransfers,
    { version: 1, kind: "notebook-state-ack", epoch },
  );
  correct.forEach((m) => delivery.control(m));
  await ready;
  expect(completed).toBe(true);
  expect(delivery.notebookConfirmed).toBe(true);
  const pending = delivery.waitNotebookState();
  delivery.close();
  await expect(pending).rejects.toThrow("connection interrupted");
});

it("extra writing area preserves legacy geometry, validates flags and fits transformed slides", async () => {
  const { blob, d } = await capture(),
    now = new Date().toISOString();
  const page = {
    id: d.id,
    image: blob,
    metadata: d.metadata,
    sha256: d.sha256,
    strokes: [],
    createdAt: now,
    modifiedAt: now,
  };
  const g = geometry(d.metadata);
  expect(pageGeometry(page)).toEqual(g);
  expect(pageGeometry({ ...page, extraWritingArea: true })).toEqual(g);
  expect(pageGeometry({ ...page, extraWritingArea: false }).height).toBe(
    g.imageHeight,
  );
  expect(
    pageGeometry({
      ...page,
      extraWritingArea: false,
      imagePlacement: { x: 0, y: 100, width: 1000, height: g.imageHeight },
    }).height,
  ).toBe(g.imageHeight + 100);
  expect(
    pageGeometry({
      ...page,
      extraWritingArea: false,
      imagePlacement: { x: 0, y: 0, width: 400, height: 225 },
    }).height,
  ).toBe(225);
  const book = {
    ...blankNotebook(),
    pages: [{ ...page, extraWritingArea: "off" }],
  };
  expect(() => validateNotebook(book)).toThrow("page");
});
it("cropped PDF requires acknowledgement for hidden pressure ink and preserves all stored annotations", async () => {
  const { blob, d } = await capture(),
    now = new Date().toISOString(),
    book = blankNotebook();
  const strokes = [
    {
      rendering: "continuous-v1" as const,
      color: "#ff0000",
      width: 8,
      points: [
        { x: 100, y: 750, p: 0.2 },
        { x: 200, y: 800, p: 0.8 },
      ],
    },
  ];
  book.pages = [
    {
      id: d.id,
      image: blob,
      metadata: d.metadata,
      sha256: d.sha256,
      strokes,
      createdAt: now,
      modifiedAt: now,
      extraWritingArea: false,
    },
  ];
  expect(hiddenAnnotationCount(book.pages[0])).toBe(1);
  const original = structuredClone(strokes);
  await expect(exportPDF(book)).rejects.toThrow("Hidden annotations");
  const cropped = await exportPDF(book, undefined, {
    allowHiddenAnnotations: true,
  });
  expect((await PDFDocument.load(cropped.bytes)).getPage(0).getHeight()).toBe(
    geometry(d.metadata).imageHeight + 32,
  );
  expect(book.pages[0].strokes).toEqual(original);
  book.pages[0].extraWritingArea = true;
  expect(hiddenAnnotationCount(book.pages[0])).toBe(0);
  const expanded = await exportPDF(book);
  expect((await PDFDocument.load(expanded.bytes)).getPage(0).getHeight()).toBe(
    geometry(d.metadata).height + 32,
  );
});
