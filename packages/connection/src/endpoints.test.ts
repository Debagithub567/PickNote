import { it, expect } from "vitest";
import { pairingURL } from "./endpoints";
it("retains canonical TLS scheme/port and token fragments", () => {
  const url = new URL(
    pairingURL(
      "https://192.168.7.4:5443",
      crypto.randomUUID(),
      "a".repeat(64),
      true,
    ),
  );
  expect(url.origin).toBe("https://192.168.7.4:5443");
  expect(url.search).toBe("");
  expect(new URLSearchParams(url.hash.slice(1)).get("token")).toBe(
    "a".repeat(64),
  );
});
it("refuses loopback tablet URLs, credentials and HTTPS downgrade", () => {
  for (const base of [
    "http://localhost:5173",
    "https://127.1:5173",
    "https://127.2.3.4",
    "http://[::1]",
    "http://0.0.0.0",
    "https://user:pass@192.168.7.4",
  ])
    expect(() => pairingURL(base, "id", "secret")).toThrow();
  expect(() =>
    pairingURL("http://192.168.7.4:5173", "id", "secret", true),
  ).toThrow("HTTPS");
});
