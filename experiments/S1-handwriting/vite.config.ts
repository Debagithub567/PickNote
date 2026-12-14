import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
export default defineConfig({
  preview: { host: "127.0.0.1", port: 5175, strictPort: true },
  plugins: [
    {
      name: "s1-offline",
      generateBundle(_, bundle) {
        const assets = [
          "/",
          "/lecture.svg",
          ...Object.keys(bundle).map((p) => "/" + p),
        ];
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `const CACHE='picknote-s1-${Date.now()}'; const ASSETS=${JSON.stringify(assets)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('picknote-s1-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===self.location.origin)e.respondWith(caches.match(e.request,{ignoreVary:true}).then(r=>r||fetch(e.request)));});`,
        });
      },
    },
  ],
  server: {
    host: process.env.DEV_HOST ?? "127.0.0.1",
    port: Number(process.env.S1_PORT ?? 5174),
    strictPort: true,
    https:
      process.env.CERT_FILE && process.env.KEY_FILE
        ? {
            cert: readFileSync(process.env.CERT_FILE),
            key: readFileSync(process.env.KEY_FILE),
          }
        : undefined,
  },
});
