import {
  test as base,
  expect,
  chromium,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { startCombined } from "../../experiments/combined-feasibility/server";
const test = base.extend<{
  context: BrowserContext;
  restartApp: () => Promise<void>;
}>({
  restartApp: async ({}, use) => {
    if (!process.env.COMBINED_RESTART_TEST) {
      await use(async () => {});
      return;
    }
    let app = await startCombined();
    try {
      await use(async () => {
        await app.stop();
        app = await startCombined();
      });
    } finally {
      await app.stop();
    }
  },
  context: async ({ restartApp: _restartApp }, use, info) => {
    const extension = resolve("test-results-combined/extension"),
      context = await chromium.launchPersistentContext(
        info.outputPath("profile"),
        {
          ...(process.env.COMBINED_BROWSER === "brave"
            ? {
                executablePath:
                  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
              }
            : { channel: "chromium" }),
          headless: true,
          chromiumSandbox: true,
          viewport: { width: 1280, height: 1000 },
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
});
async function activateWidget(context: BrowserContext, page: Page) {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  await expect(page.locator("[data-picknote-s2]")).toHaveCount(1);
  await page.bringToFront();
  await worker.evaluate(async () => {
    const chrome = (globalThis as any).chrome;
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    await chrome.tabs.sendMessage(tab.id, { type: "s2-toggle-widget" });
  });
}
async function open(context: BrowserContext) {
  const host = await context.newPage();
  await host.goto("/");
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  await host.evaluate(() =>
    window.addEventListener("message", (e) => {
      if (e.data?.type === "combined-deliver")
        (window as any).lastCapture = e.data;
    }),
  );
  const lecture = await context.newPage();
  await lecture.goto("http://127.0.0.1:5180/watch?v=abcdefghijk");
  await lecture.waitForFunction(
    () => document.querySelector("video")!.readyState >= 2,
  );
  await expect(lecture.locator("[data-picknote-s2]")).toBeHidden();
  await activateWidget(context, lecture);
  await lecture.locator("[data-picknote-s2] .brand").click();
  await expect(lecture.locator("[data-picknote-s2] .pick")).toBeVisible();
  return { host, lecture };
}
async function pair(context: BrowserContext, host: Page) {
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  const link = host.getByTestId("pairing-link");
  await expect(link).toBeVisible();
  const tablet = await context.newPage();
  await tablet.goto((await link.getAttribute("href"))!);
  await expect(tablet.getByTestId("signal-state")).toHaveText("online");
  await expect(tablet.getByTestId("pairing-status")).toContainText(
    "Request to join",
  );
  await expect(
    tablet.getByRole("button", { name: "Request to join", exact: true }),
  ).toBeInViewport();
  await tablet
    .getByRole("button", { name: "Request to join", exact: true })
    .click();
  await expect(host.getByTestId("pairing-status")).toContainText("Tap Approve");
  await expect(
    host.getByRole("button", { name: "Approve", exact: true }),
  ).toBeInViewport();
  await host.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(host.getByTestId("peer-state")).toHaveText("connected");
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  return tablet;
}
test("visible pairing guides idle peers through rejection, approval and automatic slide delivery", async ({
  context,
}) => {
  const { host, lecture } = await open(context);
  await host.setViewportSize({ width: 1280, height: 800 });
  await expect(host.getByTestId("pairing-status")).toContainText(
    "Create a session",
  );
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  await expect(host.getByTestId("pairing-link")).toBeVisible();
  const link = (await host.getByTestId("pairing-link").getAttribute("href"))!;
  const credentials = new URLSearchParams(new URL(link).hash.slice(1));
  expect(/^[a-f0-9-]{36}$/.test(credentials.get("session") ?? "")).toBe(true);
  expect(/^[a-f0-9]{64}$/.test(credentials.get("token") ?? "")).toBe(true);
  const tablet = await context.newPage();
  await tablet.setViewportSize({ width: 600, height: 960 });
  await tablet.goto(link);
  await expect(tablet.getByTestId("signal-state")).toHaveText("online");
  await expect(tablet.getByTestId("peer-state")).toHaveText("idle");
  await tablet.getByText("Connection and diagnostics", { exact: true }).click();
  const join = tablet.getByRole("button", {
    name: "Request to join",
    exact: true,
  });
  await expect(join).toBeInViewport();
  await join.click();
  await expect(tablet.getByTestId("pairing-status")).toContainText(
    "Waiting for approval on the laptop",
  );
  await expect(join).toBeDisabled();
  await expect(
    host.getByRole("button", { name: "Approve", exact: true }),
  ).toBeInViewport();
  await host.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(tablet.getByTestId("pairing-status")).toContainText(
    "rejected or timed out",
  );
  await join.click();
  await host.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(host.getByTestId("peer-state")).toHaveText("connected");
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  await pick(lecture, 1);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await tablet
    .getByRole("button", { name: "Latest slide", exact: true })
    .click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 2 of 2");
});

test("incomplete and unavailable pairing credentials give actionable feedback without peer negotiation", async ({
  context,
}) => {
  const host = await context.newPage();
  await host.goto("/");
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  await expect(host.getByTestId("pairing-link")).toBeVisible();
  const link = new URL(
    (await host.getByTestId("pairing-link").getAttribute("href"))!,
  );
  const tablet = await context.newPage();
  await tablet.goto(link.origin + "/#token=incomplete");
  await expect(tablet.getByTestId("signal-state")).toHaveText("online");
  await expect(tablet.getByTestId("pairing-status")).toContainText(
    "incomplete or invalid",
  );
  await expect(
    tablet.getByRole("button", { name: "Request to join", exact: true }),
  ).toBeDisabled();
  const credentials = new URLSearchParams(link.hash.slice(1));
  credentials.set("token", "0".repeat(64));
  link.hash = credentials.toString();
  await tablet.goto(link.href);
  // A hash-only navigation keeps the existing document; initialize the new link.
  await tablet.reload();
  await tablet
    .getByRole("button", { name: "Request to join", exact: true })
    .click();
  await expect(tablet.getByTestId("pairing-status")).toContainText(
    "expired or unavailable",
  );
  await expect(tablet.getByTestId("peer-state")).toHaveText("idle");
  await expect(
    host.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0);
  const logs = await tablet.getByTestId("logs").textContent();
  expect(logs?.includes(credentials.get("session")!)).toBe(false);
  expect(logs?.includes(credentials.get("token")!)).toBe(false);
});
async function pick(lecture: Page, time = 1) {
  await lecture.evaluate(async (time) => {
    const v = document.querySelector("video")!;
    v.pause();
    if (v.currentTime !== time) {
      await new Promise<void>((r) => {
        v.addEventListener("seeked", () => r(), { once: true });
        v.currentTime = time;
      });
    }
    document
      .querySelector("[data-picknote-s2]")!
      .shadowRoot!.querySelector<HTMLButtonElement>(".pick")!
      .click();
  }, time);
}
async function pages(tablet: Page) {
  return tablet.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r, j) => {
      const request = indexedDB.open("picknote-combined", 1);
      request.onsuccess = () => r(request.result);
      request.onerror = () => j(request.error);
    });
    try {
      return await new Promise<any[]>((r, j) => {
        const request = db.transaction("pages").objectStore("pages").getAll();
        request.onsuccess = () => r(request.result);
        request.onerror = () => j(request.error);
      });
    } finally {
      db.close();
    }
  });
}
async function stroke(tablet: Page, y = 120, hold = false, delta = 1) {
  await tablet.getByTestId("surface").scrollIntoViewIfNeeded();
  const previous = (await pages(tablet)).reduce(
    (n, p) => n + p.strokes.length,
    0,
  );
  const box = (await tablet.getByTestId("surface").boundingBox())!,
    cdp = await tablet.context().newCDPSession(tablet);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: box.x + 100,
    y: box.y + y,
    button: "left",
    buttons: 1,
    clickCount: 1,
    pointerType: "pen",
    force: 0.8,
  });
  for (let i = 1; i <= 8; i++)
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: box.x + 100 + i * 12,
      y: box.y + y + i * 3,
      button: "left",
      buttons: 1,
      pointerType: "pen",
      force: 0.8,
    });
  const end = async () => {
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: box.x + 196,
      y: box.y + y + 24,
      button: "left",
      buttons: 0,
      clickCount: 1,
      pointerType: "pen",
      force: 0,
    });
    await cdp.detach();
    await expect
      .poll(async () =>
        (await pages(tablet)).reduce((n, p) => n + p.strokes.length, 0),
      )
      .toBe(previous + delta);
    await expect(tablet.getByTestId("ink-status")).toHaveText(
      "Saved to IndexedDB",
    );
  };
  if (!hold) await end();
  return end;
}

