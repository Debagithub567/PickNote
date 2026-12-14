export function pairingURL(
  base: string,
  sessionId: string,
  token: string,
  requireHttps = false,
) {
  const url = new URL(base);
  const host = url.hostname;
  if (
    !["http:", "https:"].includes(url.protocol) ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    /^127\./.test(host) ||
    ["[::1]", "0.0.0.0"].includes(host) ||
    url.username ||
    url.password
  )
    throw new Error(
      "Enter a LAN-reachable URL; localhost cannot reach the laptop from a tablet",
    );
  if (requireHttps && url.protocol !== "https:")
    throw new Error("Physical-device mode requires an HTTPS pairing URL");
  url.hash = new URLSearchParams({ session: sessionId, token }).toString();
  return url.href;
}
