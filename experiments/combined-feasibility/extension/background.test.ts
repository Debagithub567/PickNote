import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  listen: vi.fn(),
  query: vi.fn(),
  send: vi.fn(),
  execute: vi.fn(),
  badge: vi.fn(),
  title: vi.fn(),
}));
vi.mock("../../S2-youtube-capture/src/background", () => ({}));
vi.mock("./api", () => ({
  hostOrigin: "https://localhost:5190",
  timeout: <T>(p: Promise<T>) => p,
  chromeAPI: {
    runtime: { id: "combined", onMessage: { addListener: state.listen } },
    tabs: { query: state.query, sendMessage: state.send },
    scripting: { executeScript: state.execute },
    action: { setBadgeText: state.badge, setTitle: state.title },
  },
}));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("__S2_FIXTURE__", false);
  state.execute.mockReset().mockResolvedValue([]);
  state.badge.mockResolvedValue(undefined);
  state.title.mockResolvedValue(undefined);
});
afterEach(() => {
  delete (globalThis as any).__picknoteToolbarActivation;
  vi.unstubAllGlobals();
});
it("allows explicit activation of exactly the localhost host and handles withheld access without broadening permissions", async () => {
  await import("./background");
  const activate = (globalThis as any).__picknoteToolbarActivation;
  expect(
    activate({ id: 1, url: "https://www.youtube.com/watch?v=abcdefghijk" }),
  ).toBe(false);
  expect(activate({ id: 1, url: "https://localhost:5191/" })).toBe(false);
  expect(activate({ id: 1, url: "https://localhost:5190/" })).toBe(true);
  await vi.waitFor(() =>
    expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "" }),
  );
  expect(state.execute).toHaveBeenCalledWith({
    target: { tabId: 1, frameIds: [0] },
    files: ["host.js"],
    world: "ISOLATED",
  });
  state.execute.mockRejectedValueOnce(Error("Access denied"));
  activate({ id: 1, url: "https://localhost:5190/" });
  await vi.waitFor(() =>
    expect(state.badge).toHaveBeenLastCalledWith({ tabId: 1, text: "LOAD" }),
  );
});
it("rejects capture messages from other extensions, subframes and unrelated origins before routing", async () => {
  await import("./background");
  const listener = state.listen.mock.calls[0][0],
    reply = vi.fn();
  for (const s of [
    {
      id: "other",
      frameId: 0,
      tab: { id: 1 },
      url: "https://www.youtube.com/watch?v=abcdefghijk",
    },
    {
      id: "combined",
      frameId: 1,
      tab: { id: 1 },
      url: "https://www.youtube.com/",
    },
    {
      id: "combined",
      frameId: 0,
      tab: { id: 1 },
      url: "https://unrelated.test/",
    },
  ])
    listener({ type: "combined-capture" }, s, reply);
  expect(state.query).not.toHaveBeenCalled();
  expect(state.send).not.toHaveBeenCalled();
  expect(reply).not.toHaveBeenCalled();
});

const capture = () => ({
  type: "combined-capture",
  version: 1,
  id: crypto.randomUUID(),
  image: "data:image/png;base64,AA==",
  encodingMs: 1,
  sentAt: Date.now(),
  metadata: {
    version: 1,
    method: "direct-video",
    videoId: "abcdefghijk",
    title: "Lecture",
    sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk",
    videoTimeSeconds: 1,
    capturedAt: new Date().toISOString(),
    sourceWidth: 640,
    sourceHeight: 360,
    width: 640,
    height: 360,
    imageBytes: 1,
    processingMs: 1,
    paused: true,
    playbackRate: 1,
    timingNote: "currentTime snapshot",
  },
});
const sender = {
  id: "combined",
  frameId: 0,
  tab: { id: 99 },
  url: "https://www.youtube.com/watch?v=abcdefghijk",
};
it("routes only to the connected host among stale/query tabs and excludes other origins and tablet links", async () => {
  await import("./background");
  state.query.mockResolvedValue([
    { id: 1, url: "https://localhost:5190/?utm_source=chatgpt.com" },
    { id: 2, url: "https://localhost:5190/" },
    { id: 3, url: "https://localhost:5190/#session=excluded" },
    { id: 4, url: "https://localhost:5191/" },
  ]);
  const raw = capture(),
    reply = vi.fn();
  state.send.mockImplementation(async (id, message) =>
    message.type === "combined-host-probe"
      ? { type: "combined-host-status", id: message.id, ready: id === 2 }
      : { ok: true, id: raw.id, totalMs: 1 },
  );
  state.listen.mock.calls[0][0](raw, sender, reply);
  await vi.waitFor(() =>
    expect(reply).toHaveBeenCalledWith({ ok: true, id: raw.id, totalMs: 1 }),
  );
  expect(state.execute).toHaveBeenCalledTimes(2);
  expect(
    state.send.mock.calls.filter(([, m]) => m.type === "combined-deliver"),
  ).toEqual([[2, { ...raw, type: "combined-deliver" }]]);
});
it.each(["multiple", "stale", "mismatched", "unavailable"])(
  "does not send image bytes when host probes are %s",
  async (mode) => {
    await import("./background");
    state.query.mockResolvedValue(
      [1, 2].map((id) => ({ id, url: "https://localhost:5190/" })),
    );
    state.send.mockImplementation(async (_id, message) => {
      if (mode === "unavailable") throw Error("Receiving end does not exist");
      return {
        type: "combined-host-status",
        id: mode === "mismatched" ? crypto.randomUUID() : message.id,
        ready: mode !== "stale",
      };
    });
    const reply = vi.fn();
    state.listen.mock.calls[0][0](capture(), sender, reply);
    await vi.waitFor(() =>
      expect(reply).toHaveBeenCalledWith(
        expect.objectContaining({
          ok: false,
          error: expect.stringContaining(
            mode === "multiple" ? "Multiple connected" : "No connected",
          ),
        }),
      ),
    );
    expect(
      state.send.mock.calls.every(([, m]) => m.type === "combined-host-probe"),
    ).toBe(true);
  },
);