test("real extension capture -> binary transfer -> six pages, ink persistence and rendered PDF", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await tablet.getByLabel("Thickness", { exact: true }).fill("12");
  await stroke(tablet, 120);
  await stroke(tablet, 500);
  const original = (await pages(tablet))[0];
  expect(original.strokes).toHaveLength(2);
  expect(original.metadata).toMatchObject({
    width: 640,
    height: 360,
    videoTimeSeconds: 1,
    videoId: "abcdefghijk",
    method: "direct-video",
  });
  const raw = await host.evaluate(() => (window as any).lastCapture);
  expect(original.metadata).toEqual(raw.metadata);
  const storedHash = await tablet.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open("picknote-combined", 1);
      q.onsuccess = () => r(q.result);
    });
    const p = await new Promise<any>((r) => {
      const q = db.transaction("pages").objectStore("pages").get(id);
      q.onsuccess = () => r(q.result);
    });
    db.close();
    return Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", await p.image.arrayBuffer()),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
  }, raw.id);
  expect(storedHash).toBe(original.sha256);
  const samples = [JSON.parse(await host.getByTestId("metrics").innerText())];
  for (let i = 2; i <= 6; i++) {
    await pick(lecture, i / 2);
    await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of " + i);
    await expect(
      lecture.locator("[data-picknote-s2] [role=status]"),
    ).toContainText("Saved on tablet");
    samples.push(JSON.parse(await host.getByTestId("metrics").innerText()));
  }
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).strokes,
  ).toEqual(original.strokes);
  await expect(
    tablet.getByRole("button", { name: "Previous page", exact: true }),
  ).toBeDisabled();
  await tablet.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 2 of 6");
  await stroke(tablet, 140);
  await tablet
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 6");
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).strokes,
  ).toEqual(original.strokes);
  const download = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const file = await download;
  expect(await file.failure()).toBeNull();
  const path = info.outputPath("notebook.pdf");
  await file.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
  const renderer = await context.newPage();
  await renderer.goto("/pdf-check.html");
  await renderer.waitForFunction(
    () => typeof (window as any).renderNotebookPDF === "function",
  );
  const rendered = await renderer.evaluate(
    (base64) => (window as any).renderNotebookPDF(base64),
    bytes.toString("base64"),
  );
  expect(rendered).toHaveLength(6);
  expect(rendered[0].text).toContain("1 | abcdefghijk @ 1.000s");
  expect(rendered[5].text).toContain("6 | abcdefghijk @ 3.000s");
  const pixels = await renderer
    .locator("canvas")
    .first()
    .evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext("2d")!;
      const red = (x: number, y: number) => {
        const a = ctx.getImageData(x, y, 1, 1).data;
        return a[0] > 200 && a[1] < 80 && a[2] < 80;
      };
      return {
        overImage: red(160, 165),
        blank: red(160, 750),
        image: Array.from(ctx.getImageData(500, 250, 1, 1).data),
        white: Array.from(ctx.getImageData(500, 1000, 1, 1).data),
      };
    });
  expect(pixels.overImage).toBe(true);
  expect(pixels.blank).toBe(true);
  if (process.env.COMBINED_BROWSER === "brave") {
    for (const channel of pixels.white.slice(0, 3))
      expect(channel).toBeGreaterThanOrEqual(254);
  } else expect(pixels.white.slice(0, 3)).toEqual([255, 255, 255]);
  expect(pixels.image.slice(0, 3)).not.toEqual([255, 255, 255]);
  await renderer.screenshot({
    path: info.outputPath("rendered-pdf.png"),
    fullPage: true,
  });
  await info.attach("performance", {
    body: JSON.stringify(
      {
        scope: "same-device local fixture, not physical Wi-Fi",
        samples,
        pdf: JSON.parse((await tablet.getByTestId("metrics").textContent())!),
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});

test("duplicate delivery including after refresh creates exactly one stable page", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  const id = (await pages(tablet))[0].id;
  for (let i = 0; i < 2; i++) {
    if (i) {
      await tablet.reload();
      await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
    }
    await host.evaluate(() =>
      window.postMessage((window as any).lastCapture, location.origin),
    );
    await expect(host.getByTestId("status")).toContainText(
      "Tablet saved capture",
    );
    await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
    expect((await pages(tablet))[0].id).toBe(id);
  }
});

test("receiving a page during a pen stroke preserves current page and the active stroke", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  const first = (await pages(tablet))[0].id;
  const end = await stroke(tablet, 130, true);
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await expect(
    tablet.getByRole("button", { name: "Previous page", exact: true }),
  ).toBeDisabled();
  await end();
  await expect
    .poll(
      async () =>
        (await pages(tablet)).find((p) => p.id === first).strokes.length,
    )
    .toBe(1);
  await tablet.getByRole("button", { name: "Undo", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await pages(tablet)).find((p) => p.id === first).strokes.length,
    )
    .toBe(0);
  await tablet.getByRole("button", { name: "Redo", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await pages(tablet)).find((p) => p.id === first).strokes.length,
    )
    .toBe(1);
});

test("missing peer fails visibly, retry after pairing succeeds, ended sessions never report success", async ({
  context,
}) => {
  const { host, lecture } = await open(context);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("not confirmed");
  const tablet = await pair(context, host);
  // Ready-host discovery rejects an unpaired capture before the notebook host
  // receives bytes, so there is no host-side failed capture to retry.
  expect(await pages(tablet)).toHaveLength(0);
  await expect(
    host.getByRole("button", { name: "Retry failed capture" }),
  ).toBeDisabled();
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(host.getByTestId("status")).toContainText(
    "Tablet saved capture",
  );
  await host.getByRole("button", { name: "End session", exact: true }).click();
  await expect(host.getByTestId("peer-state")).toHaveText("closed");
  await pick(lecture, 2);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("not confirmed");
  expect(await pages(tablet)).toHaveLength(1);
});

test("invalid image geometry is rejected and a second editing tab cannot overwrite the notebook", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await host.evaluate(() => {
    const m = structuredClone((window as any).lastCapture);
    m.id = crypto.randomUUID();
    m.metadata.width += 1;
    window.postMessage(m, location.origin);
  });
  await expect(host.getByTestId("status")).toContainText(
    "integrity or geometry mismatch",
  );
  expect(await pages(tablet)).toHaveLength(1);
  const other = await context.newPage();
  await other.goto(tablet.url());
  await expect(other.getByTestId("status")).toContainText(
    "Close the other combined tablet tab",
  );
  await expect(other.getByTestId("surface")).toHaveCount(0);
});

test("durable-save failure aborts atomically and the same capture ID can retry successfully", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await tablet.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as any).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "pages")
        throw new DOMException(
          "Simulated quota exhaustion",
          "QuotaExceededError",
        );
      return original.apply(this, args);
    };
  });
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("not confirmed");
  await expect(host.getByTestId("status")).toContainText("quota exhaustion");
  expect(await pages(tablet)).toHaveLength(0);
  const id = await host.evaluate(() => (window as any).lastCapture.id);
  await tablet.evaluate(() => (window as any).restorePut());
  await host.getByRole("button", { name: "Retry failed capture" }).click();
  await expect(host.getByTestId("status")).toContainText(
    "Tablet saved capture",
  );
  expect((await pages(tablet))[0].id).toBe(id);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
});

test("combined pen controls erase whole strokes, undo/redo and keep finger gestures separate from ink", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await stroke(tablet);
  await tablet.getByRole("button", { name: "Eraser", exact: true }).click();
  await stroke(tablet, 120, false, -1);
  expect((await pages(tablet))[0].strokes).toHaveLength(0);
  await tablet.getByRole("button", { name: "Undo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(1);
  await tablet.getByRole("button", { name: "Redo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(0);
  await tablet.getByRole("button", { name: "Pen", exact: true }).click();
  await tablet.getByTestId("surface").scrollIntoViewIfNeeded();
  let box = (await tablet.getByTestId("surface").boundingBox())!;
  await tablet.mouse.move(box.x + 100, box.y + 120);
  await tablet.mouse.down();
  await tablet.mouse.move(box.x + 200, box.y + 150);
  await tablet.mouse.up();
  expect((await pages(tablet))[0].strokes).toHaveLength(0);
  await tablet.getByLabel("Stylus only", { exact: true }).uncheck();
  await tablet.getByTestId("surface").scrollIntoViewIfNeeded();
  box = (await tablet.getByTestId("surface").boundingBox())!;
  await tablet.mouse.move(box.x + 100, box.y + 120);
  await tablet.mouse.down();
  await tablet.mouse.move(box.x + 200, box.y + 150);
  await tablet.mouse.up();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(1);
  const before = (await pages(tablet))[0].strokes;
  const cdp = await context.newCDPSession(tablet);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: box.x + 100, y: box.y + 300, id: 1 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: box.x + 150, y: box.y + 340, id: 1 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await tablet.mouse.move(box.x + 300, box.y + 300);
  await tablet.mouse.wheel(0, -100);
  expect((await pages(tablet))[0].strokes).toEqual(before);
  await cdp.detach();
});

test("invalid persisted notebook is reported without overwriting it", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open("picknote-combined", 1);
      q.onsuccess = () => r(q.result);
    });
    await new Promise<void>((r, j) => {
      const tx = db.transaction("books", "readwrite");
      tx.objectStore("books").put({ version: 999, order: [] }, "default");
      tx.oncomplete = () => r();
      tx.onabort = () => j(tx.error);
    });
    db.close();
  });
  await tablet.reload();
  await expect(tablet.getByTestId("status")).toContainText(
    "Storage unavailable or invalid",
  );
  await expect(tablet.getByTestId("surface")).toHaveCount(0);
  expect(await pages(tablet)).toHaveLength(1);
});

