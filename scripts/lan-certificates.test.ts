import { it, expect } from "vitest";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { validateCertificate } from "./lan-certificates";
it("validates SANs and key correspondence without trusting or bypassing certificates", () => {
  const dir = mkdtempSync(join(tmpdir(), "picknote-tls-test-"));
  try {
    const cert = join(dir, "cert.pem"),
      key = join(dir, "key.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "2",
        "-subj",
        "/CN=PickNote Test",
        "-addext",
        "subjectAltName=DNS:localhost,IP:192.168.7.4",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: "ignore" },
    );
    expect(() => validateCertificate(cert, key, "192.168.7.4")).not.toThrow();
    expect(() => validateCertificate(cert, key, "192.168.7.5")).toThrow("SAN");
    const other = join(dir, "other-key.pem");
    execFileSync("openssl", ["genrsa", "-out", other, "2048"], {
      stdio: "ignore",
    });
    expect(() => validateCertificate(cert, other, "192.168.7.4")).toThrow(
      "do not match",
    );
    expect(new X509Certificate(readFileSync(cert)).checkHost("localhost")).toBe(
      "localhost",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
