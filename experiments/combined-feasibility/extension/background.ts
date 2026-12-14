import "../../S2-youtube-capture/src/background";
import { bridgeSchema } from "../src/bridge";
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
    if (matches.length !== 1 || matches[0].id === undefined)
      throw Error(
        "Open exactly one combined host tab at " +
          hostOrigin +
          "/ and pair the tablet",
      );
    const response = await timeout(
      chromeAPI.tabs.sendMessage(matches[0].id, {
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
