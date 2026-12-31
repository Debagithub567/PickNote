import { api, type Tab } from "./browser";
import { videoId } from "./model";
const ACTION_TITLE = "PickNote: show or hide the widget in this tab";
async function resetBadge(tabId: number) {
  await api.action.setBadgeText({ tabId, text: "" });
  await api.action.setTitle({ tabId, title: ACTION_TITLE });
}
class InitializationError extends Error {}
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
async function ping(tabId: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      api.tabs.sendMessage(tabId, { type: "s2-ping" }),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), 350);
      }),
    ]);
    return (
      !!result &&
      typeof result === "object" &&
      "protocol" in result &&
      result.protocol === 2 &&
      "ready" in result &&
      result.ready === true
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
// Return false after recovery so the first activation only restores UI, not a screenshot.
async function alreadyReady(tabId: number) {
  if (await ping(tabId)) return true;
  await delay(100);
  if (await ping(tabId)) return false; // static script initialized after the toolbar event
  try {
    await api.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      files: ["content.js"],
      world: "ISOLATED",
    });
  } catch (e) {
    throw new InitializationError(
      `PickNote could not initialize. Allow this extension on the YouTube page, then click again or refresh the tab. ${e instanceof Error ? e.message : ""}`,
    );
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await ping(tabId)) return false;
    await delay(50);
  }
  throw new InitializationError(
    "PickNote did not initialize in time. Wait for the page, allow site access, then click again or refresh the YouTube tab.",
  );
}
api.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    sender.id !== api.runtime.id ||
    sender.tab?.id === undefined ||
    sender.frameId !== 0 ||
    !message ||
    typeof message !== "object" ||
    !("type" in message) ||
    !["s2-ready", "s2-direct-success", "s2-request-visible"].includes(
      String(message.type),
    )
  )
    return;
  try {
    const u = new URL(sender.url ?? "");
    if (
      !(
        u.protocol === "https:" &&
        ["youtube.com", "www.youtube.com"].includes(u.hostname)
      ) &&
      !(__S2_FIXTURE__ && u.protocol === "http:" && u.hostname === "127.0.0.1")
    )
      return;
  } catch {
    return;
  }
  if (message.type === "s2-request-visible") {
    void visibleFallback(sender.tab)
      .then(() => respond({ ok: true }))
      .catch(() => respond({ ok: false }));
    return true;
  }
  void resetBadge(sender.tab.id)
    .then(() => respond({ ok: true }))
    .catch(() => respond({ ok: false }));
  return true;
});
let busy = false,
  lastCapture = 0;
async function active(tab: Tab) {
  const current = await api.tabs.query({
    active: true,
    windowId: tab.windowId,
  });
  if (current[0]?.id !== tab.id)
    throw Error("Keep the requested YouTube tab active");
  return current[0];
}
export async function visibleFallback(tab: Tab) {
  if (tab.id === undefined) return;
  if (busy || Date.now() - lastCapture < 600) {
    await api.action.setTitle({
      tabId: tab.id,
      title:
        "Capture busy; wait at least 600 ms before another visible-tab capture",
    });
    return;
  }
  busy = true;
  try {
    const current = await active(tab);
    const url = current.url ?? tab.url;
    if (!url)
      throw new InitializationError(
        "YouTube page access is not ready. Allow access, then click again or refresh the tab.",
      );
    videoId(url, __S2_FIXTURE__);
    if (!(await alreadyReady(tab.id))) {
      await resetBadge(tab.id);
      return;
    }
    const result = await api.tabs.sendMessage(tab.id, {
      type: "s2-prepare-visible",
    });
    if (
      !result ||
      typeof result !== "object" ||
      !("ready" in result) ||
      result.ready !== true
    )
      throw Error("Player is not ready for visible capture");
    const started = Date.now();
    lastCapture = started;
    const image = await api.tabs.captureVisibleTab(tab.windowId, {
      format: "png",
    });
    if (image.length > 48 * 1024 * 1024)
      throw Error("Screenshot exceeds the bounded message limit");
    await active(tab);
    const captured = await api.tabs.sendMessage(tab.id, {
      type: "s2-visible-result",
      image,
      elapsedMs: Date.now() - started,
    });
    if (
      !captured ||
      typeof captured !== "object" ||
      !("ok" in captured) ||
      captured.ok !== true
    )
      throw Error("Visible crop failed; check the player position and retry");
    await resetBadge(tab.id);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Visible capture failed";
    await api.action
      .setBadgeText({
        tabId: tab.id,
        text: e instanceof InitializationError ? "LOAD" : "ERR",
      })
      .catch(() => {});
    await api.action
      .setTitle({
        tabId: tab.id,
        title: `PickNote S2: ${message.slice(0, 250)}`,
      })
      .catch(() => {});
    void api.tabs
      .sendMessage(tab.id, {
        type: "s2-visible-error",
        error: message.slice(0, 500),
      })
      .catch(() => {});
  } finally {
    busy = false;
  }
}
api.action.onClicked.addListener((tab) => {
  const activation = (
    globalThis as typeof globalThis & {
      __picknoteToolbarActivation?: (tab: Tab) => boolean;
    }
  ).__picknoteToolbarActivation;
  if (activation?.(tab)) return;
  void toggleWidget(tab).catch(() => {});
});

// No persistent activation map: each content document owns its tab-local state.
export async function toggleWidget(tab: Tab) {
  if (tab.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (
    !(
      url.protocol === "https:" &&
      ["www.youtube.com", "youtube.com"].includes(url.hostname)
    ) &&
    !(__S2_FIXTURE__ && url.origin === "http://127.0.0.1:5180")
  )
    return;
  try {
    await alreadyReady(tab.id);
    await api.tabs.sendMessage(tab.id, { type: "s2-toggle-widget" });
    await resetBadge(tab.id);
  } catch {
    await api.action.setBadgeText({ tabId: tab.id, text: "LOAD" });
    await api.action.setTitle({
      tabId: tab.id,
      title: "Allow PickNote on YouTube, then click again or refresh the tab.",
    });
  }
}
