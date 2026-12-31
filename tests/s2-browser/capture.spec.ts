import {
  test as base,
  expect,
  chromium,
  type BrowserContext,
  type Page,
  type Worker,
} from "@playwright/test";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const test = base.extend<{
  extension: BrowserContext;
  worker: Worker;
  lecture: Page;
}>({
  extension: async ({}, use, info) => {
    const extension = resolve("test-results-s2/extension");
    const context = await chromium.launchPersistentContext(
      info.outputPath("profile"),
      {
        ...(process.env.S2_BROWSER === "brave"
          ? {
              executablePath:
                "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
            }
          : { channel: "chromium" }),
        headless: true,
        chromiumSandbox: true,
        viewport: { width: 1280, height: 900 },
        acceptDownloads: true,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
        ],
      },
    );
    await use(context);
    await context.close();
  },
  worker: async ({ extension }, use) => {
    const worker =
      extension.serviceWorkers()[0] ??
      (await extension.waitForEvent("serviceworker"));
    await use(worker);
  },
  lecture: async ({ extension, worker }, use) => {
    const page = await extension.newPage();
    await page.goto("http://127.0.0.1:5180/watch?v=abcdefghijk");
    await loaded(page);
    const t = await tab(worker);
    await message(worker, t.id, { type: "s2-toggle-widget" });
    await page.locator("[data-picknote-s2] .brand").click();
    await expect(page.locator("[data-picknote-s2] .pick")).toBeVisible();
    await use(page);
  },
});
async function loaded(page: Page) {
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2 && !v.seeking;
  });
}
async function seek(page: Page, time: number) {
  await page.evaluate(async (time) => {
    const v = document.querySelector("video")!;
    v.pause();
    if (Math.abs(v.currentTime - time) < 0.001) return;
    await new Promise<void>((resolve) => {
      v.addEventListener("seeked", () => resolve(), { once: true });
      v.currentTime = time;
    });
  }, time);
}
const meta = async (page: Page) => {
  if (await page.locator("[data-picknote-s2] .panel").isHidden()) {
    if (await page.locator("[data-picknote-s2] .toggle").isHidden())
      await page.locator("[data-picknote-s2] .brand").click();
    await page.locator("[data-picknote-s2] .toggle").click();
  }
  if (await page.locator("[data-picknote-s2] .metadata").isHidden())
    await page
      .locator("[data-picknote-s2]")
      .getByText("Capture diagnostics", { exact: true })
      .click();
  return JSON.parse(
    await page.locator("[data-picknote-s2] .metadata").innerText(),
  );
};
async function pick(page: Page) {
  if (await page.locator("[data-picknote-s2] .pick").isHidden())
    await page.locator("[data-picknote-s2] .brand").click();
  if (await page.locator("[data-picknote-s2] .panel").isHidden())
    await page.locator("[data-picknote-s2] .toggle").click();
  const old = (await page.locator("[data-picknote-s2] .metadata").count())
    ? (await meta(page)).capturedAt
    : "";
  await page.locator("[data-picknote-s2] .pick").click();
  await expect
    .poll(async () => {
      if (!(await page.locator("[data-picknote-s2] .metadata").count()))
        return "";
      return (await meta(page)).capturedAt;
    })
    .not.toBe(old);
  return meta(page);
}
async function source(page: Page, path: string, cors = false) {
  await page.evaluate(
    ({ path, cors }) => {
      const v = document.querySelector("video")!;
      v.pause();
      if (cors) v.crossOrigin = "anonymous";
      else v.removeAttribute("crossorigin");
      v.src = path;
      v.load();
    },
    { path, cors },
  );
  await loaded(page);
}
async function tab(worker: Worker) {
  return worker.evaluate(async () => {
    const chrome = (globalThis as any).chrome;
    return (
      await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    )[0];
  });
}
async function message(worker: Worker, id: number, data: unknown) {
  return worker.evaluate(
    async ({ id, data }) =>
      (globalThis as any).chrome.tabs.sendMessage(id, data),
    { id, data },
  );
}

