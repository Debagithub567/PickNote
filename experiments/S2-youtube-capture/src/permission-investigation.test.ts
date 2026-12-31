import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  badge: vi.fn(),
  title: vi.fn(),
  message: vi.fn(),
  capture: vi.fn(),
  execute: vi.fn(),
  query: vi.fn(),
  onClicked: vi.fn(),
  onMessage: vi.fn(),
}));
vi.mock("./browser", () => ({
  api: {
    runtime: {
      id: "test-extension",
      onMessage: { addListener: state.onMessage },
    },
    action: {
      onClicked: { addListener: state.onClicked },
      setBadgeText: state.badge,
      setTitle: state.title,
    },
    scripting: { executeScript: state.execute },
    tabs: {
      query: state.query,
      sendMessage: state.message,
      captureVisibleTab: state.capture,
    },
  },
}));
const tab = {
  id: 1,
  windowId: 2,
  url: "http://127.0.0.1:5180/watch?v=abcdefghijk",
};
const missing = () =>
  Promise.reject(
    Error("Could not establish connection. Receiving end does not exist."),
  );
const reply = async (_id: number, m: { type: string }) =>
  m.type === "s2-ping"
    ? { ready: true, protocol: 2 }
    : m.type === "s2-prepare-visible"
      ? { ready: true }
      : { ok: true };
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("__S2_FIXTURE__", true);
  state.badge.mockResolvedValue(undefined);
  state.title.mockResolvedValue(undefined);
  state.query.mockResolvedValue([{ id: 1 }]);
  state.message.mockReset().mockImplementation(reply);
  state.execute.mockReset().mockResolvedValue([]);
  state.capture.mockReset().mockResolvedValue("data:image/png;base64,eA==");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("persistent site access reuses an existing listener and keeps toolbar fallback working", async () => {
  const { visibleFallback } = await import("./background");
  await visibleFallback(tab);
  expect(state.execute).not.toHaveBeenCalled();
  expect(state.capture).toHaveBeenCalledOnce();
  expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "" });
});
it("recovers a missing listener with isolated main-frame injection after activation, without capturing on initialization", async () => {
  let ready = false;
  state.message.mockImplementation((id: number, m: { type: string }) =>
    ready ? reply(id, m) : missing(),
  );
  state.execute.mockImplementation(async () => {
    ready = true;
    return [];
  });
  const { visibleFallback } = await import("./background");
  await visibleFallback(tab);
  expect(state.execute).toHaveBeenCalledExactlyOnceWith({
    target: { tabId: 1, frameIds: [0] },
    files: ["content.js"],
    world: "ISOLATED",
  });
  expect(state.capture).not.toHaveBeenCalled();
  expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "" });
  await visibleFallback(tab);
  expect(state.capture).toHaveBeenCalledOnce();
  expect(state.execute).toHaveBeenCalledTimes(1);
});
it("waits for automatic static injection without unnecessarily injecting a duplicate", async () => {
  state.message.mockImplementationOnce(missing).mockImplementation(reply);
  const { visibleFallback } = await import("./background");
  await visibleFallback(tab);
  expect(state.execute).not.toHaveBeenCalled();
  expect(state.capture).not.toHaveBeenCalled();
  expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "" });
});
it("does not bypass refused injection and shows actionable LOAD status", async () => {
  state.message.mockImplementation(missing);
  state.execute.mockRejectedValue(
    Error("Cannot access contents of this page. Permission denied."),
  );
  const { visibleFallback } = await import("./background");
  await visibleFallback(tab);
  expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "LOAD" });
  expect(state.title.mock.calls.at(-1)?.[0].title).toContain(
    "Allow this extension",
  );
  expect(state.capture).not.toHaveBeenCalled();
});
it("bounds recovery even when the content listener never replies", async () => {
  vi.useFakeTimers();
  state.message.mockImplementation(() => new Promise(() => {}));
  const { visibleFallback } = await import("./background");
  const pending = visibleFallback(tab);
  await vi.advanceTimersByTimeAsync(4000);
  await pending;
  expect(state.execute).toHaveBeenCalledOnce();
  expect(
    state.message.mock.calls.filter((c) => c[1].type === "s2-ping"),
  ).toHaveLength(6);
  expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "LOAD" });
  expect(state.capture).not.toHaveBeenCalled();
});
it("content readiness and successful direct capture clear stale ERR badges", async () => {
  await import("./background");
  const listener = state.onMessage.mock.calls[0][0];
  for (const type of ["s2-ready", "s2-direct-success"]) {
    await new Promise((resolve) =>
      listener(
        { type },
        { id: "test-extension", frameId: 0, tab, url: tab.url },
        resolve,
      ),
    );
    expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "" });
  }
});
it("rejects badge reset messages from other extensions, subframes or unrelated sites", async () => {
  await import("./background");
  const listener = state.onMessage.mock.calls[0][0];
  for (const sender of [
    { id: "other", frameId: 0, tab, url: tab.url },
    { id: "test-extension", frameId: 1, tab, url: tab.url },
    { id: "test-extension", frameId: 0, tab, url: "https://unrelated.test/" },
    { id: "test-extension", frameId: 0, url: tab.url },
  ])
    expect(listener({ type: "s2-ready" }, sender, vi.fn())).toBeUndefined();
  expect(state.badge).not.toHaveBeenCalled();
});
it("cold worker restarts rediscover existing content without an in-memory readiness cache", async () => {
  let mod = await import("./background");
  await mod.visibleFallback(tab);
  vi.resetModules();
  state.message.mockClear();
  state.capture.mockClear();
  mod = await import("./background");
  await mod.visibleFallback(tab);
  expect(state.onClicked).toHaveBeenCalledTimes(2);
  expect(state.onMessage).toHaveBeenCalledTimes(2);
  expect(state.message.mock.calls[0][1]).toEqual({ type: "s2-ping" });
  expect(state.execute).not.toHaveBeenCalled();
  expect(state.capture).toHaveBeenCalledOnce();
});
it("never injects or captures on unrelated pages", async () => {
  const { visibleFallback } = await import("./background");
  await visibleFallback({ ...tab, url: "https://unrelated.test/" });
  expect(state.execute).not.toHaveBeenCalled();
  expect(state.capture).not.toHaveBeenCalled();
});

