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
