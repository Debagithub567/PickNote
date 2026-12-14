import { test, expect, type Browser, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
async function pair(browser: Browser) {
  const hostContext = await browser.newContext(),
    tabletContext = await browser.newContext();
  const host = await hostContext.newPage(),
    tablet = await tabletContext.newPage();
  for (const page of [host, tablet])
    page.on("pageerror", (e) => console.error("Browser error:", e.message));
  await host.goto("http://localhost:5173");
  await expect(host.getByTestId("signal-state")).toHaveText("online");
  await host
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  // This HTTP localhost harness deliberately tests a manually supplied URL and
  // substitutes localhost below. The separate LAN suite verifies the real TLS endpoint.
  await host
    .getByLabel("Pairing base URL")
    .fill("https://tablet-test.invalid:5443");
  const link = host.getByTestId("pairing-link");
  await expect(link).toBeVisible();
  const url = new URL((await link.getAttribute("href"))!);
  expect(["localhost", "127.0.0.1"]).not.toContain(url.hostname);
  // Two isolated browser contexts on the same Mac. Localhost keeps Web Crypto secure.
  const started = Date.now();
  await tablet.goto(`http://localhost:5173/${url.hash}`);
  await expect(tablet.getByTestId("signal-state")).toHaveText("online");
  await tablet
    .getByRole("button", { name: "Request to join", exact: true })
    .click();
  await host.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(host.getByTestId("peer-state")).toHaveText("connected", {
    timeout: 20_000,
  });
  await expect(tablet.getByTestId("peer-state")).toHaveText("connected", {
    timeout: 20_000,
  });
  return {
    host,
    tablet,
    pairingMs: Date.now() - started,
    close: async () => {
      await tabletContext.close();
      await hostContext.close();
    },
  };
}
const metrics = async (page: Page) =>
  JSON.parse(await page.getByTestId("metrics").innerText());
test("approved WebRTC pairing and exact 1920×1080 PNG transfer", async ({
  browser,
}, testInfo) => {
  const p = await pair(browser);
  try {
    await p.host
      .getByRole("button", { name: "Send image", exact: true })
      .click();
    await expect(p.tablet.getByTestId("received-count")).toHaveText("1");
    await expect(p.host.getByTestId("sent-count")).toHaveText("1");
    const m = await metrics(p.tablet);
    expect(m.integrity).toBe(true);
    expect(m.originalBytes).toBe(307200);
    expect(m.width).toBe(1920);
    expect(m.height).toBe(1080);
    const expected = createHash("sha256")
      .update(
        readFileSync(
          "experiments/S0-connectivity/web/public/sample-1920x1080.png",
        ),
      )
      .digest("hex");
    expect(m.sha256).toBe(expected);
    const received = await p.tablet
      .getByAltText("Received image")
      .evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        const data = await (await fetch(el.src)).arrayBuffer();
        return {
          width: el.naturalWidth,
          height: el.naturalHeight,
          digest: Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
            (b) => b.toString(16).padStart(2, "0"),
          ).join(""),
        };
      });
    expect(received).toEqual({ width: 1920, height: 1080, digest: expected });
    await testInfo.attach("initial-metrics", {
      body: JSON.stringify(
        { pairingMs: p.pairingMs, receiver: m, sender: await metrics(p.host) },
        null,
        2,
      ),
      contentType: "application/json",
    });
  } finally {
    await p.close();
  }
});
test("bidirectional capture, ping, signaling recovery, DataChannel recovery and refresh", async ({
  browser,
}, testInfo) => {
  const p = await pair(browser);
  const result: Record<string, unknown> = { pairingMs: p.pairingMs };
  try {
    await p.host
      .getByRole("button", { name: "Send test message", exact: true })
      .click();
    await expect(p.tablet.getByTestId("logs")).toContainText(
      "Hello from PickNote S0",
    );
    await p.tablet
      .getByRole("button", { name: "Ping peer", exact: true })
      .click();
    await expect(p.tablet.getByTestId("latency")).toContainText("ping:");
    result.ping = await p.tablet.getByTestId("latency").innerText();
    await p.tablet
      .getByRole("button", { name: "Capture request", exact: true })
      .click();
    await expect(p.tablet.getByTestId("received-count")).toHaveText("1");
    await expect(p.host.getByTestId("sent-count")).toHaveText("1");
    result.command = await p.tablet.getByTestId("latency").innerText();
    await p.host
      .getByRole("button", { name: "Interrupt signaling", exact: true })
      .click();
    await expect(p.host.getByTestId("logs")).toContainText(
      "Signaling session resumed",
    );
    await expect(p.host.getByTestId("signal-state")).toHaveText("online");
    await expect(p.host.getByTestId("peer-state")).toHaveText("connected");
    result.signalingRecovery = true;
    let start = Date.now();
    await p.tablet
      .getByRole("button", { name: "Close DataChannel", exact: true })
      .click();
    await expect(p.host.getByTestId("logs")).toContainText(
      "Automatic renegotiation",
    );
    await expect(p.host.getByTestId("peer-state")).toHaveText("connected", {
      timeout: 20_000,
    });
    await expect(p.tablet.getByTestId("peer-state")).toHaveText("connected");
    result.dataChannelRecoveryMs = Date.now() - start;
    start = Date.now();
    await p.tablet.reload();
    await expect(p.tablet.getByTestId("logs")).toContainText(
      "Signaling session resumed",
    );
    await expect(p.tablet.getByTestId("peer-state")).toHaveText("connected", {
      timeout: 20_000,
    });
    result.refreshRecoveryMs = Date.now() - start;
    await p.tablet
      .getByRole("button", { name: "Capture request", exact: true })
      .click();
    await expect(p.tablet.getByTestId("received-count")).toHaveText("1");
    await expect(p.host.getByTestId("sent-count")).toHaveText("2");
    await p.tablet
      .getByRole("button", { name: "Leave session", exact: true })
      .click();
    await expect(p.host.getByTestId("peer-state")).toHaveText("closed");
    await expect(p.tablet.getByTestId("peer-state")).toHaveText("closed");
    await testInfo.attach("recovery-metrics", {
      body: JSON.stringify(result, null, 2),
      contentType: "application/json",
    });
  } finally {
    await p.close();
  }
});
test("100 consecutive 300 KiB images with exact integrity and unique transfers", async ({
  browser,
}, testInfo) => {
  const p = await pair(browser);
  const sender: number[] = [],
    receiver: number[] = [],
    ids = new Set<string>();
  let digest = "";
  try {
    const started = Date.now();
    for (let i = 1; i <= 100; i++) {
      await p.host
        .getByRole("button", { name: "Send image", exact: true })
        .click();
      await expect(p.host.getByTestId("sent-count")).toHaveText(String(i));
      await expect(p.tablet.getByTestId("received-count")).toHaveText(
        String(i),
      );
      const sent = await metrics(p.host),
        received = await metrics(p.tablet);
      expect(received.integrity).toBe(true);
      expect(sent.sha256).toBe(received.sha256);
      expect(received.payloadBytes).toBe(307200);
      if (digest) expect(received.sha256).toBe(digest);
      digest = received.sha256;
      ids.add(received.transferId);
      sender.push(sent.durationMs);
      receiver.push(received.durationMs);
    }
    expect(ids.size).toBe(100);
    const percentile = (a: number[], p: number) =>
      [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1];
    await testInfo.attach("100-transfer-metrics", {
      body: JSON.stringify(
        {
          images: 100,
          payloadBytes: 30720000,
          sha256: digest,
          pairingMs: p.pairingMs,
          wallDurationMs: Date.now() - started,
          senderAckMs: {
            min: Math.min(...sender),
            median: percentile(sender, 0.5),
            p95: percentile(sender, 0.95),
            max: Math.max(...sender),
          },
          receiverMs: {
            min: Math.min(...receiver),
            median: percentile(receiver, 0.5),
            p95: percentile(receiver, 0.95),
            max: Math.max(...receiver),
          },
          allUnderOneSecond: sender.every((t) => t < 1000),
          route: await p.host.getByTestId("logs").innerText(),
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
  } finally {
    await p.close();
  }
});
async function generatedImage(page: Page, mime: "image/png" | "image/jpeg") {
  const data = await page.evaluate((mime) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(canvas.width, canvas.height);
    let seed = 42;
    for (let i = 0; i < image.data.length; i += 4) {
      for (let j = 0; j < 3; j++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        image.data[i + j] = seed >>> 24;
      }
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL(mime, 0.9).split(",")[1];
  }, mime);
  return Buffer.from(data, "base64");
}
test("JPEG, large PNG, interrupted transfer cleanup and resend", async ({
  browser,
}, testInfo) => {
  const p = await pair(browser);
  const results: unknown[] = [];
  try {
    const jpeg = await generatedImage(p.host, "image/jpeg");
    await p.host.getByLabel("Select image").setInputFiles({
      name: "sample.jpg",
      mimeType: "image/jpeg",
      buffer: jpeg,
    });
    await p.host
      .getByRole("button", { name: "Send image", exact: true })
      .click();
    await expect(p.host.getByTestId("sent-count")).toHaveText("1");
    expect((await metrics(p.tablet)).sha256).toBe(
      createHash("sha256").update(jpeg).digest("hex"),
    );
    results.push(await metrics(p.host));
    const png = await generatedImage(p.host, "image/png");
    expect(png.length).toBeGreaterThan(5 * 1024 * 1024);
    await p.host
      .getByLabel("Select image")
      .setInputFiles({ name: "large.png", mimeType: "image/png", buffer: png });
    // Deterministic fault injection: close after three chunks, before completion.
    await p.host.evaluate(() => {
      const original = RTCDataChannel.prototype.send;
      let chunks = 0;
      (window as any).restoreSend = () =>
        (RTCDataChannel.prototype.send = original);
      RTCDataChannel.prototype.send = function (data: any) {
        if (data instanceof ArrayBuffer && ++chunks === 4) {
          this.close();
          return;
        }
        return original.call(this, data);
      };
    });
    await p.host
      .getByRole("button", { name: "Send image", exact: true })
      .click();
    await expect(p.host.getByTestId("logs")).toContainText(
      "Automatic renegotiation",
    );
    await expect(p.host.getByTestId("peer-state")).toHaveText("connected", {
      timeout: 20_000,
    });
    await expect(p.tablet.getByTestId("peer-state")).toHaveText("connected");
    expect(await p.host.getByTestId("sent-count").innerText()).toBe("1");
    expect(await p.tablet.getByTestId("received-count").innerText()).toBe("1");
    await p.host.evaluate(() => (window as any).restoreSend());
    await p.host
      .getByRole("button", { name: "Send image", exact: true })
      .click();
    await expect(p.host.getByTestId("sent-count")).toHaveText("2");
    await expect(p.tablet.getByTestId("received-count")).toHaveText("2");
    const large = await metrics(p.tablet);
    expect(large.sha256).toBe(createHash("sha256").update(png).digest("hex"));
    results.push(await metrics(p.host));
    await testInfo.attach("format-and-large-metrics", {
      body: JSON.stringify(results, null, 2),
      contentType: "application/json",
    });
  } finally {
    await p.close();
  }
});
test("temporary browser offline mode and host refresh recover within session grace", async ({
  browser,
}, testInfo) => {
  const p = await pair(browser);
  try {
    const started = Date.now();
    await p.tablet.context().setOffline(true);
    await p.tablet
      .getByRole("button", { name: "Interrupt signaling", exact: true })
      .click();
    // Simulates browser HTTP/WS network availability; does not switch off real Wi-Fi or guarantee interruption of existing UDP.
    await p.tablet.waitForTimeout(2000);
    await p.tablet.context().setOffline(false);
    await expect(p.tablet.getByTestId("logs")).toContainText(
      "Signaling session resumed",
      { timeout: 10_000 },
    );
    const offlineRecoveryMs = Date.now() - started;
    await p.host.reload();
    await expect(p.host.getByTestId("logs")).toContainText(
      "Signaling session resumed",
    );
    await expect(p.host.getByTestId("peer-state")).toHaveText("connected", {
      timeout: 20_000,
    });
    await expect(p.tablet.getByTestId("peer-state")).toHaveText("connected");
    await p.tablet
      .getByRole("button", { name: "Capture request", exact: true })
      .click();
    await expect(p.tablet.getByTestId("received-count")).toHaveText("1");
    await expect(p.host.getByTestId("sent-count")).toHaveText("1");
    await testInfo.attach("offline-metrics", {
      body: JSON.stringify({
        offlineRecoveryMs,
        hostRefreshRecovered: true,
        browserSimulationOnly: true,
      }),
      contentType: "application/json",
    });
  } finally {
    await p.tablet.context().setOffline(false);
    await p.close();
  }
});
test("uses the configured HTTPS endpoint for QR links and suppresses unreachable defaults", async ({
  page,
}) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({
      json: {
        iceServers: [],
        lanAddresses: ["192.168.7.4"],
        pairingBaseUrl: "https://192.168.7.4:5443",
      },
    }),
  );
  await page.goto("http://localhost:5173");
  await expect(page.getByTestId("signal-state")).toHaveText("online");
  await page
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  const link = page.getByTestId("pairing-link");
  await expect(link).toBeVisible();
  expect(new URL((await link.getAttribute("href"))!).origin).toBe(
    "https://192.168.7.4:5443",
  );
  await page.getByLabel("Pairing base URL").fill("http://192.168.7.4:5173");
  await expect(link).toHaveCount(0);
  await expect(page.getByTestId("logs")).toContainText("requires an HTTPS");
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
});
test("loopback-only dev does not invent a physical-device QR endpoint", async ({
  page,
}) => {
  await page.goto("http://localhost:5173");
  await expect(page.getByTestId("signal-state")).toHaveText("online");
  await page
    .getByRole("button", { name: "Create session", exact: true })
    .click();
  await expect(page.getByTestId("logs")).toContainText(
    "No reachable pairing endpoint configured",
  );
  await expect(page.getByTestId("pairing-link")).toHaveCount(0);
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
});
