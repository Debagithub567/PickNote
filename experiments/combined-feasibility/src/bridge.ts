import { captureSchema } from "@picknote/notebook";
import { z } from "zod";
export const bridgeSchema = z.strictObject({
  type: z.literal("combined-capture"),
  version: z.literal(1),
  id: z.uuid(),
  metadata: captureSchema,
  image: z.string().startsWith("data:image/png;base64,").max(22400000),
  encodingMs: z.number().finite().min(0).max(60000),
  sentAt: z.number().finite().min(0),
});
