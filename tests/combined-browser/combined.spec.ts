import {
  test as base,
  expect,
  chromium,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use, info) => {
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
  await host.getByRole("button", { name: "Retry failed capture" }).click();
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
  expect(result[9].vectorPaints).toBe(0);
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
  expect(result[0].vectorPaints).toBe(0);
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

test("floating widget drags collapsed/expanded, persists, clamps in player modes and transfers without opening preview", async ({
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
  const widget = lecture.locator("[data-picknote-s2]"),
    brand = widget.locator(".brand"),
    handle = widget.locator(".handle");
  await expect(brand).toHaveAttribute("aria-expanded", "false");
  await expect(widget.locator(".pick")).toBeHidden();
  const defaultPosition = (await widget.boundingBox())!;
  async function inside() {
    await expect
      .poll(() =>
        lecture.evaluate(() => {
          const w = document
              .querySelector("[data-picknote-s2]")!
              .getBoundingClientRect(),
            v = document.querySelector("video")!.getBoundingClientRect();
          return (
            w.left >= Math.max(0, v.left) - 1 &&
            w.top >= Math.max(0, v.top) - 1 &&
            w.right <= Math.min(innerWidth, v.right) + 1 &&
            w.bottom <= Math.min(innerHeight, v.bottom) + 1
          );
        }),
      )
      .toBe(true);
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
  await drag(620, 400);
  const before = (await widget.boundingBox())!;
  await lecture.reload();
  await expect(brand).toBeVisible();
  await expect
    .poll(
      async () =>
        Math.abs((await widget.boundingBox())!.x - before.x) +
        Math.abs((await widget.boundingBox())!.y - before.y),
    )
    .toBeLessThan(2);
  await brand.click();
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
  await expect(widget.locator("img")).toHaveCount(0);
  await expect(tablet.getByTestId("page-count")).toHaveText("Page 1 of 1");
  await brand.click();
  await widget.locator(".toggle").click();
  await expect(widget.locator("img")).toBeVisible();
  await brand.click();
  await expect(widget.locator(".panel")).toBeHidden();
  await lecture.evaluate(() =>
    localStorage.setItem(
      "picknote-widget-position-v1",
      JSON.stringify({ x: 0.9, y: 0.9, padding: "x".repeat(256) }),
    ),
  );
  await lecture.reload();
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
