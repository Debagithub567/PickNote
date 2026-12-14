import "../../S2-youtube-capture/src/content";
import { chromeAPI, timeout } from "./api";
import type { Capture } from "../../S2-youtube-capture/src/model";
const scope = globalThis as typeof globalThis & {
  __picknoteCaptureDelivery?: (capture: Capture) => Promise<string>;
};
scope.__picknoteCaptureDelivery = async (c) => {
  if (c.blob.size > 16 * 1024 * 1024)
    throw Error(
      "Transfer limit is 16 MiB; capture retained in temporary history",
    );
  const began = performance.now(),
    id = crypto.randomUUID();
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(c.blob);
  });
  const response = await timeout(
    chromeAPI.runtime.sendMessage({
      type: "combined-capture",
      version: 1,
      id,
      metadata: c.metadata,
      image,
      encodingMs: performance.now() - began,
      sentAt: Date.now(),
    }),
  );
  if (!response?.ok || response.id !== id)
    throw Error(response?.error ?? "Tablet delivery not confirmed");
  return `Saved on tablet · ${response.totalMs.toFixed(1)} ms capture-to-notebook-ready confirmation (includes return acknowledgement)`;
};
