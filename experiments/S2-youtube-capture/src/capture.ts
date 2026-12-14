import {
  bounds,
  dimensions,
  timestamp,
  videoId,
  type Capture,
  type Metadata,
} from "./model";
export const encryptedVideos = new WeakSet<HTMLVideoElement>();
export function detectVideo(
  root: ParentNode = document,
): HTMLVideoElement | undefined {
  return Array.from(root.querySelectorAll<HTMLVideoElement>("video"))
    .slice(0, 16)
    .filter((v) => {
      const r = v.getBoundingClientRect(),
        s = getComputedStyle(v);
      return (
        r.width > 20 &&
        r.height > 20 &&
        s.display !== "none" &&
        s.visibility !== "hidden"
      );
    })
    .sort((a, b) => {
      const score = (v: HTMLVideoElement) => {
        const r = v.getBoundingClientRect();
        return r.width * r.height * (v.matches(".html5-main-video") ? 100 : 1);
      };
      return score(b) - score(a);
    })[0];
}
export function available(
  v: HTMLVideoElement | undefined,
): asserts v is HTMLVideoElement {
  if (!v || !v.isConnected)
    throw Error(
      "No visible video found; open a lecture and wait for the player",
    );
  if (v.mediaKeys || encryptedVideos.has(v))
    throw Error(
      "Protected/encrypted content is unsupported; no fallback will be attempted",
    );
  if (v.closest(".ad-showing,.ad-interrupting"))
    throw Error("Advertisement detected; wait for the lecture to resume");
  if (v.error || v.seeking || v.readyState < 2)
    throw Error("Video is loading, seeking or unavailable; wait and retry");
  dimensions(v.videoWidth, v.videoHeight);
  timestamp(v.currentTime);
}
export function metadata(
  v: HTMLVideoElement,
  method: Metadata["method"],
  fixture = false,
): Metadata {
  available(v);
  const title = (
    document.querySelector("ytd-watch-metadata h1")?.textContent ||
    document.title.replace(/ - YouTube$/, "")
  )
    .trim()
    .slice(0, 300);
  return {
    version: 1,
    method,
    videoId: videoId(location.href, fixture),
    title,
    sourceUrl: location.href.slice(0, 2048),
    videoTimeSeconds: timestamp(v.currentTime),
    capturedAt: new Date().toISOString(),
    sourceWidth: v.videoWidth,
    sourceHeight: v.videoHeight,
    width: v.videoWidth,
    height: v.videoHeight,
    imageBytes: 0,
    processingMs: 0,
    paused: v.paused,
    playbackRate: v.playbackRate,
    timingNote:
      method === "direct-video"
        ? "currentTime sampled immediately before drawImage; not a frame-accurate mediaTime guarantee"
        : "Timestamp sampled before screenshot; asynchronous screenshot introduces timing uncertainty",
  };
}
export function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(
          Error("PNG encoding timed out; retry at a lower video resolution"),
        ),
      4000,
    );
    try {
      canvas.toBlob((blob) => {
        clearTimeout(timeout);
        if (!blob) reject(Error("Browser could not encode this frame"));
        else if (blob.size > bounds.imageBytes)
          reject(Error("Encoded frame exceeds the 24 MiB limit"));
        else resolve(blob);
      }, "image/png");
    } catch (e) {
      clearTimeout(timeout);
      reject(e);
    }
  });
}
export async function directCapture(
  v: HTMLVideoElement,
  fixture = false,
): Promise<Capture> {
  const start = performance.now(),
    meta = metadata(v, "direct-video", fixture),
    src = v.currentSrc;
  const canvas = document.createElement("canvas");
  canvas.width = meta.width;
  canvas.height = meta.height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas 2D unavailable");
    ctx.drawImage(v, 0, 0);
    const blob = await encode(canvas);
    available(v);
    if (location.href !== meta.sourceUrl || v.currentSrc !== src)
      throw Error("Video changed during capture; retry on the new lecture");
    meta.imageBytes = blob.size;
    meta.processingMs = performance.now() - start;
    return { blob, metadata: meta };
  } finally {
    canvas.width = canvas.height = 0;
  }
}
