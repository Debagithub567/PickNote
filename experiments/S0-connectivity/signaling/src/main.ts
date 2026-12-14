import { createSignalingServer } from "./server.js";
const port = Number(process.env.SIGNAL_PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid SIGNAL_PORT");
const iceServers = JSON.parse(
  process.env.ICE_SERVERS_JSON ?? "[]",
) as RTCIceServer[];
const service = createSignalingServer({
  pairingBaseUrl: process.env.PAIRING_BASE_URL,
  origins: process.env.ALLOWED_ORIGINS?.split(","),
  iceServers,
});
service.http.listen(port, "127.0.0.1", () =>
  console.log(
    `S0 signaling listening on loopback port ${port}; images use WebRTC only`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void service.close();
  });
