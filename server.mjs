import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = await realpath(fileURLToPath(new URL("./public/", import.meta.url)));
const port = Number(process.argv[2] ?? 8080);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
};

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1] && Number(match[2]) === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[2] && match[1] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start < size && end >= start ? { start, end } : null;
}

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let file, size;
  try {
    const url = new URL(req.url, "http://localhost");
    const path = decodeURIComponent(url.pathname);
    const candidate = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (!candidate.startsWith(root + sep)) throw new Error("Outside public");
    file = await realpath(candidate);
    if (!file.startsWith(root + sep)) throw new Error("Outside public");
    const info = await stat(file);
    if (!info.isFile()) throw new Error("Not a file");
    size = info.size;
  } catch {
    res.writeHead(404).end();
    return;
  }
  const range = req.headers.range ? byteRange(req.headers.range, size) : null;
  if (req.headers.range && !range) {
    res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
    return;
  }
  const headers = {
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
    "Content-Type": types[extname(file)] || "application/octet-stream",
    "Content-Length": range ? range.end - range.start + 1 : size,
  };
  if (range) headers["Content-Range"] = "bytes " + range.start + "-" + range.end + "/" + size;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === "HEAD" || !size) {
    res.end();
    return;
  }
  const stream = createReadStream(file, range || undefined);
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});

server.listen(port, "127.0.0.1", () => {
  console.log("http://127.0.0.1:" + server.address().port + "/");
});
