import "../../S2-youtube-capture/src/background";
import { bridgeSchema, hostStatusSchema } from "../src/bridge";
import { chromeAPI, hostOrigin, timeout } from "./api";
let inflight = 0;
chromeAPI.runtime.onMessage.addListener((raw, sender, reply) => {
  if (
    !raw ||
    typeof raw !== "object" ||
    !("type" in raw) ||
    raw.type !== "combined-capture"
  )
    return;
  if (
    sender.id !== chromeAPI.runtime.id ||
    sender.frameId !== 0 ||
    sender.tab?.id === undefined
  )
    return;
  let origin: string;
  try {
    origin = new URL(sender.url ?? "").origin;
  } catch {
    return;
  }
  if (
    ![
      "https://www.youtube.com",
      "https://youtube.com",
      ...(__S2_FIXTURE__ ? ["http://127.0.0.1:5180"] : []),
    ].includes(origin)
  )
    return;
  if (inflight >= 4) {
    reply({
      ok: false,
      error: "Capture queue full; wait for current transfers",
    });
    return;
  }
  const parsed = bridgeSchema.safeParse(raw);
  if (!parsed.success) {
    reply({ ok: false, error: "Invalid or oversized capture" });
    return;
  }
  inflight++;
  void (async () => {
    const matches = (
      await chromeAPI.tabs.query({ url: hostOrigin + "/*" })
    ).filter(
      (t) =>
        t.url &&
        new URL(t.url).origin === hostOrigin &&
        new URL(t.url).pathname === "/" &&
        !new URL(t.url).hash,
    );
    if (matches.length > 16)
      throw Error(
        "Too many PickNote host tabs; close unused host tabs and retry",
      );
    const ready = (
      await Promise.all(
        matches.map(async (tab) => {
          if (tab.id === undefined) return;
          try {
            // Extension reloads invalidate old content scripts in existing host tabs.
            await chromeAPI.scripting.executeScript({
              target: { tabId: tab.id, frameIds: [0] },
              files: ["host.js"],
              world: "ISOLATED",
            });
            const id = crypto.randomUUID();
            const result = hostStatusSchema.safeParse(
              await timeout(
                chromeAPI.tabs.sendMessage(tab.id, {
                  type: "combined-host-probe",
                  id,
                }),
                2000,
              ),
            );
            if (result.success && result.data.id === id && result.data.ready)
              return tab.id;
          } catch {
            // Closed, stale or inaccessible tabs cannot accept captures.
          }
        }),
      )
    ).filter((id): id is number => id !== undefined);
    if (ready.length > 1)
      throw Error(
        "Multiple connected PickNote hosts; end the unused sessions or close their host tabs, then retry",
      );
    if (!ready.length)
      throw Error(
        "No connected PickNote host at " +
          hostOrigin +
          "/. Open it in this browser profile, allow extension access, then pair/reconnect the tablet and retry",
      );
    const response = await timeout(
      chromeAPI.tabs.sendMessage(ready[0], {
        ...parsed.data,
        type: "combined-deliver",
      }),
    );
    reply(response);
  })()
    .catch((e) =>
      reply({
        ok: false,
        id: parsed.data.id,
        error: (e instanceof Error ? e.message : "Host unavailable").slice(
          0,
          200,
        ),
      }),
    )
    .finally(() => inflight--);
  return true;
});

// Toolbar activation can grant withheld localhost access before YouTube is opened.
(
  globalThis as typeof globalThis & {
    __picknoteToolbarActivation?: (tab: {
      id?: number;
      url?: string;
    }) => boolean;
  }
).__picknoteToolbarActivation = (tab) => {
  if (tab.id === undefined || !tab.url) return false;
  try {
    const u = new URL(tab.url);
    if (u.origin !== hostOrigin || u.pathname !== "/" || u.hash) return false;
  } catch {
    return false;
  }
  const tabId = tab.id;
  void chromeAPI.scripting
    .executeScript({
      target: { tabId, frameIds: [0] },
      files: ["host.js"],
      world: "ISOLATED",
    })
    .then(async () => {
      await chromeAPI.action.setBadgeText({ tabId, text: "" });
      await chromeAPI.action.setTitle({
        tabId,
        title: "Combined host bridge ready. Open YouTube and Pick frame.",
      });
    })
    .catch(async () => {
      await chromeAPI.action
        .setBadgeText({ tabId, text: "LOAD" })
        .catch(() => {});
      await chromeAPI.action
        .setTitle({
          tabId,
          title:
            "Allow PickNote combined access to localhost, then click again or refresh this host tab.",
        })
        .catch(() => {});
    });
  return true;
};
