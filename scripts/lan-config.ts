import { networkInterfaces } from "node:os";
import { isIP } from "node:net";

export function isPrivateIPv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  return (
    a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
  );
}

export function resolveLanConfig(
  env: NodeJS.ProcessEnv = process.env,
  interfaces = networkInterfaces(),
) {
  const candidates = Object.entries(interfaces).flatMap(([name, values]) =>
    (values ?? [])
      .filter(
        (v) => v.family === "IPv4" && !v.internal && isPrivateIPv4(v.address),
      )
      .map((v) => ({ name, address: v.address })),
  );
  let address = env.LAN_HOST;
  if (address && !candidates.some((c) => c.address === address))
    throw new Error(
      "LAN_HOST must be a private IPv4 address assigned to this Mac. Run pnpm lan.",
    );
  if (!address) {
    const eligible = env.LAN_INTERFACE
      ? candidates.filter((c) => c.name === env.LAN_INTERFACE)
      : candidates.filter((c) => !/^(utun|tun|tap|docker|bridge)/.test(c.name));
    const wifi = eligible.filter((c) => c.name === "en0");
    const selected = wifi.length === 1 ? wifi : eligible;
    if (selected.length !== 1)
      throw new Error(
        `Choose LAN_HOST or LAN_INTERFACE from pnpm lan (${candidates.map((c) => `${c.name}: ${c.address}`).join(", ") || "no private IPv4 interface found"}).`,
      );
    address = selected[0].address;
  }
  const port = Number(env.LAN_PORT ?? 5173);
  const signalPort = Number(env.SIGNAL_PORT ?? 8787);
  for (const value of [port, signalPort])
    if (!Number.isInteger(value) || value < 1024 || value > 65535)
      throw new Error(
        "LAN_PORT and SIGNAL_PORT must be ports from 1024 to 65535.",
      );
  if (port === signalPort)
    throw new Error("LAN_PORT and SIGNAL_PORT must differ.");
  return { address, port, signalPort, origin: `https://${address}:${port}` };
}
