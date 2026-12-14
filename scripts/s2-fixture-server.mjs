import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("experiments/S2-youtube-capture/.fixtures");
const html = `<!doctype html><html><head><title>Fixture lecture - YouTube</title><style>body{font:16px system-ui;margin:20px;background:#eee}#movie_player{position:relative;width:640px;height:400px;background:#222}video{width:100%;height:100%;object-fit:contain}.caption{position:absolute;top:190px;left:280px;background:#ff00ff;color:white;padding:12px;pointer-events:none}#movie_player:fullscreen{width:100vw;height:100vh}.theatre{width:900px!important;height:550px!important}</style></head><body><h1>Controlled lecture fixture</h1><div id="movie_player" class="html5-video-player"><video class="html5-main-video" muted preload="auto" playsinline src="/360p.webm"></video><div class="caption">DOM caption</div></div><p>Local fixture, not YouTube.</p></body></html>`;
const servers = [];
for (const port of [5180, 5181]) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/watch") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(html);
      return;
    }
    if (!/^\/(360p|1080p|2160p)\.webm$/.test(url.pathname)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const file = resolve(dir, url.pathname.slice(1));
    let size;
    try {
      size = statSync(file).size;
    } catch {
      res.writeHead(404);
      res.end();
      return;
    }
    const headers = {
      "content-type": "video/webm",
      "accept-ranges": "bytes",
      "cache-control": "no-store",
    };
    if (url.searchParams.has("cors"))
      headers["access-control-allow-origin"] = "http://127.0.0.1:5180";
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (match) {
      const start = Number(match[1]),
        end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416);
        res.end();
        return;
      }
      res.writeHead(206, {
        ...headers,
        "content-range": `bytes ${start}-${end}/${size}`,
        "content-length": end - start + 1,
      });
      createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { ...headers, "content-length": size });
      createReadStream(file).pipe(res);
    }
  });
  server.listen(port, "127.0.0.1", () =>
    console.log(`S2 fixture server: http://127.0.0.1:${port}`),
  );
  servers.push(server);
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const s of servers) s.close();
  });