test("isolated extension detects the main video, captures clean pixels and downloads metadata-linked PNG", async ({
  lecture: page,
  worker,
}, info) => {
  await seek(page, 1.25);
  await page.evaluate(() => {
    const hidden = document.createElement("video");
    hidden.style.display = "none";
    document.body.prepend(hidden);
  });
  const m = await pick(page);
  expect(m).toMatchObject({
    version: 1,
    method: "direct-video",
    videoId: "abcdefghijk",
    title: "Fixture lecture",
    width: 640,
    height: 360,
    sourceWidth: 640,
    sourceHeight: 360,
    paused: true,
    videoTimeSeconds: 1.25,
  });
  expect(new Date(m.capturedAt).toISOString()).toBe(m.capturedAt);
  expect(m.imageBytes).toBeGreaterThan(1000);
  expect(m.processingMs).toBeGreaterThan(0);
  expect(m.sourceUrl).toBe(page.url());
  const pixels = await page.evaluate(async () => {
    const video = document.querySelector("video.html5-main-video")!,
      img = document
        .querySelector("[data-picknote-s2]")!
        .shadowRoot!.querySelector("img")!;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video as HTMLVideoElement, 0, 0);
    const fullExpected = ctx.getImageData(0, 0, 640, 360).data;
    const expected = Array.from(ctx.getImageData(300, 200, 1, 1).data);
    ctx.drawImage(img, 0, 0);
    const fullActual = ctx.getImageData(0, 0, 640, 360).data;
    return {
      expected,
      mismatchedChannels: fullActual.reduce(
        (n, value, i) => n + (value === fullExpected[i] ? 0 : 1),
        0,
      ),
      maxChannelError: fullActual.reduce(
        (n, value, i) => Math.max(n, Math.abs(value - fullExpected[i])),
        0,
      ),
      maxAlphaError: fullActual.reduce(
        (n, value, i) =>
          i % 4 === 3 ? Math.max(n, Math.abs(value - fullExpected[i])) : n,
        0,
      ),
      actual: Array.from(ctx.getImageData(300, 200, 1, 1).data),
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  });
  await info.attach("s2-pixel-comparison", {
    body: JSON.stringify(pixels, null, 2),
    contentType: "application/json",
  });
  if (process.env.S2_BROWSER === "brave") {
    // Brave can perturb Canvas readbacks; keep a strict one-unit/color and sparse-error bound.
    expect(pixels.maxChannelError).toBeLessThanOrEqual(1);
    expect(pixels.maxAlphaError).toBe(0);
    expect(pixels.mismatchedChannels / (640 * 360 * 4)).toBeLessThanOrEqual(
      0.002,
    );
    for (let i = 0; i < 4; i++)
      expect(
        Math.abs(pixels.actual[i] - pixels.expected[i]),
      ).toBeLessThanOrEqual(1);
  } else {
    expect(pixels.actual).toEqual(pixels.expected);
    expect(pixels.mismatchedChannels).toBe(0);
  }

  expect(pixels.width).toBe(640);
  expect(pixels.height).toBe(360);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PNG" }).click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("picknote-abcdefghijk-1.250.png");
  expect(await result.failure()).toBeNull();
  expect(worker.url()).toContain("chrome-extension://");
  await page.screenshot({
    path: resolve("test-results-s2/browser/s2-preview.png"),
    fullPage: true,
  });
});
test("same-origin 360p/1080p/2160p retain intrinsic output resolution", async ({
  lecture: page,
}, info) => {
  const results = [];
  for (const [name, width, height] of [
    ["360p", 640, 360],
    ["1080p", 1920, 1080],
    ["2160p", 3840, 2160],
  ] as const) {
    await source(page, `/${name}.webm`);
    await seek(page, 0.5);
    const m = await pick(page);
    expect(m.width).toBe(width);
    expect(m.height).toBe(height);
    results.push({ resolution: name, ...m });
  }
  await info.attach("s2-resolution-measurements", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
});
test("cross-origin without CORS is rejected; CORS-enabled media succeeds", async ({
  lecture: page,
}) => {
  await source(page, "http://127.0.0.1:5181/360p.webm");
  await page.locator("[data-picknote-s2] .pick").click();
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "cross-origin canvas security",
  );
  expect(await page.locator("[data-picknote-s2] img").count()).toBe(0);
  await source(page, "http://127.0.0.1:5181/360p.webm?cors", true);
  expect((await pick(page)).width).toBe(640);
});
test("loading, absent videos, ads and encrypted indicator fail safely", async ({
  lecture: page,
  worker,
}) => {
  await page.evaluate(() =>
    document.querySelector("#movie_player")!.classList.add("ad-showing"),
  );
  await page.locator("[data-picknote-s2] .pick").click();
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "Advertisement detected",
  );
  await page.evaluate(() => {
    document.querySelector("#movie_player")!.classList.remove("ad-showing");
    document.querySelector("video")!.src = "/missing.webm";
  });
  await page.locator("[data-picknote-s2] .pick").click();
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "loading, seeking or unavailable",
  );
  await source(page, "/360p.webm");
  await page.evaluate(() =>
    document.querySelector("video")!.dispatchEvent(new Event("encrypted")),
  );
  await page.locator("[data-picknote-s2] .pick").click();
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "Protected/encrypted content",
  );
  const t = await tab(worker);
  expect(
    await message(worker, t.id, { type: "s2-prepare-visible" }),
  ).toMatchObject({ ready: false });
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "Protected/encrypted content",
  );
  await page.evaluate(() => document.querySelector("video")!.remove());
  await expect(page.locator("[data-picknote-s2]")).toBeHidden();
});
test("playing repeated captures preserve playback, bound history and report measurements", async ({
  lecture: page,
}, info) => {
  await page.evaluate(async () => {
    const v = document.querySelector("video")!;
    v.loop = true;
    v.playbackRate = 1.5;
    (window as any).pauseEvents = 0;
    v.addEventListener("pause", () => {
      (window as any).pauseEvents++;
    });
    await v.play();
  });
  const cdp = await page.context().newCDPSession(page);
  const before = await cdp.send("Runtime.getHeapUsage");
  const samples = [];
  for (let i = 0; i < 25; i++) {
    const m = await pick(page);
    expect(m.paused).toBe(false);
    expect(m.playbackRate).toBe(1.5);
    samples.push({
      ms: m.processingMs,
      bytes: m.imageBytes,
      time: m.videoTimeSeconds,
    });
  }
  const after = await cdp.send("Runtime.getHeapUsage");
  await cdp.detach();
  expect(await page.evaluate(() => (window as any).pauseEvents)).toBe(0);
  expect(
    await page.evaluate(() => document.querySelector("video")!.paused),
  ).toBe(false);
  await expect(page.locator("[data-picknote-s2] .toggle")).toHaveText(
    "History (20)",
  );
  expect(new Set(samples.map((s) => s.time)).size).toBeGreaterThan(1);
  const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
  await info.attach("s2-repeat-measurements", {
    body: JSON.stringify(
      {
        attempts: 25,
        successful: 25,
        medianMs: sorted[12],
        p95Ms: sorted[23],
        maxMs: sorted[24],
        samples,
        heapBefore: before,
        heapAfter: after,
        heapScope:
          "Chromium renderer isolate; includes page and extension worlds, excludes total process/GPU/native image memory",
        pauseEvents: 0,
        quality: "local 640x360 synthetic fixture; not YouTube",
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
  await page.locator("[data-picknote-s2] .clear").click();
  await expect(page.locator("[data-picknote-s2] .toggle")).toHaveText(
    "History (0)",
  );
  expect(await page.locator("[data-picknote-s2] img").count()).toBe(0);
});
test("seeking, theatre layout, fullscreen and SPA navigation work on fixtures", async ({
  lecture: page,
}) => {
  await seek(page, 3.125);
  expect((await pick(page)).videoTimeSeconds).toBeCloseTo(3.125, 2);
  await page.evaluate(() => {
    document.querySelector("#movie_player")!.classList.add("theatre");
    document.documentElement.style.zoom = "0.8";
  });
  expect((await pick(page)).width).toBe(640);
  await page.evaluate(() => {
    history.pushState({}, "", "/watch?v=lmnopqrstuv");
    document.title = "Second fixture - YouTube";
    document.dispatchEvent(new Event("yt-navigate-finish"));
    const v = document.querySelector("video")!;
    v.src = "/1080p.webm";
    v.load();
  });
  await loaded(page);
  expect(await pick(page)).toMatchObject({
    videoId: "lmnopqrstuv",
    title: "Second fixture",
    width: 1920,
    height: 1080,
  });
  await page.evaluate(() => (document.documentElement.style.zoom = "1"));
  await page.locator("#movie_player").evaluate((el) => el.requestFullscreen());
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.fullscreenElement?.contains(
          document.querySelector("[data-picknote-s2]"),
        ),
      ),
    )
    .toBe(true);
  expect((await pick(page)).width).toBe(1920);
  await page.evaluate(() => document.exitFullscreen());
});
test("navigation during asynchronous encoding rejects stale metadata", async ({
  lecture: page,
}) => {
  await source(page, "/2160p.webm");
  await page.evaluate(() => {
    document
      .querySelector("[data-picknote-s2]")!
      .shadowRoot!.querySelector(".pick")!
      .addEventListener(
        "click",
        () => history.pushState({}, "", "/watch?v=lmnopqrstuv"),
        { once: true },
      );
  });
  await page.locator("[data-picknote-s2] .pick").click();
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "Video changed during capture",
  );
  expect(await page.locator("[data-picknote-s2] img").count()).toBe(0);
});
test("visible crop pipeline maps the viewport and retains DOM overlay limitation", async ({
  lecture: page,
  worker,
}) => {
  await seek(page, 1);
  const t = await tab(worker);
  expect(
    await message(worker, t.id, { type: "s2-prepare-visible" }),
  ).toMatchObject({ ready: true });
  const image = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
  expect(
    await message(worker, t.id, { type: "s2-visible-result", image }),
  ).toMatchObject({ ok: true });
  const m = await meta(page);
  expect(m).toMatchObject({
    method: "visible-tab-crop",
    width: 640,
    height: 360,
    sourceWidth: 640,
    sourceHeight: 360,
    videoTimeSeconds: 1,
  });
  expect(m.timingNote).toContain("uncertainty");
  const pixel = await page
    .locator("[data-picknote-s2] img")
    .evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const c = document.createElement("canvas");
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(el, 0, 0);
      return Array.from(ctx.getImageData(285, 175, 1, 1).data);
    });
  if (process.env.S2_BROWSER === "brave") {
    for (let i = 0; i < 4; i++)
      expect(Math.abs(pixel[i] - [255, 0, 255, 255][i])).toBeLessThanOrEqual(
        i === 3 ? 0 : 1,
      );
  } else expect(pixel).toEqual([255, 0, 255, 255]);
});
test("visible-tab API does not silently bypass missing activeTab permission", async ({
  lecture: page,
  worker,
}) => {
  const t = await tab(worker);
  const result = await worker.evaluate(async (windowId) => {
    try {
      await (globalThis as any).chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });
      return { success: true, error: "" };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }, t.windowId);
  expect(result.success).toBe(false);
  expect(result.error).toMatch(/activeTab|permission|all_urls/i);
  expect(await page.locator("[data-picknote-s2] img").count()).toBe(0);
});

