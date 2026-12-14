import { test, expect, type Page } from "@playwright/test";
async function ready(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
}
async function notebook(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("picknote-s1", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<any>((resolve, reject) => {
        const r = db
          .transaction("notebooks")
          .objectStore("notebooks")
          .get("default");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  });
}
async function pen(page: Page, x = 100, y = 150, p = 0.7) {
  const r = (await page.getByTestId("surface").boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: r.x + x,
    y: r.y + y,
    button: "left",
    buttons: 1,
    clickCount: 1,
    pointerType: "pen",
    force: p,
    tiltX: 25,
    tiltY: 10,
  });
  for (let i = 1; i <= 15; i++) {
    await page.waitForTimeout(17);
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: r.x + x + i * 4,
      y: r.y + y + i,
      button: "left",
      buttons: 1,
      pointerType: "pen",
      force: p,
    });
  }
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: r.x + x + 60,
    y: r.y + y + 15,
    button: "left",
    buttons: 0,
    clickCount: 1,
    pointerType: "pen",
  });
  await cdp.detach();
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
}
test("pen pressure, color, thickness, history, erase and refresh recovery", async ({
  page,
}) => {
  await ready(page);
  await page.getByLabel("Color", { exact: true }).fill("#aa3311");
  await page.getByLabel("Thickness", { exact: true }).fill("9");
  await pen(page);
  let n = await notebook(page);
  expect(n.strokes).toHaveLength(1);
  expect(n.strokes[0].color).toBe("#aa3311");
  expect(n.strokes[0].width).toBe(9);
  expect(n.strokes[0].points[0].p).toBeCloseTo(0.7);
  await page.reload();
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
  expect((await notebook(page)).strokes).toEqual(n.strokes);
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  await pen(page);
  expect((await notebook(page)).strokes).toHaveLength(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(async () => (await notebook(page)).strokes.length).toBe(1);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect.poll(async () => (await notebook(page)).strokes.length).toBe(0);
  await page.getByRole("button", { name: "Pen", exact: true }).click();
  await pen(page);
  await page.getByRole("button", { name: "Clear canvas" }).click();
  await expect.poll(async () => (await notebook(page)).strokes.length).toBe(0);
});
test("stylus-only rejects mouse and touch; finger pan/zoom preserves stored coordinates", async ({
  page,
}) => {
  await ready(page);
  const r = (await page.getByTestId("surface").boundingBox())!;
  await page.mouse.move(r.x + 80, r.y + 80);
  await page.mouse.down();
  await page.mouse.move(r.x + 180, r.y + 180);
  await page.mouse.up();
  expect(await notebook(page)).toBeUndefined();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.x + 100, y: r.y + 100 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: r.x + 200, y: r.y + 200 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  expect(await notebook(page)).toBeUndefined();
  await pen(page);
  const n = await notebook(page);
  await page.mouse.move(r.x + 250, r.y + 250);
  await page.mouse.wheel(0, -400);
  await pen(page, 200, 200, 0.3);
  const after = await notebook(page);
  expect(after.strokes[0]).toEqual(n.strokes[0]);
  expect(after.strokes).toHaveLength(2);
  await cdp.detach();
});
test("feature fallback, mouse pressure fallback and pointer cancellation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(PointerEvent.prototype, "getCoalescedEvents", {
      value: undefined,
    });
  });
  await ready(page);
  await page.getByLabel("Stylus only").uncheck();
  const r = (await page.getByTestId("surface").boundingBox())!;
  await page.mouse.move(r.x + 80, r.y + 150);
  await page.mouse.down();
  await page.mouse.move(r.x + 160, r.y + 170, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
  expect(
    (await notebook(page)).strokes[0].points.every((p: any) => p.p === 0.5),
  ).toBe(true);
  await page.mouse.down();
  await page.mouse.move(r.x + 180, r.y + 180);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.up();
  expect((await notebook(page)).strokes).toHaveLength(1);
});
test("IndexedDB commits offline and cached app recovers on offline refresh", async ({
  page,
  context,
}) => {
  await ready(page);
  await expect(
    page.getByText("Offline app cached; wait for Saved before refresh."),
  ).toBeVisible();
  await page.evaluate(async () => {
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  await pen(page);
  await context.setOffline(true);
  await pen(page, 200, 250);
  const n = await notebook(page);
  expect(n.strokes).toHaveLength(2);
  await page.reload();
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
  expect((await notebook(page)).strokes).toEqual(n.strokes);
  await pen(page, 250, 300);
  expect((await notebook(page)).strokes).toHaveLength(3);
  await context.setOffline(false);
});
test("1000-stroke render workload and continued writing", async ({
  page,
}, info) => {
  await ready(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("picknote-s1", 1);
      r.onsuccess = () => resolve(r.result);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("notebooks", "readwrite");
      tx.objectStore("notebooks").put(
        {
          version: 1,
          strokes: Array.from({ length: 1000 }, (_, i) => ({
            color: "#163d78",
            width: 4,
            points: Array.from({ length: 50 }, (_, j) => ({
              x: 30 + (i % 20) * 45 + j / 2,
              y: 30 + Math.floor(i / 20) * 25 + Math.sin(j / 5) * 8,
              p: 0.5,
            })),
          })),
        },
        "default",
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  const start = Date.now();
  await page.reload();
  await expect(page.getByTestId("diagnostics")).toContainText(
    '"totalStrokes": 1000',
  );
  const loadMs = Date.now() - start;
  await pen(page, 180, 200);
  await expect(page.getByTestId("diagnostics")).toContainText(
    '"totalStrokes": 1001',
  );
  const diagnostics = JSON.parse(
    await page.getByTestId("diagnostics").innerText(),
  );
  expect(diagnostics.lastDrawMs).toBeLessThan(1000);
  await info.attach("s1-performance", {
    body: JSON.stringify(
      {
        loadMs,
        diagnostics,
        workload:
          "1000 strokes × 50 points; headless same Mac; no physical latency claim",
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});
test("invalid IndexedDB data is reported and never silently overwritten", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("picknote-s1", 1);
      r.onsuccess = () => resolve(r.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction("notebooks", "readwrite");
      tx.objectStore("notebooks").put({ version: 99, strokes: [] }, "default");
      tx.oncomplete = () => resolve();
    });
    db.close();
  });
  await page.reload();
  await expect(page.getByTestId("persistence")).toContainText(
    "Storage unavailable or invalid",
  );
  expect((await notebook(page)).version).toBe(99);
});

test("two-finger zoom, blank space writing and palm contact during pen input", async ({
  page,
}, info) => {
  await ready(page);
  const r = (await page.getByTestId("surface").boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: r.x + 200, y: r.y + 150 },
      { x: r.x + 300, y: r.y + 150 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: r.x + 150, y: r.y + 150 },
      { x: r.x + 350, y: r.y + 150 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.getByTestId("diagnostics")).toContainText('"zoom": 1.4');
  await page.getByRole("button", { name: "Reset view" }).click();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.x + 100, y: r.y + 350 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: r.x + 100, y: r.y + 50 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await pen(page, 200, 300);
  const n = await notebook(page);
  expect(n.strokes[0].points[0].y).toBeGreaterThan(560);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: r.x + 100,
    y: r.y + 120,
    button: "left",
    buttons: 1,
    clickCount: 1,
    pointerType: "pen",
    force: 0.5,
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.x + 400, y: r.y + 300, radiusX: 40, radiusY: 40 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: r.x + 450, y: r.y + 350, radiusX: 40, radiusY: 40 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: r.x + 160,
    y: r.y + 120,
    buttons: 1,
    pointerType: "pen",
    force: 0.8,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: r.x + 160,
    y: r.y + 120,
    button: "left",
    buttons: 0,
    pointerType: "pen",
  });
  await expect(page.getByTestId("persistence")).toHaveText(
    "Saved to IndexedDB",
  );
  expect((await notebook(page)).strokes).toHaveLength(2);
  await page.screenshot({
    path: info.outputPath("s1-notebook.png"),
    fullPage: true,
  });
  await cdp.detach();
});