async function visibleTabletControls(tablet: Page) {
  const controls = [
    tablet.getByRole("button", { name: "Pen", exact: true }),
    tablet.getByRole("button", { name: "Eraser", exact: true }),
    tablet.getByLabel("Thickness", { exact: true }),
    tablet.getByLabel("Color", { exact: true }),
    tablet.getByLabel("Stylus only", { exact: true }),
    tablet.getByRole("button", { name: "Undo", exact: true }),
    tablet.getByRole("button", { name: "Redo", exact: true }),
    tablet.getByRole("button", { name: "Reset view", exact: true }),
    tablet.getByRole("button", { name: "Previous page", exact: true }),
    tablet.getByRole("button", { name: "Next page", exact: true }),
    tablet.getByRole("button", { name: "Latest slide", exact: true }),
    tablet.getByRole("button", { name: "Export PDF", exact: true }),
    tablet.getByTestId("page-count"),
    tablet.getByTestId("ink-status"),
  ];
  const viewport = tablet.viewportSize()!;
  for (const control of controls) {
    await expect(control).toBeVisible();
    await expect
      .poll(async () => {
        const r = await control.boundingBox();
        return (
          !!r &&
          r.x >= 0 &&
          r.y >= 0 &&
          r.x + r.width <= viewport.width + 1 &&
          r.y + r.height <= viewport.height + 1
        );
      })
      .toBe(true);
  }
  const surface = (await tablet.getByTestId("surface").boundingBox())!;
  expect(surface.height).toBeGreaterThan(80);
  const toolbar = (await tablet.locator(".notebook-toolbar").boundingBox())!;
  expect(surface.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1);
  expect(
    await tablet.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
async function renderedPDF(context: BrowserContext, bytes: Buffer) {
  const renderer = await context.newPage();
  await renderer.goto("/pdf-check.html");
  await renderer.waitForFunction(
    () => typeof (window as any).renderNotebookPDF === "function",
  );
  const result = await renderer.evaluate(
    (base64) => (window as any).renderNotebookPDF(base64),
    bytes.toString("base64"),
  );
  return { renderer, result };
}

test("ten unique captures remain reachable with tablet controls visible in portrait and landscape", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await tablet.setViewportSize({ width: 800, height: 1280 });
  await pick(lecture, 0.5);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await tablet.getByLabel("Thickness", { exact: true }).fill("12");
  await stroke(tablet, 120);
  const firstId = (await pages(tablet))[0].id;
  const end = await stroke(tablet, 500, true);
  const before = (await tablet.getByTestId("surface").boundingBox())!;
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await expect(tablet.getByTestId("new-slide-notice")).toContainText(
    "1 new slide saved",
  );
  await expect(
    tablet.getByRole("button", { name: "Next page", exact: true }),
  ).toBeDisabled();
  const after = (await tablet.getByTestId("surface").boundingBox())!;
  expect(after).toEqual(before);
  await end();
  const first = (await pages(tablet)).find((p) => p.id === firstId);
  expect(first.strokes).toHaveLength(2);
  const lastStroke = first.strokes[1].points;
  expect(
    Math.hypot(
      lastStroke.at(-1).x - lastStroke.at(-2).x,
      lastStroke.at(-1).y - lastStroke.at(-2).y,
    ),
  ).toBeLessThan(30);
  await tablet.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 2 of 2");
  await tablet
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  for (let i = 3; i <= 10; i++) {
    await pick(lecture, i * 0.5);
    await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of " + i);
    await expect(
      lecture.locator("[data-picknote-s2] [role=status]"),
    ).toContainText("Saved on tablet");
  }
  const saved = await pages(tablet);
  expect(saved).toHaveLength(10);
  expect(new Set(saved.map((p) => p.id)).size).toBe(10);
  expect(saved.find((p) => p.id === first.id).strokes).toEqual(first.strokes);
  await tablet
    .getByRole("button", { name: "Latest slide", exact: true })
    .click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 10 of 10");
  await expect(tablet.getByTestId("new-slide-notice")).not.toContainText(
    "new slide",
  );
  await tablet
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 9 of 10");
  await tablet.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 10 of 10");
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 10");
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
  expect((await pages(tablet)).find((p) => p.id === first.id).strokes).toEqual(
    first.strokes,
  );
  const browser =
    process.env.COMBINED_BROWSER === "brave" ? "brave" : "chromium";
  for (const [width, height] of [
    [800, 1280],
    [1280, 800],
    [768, 1024],
    [1024, 768],
    [600, 960],
    [960, 600],
  ]) {
    await tablet.setViewportSize({ width, height });
    await visibleTabletControls(tablet);
    await tablet.evaluate(() => scrollTo(0, 500));
    await visibleTabletControls(tablet);
    if (width === 800 || width === 1280)
      await tablet.screenshot({
        path: resolve(
          `test-results-combined/tablet-${browser}-${width === 800 ? "portrait" : "landscape"}.png`,
        ),
      });
  }
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event;
  expect(download.suggestedFilename()).toBe("PickNote-Lecture-Notes.pdf");
  expect(await download.failure()).toBeNull();
  const path = info.outputPath("ten-slides.pdf");
  await download.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result).toHaveLength(10);
  for (let i = 0; i < 10; i++) {
    expect(result[i].text).toContain(
      `${i + 1} | abcdefghijk @ ${((i + 1) * 0.5).toFixed(3)}s`,
    );
    expect(result[i].imagePaints).toBeGreaterThan(0);
  }
  expect(result[0].vectorPaints).toBeGreaterThan(0);
  expect(result[9].vectorPaints).toBe(24); // Legacy pages retain ruled paper in PDF.
  await renderer.close();
});

test("visible Export PDF downloads all slides and vector ink offline after laptop disconnection", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await tablet.setViewportSize({ width: 800, height: 1280 });
  for (let i = 1; i <= 2; i++) {
    await pick(lecture, i);
    await expect(
      lecture.locator("[data-picknote-s2] [role=status]"),
    ).toContainText("Saved on tablet");
  }
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await stroke(tablet, 120);
  await stroke(tablet, 500);
  await host.getByRole("button", { name: "End session", exact: true }).click();
  await expect(tablet.getByTestId("peer-state")).toHaveText("closed");
  await visibleTabletControls(tablet);
  await context.setOffline(true);
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toBe("PickNote-Lecture-Notes.pdf");
  const path = info.outputPath("offline-notes.pdf");
  await download.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
  await expect(tablet.getByTestId("export-status")).toContainText(
    "PDF ready · 2 slides",
  );
  const secondEvent = tablet.waitForEvent("download");
  await tablet.getByRole("link", { name: "Download PDF", exact: true }).click();
  const second = await secondEvent;
  expect(await second.failure()).toBeNull();
  const secondPath = info.outputPath("offline-explicit-download.pdf");
  await second.saveAs(secondPath);
  expect((await readFile(secondPath)).equals(bytes)).toBe(true);
  await context.setOffline(false);
  const { renderer, result } = await renderedPDF(context, bytes);
  expect(result).toHaveLength(2);
  expect(result[0].text).toContain("1 | abcdefghijk @ 1.000s");
  expect(result[1].text).toContain("2 | abcdefghijk @ 2.000s");
  expect(result[0].vectorPaints).toBeGreaterThan(0);
  expect(result.every((p: any) => p.imagePaints > 0)).toBe(true);
  await renderer.close();
});

test("PDF progress, failure feedback and explicit download fallback use the visible tablet UI", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet.evaluate(() => {
    const original = Blob.prototype.arrayBuffer;
    (window as any).restoreBuffer = () => {
      Blob.prototype.arrayBuffer = original;
    };
    Blob.prototype.arrayBuffer = async () => {
      throw Error("Simulated image read failure");
    };
  });
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  await expect(tablet.getByTestId("export-status")).toContainText(
    "Export failed: Simulated image read failure",
  );
  await expect(
    tablet.getByRole("button", { name: "Export PDF", exact: true }),
  ).toBeEnabled();
  await expect(
    tablet.getByRole("link", { name: "Download PDF", exact: true }),
  ).toHaveCount(0);
  await tablet.evaluate(() => {
    (window as any).restoreBuffer();
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.hidden) original.call(this);
    };
    (window as any).progress = [];
    new MutationObserver(() => {
      const t = document.querySelector(
        '[data-testid="export-status"]',
      )?.textContent;
      if (t) (window as any).progress.push(t);
    }).observe(document.querySelector('[data-testid="export-status"]')!, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  await expect(tablet.getByTestId("export-status")).toContainText("PDF ready");
  expect(
    (await tablet.evaluate(() => (window as any).progress)).some(
      (t: string) =>
        t.includes("Generating PDF") || t.includes("Finishing PDF"),
    ),
  ).toBe(true);
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("link", { name: "Download PDF", exact: true }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  const path = info.outputPath("explicit-gesture-notes.pdf");
  await download.saveAs(path);
  expect((await readFile(path)).subarray(0, 4).toString()).toBe("%PDF");
});

test("export flushes a just-undone stroke instead of exporting stale saved ink", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await stroke(tablet);
  await tablet.getByRole("button", { name: "Undo", exact: true }).click();
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  const path = info.outputPath("undo-before-export.pdf");
  await download.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result[0].vectorPaints).toBe(24); // No ink; ruled background remains.
  expect((await pages(tablet))[0].strokes).toHaveLength(0);
  await renderer.close();
});

test("export refuses unsaved ink on storage failure and retries it after storage recovers", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as any).restoreInkPut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "pages")
        throw new DOMException(
          "Simulated ink quota exhaustion",
          "QuotaExceededError",
        );
      return original.apply(this, args);
    };
  });
  await tablet.getByLabel("Stylus only", { exact: true }).uncheck();
  const box = (await tablet.getByTestId("surface").boundingBox())!;
  await tablet.mouse.move(box.x + 100, box.y + 120);
  await tablet.mouse.down();
  await tablet.mouse.move(box.x + 190, box.y + 150);
  await tablet.mouse.up();
  await expect(tablet.getByTestId("ink-status")).toContainText("Save failed");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  await expect(tablet.getByTestId("export-status")).toContainText(
    "Notes could not be saved. Free storage",
  );
  expect((await pages(tablet))[0].strokes).toHaveLength(0);
  await tablet.evaluate(() => (window as any).restoreInkPut());
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  const path = info.outputPath("recovered-ink-export.pdf");
  await download.saveAs(path);
  expect((await pages(tablet))[0].strokes).toHaveLength(1);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result[0].vectorPaints).toBeGreaterThan(0);
  await renderer.close();
});