test("visible crop rejects movement after preparation", async ({
  lecture: page,
  worker,
}) => {
  const t = await tab(worker);
  expect(
    await message(worker, t.id, { type: "s2-prepare-visible" }),
  ).toMatchObject({ ready: true });
  const image = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
  await page.evaluate(
    () =>
      (document.querySelector<HTMLElement>("#movie_player")!.style.marginLeft =
        "40px"),
  );
  expect(
    await message(worker, t.id, { type: "s2-visible-result", image }),
  ).toMatchObject({ ok: false });
  await expect(page.locator("[data-picknote-s2] [role=status]")).toContainText(
    "Player moved",
  );
  expect(await page.locator("[data-picknote-s2] img").count()).toBe(0);
});

test("successful direct capture and content initialization clear stale badges", async ({
  lecture: page,
  worker,
}) => {
  const t = await tab(worker);
  const setError = async () =>
    worker.evaluate(async (id) => {
      await (globalThis as any).chrome.action.setBadgeText({
        tabId: id,
        text: "ERR",
      });
    }, t.id);
  const badge = () =>
    worker.evaluate(
      async (id) =>
        (globalThis as any).chrome.action.getBadgeText({ tabId: id }),
      t.id,
    );
  await setError();
  await pick(page);
  await expect.poll(badge).toBe("");
  await setError();
  await page.reload();
  await expect(page.locator("[data-picknote-s2]")).toHaveCount(1);
  await message(worker, t.id, { type: "s2-toggle-widget" });
  await page.locator("[data-picknote-s2] .brand").click();
  await expect(page.locator("[data-picknote-s2] .pick")).toBeVisible();
  await expect.poll(badge).toBe("");
});
test("duplicate isolated-world initialization preserves one UI and its history", async ({
  lecture: page,
  worker,
}) => {
  await pick(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Runtime.enable");
  const contexts: any[] = [];
  cdp.on("Runtime.executionContextCreated", (event) =>
    contexts.push(event.context),
  );
  await cdp.send("Runtime.disable");
  await cdp.send("Runtime.enable");
  const world = contexts.find(
    (c) =>
      c.origin === new URL(worker.url()).origin ||
      c.name === new URL(worker.url()).hostname ||
      c.name.includes("PickNote S2"),
  );
  expect(world, "extension isolated execution context").toBeTruthy();
  const code = readFileSync(
    resolve("test-results-s2/extension/content.js"),
    "utf8",
  );
  for (let i = 0; i < 3; i++)
    await cdp.send("Runtime.evaluate", {
      contextId: world.id,
      expression: code,
      awaitPromise: true,
    });
  await expect(page.locator("[data-picknote-s2]")).toHaveCount(1);
  await expect(page.locator("[data-picknote-s2] .toggle")).toHaveText(
    "History (1)",
  );
  await pick(page);
  await expect(page.locator("[data-picknote-s2] .toggle")).toHaveText(
    "History (2)",
  );
  await expect(page.locator("[data-picknote-s2]")).toHaveCount(1);
  await cdp.detach();
});
