import { api } from "./browser";
import { floatingWidget } from "./widget";
import {
  available,
  detectVideo,
  directCapture,
  encode,
  encryptedVideos,
  metadata,
} from "./capture";
import {
  CaptureHistory,
  containRect,
  dimensions,
  screenshotCrop,
  videoId,
  type Metadata,
  type Rect,
  type Capture,
} from "./model";
type Controller = {
  protocol: 2;
  refresh: () => Promise<unknown>;
  dispose: () => void;
};
const scope = globalThis as typeof globalThis & {
  __picknoteS2Controller?: Controller;
};
async function initialize() {
  const previous = scope.__picknoteS2Controller;
  if (previous) {
    try {
      await previous.refresh();
      return;
    } catch {
      previous.dispose();
    }
  }
  const host = document.createElement("div");
  host.dataset.picknoteS2 = "";
  Object.assign(host.style, {
    all: "initial",
    display: "none",
    background: "transparent",
    margin: "0",
    padding: "0",
    border: "0",
    minWidth: "0",
    position: "fixed",
    zIndex: "2147483647",
    width: "max-content",
    overflow: "auto",
    pointerEvents: "auto",
  });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
:host{font:13px system-ui;color:#183047;line-height:1.4}*{box-sizing:border-box}[hidden]{display:none!important}button,a{font:inherit;cursor:pointer;border:1px solid #8da8c2;background:#fff;color:#183047;border-radius:5px;padding:6px 9px;text-decoration:none}button:disabled{opacity:.6;cursor:wait}.head,.controls{display:flex;gap:4px;align-items:center}.head{width:max-content;max-width:100%;background:transparent}.expand-indicator{margin-left:4px}.handle{touch-action:none;cursor:grab;user-select:none;padding:6px}.handle:active{cursor:grabbing}.brand,button.pick{background:#163d78;color:white;font-weight:bold}.controls{width:max-content;max-width:100%;margin-top:4px}.actions{display:flex;gap:4px}.feedback{max-width:260px;white-space:normal;overflow-wrap:anywhere;font-size:11px;background:#f6f9fc;border-radius:4px;margin-top:4px}.feedback summary{cursor:pointer;padding:3px 5px}.feedback p{padding:4px 6px;white-space:pre-wrap}.controls{display:block}.panel{background:#f6f9fc;border:1px solid #8da8c2;border-radius:6px;padding:8px;width:360px;max-width:100%;max-height:40vh;overflow:auto;margin-top:4px;box-shadow:0 4px 20px #0005}img{max-width:100%;height:auto;background:#ddd}pre{font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}p{margin:6px 0}ul{padding-left:0;list-style:none}li{margin:5px 0}a{display:inline-block;margin:4px 4px 0 0}
</style><div class="head"><button class="handle" aria-label="Move PickNote widget" title="Drag to move; arrow keys also move">⠿</button><button class="brand" aria-expanded="false" aria-controls="picknote-controls">PickNote<span class="expand-indicator" aria-hidden="true">▸</span></button><button class="close" aria-label="Hide PickNote widget" title="Hide PickNote">×</button></div><div id="picknote-controls" class="controls" hidden><nav class="actions"><button class="pick">Pick frame</button><button class="toggle">History (0)</button></nav><button class="visible-crop" hidden>Capture visible crop</button><details class="feedback" hidden><summary><span class="feedback-summary"></span> · Details</summary><p role="status" aria-live="polite"></p></details></div><section class="panel" hidden><strong>PickNote · capture history</strong><p class="limits">Temporary history: at most 20 images / 64 MiB encoded. Refresh clears captures; widget position is remembered.</p><div class="preview"></div><button class="clear">Clear history</button><ul></ul></section>`;
  const widget = floatingWidget(host, shadow);
  const pick = shadow.querySelector<HTMLButtonElement>(".pick")!,
    toggle = shadow.querySelector<HTMLButtonElement>(".toggle")!,
    panel = shadow.querySelector<HTMLElement>(".panel")!,
    status = shadow.querySelector<HTMLElement>("[role=status]")!,
    preview = shadow.querySelector<HTMLElement>(".preview")!,
    list = shadow.querySelector("ul")!;
  const history = new CaptureHistory();
  let selected: string | undefined,
    busy = false,
    stopped = false,
    lastURL = location.href,
    activated = false;
  let poll: ReturnType<typeof setInterval> | undefined;
  function setActivated(value: boolean) {
    activated = value;
    clearInterval(poll);
    poll = undefined;
    if (value) {
      poll = setInterval(sync, 500);
      if (!panel.hidden) render();
    }
    sync();
  }
  shadow.querySelector<HTMLButtonElement>(".close")!.onclick = () =>
    setActivated(false);
  shadow.querySelector<HTMLButtonElement>(".visible-crop")!.onclick = () => {
    void api.runtime
      .sendMessage({ type: "s2-request-visible" })
      .catch(() =>
        report("Visible capture unavailable; allow extension access and retry"),
      );
  };
  type Pending = {
    video: HTMLVideoElement;
    meta: Metadata;
    rect: Rect;
    box: Rect;
    fit: string;
    position: string;
    viewport: { width: number; height: number };
    src: string;
    started: number;
    timer: ReturnType<typeof setTimeout>;
  };
  let pending: Pending | undefined;
  function report(message: string) {
    status.textContent = message;
    status.title = message;
    shadow.querySelector<HTMLElement>(".feedback")!.hidden = false;
    const summary = message.startsWith("Tablet delivery not confirmed")
      ? "Delivery not confirmed"
      : message.startsWith("Saved on tablet")
        ? "Saved on tablet"
        : message.includes("delivering to tablet")
          ? "Sending to tablet…"
          : message.startsWith("Captured ")
            ? "Captured locally"
            : message === "Temporary capture history cleared"
              ? "History cleared"
              : "Capture needs attention";
    shadow.querySelector(".feedback-summary")!.textContent = summary;
    shadow.querySelector<HTMLButtonElement>(".brand")!.title =
      summary + " · Expand for details";
  }
  function label() {
    toggle.textContent = `History (${history.entries.length})`;
  }
  function render() {
    label();
    preview.replaceChildren();
    list.replaceChildren();
    const entry =
      history.entries.find((e) => e.url === selected) ?? history.entries[0];
    selected = entry?.url;
    if (entry) {
      const img = document.createElement("img");
      img.alt = "Captured video frame";
      img.src = entry.url;
      img.width = entry.metadata.width;
      img.height = entry.metadata.height;
      const link = document.createElement("a");
      link.textContent = "Download PNG";
      link.href = entry.url;
      link.download = `picknote-${entry.metadata.videoId}-${entry.metadata.videoTimeSeconds.toFixed(3)}.png`;
      const details = document.createElement("pre");
      details.className = "metadata";
      details.textContent = JSON.stringify(entry.metadata, null, 2);
      const diagnostics = document.createElement("details"),
        summary = document.createElement("summary");
      summary.textContent = "Capture diagnostics";
      diagnostics.append(summary, details);
      preview.append(img, link, diagnostics);
    }
    for (const e of history.entries) {
      const li = document.createElement("li"),
        button = document.createElement("button");
      button.textContent = `${e.metadata.videoId} @ ${e.metadata.videoTimeSeconds.toFixed(3)}s · ${e.metadata.width}×${e.metadata.height} · ${e.metadata.method}`;
      button.onclick = () => {
        selected = e.url;
        render();
      };
      li.append(button);
      list.append(li);
    }
    const footprint = document.createElement("p");
    footprint.textContent = `Retained encoded bytes: ${history.bytes}. Decoded image, Canvas and browser memory are additional and not measured here.`;
    list.append(footprint);
  }
  function finish() {
    if (pending) clearTimeout(pending.timer);
    pending = undefined;
    busy = false;
    pick.disabled = false;
    host.style.visibility = "visible";
  }
  function notify(type: "s2-ready" | "s2-direct-success") {
    try {
      void api.runtime.sendMessage({ type }).catch(() => {});
    } catch {
      /* Local capture remains usable if the worker is unavailable. */
    }
  }
  function store(c: Capture) {
    selected = history.add(c).url;
    if (activated && !panel.hidden) render();
    else label();
    report(
      `Captured ${c.metadata.width} × ${c.metadata.height} · ${c.blob.size} bytes · ${c.metadata.processingMs.toFixed(1)} ms · ${c.metadata.method}`,
    );
    if (c.metadata.method === "direct-video") notify("s2-direct-success");
    // Installed only by the isolated combined build; standalone S2 stays local.
    const deliver = (
      globalThis as typeof globalThis & {
        __picknoteCaptureDelivery?: (capture: Capture) => Promise<string>;
      }
    ).__picknoteCaptureDelivery;
    if (deliver) {
      const selectedCapture = selected;
      report("Captured locally · delivering to tablet…");
      void deliver(c).then(
        (message) => {
          if (selected === selectedCapture && !stopped) report(message);
        },
        (error) => {
          if (selected === selectedCapture && !stopped)
            report(
              `Tablet delivery not confirmed: ${error instanceof Error ? error.message : "check host and retry"}`,
            );
        },
      );
    }
  }
  async function capture() {
    if (busy) return;
    busy = true;
    pick.disabled = true;
    try {
      const v = detectVideo();
      available(v);
      const c = await directCapture(v, __S2_FIXTURE__);
      if (!stopped) store(c);
    } catch (e) {
      const security = e instanceof DOMException && e.name === "SecurityError";
      shadow.querySelector<HTMLButtonElement>(".visible-crop")!.hidden =
        !security;
      report(
        security
          ? "Direct extraction blocked by cross-origin canvas security. For unprotected content only, use Capture visible crop; overlays may remain."
          : e instanceof Error
            ? e.message
            : "Capture failed",
      );
    } finally {
      finish();
    }
  }
  pick.onclick = () => void capture();
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) render();
  };
  shadow.querySelector<HTMLButtonElement>(".clear")!.onclick = () => {
    history.clear();
    selected = undefined;
    render();
    report("Temporary capture history cleared");
  };
  for (const name of ["click", "dblclick", "pointerdown", "keydown"])
    host.addEventListener(name, (e) => e.stopPropagation());
  function route() {
    if (location.href !== lastURL) {
      lastURL = location.href;
      if (pending) {
        finish();
        report("Navigation changed during visible capture; retry");
      }
    }
  }
  function sync() {
    if (!api.runtime.id) {
      dispose();
      return;
    }
    route();
    if (!activated) {
      host.style.display = "none";
      return;
    }
    let allowed = true;
    try {
      videoId(location.href, __S2_FIXTURE__);
    } catch {
      allowed = false;
    }
    const v = detectVideo();
    host.style.display = allowed && v ? "block" : "none";
    if (!allowed || !v) return;
    const parent = document.fullscreenElement ?? document.documentElement;
    if (host.parentElement !== parent) parent.append(host);
    widget.sync();
  }
  function encrypted(e: Event) {
    if (e.target instanceof HTMLVideoElement) encryptedVideos.add(e.target);
  }
  async function prepare() {
    if (busy) throw Error("Capture busy; wait for the current capture");
    const v = detectVideo();
    available(v);
    const meta = metadata(v, "visible-tab-crop", __S2_FIXTURE__),
      box = v.getBoundingClientRect(),
      style = getComputedStyle(v);
    if (!["contain", "scale-down", "fill"].includes(style.objectFit))
      throw Error("Visible crop requires an untransformed contain/fill player");
    if (style.objectPosition !== "50% 50%")
      throw Error("Visible crop requires a centered video");
    if (style.transform !== "none") {
      const m = new DOMMatrixReadOnly(style.transform);
      if (
        !m.is2D ||
        Math.abs(m.b) > 0.001 ||
        Math.abs(m.c) > 0.001 ||
        m.a <= 0 ||
        m.d <= 0
      )
        throw Error(
          "Rotated/transformed video is unsupported for visible crop",
        );
    }
    let rect: Rect = {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
    };
    if (style.objectFit !== "fill")
      rect = containRect(rect, v.videoWidth, v.videoHeight);
    if (style.objectFit === "scale-down" && rect.width > v.videoWidth) {
      rect = {
        x: box.x + (box.width - v.videoWidth) / 2,
        y: box.y + (box.height - v.videoHeight) / 2,
        width: v.videoWidth,
        height: v.videoHeight,
      };
    }
    const viewport = { width: innerWidth, height: innerHeight };
    screenshotCrop(rect, viewport, viewport);
    busy = true;
    pick.disabled = true;
    host.style.visibility = "hidden";
    pending = {
      video: v,
      meta,
      rect,
      viewport,
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      fit: style.objectFit,
      position: style.objectPosition,
      src: v.currentSrc,
      started: performance.now(),
      timer: setTimeout(() => {
        finish();
        report("Visible capture timed out; use Capture visible crop to retry");
      }, 6000),
    };
    // Let the compositor remove our own UI before Chrome takes the screenshot.
    await new Promise<void>((resolve) => {
      let done = false;
      const end = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };
      requestAnimationFrame(() => requestAnimationFrame(end));
      setTimeout(end, 100);
    });
    if (!pending) throw Error("Visible capture cancelled");
    return { ready: true };
  }
  function checkPosition(p: Pending) {
    available(p.video);
    const now = p.video.getBoundingClientRect(),
      style = getComputedStyle(p.video);
    if (
      p.video.videoWidth !== p.meta.sourceWidth ||
      p.video.videoHeight !== p.meta.sourceHeight ||
      style.objectFit !== p.fit ||
      style.objectPosition !== p.position ||
      ["x", "y", "width", "height"].some(
        (k) => Math.abs(now[k as keyof Rect] - p.box[k as keyof Rect]) > 1,
      )
    )
      throw Error("Player moved or changed dimensions during capture; retry");
  }
  async function visibleResult(image: string) {
    const p = pending;
    if (!p) throw Error("Visible capture expired; retry");
    const canvas = document.createElement("canvas");
    let bitmap: ImageBitmap | undefined;
    try {
      available(p.video);
      if (
        location.href !== p.meta.sourceUrl ||
        p.video.currentSrc !== p.src ||
        innerWidth !== p.viewport.width ||
        innerHeight !== p.viewport.height
      )
        throw Error("Video or viewport changed during capture; retry");
      checkPosition(p);
      const response = await fetch(image);
      bitmap = await createImageBitmap(await response.blob());
      const crop = screenshotCrop(p.rect, p.viewport, bitmap);
      dimensions(crop.width, crop.height);
      canvas.width = crop.width;
      canvas.height = crop.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Canvas 2D unavailable");
      ctx.drawImage(
        bitmap,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        crop.width,
        crop.height,
      );
      const blob = await encode(canvas);
      if (pending !== p || location.href !== p.meta.sourceUrl)
        throw Error("Navigation changed during encoding; retry");
      checkPosition(p);
      p.meta.width = crop.width;
      p.meta.height = crop.height;
      p.meta.imageBytes = blob.size;
      p.meta.processingMs = performance.now() - p.started;
      store({ blob, metadata: p.meta });
    } finally {
      bitmap?.close();
      canvas.width = canvas.height = 0;
      finish();
    }
  }
  const listener: Parameters<typeof api.runtime.onMessage.addListener>[0] = (
    message,
    sender,
    respond,
  ) => {
    if (
      sender.id !== api.runtime.id ||
      !message ||
      typeof message !== "object" ||
      !("type" in message)
    )
      return;
    if (message.type === "s2-toggle-widget") {
      setActivated(!activated);
      respond({ active: activated });
      return;
    }
    if (message.type === "s2-ping") {
      sync();
      respond({ ready: !stopped, protocol: 2 });
      return;
    }
    if (message.type === "s2-prepare-visible") {
      void prepare()
        .then(respond)
        .catch((e) => {
          report(e instanceof Error ? e.message : "Visible capture failed");
          respond({ ready: false });
        });
      return true;
    }
    if (message.type === "s2-visible-result") {
      if (
        !("image" in message) ||
        typeof message.image !== "string" ||
        !message.image.startsWith("data:image/png;base64,") ||
        message.image.length > 48 * 1024 * 1024
      ) {
        finish();
        report("Invalid screenshot response");
        respond({ ok: false });
        return;
      }
      void visibleResult(message.image)
        .then(() => respond({ ok: true }))
        .catch((e) => {
          finish();
          report(e instanceof Error ? e.message : "Visible crop failed");
          respond({ ok: false });
        });
      return true;
    }
    if (message.type === "s2-visible-error") {
      finish();
      report(
        "error" in message && typeof message.error === "string"
          ? message.error.slice(0, 500)
          : "Visible capture failed",
      );
      respond({ ok: false });
    }
  };
  api.runtime.onMessage.addListener(listener);
  document.addEventListener("encrypted", encrypted, true);
  document.addEventListener("yt-navigate-finish", sync);
  document.addEventListener("fullscreenchange", sync);
  window.addEventListener("resize", sync);
  window.addEventListener("scroll", sync, { passive: true });
  document.documentElement.append(host);
  sync();
  function dispose() {
    stopped = true;
    clearInterval(poll);
    widget.dispose();
    finish();
    history.clear();
    try {
      api.runtime.onMessage.removeListener(listener);
    } catch {
      /* A reloaded extension can invalidate the old API. */
    }
    document.removeEventListener("encrypted", encrypted, true);
    document.removeEventListener("yt-navigate-finish", sync);
    document.removeEventListener("fullscreenchange", sync);
    window.removeEventListener("resize", sync);
    window.removeEventListener("scroll", sync);
    window.removeEventListener("pagehide", dispose);
    host.remove();
    if (scope.__picknoteS2Controller === controller)
      delete scope.__picknoteS2Controller;
  }
  const controller: Controller = {
    protocol: 2,
    dispose,
    refresh: async () => {
      if (stopped || !api.runtime.id) throw Error("Content context expired");
      sync();
      return api.runtime.sendMessage({ type: "s2-ready" });
    },
  };
  scope.__picknoteS2Controller = controller;
  window.addEventListener("pagehide", dispose, { once: true });
  notify("s2-ready");
}
void initialize();
