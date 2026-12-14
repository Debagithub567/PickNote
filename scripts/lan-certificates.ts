import { X509Certificate, createPrivateKey } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  chmodSync,
} from "node:fs";
import { resolve } from "node:path";

function openssl(args: string[]) {
  try {
    execFileSync("openssl", args, { stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    throw new Error(
      "OpenSSL certificate operation failed. Ensure openssl is installed, or supply CERT_FILE, KEY_FILE and CA_FILE. Existing certificates were not removed.",
    );
  }
}
export function validateCertificate(
  certFile: string,
  keyFile: string,
  address: string,
) {
  const cert = new X509Certificate(readFileSync(certFile));
  if (!cert.checkIP(address) || !cert.checkHost("localhost"))
    throw new Error(
      "Certificate SAN must cover the selected LAN IP and localhost. Regenerate the leaf certificate for the current Wi-Fi address.",
    );
  if (
    Date.parse(cert.validFrom) > Date.now() ||
    Date.parse(cert.validTo) < Date.now() + 86_400_000
  )
    throw new Error("Certificate is not yet valid or expires within one day.");
  if (!cert.checkPrivateKey(createPrivateKey(readFileSync(keyFile))))
    throw new Error("Certificate and private key do not match.");
}
export function ensureLanCertificates(
  address: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  if (env.CERT_FILE || env.KEY_FILE || env.CA_FILE) {
    if (!env.CERT_FILE || !env.KEY_FILE || !env.CA_FILE)
      throw new Error(
        "Custom TLS requires all of CERT_FILE, KEY_FILE and CA_FILE (the public issuing CA certificate).",
      );
    const result = {
      cert: resolve(env.CERT_FILE),
      key: resolve(env.KEY_FILE),
      ca: resolve(env.CA_FILE),
    };
    validateCertificate(result.cert, result.key, address);
    readFileSync(result.ca);
    return result;
  }
  const dir = resolve(".certs");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const ca = resolve(dir, "rootCA.crt"),
    caKey = resolve(dir, "rootCA-key.pem"),
    cert = resolve(dir, "dev.pem"),
    key = resolve(dir, "dev-key.pem");
  if (existsSync(ca) !== existsSync(caKey))
    throw new Error(
      "Incomplete .certs CA pair. Restore the missing file or supply custom TLS files; do not silently replace a trusted CA.",
    );
  if (!existsSync(ca)) {
    if (existsSync(cert) || existsSync(key))
      throw new Error(
        "Existing .certs/dev.pem or dev-key.pem found without the managed CA. Supply CERT_FILE, KEY_FILE and CA_FILE to reuse them; existing certificates will not be overwritten.",
      );
    const config = resolve(dir, "ca.cnf");
    writeFileSync(
      config,
      "[req]\ndistinguished_name=dn\nx509_extensions=ca\nprompt=no\n[dn]\nCN=PickNote S0 Local Development CA\n[ca]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n",
      { mode: 0o600 },
    );
    openssl([
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-sha256",
      "-days",
      "365",
      "-keyout",
      caKey,
      "-out",
      ca,
      "-config",
      config,
    ]);
    chmodSync(caKey, 0o600);
  }
  const root = new X509Certificate(readFileSync(ca));
  if (!root.ca || Date.parse(root.validTo) < Date.now() + 86_400_000)
    throw new Error(
      "Local CA is invalid or expired. Replace it deliberately and re-install trust on both devices.",
    );
  if (!root.checkPrivateKey(createPrivateKey(readFileSync(caKey))))
    throw new Error("Local CA key does not match its certificate.");
  let valid = false;
  if (existsSync(cert) && existsSync(key))
    try {
      validateCertificate(cert, key, address);
      valid = new X509Certificate(readFileSync(cert)).verify(root.publicKey);
    } catch {
      /* reissue leaf with the same CA */
    }
  if (!valid) {
    const config = resolve(dir, "leaf.cnf"),
      csr = resolve(dir, "dev.csr");
    writeFileSync(
      config,
      `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:localhost,IP:127.0.0.1,IP:${address}\n`,
      { mode: 0o600 },
    );
    openssl([
      "req",
      "-new",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-sha256",
      "-subj",
      "/CN=PickNote S0 LAN",
      "-keyout",
      key,
      "-out",
      csr,
    ]);
    chmodSync(key, 0o600);
    openssl([
      "x509",
      "-req",
      "-in",
      csr,
      "-CA",
      ca,
      "-CAkey",
      caKey,
      "-CAcreateserial",
      "-out",
      cert,
      "-days",
      "30",
      "-sha256",
      "-extfile",
      config,
    ]);
  }
  validateCertificate(cert, key, address);
  return { cert, key, ca };
}
