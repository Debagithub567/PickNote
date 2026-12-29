import { hostProbeSchema, hostStatusSchema } from "../src/bridge";
import { chromeAPI, hostOrigin } from "./api";
const scope = globalThis as typeof globalThis & {
  __picknoteCombinedHost?: () => boolean;
};
if (
  !(
    typeof scope.__picknoteCombinedHost === "function" &&
    scope.__picknoteCombinedHost()
  ) &&
  location.origin === hostOrigin &&
  location.pathname === "/" &&
  !location.hash
) {
  scope.__picknoteCombinedHost = () => !!chromeAPI.runtime.id;
  const pending = new Map<string, (r: unknown) => void>();
  window.addEventListener("message", (e) => {
    if (
      e.source !== window ||
      e.origin !== hostOrigin ||
      !["combined-result", "combined-host-status"].includes(e.data?.type) ||
      typeof e.data.id !== "string"
    )
      return;
    if (
      e.data.type === "combined-host-status" &&
      !hostStatusSchema.safeParse(e.data).success
    )
      return;
    pending.get(e.data.id)?.(e.data);
  });
  chromeAPI.runtime.onMessage.addListener((m, s, reply) => {
    if (
      s.id !== chromeAPI.runtime.id ||
      !m ||
      typeof m !== "object" ||
      !("type" in m) ||
      (m.type !== "combined-deliver" &&
        !hostProbeSchema.safeParse(m).success) ||
      !("id" in m) ||
      typeof m.id !== "string"
    )
      return;
    const id = m.id;
    if (pending.size >= 4 || pending.has(id)) {
      reply({
        ok: false,
        id,
        error: "Host bridge queue full or duplicate in flight",
      });
      return;
    }
    const timer = setTimeout(
      () => {
        pending.delete(id);
        reply({
          ok: false,
          id,
          error: "Host confirmation timed out; check tablet before retry",
        });
      },
      m.type === "combined-host-probe" ? 1500 : 23000,
    );
    pending.set(id, (r) => {
      clearTimeout(timer);
      pending.delete(id);
      reply(r);
    });
    window.postMessage(m, hostOrigin);
    return true;
  });
}