test("floating widget stays compact, drags across the viewport, persists and transfers without opening preview", async ({
  context,
}) => {
  const host = await context.newPage();
  await host.goto("/");
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  const tablet = await pair(context, host),
    lecture = await context.newPage();
  await lecture.goto("http://127.0.0.1:5180/watch?v=abcdefghijk");
  await lecture.waitForFunction(
    () => document.querySelector("video")!.readyState >= 2,
  );
  await activateWidget(context, lecture);
  const widget = lecture.locator("[data-picknote-s2]"),
    brand = widget.locator(".brand"),
    handle = widget.locator(".handle");
  await expect(brand).toHaveAttribute("aria-expanded", "false");
  await expect(widget.locator(".pick")).toBeHidden();
  const defaultPosition = (await widget.boundingBox())!;
  expect(defaultPosition.width).toBeLessThan(170);
  expect(defaultPosition.height).toBeLessThan(45);
  await expect(widget.locator(".expand-indicator")).toHaveText("▸");
  await expect(widget.locator(".panel")).toBeHidden();
  await expect(widget.locator(".feedback")).toBeHidden();
  async function inside() {
    await expect
      .poll(() =>
        lecture.evaluate(() => {
          const w = document
            .querySelector("[data-picknote-s2]")!
            .getBoundingClientRect();
          return {
            inside:
              w.left >= -1 &&
              w.top >= -1 &&
              w.right <= innerWidth + 1 &&
              w.bottom <= innerHeight + 1,
            widget: w.toJSON(),
            width: innerWidth,
            height: innerHeight,
            viewport: {
              width: visualViewport?.width,
              height: visualViewport?.height,
            },
          };
        }),
      )
      .toMatchObject({ inside: true });
  }
  async function drag(x: number, y: number) {
    const r = (await handle.boundingBox())!;
    await lecture.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await lecture.mouse.down();
    await lecture.mouse.move(x, y, { steps: 8 });
    await lecture.mouse.up();
    await lecture.waitForTimeout(270);
    await inside();
  }
  // Sidebar, comments and header positions must not clamp to the video.
  await drag(1100, 300);
  expect((await widget.boundingBox())!.x).toBeGreaterThan(900);
  await drag(800, 750);
  expect((await widget.boundingBox())!.y).toBeGreaterThan(650);
  await drag(800, 15);
  expect((await widget.boundingBox())!.y).toBeLessThan(25);
  await drag(1100, 750);
  const anchored = (await widget.boundingBox())!;
  await lecture.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 500);
  });
  await expect
    .poll(async () => Math.abs((await widget.boundingBox())!.y - anchored.y))
    .toBeLessThan(2);
  await lecture.evaluate(() => window.scrollTo(0, 0));
  const before = (await widget.boundingBox())!;
  await lecture.reload();
  await activateWidget(context, lecture);
  await expect(brand).toBeVisible();
  await expect
    .poll(
      async () =>
        Math.abs((await widget.boundingBox())!.x - before.x) +
        Math.abs((await widget.boundingBox())!.y - before.y),
    )
    .toBeLessThan(2);
  await brand.click();
  await expect(widget.locator(".expand-indicator")).toHaveText("▾");
  expect((await widget.boundingBox())!.width).toBeLessThan(250);
  await drag(5, 5);
  await expect(widget.locator(".toggle")).toHaveText("History (0)");
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
  await brand.click();
  await lecture.evaluate(() => {
    history.pushState({}, "", "/watch?v=lmnopqrstuv");
    document.querySelector("#movie_player")!.classList.add("theatre");
    document.dispatchEvent(new Event("yt-navigate-finish"));
  });
  await inside();
  expect((await widget.boundingBox())!.y).toBeLessThan(25);
  await lecture
    .locator("#movie_player")
    .evaluate((el) => el.requestFullscreen());
  await expect
    .poll(() =>
      lecture.evaluate(() =>
        document.fullscreenElement?.contains(
          document.querySelector("[data-picknote-s2]"),
        ),
      ),
    )
    .toBe(true);
  await drag(1100, 750);
  expect((await widget.boundingBox())!.x).toBeGreaterThan(900);
  await drag(4000, 4000);
  await inside();
  await lecture.evaluate(() => document.exitFullscreen());
  await inside();
  await brand.click();
  await pick(lecture, 1);
  await brand.click();
  await expect(widget.locator("[role=status]")).toContainText(
    "Saved on tablet",
  );
  await expect(widget.locator(".panel")).toBeHidden();
  await expect(widget.locator(".feedback")).toBeHidden();
  expect((await widget.boundingBox())!.width).toBeLessThan(170);
  await expect(widget.locator("img")).toHaveCount(0);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await brand.click();
  await widget.locator(".toggle").click();
  await expect(widget.locator("img")).toBeVisible();
  await expect(widget.locator(".metadata")).toBeHidden();
  await widget.getByText("Capture diagnostics", { exact: true }).click();
  await expect(widget.locator(".metadata")).toBeVisible();
  await brand.click();
  await expect(widget.locator(".panel")).toBeHidden();
  await lecture.evaluate(() =>
    localStorage.setItem(
      "picknote-widget-position-v1",
      JSON.stringify({ x: 0.9, y: 0.9, padding: "x".repeat(256) }),
    ),
  );
  await lecture.reload();
  await activateWidget(context, lecture);
  await expect(brand).toBeVisible();
  await expect
    .poll(async () => {
      const r = (await widget.boundingBox())!;
      return (
        Math.abs(r.x - defaultPosition.x) + Math.abs(r.y - defaultPosition.y)
      );
    })
    .toBeLessThan(2);
  await inside();
});

test("coalesced pressure samples, layered ink and optional diagnostics preserve save and undo", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(tablet.getByTestId("surface").locator("canvas")).toHaveCount(3);
  await tablet.evaluate(() => {
    PointerEvent.prototype.getCoalescedEvents = function () {
      return [0.2, 0.5, 0.8].map(
        (p, i) =>
          new PointerEvent("pointermove", {
            pointerId: this.pointerId,
            pointerType: "pen",
            clientX: this.clientX - 2 + i,
            clientY: this.clientY,
            pressure: p,
          }),
      );
    };
  });
  await tablet
    .getByText("Ink timings · software only", { exact: true })
    .click();
  await stroke(tablet);
  const saved = (await pages(tablet))[0].strokes[0];
  expect(saved.points.length).toBeGreaterThan(20);
  expect(
    Math.max(...saved.points.map((p: any) => p.p)) -
      Math.min(...saved.points.map((p: any) => p.p)),
  ).toBeGreaterThan(0.1);
  await expect(tablet.getByTestId("ink-timings")).toContainText(
    "frameProcessingMs",
  );
  await tablet.getByRole("button", { name: "Undo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(0);
  await tablet.getByRole("button", { name: "Redo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(1);
});

test("connected host wins over a stale query tab; recovered notebook accepts captures after restart and fresh pairing", async ({
  context,
  restartApp,
}) => {
  const { host, lecture } = await open(context);
  const stale = await context.newPage();
  await stale.goto("/?utm_source=chatgpt.com");
  await expect(stale.getByTestId("signal-state")).toHaveText("online");
  const tablet = await pair(context, host);
  for (let time = 1; time <= 3; time++) {
    await pick(lecture, time);
    await expect(tablet.getByTestId("page-count")).toHaveText(
      `Page 1 of ${time}`,
    );
    await expect(
      lecture.locator("[data-picknote-s2] [role=status]"),
    ).toContainText("Saved on tablet");
  }
  await stroke(tablet);
  const saved = await pages(tablet);
  expect(saved).toHaveLength(3);
  expect(saved.filter((p) => p.strokes.length === 1)).toHaveLength(1);
  await host.getByRole("button", { name: "End session", exact: true }).click();
  await expect(host.getByTestId("peer-state")).not.toHaveText("connected");
  await restartApp();
  await host.reload();
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  await expect(host.getByTestId("pairing-link")).toBeVisible();
  const fresh = (await host.getByTestId("pairing-link").getAttribute("href"))!;
  await tablet.goto(fresh);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 3");
  await expect(tablet.getByTestId("signal-state")).toHaveText("online");
  await tablet
    .getByRole("button", { name: "Request to join", exact: true })
    .click();
  await host.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  for (const time of [4, 5]) {
    await pick(lecture, time);
    await expect(tablet.getByTestId("page-count")).toHaveText(
      `Page 1 of ${time}`,
    );
    await expect(
      lecture.locator("[data-picknote-s2] [role=status]"),
    ).toContainText("Saved on tablet");
  }
  const recovered = await pages(tablet);
  expect(recovered).toHaveLength(5);
  expect(
    recovered
      .filter((p) => saved.some((old) => old.id === p.id))
      .map((p) => ({
        id: p.id,
        sha256: p.sha256,
        metadata: p.metadata,
        strokes: p.strokes,
      })),
  ).toEqual(
    saved.map((p) => ({
      id: p.id,
      sha256: p.sha256,
      metadata: p.metadata,
      strokes: p.strokes,
    })),
  );
  expect(new Set(recovered.map((p) => p.id)).size).toBe(5);
  await tablet
    .getByRole("button", { name: "Latest slide", exact: true })
    .click();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 5 of 5");
});

test("delivery error is fully readable with duplicate unpaired host tabs", async ({
  context,
}) => {
  const { lecture } = await open(context);
  const stale = await context.newPage();
  await stale.goto("/?utm_source=chatgpt.com");
  await expect(stale.getByTestId("signal-state")).toHaveText("online");
  await pick(lecture);
  const status = lecture.locator("[data-picknote-s2] [role=status]");
  await expect(
    lecture.locator("[data-picknote-s2] .feedback-summary"),
  ).toHaveText("Delivery not confirmed");
  await expect(status).toBeHidden();
  await lecture.locator("[data-picknote-s2] .feedback summary").click();
  await expect(status).toBeVisible();
  await expect(status).toContainText("No connected PickNote host");
  await expect(status).toContainText("pair/reconnect the tablet and retry");
  expect(
    await status.evaluate((el) => {
      const css = getComputedStyle(el);
      return (
        css.whiteSpace !== "nowrap" &&
        css.textOverflow !== "ellipsis" &&
        el.scrollHeight <= el.clientHeight
      );
    }),
  ).toBe(true);
  await expect(lecture.locator("[data-picknote-s2] .toggle")).toHaveText(
    "History (1)",
  );
});

test("page background defaults legacy pages to ruled, preserves ink and images, persists per page and exports matching PDF paper", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  const selector = tablet.getByLabel("Page background", { exact: true });
  await expect(selector).toHaveValue("ruled");
  await stroke(tablet);
  const original = (await pages(tablet))[0];
  expect(original.background).toBeUndefined(); // Existing records need no migration.
  await selector.selectOption("blank");
  await expect
    .poll(async () => (await pages(tablet))[0].background)
    .toBe("blank");
  await expect(selector).toBeEnabled();
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await tablet
    .getByRole("button", { name: "Latest slide", exact: true })
    .click();
  await expect(selector).toHaveValue("ruled");
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await expect(selector).toHaveValue("blank");
  const recovered = (await pages(tablet)).find((p) => p.id === original.id);
  expect({
    id: recovered.id,
    sha256: recovered.sha256,
    metadata: recovered.metadata,
    strokes: recovered.strokes,
  }).toEqual({
    id: original.id,
    sha256: original.sha256,
    metadata: original.metadata,
    strokes: original.strokes,
  });
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event,
    path = info.outputPath("paper-and-continuous-ink.pdf");
  await download.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result[0].vectorPaints).toBeGreaterThan(0);
  expect(result[1].vectorPaints).toBe(24);
  expect(result.map((p: any) => p.imagePaints)).toEqual([1, 1]);
  const pixels = await renderer.evaluate(() =>
    [...document.querySelectorAll("canvas")].map((c) => [
      ...c.getContext("2d")!.getImageData(500, 612, 1, 1).data,
    ]),
  );
  expect(pixels[0].slice(0, 3).every((channel: number) => channel >= 253)).toBe(
    true,
  );
  expect(pixels[1][0]).toBeLessThan(250);
  await renderer.close();
  await selector.selectOption("ruled");
  await expect(selector).toBeEnabled();
  await expect
    .poll(
      async () =>
        (await pages(tablet)).find((p) => p.id === original.id).background,
    )
    .toBe("ruled");
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).strokes,
  ).toEqual(original.strokes);
});

