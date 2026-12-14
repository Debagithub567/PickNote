import { describe, it, expect } from "vitest";
import {
  message,
  signalClientSchema,
  signalServerSchema,
  appSchema,
  encodeChunk,
  decodeChunk,
  imageMetaSchema,
} from "./index";
describe("protocol boundaries", () => {
  it("separates signaling from payloads and enforces versions/unknown fields", () => {
    expect(
      signalClientSchema.safeParse(message({ type: "session-create" })).success,
    ).toBe(true);
    for (const value of [
      { ...message({ type: "session-create" }), v: 2 },
      { ...message({ type: "session-create" }), image: "bytes" },
      message({ type: "image-meta" }),
      message({
        type: "join",
        sessionId: crypto.randomUUID(),
        token: "guess",
        name: "Tablet",
      }),
    ])
      expect(signalClientSchema.safeParse(value).success).toBe(false);
    expect(
      signalServerSchema.safeParse(message({ type: "pong" })).success,
    ).toBe(true);
    expect(
      appSchema.safeParse(
        message({ type: "command", command: "CAPTURE_REQUEST" }),
      ).success,
    ).toBe(true);
  });
  it("validates binary chunk header and length", () => {
    const id = crypto.randomUUID();
    const encoded = encodeChunk(id, 2, new Uint8Array([1, 2, 3]));
    expect(decodeChunk(encoded)).toEqual({
      transferId: id,
      index: 2,
      data: new Uint8Array([1, 2, 3]),
    });
    new DataView(encoded).setUint32(44, 999);
    expect(() => decodeChunk(encoded)).toThrow();
    expect(() => decodeChunk(new ArrayBuffer(1))).toThrow();
  });
  it("rejects inconsistent image metadata", () => {
    expect(
      imageMetaSchema.safeParse(
        message({
          type: "image-meta",
          transferId: crypto.randomUUID(),
          name: "x.png",
          mime: "image/png",
          size: 10,
          width: 1920,
          height: 1080,
          sha256: "0".repeat(64),
          chunkSize: 10,
          chunks: 2,
        }),
      ).success,
    ).toBe(false);
  });
});
