import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
const cert = process.env.CERT_FILE,
  key = process.env.KEY_FILE;
if (!!cert !== !!key) throw new Error("Set both CERT_FILE and KEY_FILE");
export default defineConfig({
  server: {
    host: process.env.DEV_HOST ?? "127.0.0.1",
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    https:
      cert && key
        ? { cert: readFileSync(cert), key: readFileSync(key) }
        : undefined,
    proxy: {
      "/signal": {
        target: `ws://127.0.0.1:${process.env.SIGNAL_PORT ?? 8787}`,
        ws: true,
      },
      "/api": { target: `http://127.0.0.1:${process.env.SIGNAL_PORT ?? 8787}` },
    },
  },
});