test("continuous pen input retains dots, endpoints and live/replayed geometry with bounded physical-test diagnostics", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await tablet
    .getByText("Ink timings · software only", { exact: true })
    .click();
  await stroke(tablet);
  const before = (await pages(tablet))[0].strokes;
  expect(before[0].rendering).toBe("continuous-v1");
  await tablet.getByTestId("surface").evaluate((el) => {
    el.style.transform = "scale(0.9)";
    el.style.transformOrigin = "top left";
  });
  const expected = await tablet.getByTestId("surface").evaluate((el) => {
    const r = el.getBoundingClientRect(),
      css = getComputedStyle(el);
    return {
      x: ((220 * parseFloat(css.width)) / r.width - 15) / 0.65,
      y: ((100 * parseFloat(css.height)) / r.height - 15) / 0.65,
    };
  });
  const box = (await tablet.getByTestId("surface").boundingBox())!,
    cdp = await context.newCDPSession(tablet);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: box.x + 220,
    y: box.y + 100,
    button: "left",
    buttons: 1,
    clickCount: 1,
    pointerType: "pen",
    force: 0.03,
  });
  await expect(
    tablet.getByLabel("Page background", { exact: true }),
  ).toBeDisabled();
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: box.x + 220,
    y: box.y + 100,
    button: "left",
    buttons: 0,
    pointerType: "pen",
  });
  await cdp.detach();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(2);
  const saved = (await pages(tablet))[0].strokes;
  expect(saved[1].points).toHaveLength(1);
  expect(saved[1].points[0].p).toBeCloseTo(0.03);
  expect(Math.abs(saved[1].points[0].x - expected.x)).toBeLessThan(1);
  expect(Math.abs(saved[1].points[0].y - expected.y)).toBeLessThan(1);
  await expect(tablet.getByTestId("ink-timings")).toContainText(
    "acceptedSamples",
  );
  await expect(tablet.getByTestId("ink-timings")).toContainText("eventAgeMs");
  await tablet.getByRole("button", { name: "Undo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(1);
  await tablet.getByRole("button", { name: "Redo", exact: true }).click();
  await expect
    .poll(async () => (await pages(tablet))[0].strokes.length)
    .toBe(2);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  expect((await pages(tablet))[0].strokes).toEqual(saved);
});

test("continuous raster matches replay at fractional pan and zoom across DPRs and cancellation removes active prefixes", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.goto("/");
  const results = await page.evaluate(async (rendererPath) => {
    const modulePath = "/@fs" + rendererPath;
    const { InkRenderer, InkTimings } = await import(modulePath);
    const output = [];
    for (const dpr of [1, 2]) {
      const canvases = Array.from({ length: 3 }, () =>
        document.createElement("canvas"),
      );
      const renderer = new InkRenderer(
        canvases,
        new Image(),
        { width: 1000, imageHeight: 200, height: 1200 },
        new InkTimings(),
      );
      renderer.resize(400, 300, dpr);
      const view = { x: 23.25, y: -12.75, scale: 1.7 },
        s = {
          rendering: "continuous-v1",
          width: 5,
          color: "#163d78",
          points: [] as { x: number; y: number; p: number }[],
        };
      const points = [
        { x: 20, y: 40, p: 0.1 },
        { x: 25, y: 41, p: 0.3 },
        { x: 30, y: 43, p: 0.8 },
        { x: 30, y: 50, p: 0.2 },
        { x: 35, y: 55, p: 0.4 },
        { x: 40, y: 50, p: 0.6 },
      ];
      for (const p of points) {
        s.points.push(p);
        renderer.paint(view, [], s);
      }
      renderer.commit(view, [s], s);
      const ctx = canvases[1].getContext("2d")!,
        w = canvases[1].width,
        h = canvases[1].height;
      const live = ctx.getImageData(0, 0, w, h).data;
      renderer.invalidate();
      renderer.paint(view, [s]);
      const replay = ctx.getImageData(0, 0, w, h).data;
      let difference = 0,
        pixels = 0;
      for (let i = 0; i < live.length; i++) {
        difference += Math.abs(live[i] - replay[i]);
        if (live[i] || replay[i]) pixels++;
      }
      renderer.paint(view, [], s);
      renderer.cancel();
      renderer.paint(view, []);
      const cleared = ctx
        .getImageData(0, 0, w, h)
        .data.every((n: number, i: number) => i % 4 !== 3 || n < 8);
      output.push({
        dpr,
        meanDelta: difference / Math.max(1, pixels),
        cleared,
        painted: live.some((n: number) => n > 0),
      });
    }
    return output;
  }, resolve("packages/handwriting/src/renderer.ts"));
  for (const result of results) {
    expect(result.painted).toBe(true);
    expect(result.cleared).toBe(true);
    expect(result.meanDelta).toBeLessThan(1);
  }
});

test("image placement uses an explicit mode, preserves page ink and legacy defaults, persists resize/move and matches PDF", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  await stroke(tablet);
  const original = (await pages(tablet))[0];
  expect(original.imagePlacement).toBeUndefined();
  await tablet
    .getByLabel("Page background", { exact: true })
    .selectOption("blank");
  await expect(
    tablet.getByLabel("Page background", { exact: true }),
  ).toBeEnabled();
  await tablet
    .getByRole("button", { name: "Select/Move image", exact: true })
    .click();
  await expect(tablet.getByTestId("image-selection")).toBeVisible();
  const handle = tablet.getByRole("button", {
      name: "Resize image nw",
      exact: true,
    }),
    h = (await handle.boundingBox())!;
  await tablet.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await tablet.mouse.down();
  await tablet.mouse.move(
    h.x + h.width / 2 + 455,
    h.y + h.height / 2 + 255.9375,
    { steps: 8 },
  );
  await tablet.mouse.up();
  await expect
    .poll(async () => (await pages(tablet))[0].imagePlacement?.width)
    .toBeLessThan(310);
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
  const p = (await pages(tablet))[0].imagePlacement,
    box = (await tablet.getByTestId("surface").boundingBox())!;
  const x = box.x + 15 + (p.x + p.width / 2) * 0.65,
    y = box.y + 15 + (p.y + p.height / 2) * 0.65;
  await tablet.mouse.move(x, y);
  await tablet.mouse.down();
  await tablet.mouse.move(x + (200 - p.x) * 0.65, y + (300 - p.y) * 0.65, {
    steps: 8,
  });
  await tablet.mouse.up();
  await expect
    .poll(async () => Math.abs((await pages(tablet))[0].imagePlacement.x - 200))
    .toBeLessThan(2);
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
  const moved = (await pages(tablet))[0];
  expect(moved.strokes).toEqual(original.strokes);
  expect(moved.sha256).toBe(original.sha256);
  expect(moved.imagePlacement.width / moved.imagePlacement.height).toBeCloseTo(
    640 / 360,
  );
  await tablet.getByRole("button", { name: "Pen", exact: true }).click();
  await expect(tablet.getByTestId("image-selection")).toBeHidden();
  await stroke(tablet, 350); // Ink below the moved slide remains page-anchored.
  expect((await pages(tablet))[0].imagePlacement).toEqual(moved.imagePlacement);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  expect((await pages(tablet))[0].imagePlacement).toEqual(moved.imagePlacement);
  expect((await pages(tablet))[0].strokes[0]).toEqual(original.strokes[0]);
  const event = tablet.waitForEvent("download");
  await tablet.getByRole("button", { name: "Export PDF", exact: true }).click();
  const download = await event,
    path = info.outputPath("image-placement.pdf");
  await download.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result[0].imagePaints).toBe(1);
  const pixels = await renderer.evaluate(() => {
    const ctx = document.querySelector("canvas")!.getContext("2d")!;
    return {
      old: [...ctx.getImageData(500, 100, 1, 1).data],
      placed: [...ctx.getImageData(350, 380, 1, 1).data],
    };
  });
  expect(pixels.old.slice(0, 3).every((n) => n >= 253)).toBe(true);
  expect(pixels.placed.slice(0, 3).some((n) => n < 230)).toBe(true);
  await renderer.close();
});

test("editable backup round-trips images, ink, background and placement and refuses conflicting restore without deletion", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await stroke(tablet);
  await tablet.getByText("Connection and diagnostics", { exact: true }).click();
  await tablet
    .getByText("Notebook backup and recovery", { exact: true })
    .click();
  const event = tablet.waitForEvent("download");
  await tablet
    .getByRole("button", { name: "Download editable backup", exact: true })
    .click();
  const download = await event,
    path = info.outputPath("editable-backup.json");
  await download.saveAs(path);
  const data = JSON.parse((await readFile(path)).toString());
  expect(data.notebook.pages[0].imageBase64.length).toBeGreaterThan(100);
  const otherContext = await context.browser()!.newContext(),
    other = await otherContext.newPage();
  try {
    await other.goto(tablet.url());
    await expect(other.getByTestId("page-count")).toHaveText("Page 0 of 0");
    await other
      .getByText("Notebook backup and recovery", { exact: true })
      .click();
    other.on("dialog", (d) => void d.accept());
    await other
      .getByLabel("Restore editable backup", { exact: true })
      .setInputFiles(path);
    await expect(other.getByTestId("backup-status")).toContainText(
      "Restore complete",
    );
    await expect(other.getByTestId("page-count")).toHaveText("Page 1 of 1");
    const restored = (await pages(other))[0],
      source = (await pages(tablet))[0];
    expect(restored.strokes).toEqual(source.strokes);
    expect(restored.sha256).toBe(source.sha256);
    data.notebook.pages[0].strokes[0].color = "#ff0000";
    await other
      .getByLabel("Restore editable backup", { exact: true })
      .setInputFiles({
        name: "conflict.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await expect(other.getByTestId("backup-status")).toContainText("conflicts");
    expect((await pages(other))[0].strokes).toEqual(source.strokes);
    await other.reload();
    await expect(other.getByTestId("page-count")).toHaveText("Page 1 of 1");
    expect((await pages(other))[0].sha256).toBe(source.sha256);
  } finally {
    await otherContext.close();
  }
});

// Real browser pen events exercise pointer capture, CSS/world coordinates and save barriers.
async function selectionGesture(
  tablet: Page,
  points: { x: number; y: number }[],
  hold = false,
) {
  const surface = tablet.getByTestId("surface");
  await surface.scrollIntoViewIfNeeded();
  const box = (await surface.boundingBox())!,
    cdp = await tablet.context().newCDPSession(tablet);
  const send = async (
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    p: { x: number; y: number },
  ) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x: box.x + p.x,
      y: box.y + p.y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      pointerType: "pen",
      force: type === "mouseReleased" ? 0 : 0.7,
      clickCount: 1,
    });
  await send("mousePressed", points[0]);
  for (const p of points.slice(1)) await send("mouseMoved", p);
  const end = async () => {
    await send("mouseReleased", points.at(-1)!);
    await cdp.detach();
  };
  if (!hold) await end();
  return end;
}
const selectButton = (tablet: Page, name: string) =>
  tablet.getByRole("button", { name, exact: true }).click();
