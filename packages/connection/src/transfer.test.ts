import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import {
  ImageReceiver,
  sha256,
  imageDimensions,
  waitForCapacity,
} from "./transfer";
import {
  message,
  encodeChunk,
  type ImageMeta,
  type AppMessage,
  MAX_IMAGE_BYTES,
} from "@picknote/shared-types";
const sample = new Uint8Array(
  readFileSync(
    new URL(
      "../../../experiments/S0-connectivity/web/public/sample-1920x1080.png",
      import.meta.url,
    ),
  ),
);
async function meta(): Promise<ImageMeta> {
  return message({
    type: "image-meta",
    transferId: crypto.randomUUID(),
    name: "sample.png",
    ...imageDimensions(sample),
    size: sample.length,
    sha256: await sha256(sample),
    chunkSize: 4096,
    chunks: Math.ceil(sample.length / 4096),
  });
}
it("reassembles exact bytes, checks digest, acknowledges and suppresses completed duplicates", async () => {
  const replies: AppMessage[] = [];
  const received: Blob[] = [];
  const r = new ImageReceiver(
    (m) => replies.push(m),
    (b) => received.push(b),
  );
  const m = await meta();
  r.begin(m);
  for (let i = 0; i < m.chunks; i++)
    await r.chunk(
      encodeChunk(
        m.transferId,
        i,
        sample.subarray(i * m.chunkSize, (i + 1) * m.chunkSize),
      ),
    );
  expect(new Uint8Array(await received[0].arrayBuffer())).toEqual(sample);
  expect(r.allocatedBytes).toBe(0);
  r.begin(m);
  await r.chunk(encodeChunk(m.transferId, 0, sample.subarray(0, m.chunkSize)));
  expect(received).toHaveLength(1);
  expect(replies.filter((m) => m.type === "image-ack")).toHaveLength(2);
});
it("rejects corrupted bytes and releases memory", async () => {
  const r = new ImageReceiver(
    () => {},
    () => {
      throw new Error("must not deliver");
    },
  );
  const m = await meta();
  r.begin(m);
  const corrupt = sample.slice();
  corrupt[100] ^= 255;
  await expect(
    (async () => {
      for (let i = 0; i < m.chunks; i++)
        await r.chunk(
          encodeChunk(
            m.transferId,
            i,
            corrupt.subarray(i * m.chunkSize, (i + 1) * m.chunkSize),
          ),
        );
    })(),
  ).rejects.toThrow("SHA-256");
  expect(r.allocatedBytes).toBe(0);
});
it("handles duplicate chunks, interruption timeout and excessive metadata", async () => {
  let now = 0;
  const replies: AppMessage[] = [];
  const r = new ImageReceiver(
    (m) => replies.push(m),
    () => {},
    () => now,
  );
  const m = await meta();
  r.begin(m);
  const frame = encodeChunk(m.transferId, 0, sample.subarray(0, m.chunkSize));
  await r.chunk(frame);
  await r.chunk(frame);
  now = 30_001;
  r.expire();
  expect(r.allocatedBytes).toBe(0);
  expect(replies.at(-1)?.type).toBe("transfer-error");
  expect(() => r.begin({ ...m, size: MAX_IMAGE_BYTES + 1 })).toThrow();
  r.begin(m);
  r.clear();
  expect(r.allocatedBytes).toBe(0);
  await expect(r.chunk(frame)).rejects.toThrow("no active metadata");
});
it("validates PNG/JPEG header dimensions and rejects unknown formats", () => {
  expect(imageDimensions(sample)).toEqual({
    width: 1920,
    height: 1080,
    mime: "image/png",
  });
  expect(() => imageDimensions(new Uint8Array([1, 2]))).toThrow();
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 8, 8, 4, 56, 7, 128, 1]);
  expect(imageDimensions(jpeg)).toEqual({
    width: 1920,
    height: 1080,
    mime: "image/jpeg",
  });
});
it("times out stalled backpressure and fails on a closed channel", async () => {
  const channel = Object.assign(new EventTarget(), {
    readyState: "open",
    bufferedAmount: 1024 * 1024,
    bufferedAmountLowThreshold: 0,
  }) as unknown as RTCDataChannel;
  await expect(waitForCapacity(channel, 100, 10)).rejects.toThrow("timed out");
  Object.assign(channel, { readyState: "closed" });
  await expect(waitForCapacity(channel, 100)).rejects.toThrow("closed");
});
it("sender honors negotiated frame sizes and completes only after integrity acknowledgement", async () => {
  const { ChannelTransfers } = await import("./transfer");
  let engine: InstanceType<typeof ChannelTransfers>;
  let received = false;
  const sizes: number[] = [];
  const r = new ImageReceiver(
    (m) => engine.handle(JSON.stringify(m)),
    () => (received = true),
  );
  const channel = Object.assign(new EventTarget(), {
    readyState: "open",
    bufferedAmount: 0,
    bufferedAmountLowThreshold: 0,
    send: (data: string | ArrayBuffer) => {
      if (typeof data === "string") {
        sizes.push(new TextEncoder().encode(data).length);
        const m = JSON.parse(data);
        if (m.type === "image-meta") r.begin(m);
      } else {
        sizes.push(data.byteLength);
        void r.chunk(data);
      }
    },
  }) as unknown as RTCDataChannel;
  engine = new ChannelTransfers(channel, () => 1024, {
    log: () => {},
    app: () => {},
    received: () => {},
  });
  try {
    const result = await engine.sendImage(
      new Blob([sample], { type: "image/png" }),
    );
    expect(result.integrity).toBe(true);
    expect(received).toBe(true);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1024);
    expect(result.payloadBytes).toBe(sample.length);
  } finally {
    engine.close();
  }
});
