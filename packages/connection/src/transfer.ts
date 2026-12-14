import {
  appSchema,
  imageMetaSchema,
  message,
  decodeChunk,
  encodeChunk,
  MAX_IMAGE_BYTES,
  MAX_CHUNK_BYTES,
  CHUNK_HEADER_BYTES,
  type ImageMeta,
  type AppMessage,
} from "@picknote/shared-types";
export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (!globalThis.crypto?.subtle)
    throw new Error("SHA-256 requires trusted HTTPS (or localhost)");
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function imageDimensions(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v) &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  )
    return {
      width: view.getUint32(16),
      height: view.getUint32(20),
      mime: "image/png" as const,
    };
  if (bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset++] !== 255) throw new Error("Malformed JPEG");
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === 217 || marker === 218) break;
      if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length)
        throw new Error("Malformed JPEG length");
      if (
        [
          192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
        ].includes(marker)
      ) {
        if (length < 8) throw new Error("Malformed JPEG dimensions");
        return {
          height: view.getUint16(offset + 3),
          width: view.getUint16(offset + 5),
          mime: "image/jpeg" as const,
        };
      }
      offset += length;
    }
  }
  throw new Error(
    "Only PNG and JPEG with valid dimension headers are supported",
  );
}
export type TransferMetrics = {
  verificationMs?: number;
  transferId: string;
  width: number;
  height: number;
  originalBytes: number;
  payloadBytes: number;
  framedBytes: number;
  durationMs: number;
  throughputMbps: number;
  integrity: true;
  sha256: string;
  direction: "sent" | "received";
};
export class ImageReceiver {
  private active?: {
    meta: ImageMeta;
    buffer: Uint8Array<ArrayBuffer>;
    next: number;
    bytes: number;
    started: number;
    updated: number;
    framed: number;
  };
  private completed = new Map<string, { sha256: string; bytes: number }>();
  constructor(
    private readonly send: (m: AppMessage) => void,
    private readonly received: (blob: Blob, metrics: TransferMetrics) => void,
    private readonly now = () => performance.now(),
  ) {}
  begin(meta: ImageMeta) {
    imageMetaSchema.parse(meta);
    const done = this.completed.get(meta.transferId);
    if (done) {
      if (done.sha256 !== meta.sha256 || done.bytes !== meta.size)
        throw new Error("Conflicting completed transfer");
      this.send(
        message({ type: "image-ack", transferId: meta.transferId, ...done }),
      );
      return;
    }
    if (this.active) {
      if (
        this.active.meta.transferId === meta.transferId &&
        JSON.stringify(this.active.meta) === JSON.stringify(meta)
      )
        return;
      throw new Error("An image is already being received");
    }
    this.active = {
      meta,
      buffer: new Uint8Array(meta.size),
      next: 0,
      bytes: 0,
      started: this.now(),
      updated: this.now(),
      framed: 0,
    };
  }
  async chunk(frame: ArrayBuffer) {
    const { transferId, index, data } = decodeChunk(frame);
    if (this.completed.has(transferId)) return;
    const a = this.active;
    if (!a || a.meta.transferId !== transferId)
      throw new Error("Chunk has no active metadata");
    const expected = Math.min(
      a.meta.chunkSize,
      a.meta.size - index * a.meta.chunkSize,
    );
    if (index >= a.meta.chunks || data.length !== expected)
      throw new Error("Unexpected chunk size/index");
    if (index < a.next) {
      if (data.some((v, i) => v !== a.buffer[index * a.meta.chunkSize + i]))
        throw new Error("Conflicting duplicate chunk");
      return;
    }
    if (index !== a.next)
      throw new Error("Out of order chunk on reliable ordered channel");
    a.buffer.set(data, a.bytes);
    a.bytes += data.length;
    a.next++;
    a.framed += frame.byteLength;
    a.updated = this.now();
    if (a.next !== a.meta.chunks) return;
    if (a.bytes !== a.meta.size) throw new Error("Incomplete byte count");
    const verificationStarted = this.now();
    const digest = await sha256(a.buffer);
    if (this.active !== a)
      throw new Error("Transfer interrupted during verification");
    if (digest !== a.meta.sha256) {
      this.abort("SHA-256 mismatch");
      throw new Error("SHA-256 mismatch");
    }
    const dimensions = imageDimensions(a.buffer);
    if (
      dimensions.width !== a.meta.width ||
      dimensions.height !== a.meta.height ||
      dimensions.mime !== a.meta.mime
    ) {
      this.abort("Image dimensions/MIME mismatch");
      throw new Error("Image dimensions/MIME mismatch");
    }
    const durationMs = Math.max(0.01, this.now() - a.started);
    this.active = undefined;
    this.completed.set(transferId, { sha256: digest, bytes: a.bytes });
    if (this.completed.size > 128)
      this.completed.delete(this.completed.keys().next().value!);
    this.send(
      message({
        type: "image-ack",
        transferId,
        sha256: digest,
        bytes: a.bytes,
      }),
    );
    this.received(new Blob([a.buffer], { type: a.meta.mime }), {
      verificationMs: this.now() - verificationStarted,
      transferId,
      width: a.meta.width,
      height: a.meta.height,
      originalBytes: a.meta.size,
      payloadBytes: a.bytes,
      framedBytes: a.framed,
      durationMs,
      throughputMbps: (a.bytes * 8) / durationMs / 1000,
      integrity: true,
      sha256: digest,
      direction: "received",
    });
  }
  expire() {
    if (this.active && this.now() - this.active.updated > 30_000)
      this.abort("Interrupted transfer timed out");
  }
  abort(reason = "Transfer interrupted") {
    const a = this.active;
    this.active = undefined;
    if (a)
      this.send(
        message({
          type: "transfer-error",
          transferId: a.meta.transferId,
          message: reason.slice(0, 200),
        }),
      );
  }
  discard(transferId: string) {
    if (this.active?.meta.transferId === transferId) this.active = undefined;
  }
  clear() {
    this.active = undefined;
    this.completed.clear();
  }
  forgetCompleted(transferId: string) {
    this.completed.delete(transferId);
  }
  get allocatedBytes() {
    return this.active?.buffer.byteLength ?? 0;
  }
}
export async function waitForCapacity(
  channel: RTCDataChannel,
  amount: number,
  timeoutMs = 5000,
) {
  if (channel.readyState !== "open") throw new Error("DataChannel closed");
  if (channel.bufferedAmount + amount <= 256 * 1024) return;
  channel.bufferedAmountLowThreshold = 64 * 1024;
  await new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>,
      poll: ReturnType<typeof setInterval>;
    const cleanup = () => {
      clearTimeout(timer);
      clearInterval(poll);
      channel.removeEventListener("bufferedamountlow", check);
      channel.removeEventListener("close", closed);
    };
    const closed = () => {
      cleanup();
      reject(new Error("DataChannel closed while waiting for capacity"));
    };
    const check = () => {
      if (channel.readyState !== "open") {
        closed();
        return;
      }
      if (channel.bufferedAmount + amount <= 256 * 1024) {
        cleanup();
        resolve();
      }
    };
    timer = setTimeout(() => {
      cleanup();
      reject(new Error("DataChannel backpressure timed out"));
    }, timeoutMs);
    poll = setInterval(check, 100);
    channel.addEventListener("bufferedamountlow", check);
    channel.addEventListener("close", closed);
    check();
  });
}
export class ChannelTransfers {
  private receiver: ImageReceiver;
  private pending?: {
    meta: ImageMeta;
    resolve: (m: TransferMetrics) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
    started: number;
    framed: number;
  };
  private sending = false;
  private closed = false;
  private queue = Promise.resolve();
  private queuedBytes = 0;
  private readonly cleanup: ReturnType<typeof setInterval>;
  constructor(
    private readonly channel: RTCDataChannel,
    private readonly maxSize: () => number,
    private readonly callbacks: {
      received: (blob: Blob, m: TransferMetrics) => void;
      app: (m: AppMessage) => void;
      log: (s: string) => void;
    },
  ) {
    this.receiver = new ImageReceiver((m) => {
      if (!this.closed) this.send(m);
    }, callbacks.received);
    this.cleanup = setInterval(() => this.receiver.expire(), 1000);
  }
  send(m: AppMessage) {
    appSchema.parse(m);
    const text = JSON.stringify(m);
    if (this.closed || this.channel.readyState !== "open")
      throw new Error("DataChannel is not open");
    if (new TextEncoder().encode(text).length > this.maxSize())
      throw new Error("Control message exceeds negotiated message size");
    if (this.channel.bufferedAmount > 512 * 1024)
      throw new Error("Control-message buffer is full");
    this.channel.send(text);
  }
  handle(data: string | ArrayBuffer) {
    if (this.closed) return;
    const size = typeof data === "string" ? data.length * 2 : data.byteLength;
    if (
      size > 64 * 1024 ||
      this.queuedBytes + size > MAX_IMAGE_BYTES + 1024 * 1024
    ) {
      this.callbacks.log("Inbound frame/queue limit exceeded");
      this.close();
      this.channel.close();
      return;
    }
    this.queuedBytes += size;
    this.queue = this.queue
      .then(async () => {
        if (this.closed) return;
        if (data instanceof ArrayBuffer) {
          await this.receiver.chunk(data);
          return;
        }
        const m = appSchema.parse(JSON.parse(data));
        if (m.type === "image-meta") this.receiver.begin(m);
        else if (
          m.type === "image-ack" &&
          this.pending?.meta.transferId === m.transferId
        ) {
          const p = this.pending;
          if (m.bytes !== p.meta.size || m.sha256 !== p.meta.sha256)
            throw new Error("Acknowledgement mismatch");
          clearTimeout(p.timer);
          this.pending = undefined;
          const durationMs = Math.max(0.01, performance.now() - p.started);
          p.resolve({
            transferId: m.transferId,
            width: p.meta.width,
            height: p.meta.height,
            originalBytes: m.bytes,
            payloadBytes: m.bytes,
            framedBytes: p.framed,
            durationMs,
            throughputMbps: (m.bytes * 8) / durationMs / 1000,
            integrity: true,
            sha256: m.sha256,
            direction: "sent",
          });
        } else if (m.type === "transfer-error") {
          this.receiver.discard(m.transferId);
          if (this.pending?.meta.transferId === m.transferId)
            this.reject(m.message);
          this.callbacks.log(`Transfer rejected: ${m.message}`);
        } else this.callbacks.app(m);
      })
      .catch((e) => {
        const reason = e instanceof Error ? e.message : String(e);
        this.callbacks.log(reason);
        try {
          this.receiver.abort(reason);
        } catch {
          /* disconnected */
        }
        this.reject(reason);
      })
      .finally(() => {
        this.queuedBytes -= size;
      });
  }
  private reject(reason: string) {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.reject(new Error(reason));
      this.pending = undefined;
    }
  }
  // A downstream durable-save failure must permit a complete retry of verified bytes.
  retryReceived(transferId: string) {
    this.receiver.forgetCompleted(transferId);
  }
  async sendImage(
    blob: Blob,
    name = "sample.png",
    options?: { transferId?: string },
  ): Promise<TransferMetrics> {
    if (this.sending) throw new Error("An image is already being sent");
    this.sending = true;
    try {
      if (blob.size < 1 || blob.size > MAX_IMAGE_BYTES)
        throw new Error("Image must be between 1 byte and 16 MiB");
      const bytes = new Uint8Array(await blob.arrayBuffer()),
        dimensions = imageDimensions(bytes);
      const chunkSize = Math.min(
        MAX_CHUNK_BYTES,
        Math.floor(this.maxSize()) - CHUNK_HEADER_BYTES,
      );
      if (chunkSize < 1) throw new Error("Negotiated message limit too small");
      const meta = imageMetaSchema.parse(
        message({
          type: "image-meta",
          transferId: options?.transferId ?? crypto.randomUUID(),
          name: name.slice(0, 160),
          ...dimensions,
          size: bytes.length,
          sha256: await sha256(bytes),
          chunkSize,
          chunks: Math.ceil(bytes.length / chunkSize),
        }),
      );
      const started = performance.now();
      let ackResolve!: (m: TransferMetrics) => void,
        ackReject!: (e: Error) => void;
      const acknowledged = new Promise<TransferMetrics>((r, j) => {
        ackResolve = r;
        ackReject = j;
      });
      // Attach a handler immediately, even if a send fails before awaiting the ack.
      void acknowledged.catch(() => {});
      this.pending = {
        meta,
        resolve: ackResolve,
        reject: ackReject,
        started,
        framed: 0,
        timer: setTimeout(
          () => this.reject("Image acknowledgement timed out"),
          30_000,
        ),
      };
      try {
        this.send(meta);
        for (let index = 0; index < meta.chunks; index++) {
          const frame = encodeChunk(
            meta.transferId,
            index,
            bytes.subarray(index * chunkSize, (index + 1) * chunkSize),
          );
          await waitForCapacity(this.channel, frame.byteLength);
          if (this.closed || !this.pending)
            throw new Error("Transfer interrupted");
          this.channel.send(frame);
          this.pending.framed += frame.byteLength;
        }
        return await acknowledged;
      } catch (e) {
        this.reject(e instanceof Error ? e.message : String(e));
        try {
          this.send(
            message({
              type: "transfer-error",
              transferId: meta.transferId,
              message: "Sender interrupted",
            }),
          );
        } catch {
          /* closed */
        }
        throw e;
      }
    } finally {
      this.sending = false;
    }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.cleanup);
    this.receiver.clear();
    this.reject("DataChannel closed; incomplete transfer discarded");
  }
}