async function savedInk(tablet: Page, count: number, pageId?: string) {
  await expect
    .poll(async () => {
      const all = await pages(tablet),
        p = pageId ? all.find((p) => p.id === pageId) : all[0];
      return p.strokes.length;
    })
    .toBe(count);
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
}

test("lasso selects complete strokes; move/resize commit once, copy/cut/paste cross pages, undo/redo and rendered PDF persist", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await stroke(tablet, 120);
  await stroke(tablet, 260);
  const original = (await pages(tablet))[0],
    id = original.id;
  await selectButton(tablet, "Lasso");
  // Partial segment intersection selects the entire first stroke.
  const closeLasso = await selectionGesture(
    tablet,
    [
      { x: 130, y: 110 },
      { x: 160, y: 110 },
      { x: 160, y: 155 },
      { x: 130, y: 155 },
    ],
    true,
  );
  await expect
    .poll(() =>
      tablet.locator(".lasso-outline polyline").getAttribute("points"),
    )
    .not.toBe("");
  const outline = (await tablet
    .locator(".lasso-outline polyline")
    .getAttribute("points"))!.split(" ");
  expect(outline[0]).toBe(outline.at(-1));
  await closeLasso();
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await expect(tablet.getByTestId("ink-selection")).toBeVisible();
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes);
  const release = await selectionGesture(
    tablet,
    [
      { x: 145, y: 132 },
      { x: 225, y: 332 },
    ],
    true,
  );
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes); // preview never persists
  await expect(
    tablet.getByRole("button", { name: "Next page", exact: true }),
  ).toBeDisabled();
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await release();
  await savedInk(tablet, 2, id);
  const moved = (await pages(tablet)).find((p) => p.id === id).strokes;
  expect(moved[0].points[0].x - original.strokes[0].points[0].x).toBeCloseTo(
    80 / 0.65,
    0,
  );
  expect(moved[0].points[0].y - original.strokes[0].points[0].y).toBeCloseTo(
    200 / 0.65,
    0,
  );
  expect(moved[1]).toEqual(original.strokes[1]);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 2, id);
  expect((await pages(tablet)).find((p) => p.id === id).strokes).toEqual(
    original.strokes,
  );
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 2, id);
  expect((await pages(tablet)).find((p) => p.id === id).strokes).toEqual(moved);
  await selectionGesture(tablet, [
    { x: 170, y: 300 },
    { x: 320, y: 300 },
    { x: 320, y: 380 },
    { x: 170, y: 380 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  const h = (await tablet
      .getByRole("button", { name: "Resize handwriting se", exact: true })
      .boundingBox())!,
    sb = (await tablet.getByTestId("surface").boundingBox())!;
  await selectionGesture(tablet, [
    { x: h.x + h.width / 2 - sb.x, y: h.y + h.height / 2 - sb.y },
    { x: h.x + h.width / 2 - sb.x + 50, y: h.y + h.height / 2 - sb.y + 30 },
  ]);
  await savedInk(tablet, 2, id);
  const resized = (await pages(tablet)).find((p) => p.id === id).strokes;
  expect(resized[0].width).toBeGreaterThan(moved[0].width);
  expect(resized[0].points.map((p: any) => p.p)).toEqual(
    original.strokes[0].points.map((p: any) => p.p),
  );
  expect(resized[0].color).toBe("#ff0000");
  await selectButton(tablet, "Copy");
  await selectButton(tablet, "Duplicate");
  await savedInk(tablet, 3, id);
  await selectButton(tablet, "Cut");
  await savedInk(tablet, 2, id);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 3, id);
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 2, id);
  await selectButton(tablet, "Paste");
  await savedInk(tablet, 3, id);
  await selectButton(tablet, "Delete");
  await savedInk(tablet, 2, id);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 3, id);
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 2, id);
  // Irregular enclosing boundary selects multiple complete strokes.
  await selectionGesture(tablet, [
    { x: 60, y: 240 },
    { x: 150, y: 230 },
    { x: 400, y: 250 },
    { x: 420, y: 410 },
    { x: 70, y: 420 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("2 selected");
  await selectButton(tablet, "Deselect");
  await expect(tablet.getByTestId("ink-selection")).toBeHidden();
  await selectButton(tablet, "Next page");
  await selectButton(tablet, "Lasso");
  await selectButton(tablet, "Paste");
  const second = (await pages(tablet)).find((p) => p.id !== id).id;
  await savedInk(tablet, 1, second);
  const pasted = (await pages(tablet)).find((p) => p.id === second).strokes[0];
  expect(pasted.width).toBe(resized[0].width);
  expect(pasted.points.map((p: any) => p.p)).toEqual(
    resized[0].points.map((p: any) => p.p),
  );
  expect(pasted.rendering).toBe("continuous-v1");
  // Both source and destination history survive navigation, independently.
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 0, second);
  await selectButton(tablet, "Previous page");
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 3, id);
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 2, id);
  await selectButton(tablet, "Next page");
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 1, second);
  const beforeRefresh = await pages(tablet);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  expect(await pages(tablet)).toEqual(beforeRefresh);
  expect(beforeRefresh.find((p) => p.id === id).imagePlacement).toBe(
    original.imagePlacement,
  );
  const event = tablet.waitForEvent("download");
  await selectButton(tablet, "Export PDF");
  const download = await event,
    path = info.outputPath("lasso-transformed.pdf");
  await download.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result).toHaveLength(2);
  const point = resized[0].points[Math.floor(resized[0].points.length / 2)];
  const red = await renderer
    .locator("canvas")
    .first()
    .evaluate((canvas, p) => {
      const ctx = (canvas as HTMLCanvasElement).getContext("2d")!,
        d = ctx.getImageData(
          Math.round(p.x) - 3,
          Math.round(p.y) - 3,
          7,
          7,
        ).data;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] > 180 && d[i + 1] < 80 && d[i + 2] < 80) return true;
      return false;
    }, point);
  expect(red).toBe(true);
  await renderer.close();
});

test("lasso remains aligned after zoom/pan at DPR 2, rejects palms and restores cancelled previews", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  const metrics = await context.newCDPSession(tablet);
  await metrics.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 1000,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await pick(lecture);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await stroke(tablet, 120);
  const original = (await pages(tablet))[0];
  await selectButton(tablet, "Lasso");
  await tablet.getByTestId("surface").evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new WheelEvent("wheel", {
        clientX: r.left + 100,
        clientY: r.top + 100,
        deltaY: -Math.log(2) / 0.002,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  // Zoom at (100,100) produces view (-70,-70,1.3).
  await selectionGesture(tablet, [
    { x: 75, y: 115 },
    { x: 310, y: 115 },
    { x: 310, y: 220 },
    { x: 75, y: 220 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await tablet.getByTestId("surface").evaluate((el) => {
    const r = el.getBoundingClientRect();
    // Tool switching must preserve stylus-only: a mouse drag cannot transform ink.
    for (const type of ["pointerdown", "pointermove", "pointerup"])
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 91,
          pointerType: "mouse",
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: r.left + 150,
          clientY: r.top + 150,
          bubbles: true,
        }),
      );
  });
  const release = await selectionGesture(
    tablet,
    [
      { x: 150, y: 160 },
      { x: 250, y: 300 },
    ],
    true,
  );
  await tablet.getByTestId("surface").evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (const type of ["pointerdown", "pointermove", "pointerup"])
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 99,
          pointerType: "touch",
          button: 0,
          clientX: r.left + 300,
          clientY: r.top + 250,
          bubbles: true,
        }),
      );
  });
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await tablet.evaluate(() => window.dispatchEvent(new Event("blur")));
  await release();
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes);
  // Pan with a real captured touch pointer after the pen proximity guard.
  const touch = await context.newCDPSession(tablet),
    box = (await tablet.getByTestId("surface").boundingBox())!;
  // Match the editor's existing 350 ms pen proximity guard.
  await tablet.waitForTimeout(400);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: box.x + 400, y: box.y + 350 }],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: box.x + 440, y: box.y + 380 }],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await selectButton(tablet, "Deselect");
  await selectionGesture(tablet, [
    { x: 115, y: 145 },
    { x: 350, y: 145 },
    { x: 350, y: 250 },
    { x: 115, y: 250 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes);
  await selectButton(tablet, "Pen");
  await expect(tablet.getByTestId("ink-selection")).toBeHidden();

  await selectButton(tablet, "Reset view");
  await selectionGesture(tablet, [{ x: 400, y: 100 }]); // A single-point ink tap.
  await savedInk(tablet, 2, original.id);
  const dot = (await pages(tablet))[0].strokes[1];
  await selectButton(tablet, "Lasso");
  await selectionGesture(tablet, [
    { x: 380, y: 80 },
    { x: 420, y: 80 },
    { x: 420, y: 120 },
    { x: 380, y: 120 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await expect(tablet.getByTestId("ink-selection")).toBeVisible();
  const tinyBox = (await tablet.getByTestId("ink-selection").boundingBox())!;
  expect(tinyBox.width).toBeGreaterThanOrEqual(47);
  expect(tinyBox.height).toBeGreaterThanOrEqual(47);
  await selectionGesture(tablet, [
    { x: 400, y: 100 },
    { x: 440, y: 150 },
  ]);
  await savedInk(tablet, 2, original.id);
  expect(
    (await pages(tablet))[0].strokes[1].points[0].x - dot.points[0].x,
  ).toBeCloseTo(40 / 0.65, 0);
  expect((await pages(tablet))[0].strokes[0]).toEqual(original.strokes[0]);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 2, original.id);
  expect((await pages(tablet))[0].strokes[1]).toEqual(dot);
  expect(await tablet.evaluate(() => devicePixelRatio)).toBe(2);
  await metrics.detach();
  await touch.detach();
});

async function resetChoice(tablet: Page, choice: string) {
  await selectButton(tablet, "Reset Notebook");
  const dialog = tablet.getByRole("dialog", { name: "Reset Notebook?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: choice, exact: true }).click();
  return dialog;
}

test("reset confirmation cancels safely, export failure preserves notes, export and reset preserves connection and clears editor state", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await stroke(tablet);
  await selectButton(tablet, "Lasso");
  await selectionGesture(tablet, [
    { x: 80, y: 100 },
    { x: 220, y: 100 },
    { x: 220, y: 170 },
    { x: 80, y: 170 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await selectButton(tablet, "Copy");
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  const original = await pages(tablet);
  await tablet.evaluate(() =>
    localStorage.setItem("reset-test-setting", "preserve"),
  );
  await selectButton(tablet, "Reset Notebook");
  let dialog = tablet.getByRole("dialog", { name: "Reset Notebook?" });
  await expect(dialog).toContainText("Delete 2 pages");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await pages(tablet)).toEqual(original);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await expect(
    tablet.getByRole("button", { name: "Paste", exact: true }),
  ).toBeEnabled();
  await tablet.evaluate(() => {
    const original = Blob.prototype.arrayBuffer;
    (window as any).restoreResetBuffer = () => {
      Blob.prototype.arrayBuffer = original;
    };
    Blob.prototype.arrayBuffer = async () => {
      throw Error("Reset export read failure");
    };
  });
  dialog = await resetChoice(tablet, "Export PDF & Reset");
  await expect(dialog).toContainText("Notebook was not reset");
  expect(await pages(tablet)).toEqual(original);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await tablet.evaluate(() => (window as any).restoreResetBuffer());
  await tablet.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as any).restoreResetPut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books" && args[0]?.order?.length === 0)
        throw Error("Simulated reset book failure");
      return original.apply(this, args);
    };
  });
  dialog = await resetChoice(tablet, "Reset Without Exporting");
  await expect(dialog).toContainText("Simulated reset book failure");
  expect(await pages(tablet)).toEqual(original);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await tablet.evaluate(() => (window as any).restoreResetPut());
  const downloadEvent = tablet.waitForEvent("download");
  await resetChoice(tablet, "Export PDF & Reset");
  const download = await downloadEvent,
    path = info.outputPath("reset-backup.pdf");
  await download.saveAs(path);
  expect(await download.failure()).toBeNull();
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result).toHaveLength(2);
  expect(result[0].vectorPaints).toBeGreaterThan(0);
  await renderer.close();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
  expect(await pages(tablet)).toEqual([]);
  await expect(tablet.getByTestId("surface")).toHaveCount(0);
  await expect(host.getByTestId("peer-state")).toHaveText("connected");
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  expect(
    await tablet.evaluate(() => localStorage.getItem("reset-test-setting")),
  ).toBe("preserve");
  // Give the tablet's ordered control message a chance to be observed on the host.
  await expect(
    host.getByRole("button", { name: "Retry failed capture", exact: true }),
  ).toBeDisabled();
  await pick(lecture, 3);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(
    lecture.locator("[data-picknote-s2] [role=status]"),
  ).toContainText("Saved on tablet");
  const fresh = (await pages(tablet))[0];
  expect(fresh.id).not.toBe(original[0].id);
  expect(fresh.strokes).toEqual([]);
  expect(fresh.imagePlacement).toBeUndefined();
  await selectButton(tablet, "Lasso");
  await expect(
    tablet.getByRole("button", { name: "Paste", exact: true }),
  ).toBeDisabled();
  await expect(tablet.getByTestId("selection-count")).toHaveText("0 selected");
  await selectButton(tablet, "Undo");
  await selectButton(tablet, "Redo");
  expect((await pages(tablet))[0].strokes).toEqual([]);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  expect((await pages(tablet))[0].id).toBe(fresh.id);
});