it("rejects navigation to an unrelated active page before attempting recovery", async () => {
  state.query.mockResolvedValue([{ id: 1, url: "https://unrelated.test/" }]);
  const { visibleFallback } = await import("./background");
  await visibleFallback(tab);
  expect(state.execute).not.toHaveBeenCalled();
  expect(state.capture).not.toHaveBeenCalled();
});

it("toolbar activation toggles only the clicked YouTube tab and never captures", async () => {
  await import("./background");
  state.onClicked.mock.calls[0][0](tab);
  await vi.waitFor(() =>
    expect(state.message).toHaveBeenCalledWith(tab.id, {
      type: "s2-toggle-widget",
    }),
  );
  expect(state.capture).not.toHaveBeenCalled();
  expect(state.execute).not.toHaveBeenCalled();
});
it("toolbar recovers a missing content listener before toggling without taking a screenshot", async () => {
  state.message
    .mockRejectedValueOnce(Error("No listener"))
    .mockRejectedValueOnce(Error("No listener"));
  const { toggleWidget } = await import("./background");
  await toggleWidget(tab);
  expect(state.execute).toHaveBeenCalledOnce();
  expect(state.message).toHaveBeenCalledWith(tab.id, {
    type: "s2-toggle-widget",
  });
  expect(state.capture).not.toHaveBeenCalled();
});
it("toolbar ignores unrelated sites and does not broadcast visibility", async () => {
  const { toggleWidget } = await import("./background");
  await toggleWidget({ ...tab, url: "https://unrelated.test/" });
  expect(state.message).not.toHaveBeenCalled();
  expect(state.execute).not.toHaveBeenCalled();
});
