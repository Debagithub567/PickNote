import { it, expect } from "vitest";
import { isPrivateIPv4, resolveLanConfig } from "./lan-config";
import type { NetworkInterfaceInfo } from "node:os";
const nic = (address: string) =>
  ({ address, family: "IPv4", internal: false }) as NetworkInterfaceInfo;
const interfaces = { en0: [nic("192.168.7.4")], utun0: [nic("10.9.0.2")] };
it("selects a private physical interface and one HTTPS origin without fixed ports", () => {
  expect(resolveLanConfig({}, interfaces)).toMatchObject({
    address: "192.168.7.4",
    origin: "https://192.168.7.4:5173",
  });
  expect(
    resolveLanConfig({ LAN_HOST: "10.9.0.2", LAN_PORT: "5443" }, interfaces)
      .origin,
  ).toBe("https://10.9.0.2:5443");
  expect(resolveLanConfig({ LAN_INTERFACE: "utun0" }, interfaces).address).toBe(
    "10.9.0.2",
  );
});
it("rejects public, loopback, unassigned, ambiguous and invalid port settings", () => {
  for (const host of ["127.0.0.1", "0.0.0.0", "8.8.8.8", "192.168.7.99"])
    expect(() => resolveLanConfig({ LAN_HOST: host }, interfaces)).toThrow();
  expect(() => resolveLanConfig({}, {})).toThrow();
  expect(() =>
    resolveLanConfig({}, { eth0: [nic("10.0.0.2")], eth1: [nic("10.1.0.2")] }),
  ).toThrow();
  for (const port of ["0", "5173.5", "99999", "abc"])
    expect(() => resolveLanConfig({ LAN_PORT: port }, interfaces)).toThrow();
  expect(() => resolveLanConfig({ LAN_PORT: "8787" }, interfaces)).toThrow();
  expect(isPrivateIPv4("172.16.0.1")).toBe(true);
  expect(isPrivateIPv4("172.32.0.1")).toBe(false);
});
it("rejects ignored --host flags with an actionable LAN command", async () => {
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(
    process.execPath,
    ["scripts/dev.mjs", "--host", "0.0.0.0"],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("pnpm dev:lan");
});
