// Isolated same-Mac software benchmark; never opens the user's browser profile.
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const label = process.argv[2];
if (!["before", "after"].includes(label))
  throw Error("Usage: node scripts/profile-combined-ink.mjs before|after");
const browser = await chromium.launch({
  channel: "chromium",
  headless: true,
  chromiumSandbox: true,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
context.setDefaultTimeout(30000);
let pairingOrigin = "https://localhost:5190";
if (label === "before") {
  // Only this disposable browser sees the preserved renderer; the live app and
  // working tree are untouched. Both runs use the same protocol and data model.
  const root = resolve("experiments/combined-feasibility"),
    outDir = resolve("test-results-combined/ink-baseline-dist"),
    source = execFileSync(
      "git",
      ["show", "1440388:experiments/combined-feasibility/src/InkSurface.tsx"],
      { encoding: "utf8" },
    ),
    require = createRequire(resolve(root, "package.json")),
    { build } = await import(pathToFileURL(require.resolve("vite")).href);
  await build({
    root,
    configFile: resolve(root, "vite.config.ts"),
    logLevel: "silent",
    plugins: [
      {
        name: "preserved-ink-baseline",
        enforce: "pre",
        load(id) {
          if (id === resolve(root, "src/InkSurface.tsx")) return source;
        },
      },
    ],
    build: { outDir, emptyOutDir: true },
  });
  const baselineHTML = await readFile(resolve(outDir, "index.html"), "utf8"),
    entry = baselineHTML.match(/<script[^>]+src="([^"]+)"/)?.[1];
  if (!entry?.startsWith("/assets/"))
    throw Error("Baseline script entry missing");
  const baselineScript = await readFile(resolve(outDir, "." + entry));
  // Keep the document/config/TLS requests real. A fulfilled synthetic document
  // can change Chromium's network address-space policy for the WSS handshake.
  await context.route("**/assets/*.js", async (route) => {
    const u = new URL(route.request().url());
    if (["https://localhost:5190", pairingOrigin].includes(u.origin)) {
      await route.fulfill({
        status: 200,
        body: baselineScript,
        contentType: "application/javascript",
      });
    } else await route.continue();
  });
}
async function capture(host, n) {
  return host.evaluate(async (n) => {
    const cv = document.createElement("canvas");
    cv.width = 640;
    cv.height = 360;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#e8eef6";
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = "#163d78";
    ctx.font = "28px sans-serif";
    ctx.fillText("Local ink benchmark " + n, 20, 70);
    const image = cv.toDataURL("image/png"),
      blob = await fetch(image).then((r) => r.blob()),
      id = crypto.randomUUID(),
      began = performance.now();
    return new Promise((resolve, reject) => {
      const done = (e) => {
        if (
          e.source === window &&
          e.origin === location.origin &&
          e.data?.type === "combined-result" &&
          e.data.id === id
        ) {
          clearTimeout(timer);
          window.removeEventListener("message", done);
          e.data.ok
            ? resolve(performance.now() - began)
            : reject(Error("Fixture capture rejected"));
        }
      };
      const timer = setTimeout(() => {
        window.removeEventListener("message", done);
        reject(Error("Fixture capture timed out"));
      }, 20000);
      window.addEventListener("message", done);
      window.postMessage(
        {
          type: "combined-deliver",
          version: 1,
          id,
          image,
          encodingMs: 0,
          sentAt: Date.now(),
          metadata: {
            version: 1,
            method: "direct-video",
            videoId: "abcdefghijk",
            title: "Local generated performance fixture",
            sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk",
            videoTimeSeconds: n,
            capturedAt: new Date().toISOString(),
            sourceWidth: 640,
            sourceHeight: 360,
            width: 640,
            height: 360,
            imageBytes: blob.size,
            processingMs: 0,
            paused: true,
            playbackRate: 1,
            timingNote: "Synthetic same-Mac software benchmark",
          },
        },
        location.origin,
      );
    });
  }, n);
}
const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b),
    at = (p) =>
      sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  return {
    n: sorted.length,
    median: +at(0.5).toFixed(3),
    p95: +at(0.95).toFixed(3),
    max: +(sorted.at(-1) ?? 0).toFixed(3),
  };
};
try {
  const host = await context.newPage();
  await host.goto("https://localhost:5190/");
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  await host.getByTestId("pairing-link").waitFor();
  const link = await host.getByTestId("pairing-link").getAttribute("href");
  pairingOrigin = new URL(link).origin;
  const tablet = await context.newPage();
  await tablet.addInitScript(() => {
    const m = (window.__inkBench = {
      enabled: true,
      frames: [],
      intervals: [],
      delays: [],
      clones: [],
      puts: [],
      longTasks: [],
      rects: 0,
      pending: undefined,
      draws: 0,
      clears: 0,
      lastFrame: 0,
      drawing: false,
      transactions: [],
      inkSaveWork: [],
      saveStartDelay: [],
      liftedAt: undefined,
      cloneStart: undefined,
    });
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = (fn) =>
      original.call(window, (ts) => {
        const start = performance.now(),
          draws = m.draws,
          clears = m.clears;
        fn(ts);
        const end = performance.now();
        if (m.enabled && m.draws !== draws) {
          if (m.frames.length < 2000)
            m.frames.push({
              ms: end - start,
              segments: m.draws - draws,
              clears: m.clears - clears,
            });
          if (m.pending !== undefined) {
            m.delays.push(end - m.pending);
            m.pending = undefined;
          }
        }
      });
    const monitor = (ts) => {
      if (
        m.enabled &&
        m.drawing &&
        m.lastFrame &&
        ts !== m.lastFrame &&
        m.intervals.length < 2000
      )
        m.intervals.push(ts - m.lastFrame);
      m.lastFrame = m.enabled && m.drawing ? ts : 0;
      original.call(window, monitor);
    };
    original.call(window, monitor);
    for (const method of ["stroke", "clearRect", "drawImage"]) {
      const fn = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (...args) {
        if (method === "clearRect") m.clears++;
        else m.draws++;
        return fn.apply(this, args);
      };
    }
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (m.enabled && this.matches?.("[data-testid=surface]")) m.rects++;
      return rect.call(this);
    };
    const clone = window.structuredClone;
    window.structuredClone = function (...args) {
      const start = performance.now();
      const result = clone.apply(this, args);
      if (m.enabled) {
        m.clones.push(performance.now() - start);
        m.cloneStart = start;
        if (m.liftedAt !== undefined) m.saveStartDelay.push(start - m.liftedAt);
      }
      return result;
    };
    const marks = new WeakMap(),
      transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (args[1] === "readwrite") {
        const mark = { start: performance.now(), ink: false };
        marks.set(tx, mark);
        tx.addEventListener(
          "complete",
          () => {
            if (!m.enabled) return;
            m.transactions.push(performance.now() - mark.start);
            if (mark.ink && m.cloneStart !== undefined)
              m.inkSaveWork.push(performance.now() - m.cloneStart);
          },
          { once: true },
        );
      }
      return tx;
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const mark = marks.get(this.transaction);
      if (mark && Array.isArray(args[0]?.strokes) && args[0].strokes.length)
        mark.ink = true;
      const start = performance.now();
      const result = put.apply(this, args);
      if (m.enabled) m.puts.push(performance.now() - start);
      return result;
    };
    window.addEventListener(
      "pointermove",
      (e) => {
        if (m.enabled && e.pointerType === "pen") m.pending = performance.now();
      },
      true,
    );
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "pen") {
          m.drawing = true;
          m.lastFrame = 0;
        }
      },
      true,
    );
    for (const name of ["pointerup", "pointercancel"])
      window.addEventListener(
        name,
        (e) => {
          if (e.pointerType === "pen") {
            m.drawing = false;
            m.lastFrame = 0;
            m.liftedAt = performance.now();
          }
        },
        true,
      );
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        // Match the old/new canvas viewport: the optional diagnostics UI is off.
        const style = document.createElement("style");
        style.textContent = ".ink-timings{display:none!important}";
        document.head.append(style);
      },
      { once: true },
    );
    new PerformanceObserver((list) => {
      if (m.enabled)
        m.longTasks.push(...list.getEntries().map((e) => e.duration));
    }).observe({ type: "longtask", buffered: false });
  });
  await tablet.goto(link);
  await tablet
    .getByRole("button", { name: "Request to join", exact: true })
    .click();
  await host.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  await capture(host, 0);
  const results = [];
  for (const pageCount of [1, 10]) {
    await tablet.evaluate(async (pageCount) => {
      const db = await new Promise((r, j) => {
        const q = indexedDB.open("picknote-combined", 1);
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const old = await new Promise((r) => {
        const q = db.transaction("pages").objectStore("pages").getAll();
        q.onsuccess = () => r(q.result[0]);
      });
      const strokes = Array.from({ length: 1000 }, (_, i) => ({
        color: "#163d78",
        width: 4,
        points: Array.from({ length: 50 }, (_, j) => ({
          x: 30 + (i % 20) * 45 + j / 2,
          y: 30 + Math.floor(i / 20) * 25 + Math.sin(j / 5) * 8,
          p: 0.3 + (j % 5) * 0.1,
        })),
      }));
      await new Promise((r, j) => {
        const tx = db.transaction(["books", "pages"], "readwrite"),
          pages = tx.objectStore("pages"),
          books = tx.objectStore("books");
        const q = books.get("default");
        q.onsuccess = () => {
          const order = [];
          pages.clear();
          for (let i = 0; i < pageCount; i++) {
            const p = {
              ...old,
              id: i === 0 ? old.id : crypto.randomUUID(),
              strokes,
            };
            order.push(p.id);
            pages.put(p, p.id);
          }
          books.put({ ...q.result, order }, "default");
        };
        tx.oncomplete = r;
        tx.onabort = () => j(tx.error);
      });
      db.close();
    }, pageCount);
    await tablet.reload();
    await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
    await expect(tablet.getByTestId("page-count")).toHaveText(
      "Page 1 of " + pageCount,
    );
    await tablet.waitForTimeout(200);
    for (let i = 0; i < 3; i++) {
      await tablet.mouse.move(300, 500);
      await tablet.mouse.wheel(0, i % 2 ? 40 : -40);
      await tablet.waitForTimeout(120);
    }
    const replays = await tablet.evaluate(() =>
      window.__inkBench.frames
        .filter((f) => f.segments >= 50000)
        .map((f) => f.ms),
    );
    await tablet.evaluate(() => {
      const m = window.__inkBench;
      Object.assign(m, {
        frames: [],
        intervals: [],
        delays: [],
        clones: [],
        puts: [],
        longTasks: [],
        rects: 0,
        lastFrame: 0,
        pending: undefined,
        enabled: true,
        drawing: false,
        transactions: [],
        inkSaveWork: [],
        saveStartDelay: [],
        liftedAt: undefined,
        cloneStart: undefined,
      });
    });
    const r = await tablet.getByTestId("surface").boundingBox(),
      cdp = await context.newCDPSession(tablet);
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: r.x + 100,
      y: r.y + 100,
      button: "left",
      buttons: 1,
      clickCount: 1,
      pointerType: "pen",
      force: 0.6,
    });
    let receipt;
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 16));
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: r.x + 100 + i * 3,
        y: r.y + 100 + Math.sin(i / 8) * 20,
        button: "left",
        buttons: 1,
        pointerType: "pen",
        force: 0.3 + (i % 6) * 0.1,
      });
      if (i === 40) receipt = capture(host, pageCount);
    }
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: r.x + 367,
      y: r.y + 100,
      button: "left",
      buttons: 0,
      pointerType: "pen",
    });
    const captureMs = await receipt;
    await expect(tablet.getByTestId("ink-status")).toHaveText(
      "Saved to IndexedDB",
    );
    await tablet.waitForTimeout(100);
    const metrics = await tablet.evaluate(() => {
      window.__inkBench.enabled = false;
      return window.__inkBench;
    });
    const frames = metrics.frames.map((f) => f.ms);
    results.push({
      pages: pageCount,
      strokesPerPage: 1000,
      pointsPerPage: 50000,
      dpr: 2,
      frameProcessingMs: stats(frames),
      eventToCanvasSubmissionMs: stats(metrics.delays),
      fullReplayMs: stats(replays),
      framesOverBudget: frames.filter((n) => n > 16.67).length,
      delayedFrameIntervals: metrics.intervals.filter((n) => n > 25).length,
      estimatedMissedFrames: metrics.intervals.reduce(
        (n, t) => n + Math.max(0, Math.round(t / 16.67) - 1),
        0,
      ),
      frameIntervalsMs: stats(metrics.intervals),
      longTasksMs: stats(metrics.longTasks),
      cloneMs: stats(metrics.clones),
      idbPutCallMs: stats(metrics.puts),
      transactionCompletionMs: stats(metrics.transactions),
      inkCloneToCommitMs: stats(metrics.inkSaveWork),
      saveStartDelayAfterLiftMs: stats(metrics.saveStartDelay),
      surfaceRectReads: metrics.rects,
      captureConfirmationDuringStrokeMs: +captureMs.toFixed(3),
    });
    await cdp.detach();
  }
  await host.getByRole("button", { name: "End session", exact: true }).click();
  const result = {
    label,
    browser: browser.version(),
    viewport: "1280x800",
    softwareOnly: true,
    measurementVersion: 2,
    note: "Same-Mac headless Chromium, DPR 2, identical 1280x800 viewport with diagnostics hidden, 90 CDP pen moves per scenario and one concurrent synthetic capture. Canvas submission is not physical display. Full replay sampled on load and three zooms. Independent native RAF monitoring counts callback gaps only while the pen is down; intentional idle/save pauses are excluded. Estimated missed callbacks are not measured physical dropped frames. Persistence includes clone-to-IDB-commit work and reports quiet-period scheduling delay separately. Before uses preserved InkSurface from 1440388 through script-only routing; document/TLS/config/WSS remain real. Cold GPU work may appear in later frames.",
    results,
  };
  await mkdir("test-results-combined", { recursive: true });
  await writeFile(
    "test-results-combined/ink-" + label + ".json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await context.close();
  await browser.close();
}