test("reset without export rejects old and queued captures, survives refresh/reconnect/server restart, and normal reconnect restores new notes", async ({
  context,
  restartApp,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await stroke(tablet);
  // Hold a previously accepted host capture during PNG decoding, before descriptor/send.
  const old = await host.evaluate(() => {
    const raw = structuredClone((window as any).lastCapture),
      original = window.fetch;
    let release!: () => void;
    const barrier = new Promise<void>((r) => (release = r));
    (window as any).resetRelease = () => {
      window.fetch = original;
      release();
    };
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      if (typeof args[0] === "string" && args[0].startsWith("data:image/png")) {
        (window as any).resetHeld = true;
        await barrier;
      }
      return original(...args);
    };
    raw.id = crypto.randomUUID();
    window.postMessage(raw, location.origin);
    return (window as any).lastCapture;
  });
  await expect
    .poll(() => host.evaluate(() => (window as any).resetHeld))
    .toBe(true);
  let downloads = 0;
  tablet.on("download", () => downloads++);
  await resetChoice(tablet, "Reset Without Exporting");
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
  await host.evaluate(() => (window as any).resetRelease());
  await expect(host.getByTestId("status")).toContainText(
    /Notebook was reset|Capture predates notebook reset/,
  );
  expect(await pages(tablet)).toEqual([]);
  expect(downloads).toBe(0);
  await host.evaluate((raw) => window.postMessage(raw, location.origin), old);
  await expect(host.getByTestId("status")).toContainText(
    /Notebook was reset|Capture predates notebook reset/,
  );
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  expect(await pages(tablet)).toEqual([]);
  // A fresh host document must learn the durable reset epoch before accepting any stale data.
  await host.reload();
  await expect(host.getByTestId("peer-state")).toHaveText("connected");
  await host.evaluate((raw) => window.postMessage(raw, location.origin), old);
  await expect.poll(async () => (await pages(tablet)).length).toBe(0);
  await restartApp();
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
  if (process.env.COMBINED_RESTART_TEST) {
    // The existing signaling server keeps pairing sessions in memory. A real
    // server restart needs its normal fresh pairing; reset itself did not.
    await host.reload();
    await expect(
      host.getByRole("button", { name: "Create session", exact: true }),
    ).toBeEnabled();
    await selectButton(host, "Create session");
    await expect(host.getByTestId("pairing-link")).toBeVisible();
    await tablet.goto(
      (await host.getByTestId("pairing-link").getAttribute("href"))!,
    );
    await tablet.reload();
    await expect(tablet.getByTestId("page-count")).toHaveText("Page 0 of 0");
    await selectButton(tablet, "Request to join");
    await selectButton(host, "Approve");
  }
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await stroke(tablet);
  const saved = await pages(tablet);
  await tablet.reload();
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  expect(await pages(tablet)).toEqual(saved);
});

