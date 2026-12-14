import { z } from "zod";
export const VERSION = 1 as const;
export const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
export const MAX_CHUNK_BYTES = 16 * 1024;
export const CHUNK_HEADER_BYTES = 48;
const id = z.uuid();
const token = z.string().regex(/^[a-f0-9]{64}$/);
const envelope = { v: z.literal(VERSION), requestId: id };
const candidate = z.strictObject({
  candidate: z.string().max(4096),
  sdpMid: z.string().max(256).nullable().optional(),
  sdpMLineIndex: z.number().int().min(0).max(65535).nullable().optional(),
  usernameFragment: z.string().max(256).nullable().optional(),
});
const sdp = z.string().min(1).max(48_000);
export const lifecycleSchema = z.enum([
  "idle",
  "connecting",
  "awaiting-approval",
  "negotiating",
  "connected",
  "disconnected",
  "failed",
  "closed",
]);
export type Lifecycle = z.infer<typeof lifecycleSchema>;
export const signalClientSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...envelope, type: z.literal("session-create") }),
  z.strictObject({
    ...envelope,
    type: z.literal("join"),
    sessionId: id,
    token,
    name: z.string().min(1).max(80),
  }),
  z.strictObject({ ...envelope, type: z.literal("approve"), joinId: id }),
  z.strictObject({ ...envelope, type: z.literal("reject"), joinId: id }),
  z.strictObject({
    ...envelope,
    type: z.literal("resume"),
    sessionId: id,
    secret: token,
  }),
  z.strictObject({ ...envelope, type: z.literal("offer"), sdp }),
  z.strictObject({ ...envelope, type: z.literal("answer"), sdp }),
  z.strictObject({ ...envelope, type: z.literal("ice"), candidate }),
  z.strictObject({ ...envelope, type: z.literal("restart") }),
  z.strictObject({ ...envelope, type: z.literal("ping") }),
  z.strictObject({ ...envelope, type: z.literal("terminate") }),
]);
export type SignalClient = z.infer<typeof signalClientSchema>;
export const signalServerSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("session-created"),
    sessionId: id,
    token,
    secret: token,
    expiresAt: z.number(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("join-pending"),
    joinId: id,
    name: z.string().max(80),
  }),
  z.strictObject({ ...envelope, type: z.literal("waiting") }),
  z.strictObject({
    ...envelope,
    type: z.literal("approved"),
    sessionId: id,
    secret: token,
    role: z.enum(["host", "tablet"]),
    expiresAt: z.number(),
  }),
  z.strictObject({ ...envelope, type: z.literal("rejected") }),
  z.strictObject({
    ...envelope,
    type: z.literal("resumed"),
    role: z.enum(["host", "tablet"]),
    peerOnline: z.boolean(),
    expiresAt: z.number(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("peer-status"),
    online: z.boolean(),
  }),
  z.strictObject({ ...envelope, type: z.literal("offer"), sdp }),
  z.strictObject({ ...envelope, type: z.literal("answer"), sdp }),
  z.strictObject({ ...envelope, type: z.literal("ice"), candidate }),
  z.strictObject({ ...envelope, type: z.literal("restart") }),
  z.strictObject({ ...envelope, type: z.literal("pong") }),
  z.strictObject({
    ...envelope,
    type: z.literal("ended"),
    reason: z.enum(["expired", "terminated", "abandoned"]),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("error"),
    code: z.string().max(80),
    message: z.string().max(200),
  }),
]);
export type SignalServer = z.infer<typeof signalServerSchema>;
export const imageMetaSchema = z
  .strictObject({
    ...envelope,
    type: z.literal("image-meta"),
    transferId: id,
    name: z.string().min(1).max(160),
    mime: z.enum(["image/png", "image/jpeg"]),
    size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
    width: z.number().int().min(1).max(8192),
    height: z.number().int().min(1).max(8192),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    chunkSize: z.number().int().min(1).max(MAX_CHUNK_BYTES),
    chunks: z.number().int().min(1).max(65536),
  })
  .refine(
    (m) =>
      m.chunks === Math.ceil(m.size / m.chunkSize) &&
      m.width * m.height <= 16_777_216,
    "Inconsistent image bounds",
  );
export type ImageMeta = z.infer<typeof imageMetaSchema>;
export const appSchema = z.discriminatedUnion("type", [
  imageMetaSchema,
  z.strictObject({
    ...envelope,
    type: z.literal("image-ack"),
    transferId: id,
    bytes: z.number().int().min(1).max(MAX_IMAGE_BYTES),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("transfer-error"),
    transferId: id,
    message: z.string().max(200),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("command"),
    command: z.literal("CAPTURE_REQUEST"),
  }),
  z.strictObject({ ...envelope, type: z.literal("command-ack"), replyTo: id }),
  z.strictObject({
    ...envelope,
    type: z.literal("test-message"),
    text: z.string().max(1000),
  }),
  z.strictObject({ ...envelope, type: z.literal("ping") }),
  z.strictObject({ ...envelope, type: z.literal("pong"), replyTo: id }),
  z.strictObject({
    ...envelope,
    type: z.literal("status"),
    state: lifecycleSchema,
  }),
]);
export type AppMessage = z.infer<typeof appSchema>;
export function message<const T extends { type: string }>(
  body: T,
): T & { v: 1; requestId: string } {
  return { v: VERSION, requestId: crypto.randomUUID(), ...body };
}
export function encodeChunk(
  transferId: string,
  index: number,
  data: Uint8Array,
): ArrayBuffer {
  id.parse(transferId);
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= 65536 ||
    data.length < 1 ||
    data.length > MAX_CHUNK_BYTES
  )
    throw new Error("Invalid chunk");
  const buffer = new ArrayBuffer(CHUNK_HEADER_BYTES + data.length);
  const bytes = new Uint8Array(buffer);
  bytes.set([80, 78, 48, 49]);
  bytes.set(new TextEncoder().encode(transferId), 4);
  const view = new DataView(buffer);
  view.setUint32(40, index);
  view.setUint32(44, data.length);
  bytes.set(data, CHUNK_HEADER_BYTES);
  return buffer;
}
export function decodeChunk(buffer: ArrayBuffer) {
  if (
    buffer.byteLength <= CHUNK_HEADER_BYTES ||
    buffer.byteLength > CHUNK_HEADER_BYTES + MAX_CHUNK_BYTES
  )
    throw new Error("Invalid chunk size");
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 80 || bytes[1] !== 78 || bytes[2] !== 48 || bytes[3] !== 49)
    throw new Error("Invalid chunk version");
  const transferId = id.parse(new TextDecoder().decode(bytes.subarray(4, 40)));
  const view = new DataView(buffer);
  if (
    view.getUint32(44) !== buffer.byteLength - CHUNK_HEADER_BYTES ||
    view.getUint32(40) >= 65536
  )
    throw new Error("Invalid chunk header");
  return {
    transferId,
    index: view.getUint32(40),
    data: bytes.subarray(CHUNK_HEADER_BYTES),
  };
}