test("reset storage barrier serializes pending writes, rejects stale saves/deliveries after reopen, and rolls back failed deletion", async ({
  context,
}) => {
  const probe = await context.newPage();
  await probe.goto("/");
  const result = await probe.evaluate(async (path) => {
    const { NotebookStore } = await import("/@fs" + path);
    const storage = await NotebookStore.open();
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    const image = await new Promise<Blob>((r) =>
      canvas.toBlob((b) => r(b!), "image/png"),
    );
    const digest = await crypto.subtle.digest(
      "SHA-256",
      await image.arrayBuffer(),
    );
    const descriptor = {
      version: 1,
      kind: "capture",
      id: crypto.randomUUID(),
      upstreamMs: 0,
      sha256: [...new Uint8Array(digest)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join(""),
      metadata: {
        version: 1,
        method: "direct-video",
        videoId: "abcdefghijk",
        title: "Reset fixture",
        sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        videoTimeSeconds: 1,
        capturedAt: new Date().toISOString(),
        sourceWidth: 2,
        sourceHeight: 2,
        width: 2,
        height: 2,
        imageBytes: image.size,
        processingMs: 0,
        paused: true,
        playbackRate: 1,
        timingNote: "Fixture",
      },
    };
    await storage.add(descriptor, image);
    const pendingSave = storage.saveInk(descriptor.id, [
      { color: "#123456", width: 4, points: [{ x: 10, y: 20, p: 0.8 }] },
    ]);
    const pendingCapture = storage.add(
      { ...descriptor, id: crypto.randomUUID() },
      image,
    );
    const reset = storage.reset();
    await Promise.all([pendingSave, pendingCapture, reset]);
    let rejectedReplay = false;
    try {
      await storage.add(descriptor, image);
    } catch {
      rejectedReplay = true;
    }
    const empty = storage.notebook.pages.length === 0;
    const first = storage.notebook.captureEpoch;
    const original = IDBObjectStore.prototype.clear;
    IDBObjectStore.prototype.clear = function () {
      throw Error("Simulated reset transaction failure");
    };
    let failure = "";
    try {
      await storage.reset();
    } catch (error) {
      failure = String(error);
    }
    IDBObjectStore.prototype.clear = original;
    const intact = storage.notebook.captureEpoch === first;
    storage.close();
    const reopened = await NotebookStore.open();
    const durable = reopened.notebook.captureEpoch === first;
    let stale = "";
    try {
      await reopened.saveInk(descriptor.id, []);
    } catch (error) {
      stale = String(error);
    }
    reopened.close();
    return { failure, intact, durable, stale, empty, rejectedReplay };
  }, resolve("packages/notebook/src/storage.ts"));
  expect(result.empty).toBe(true);
  expect(result.rejectedReplay).toBe(true);
  expect(result.failure).toContain("Simulated reset transaction failure");
  expect(result.intact).toBe(true);
  expect(result.durable).toBe(true);
  expect(result.stale).toContain("Page no longer exists");
});

test("on-demand activation stays tab-local through SPA/fullscreen, hides without cancelling delivery, and never duplicates", async ({
  context,
}) => {
  const { host, lecture } = await open(context);
  const tablet = await pair(context, host);
  const widget = lecture.locator("[data-picknote-s2]");
  const other = await context.newPage();
  await other.goto("http://127.0.0.1:5180/watch?v=abcdefghijk&tab=other");
  await expect(other.locator("[data-picknote-s2]")).toHaveCount(1);
  await expect(other.locator("[data-picknote-s2]")).toBeHidden();
  await activateWidget(context, lecture); // toolbar toggles expanded widget off
  await expect(widget).toBeHidden();
  await lecture.evaluate(() => {
    history.pushState({}, "", "/watch?v=ijklmnopqrs");
    document.dispatchEvent(new Event("yt-navigate-finish"));
  });
  await expect(widget).toBeHidden();
  await lecture
    .locator("#movie_player")
    .evaluate((el) => el.requestFullscreen());
  await expect(widget).toBeHidden();
  await activateWidget(context, lecture);
  await expect(widget).toBeVisible();
  await expect(widget.locator(".pick")).toBeVisible(); // expansion is independent
  await lecture.evaluate(() => {
    history.pushState({}, "", "/watch?v=abcdefghijk&spa=active");
    document.dispatchEvent(new Event("yt-navigate-finish"));
  });
  await expect(widget).toBeVisible();
  await expect
    .poll(() =>
      lecture.evaluate(() =>
        document.fullscreenElement?.contains(
          document.querySelector("[data-picknote-s2]"),
        ),
      ),
    )
    .toBe(true);
  await widget.getByRole("button", { name: "Hide PickNote widget" }).click();
  await lecture.evaluate(() => document.exitFullscreen());
  await expect(widget).toBeHidden();
  await activateWidget(context, lecture);
  await expect(widget).toBeVisible();
  await expect(other.locator("[data-picknote-s2]")).toBeHidden();
  const worker = context.serviceWorkers()[0];
  const cdp = await context.newCDPSession(lecture);
  const worlds: any[] = [];
  cdp.on("Runtime.executionContextCreated", (event) =>
    worlds.push(event.context),
  );
  await cdp.send("Runtime.enable");
  await cdp.send("Runtime.disable");
  await cdp.send("Runtime.enable");
  const world = worlds.find(
    (w) =>
      w.origin === new URL(worker.url()).origin ||
      w.name === new URL(worker.url()).hostname ||
      w.name.includes("PickNote combined"),
  );
  expect(world).toBeTruthy();
  const code = await readFile(
    resolve("test-results-combined/extension/content.js"),
    "utf8",
  );
  for (let i = 0; i < 3; i++)
    await cdp.send("Runtime.evaluate", {
      contextId: world.id,
      expression: code,
      awaitPromise: true,
    });
  await cdp.detach();
  await expect(widget).toHaveCount(1);
  await expect(widget).toBeVisible();
  // Hold delivery at the host, then hide while the existing capture is in flight.
  await host.evaluate(() => {
    const original = window.fetch;
    (window as any).releaseWidgetCapture = () => {};
    window.fetch = async (...args) => {
      if (typeof args[0] === "string" && args[0].startsWith("data:image/png")) {
        (window as any).widgetCaptureHeld = true;
        await new Promise<void>((resolve) => {
          (window as any).releaseWidgetCapture = resolve;
        });
      }
      return original(...args);
    };
  });
  await widget.locator(".pick").click();
  await expect(widget.locator("[role=status]")).toContainText(
    "delivering to tablet",
  );
  await expect
    .poll(() => host.evaluate(() => (window as any).widgetCaptureHeld))
    .toBe(true);
  await widget.getByRole("button", { name: "Hide PickNote widget" }).click();
  await host.evaluate(() => (window as any).releaseWidgetCapture());
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await expect(host.getByTestId("peer-state")).toHaveText("connected");
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected");
  await expect(widget).toBeHidden();
  await activateWidget(context, lecture);
  await expect(widget.locator("[role=status]")).toContainText(
    "Saved on tablet",
  );
  await expect(widget).toHaveCount(1);
  await lecture.reload();
  await expect(widget).toHaveCount(1);
  await expect(widget).toBeHidden();
});

test("extra writing area toggles preserve annotations, warn before hiding, and retain on-slide pen/eraser/lasso history", async ({
  context,
}) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await tablet.setViewportSize({ width: 1280, height: 1400 });
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  const layout = tablet.getByLabel("Extra writing area", { exact: true });
  await expect(layout).toHaveValue("on");
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await stroke(tablet, 120);
  await stroke(tablet, 500);
  await savedInk(tablet, 2);
  await selectButton(tablet, "Select/Move image");
  const resize = await tablet
    .getByRole("button", { name: "Resize image se", exact: true })
    .boundingBox();
  await tablet.mouse.move(
    resize!.x + resize!.width / 2,
    resize!.y + resize!.height / 2,
  );
  await tablet.mouse.down();
  await tablet.mouse.move(
    resize!.x + resize!.width / 2 - 100,
    resize!.y + resize!.height / 2 - 56.25,
    { steps: 4 },
  );
  await tablet.mouse.up();
  await expect
    .poll(async () => (await pages(tablet))[0].imagePlacement?.width)
    .toBeLessThan(1000);
  await expect(tablet.getByTestId("ink-status")).toHaveText(
    "Saved to IndexedDB",
  );
  await selectButton(tablet, "Pen");
  const original = (await pages(tablet))[0];
  const point =
    original.strokes[1].points[
      Math.floor(original.strokes[1].points.length / 2)
    ];
  const visibleInk = () =>
    tablet
      .getByTestId("surface")
      .locator("canvas")
      .nth(1)
      .evaluate((el, p) => {
        const cv = el as HTMLCanvasElement,
          r = cv.getBoundingClientRect(),
          ctx = cv.getContext("2d")!;
        const data = ctx.getImageData(
          Math.round(((15 + p.x * 0.65) * cv.width) / r.width) - 2,
          Math.round(((15 + p.y * 0.65) * cv.height) / r.height) - 2,
          5,
          5,
        ).data;
        return Array.from(data).some((v, i) => i % 4 === 3 && v > 0);
      }, point);
  await expect.poll(visibleInk).toBe(true);
  tablet.once("dialog", (d) => d.dismiss());
  await layout.selectOption("off");
  await expect(layout).toBeEnabled();
  await expect(layout).toHaveValue("on");
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes);
  tablet.once("dialog", (d) => d.accept());
  await layout.selectOption("off");
  await expect
    .poll(async () => (await pages(tablet))[0].extraWritingArea)
    .toBe(false);
  await expect.poll(visibleInk).toBe(false);
  expect((await pages(tablet))[0].imagePlacement).toEqual(
    original.imagePlacement,
  );
  expect((await pages(tablet))[0].strokes).toEqual(original.strokes);
  await stroke(tablet, 220);
  await savedInk(tablet, 3);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 2);
  await selectButton(tablet, "Redo");
  await savedInk(tablet, 3);
  await selectButton(tablet, "Eraser");
  await selectionGesture(tablet, [
    { x: 100, y: 220 },
    { x: 200, y: 245 },
  ]);
  await savedInk(tablet, 2);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 3);
  await selectButton(tablet, "Lasso");
  await selectionGesture(tablet, [
    { x: 80, y: 100 },
    { x: 240, y: 100 },
    { x: 240, y: 165 },
    { x: 80, y: 165 },
    { x: 80, y: 100 },
  ]);
  await expect(tablet.getByTestId("selection-count")).toHaveText("1 selected");
  await selectButton(tablet, "Duplicate");
  await savedInk(tablet, 4);
  await selectButton(tablet, "Undo");
  await savedInk(tablet, 3);
  await layout.selectOption("on");
  await expect(layout).toBeEnabled();
  await expect.poll(visibleInk).toBe(true);
  expect((await pages(tablet))[0].strokes.slice(0, 2)).toEqual(
    original.strokes,
  );
  tablet.once("dialog", (d) => d.accept());
  await layout.selectOption("off");
  await expect(layout).toBeEnabled();
  await tablet.reload();
  expect((await pages(tablet))[0].imagePlacement).toEqual(
    original.imagePlacement,
  );
  await expect(layout).toHaveValue("off");
  expect((await pages(tablet))[0].strokes.slice(0, 2)).toEqual(
    original.strokes,
  );
  await layout.selectOption("on");
  await expect(layout).toBeEnabled();
  await expect.poll(visibleInk).toBe(true);
});

test("extra writing area defaults apply only to new captures and PDF clips hidden ink after warning", async ({
  context,
}, info) => {
  const { host, lecture } = await open(context),
    tablet = await pair(context, host);
  await tablet.setViewportSize({ width: 1280, height: 1400 });
  await pick(lecture, 1);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await tablet.getByLabel("Color", { exact: true }).fill("#ff0000");
  await stroke(tablet, 500);
  await stroke(tablet, 380); // Crosses the slide edge: PDF must clip ink above its footer.
  await savedInk(tablet, 2);
  const original = (await pages(tablet))[0];
  await tablet
    .getByLabel("Default extra writing area for new slides")
    .selectOption("off");
  await expect(
    tablet.getByLabel("Extra writing area", { exact: true }),
  ).toHaveValue("on");
  await pick(lecture, 2);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 2");
  await selectButton(tablet, "Latest slide");
  await expect(
    tablet.getByLabel("Extra writing area", { exact: true }),
  ).toHaveValue("off");
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).extraWritingArea,
  ).toBe(true);
  await selectButton(tablet, "Previous page");
  tablet.once("dialog", (d) => d.accept());
  await tablet
    .getByLabel("Extra writing area", { exact: true })
    .selectOption("off");
  await expect(
    tablet.getByLabel("Extra writing area", { exact: true }),
  ).toBeEnabled();
  tablet.once("dialog", (d) => d.dismiss());
  await selectButton(tablet, "Export PDF");
  await expect(tablet.getByTestId("export-status")).toContainText("cancelled");
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).strokes,
  ).toEqual(original.strokes);
  tablet.once("dialog", (d) => d.accept());
  const event = tablet.waitForEvent("download");
  await selectButton(tablet, "Export PDF");
  const file = await event,
    path = info.outputPath("cropped-layout.pdf");
  await file.saveAs(path);
  const { renderer, result } = await renderedPDF(context, await readFile(path));
  expect(result).toHaveLength(2);
  const cropped = await renderer
    .locator("canvas")
    .first()
    .evaluate((el) => {
      const c = el as HTMLCanvasElement,
        data = c
          .getContext("2d")!
          .getImageData(0, 564, c.width, c.height - 564).data;
      let red = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > 180 && data[i + 1] < 80 && data[i + 2] < 80) red++;
      return { height: c.height, red };
    });
  expect(cropped.height).toBe(594);
  expect(cropped.red).toBe(0);
  await renderer.close();
  await tablet.reload();
  await expect(
    tablet.getByLabel("Default extra writing area for new slides"),
  ).toHaveValue("off");
  await expect(
    tablet.getByLabel("Extra writing area", { exact: true }),
  ).toHaveValue("off");
  expect(
    (await pages(tablet)).find((p) => p.id === original.id).strokes,
  ).toEqual(original.strokes);
  await tablet
    .getByLabel("Extra writing area", { exact: true })
    .selectOption("on");
  await expect(
    tablet.getByLabel("Extra writing area", { exact: true }),
  ).toBeEnabled();
  const expandedEvent = tablet.waitForEvent("download");
  await selectButton(tablet, "Export PDF");
  const expandedFile = await expandedEvent,
    expandedPath = info.outputPath("expanded-layout.pdf");
  await expandedFile.saveAs(expandedPath);
  const expanded = await renderedPDF(context, await readFile(expandedPath));
  const red = await expanded.renderer
    .locator("canvas")
    .first()
    .evaluate((el) => {
      const c = el as HTMLCanvasElement,
        d = c
          .getContext("2d")!
          .getImageData(0, 600, c.width, c.height - 600).data;
      return Array.from(d).some(
        (v, i) => i % 4 === 0 && v > 180 && d[i + 1] < 80 && d[i + 2] < 80,
      );
    });
  expect(red).toBe(true);
  await expanded.renderer.close();
});
