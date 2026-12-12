// Tiny local server for the 3D scene preview (no dependencies, no build step).
// It serves the repo's files, strips the types from .ts files on the fly so the browser can load the scene
// modules directly, and receives the screenshots the preview page renders.
//
//   node scripts/map3d/serve.ts [--port 5180]     then open http://localhost:5180/  (drag = orbit, wheel = zoom)
//
// URL params of the page: ?hour=13&only=nib-350,nib-053&merge=0
import fs from "node:fs";
import http from "node:http";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");
const PUBLIC = path.join(ROOT, "apps/web/public");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".ts": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".bin": "application/octet-stream",
};

export interface ServerOpts {
  port?: number;
  /** Folder for the files the page posts to /__shot. */
  outDir?: string;
  /** Served at /__job (the list of shots to render). */
  job?: unknown;
  onShot?: (name: string, file: string) => void;
  onLog?: (line: string) => void;
  onDone?: (report: unknown) => void;
}

const inside = (base: string, file: string) => { const rel = path.relative(base, file); return !rel.startsWith("..") && !path.isAbsolute(rel); };

export function startServer(o: ServerOpts = {}): Promise<{ port: number; close: () => void }> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const send = (code: number, body: string | Buffer, type = "text/plain; charset=utf-8") => {
      res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
      res.end(body);
    };
    const body = (cb: (b: Buffer) => void) => { const parts: Buffer[] = []; req.on("data", (c) => parts.push(c)); req.on("end", () => cb(Buffer.concat(parts))); };
    try {
      if (req.method === "POST") {
        if (url.pathname === "/__shot") {
          const name = path.basename(url.searchParams.get("name") ?? "shot.png");
          return body((b) => {
            const dir = o.outDir ?? path.join(ROOT, ".map3d-shots");
            fs.mkdirSync(dir, { recursive: true });
            const file = path.join(dir, name);
            fs.writeFileSync(file, b);
            o.onShot?.(name, file);
            send(200, "ok");
          });
        }
        if (url.pathname === "/__log") return body((b) => { o.onLog?.(b.toString("utf8")); send(200, "ok"); });
        if (url.pathname === "/__done") return body((b) => { let r: unknown = null; try { r = JSON.parse(b.toString("utf8")); } catch { /* no report */ } send(200, "ok"); o.onDone?.(r); });
        return send(404, "not found");
      }
      if (url.pathname === "/__job") return send(200, JSON.stringify(o.job ?? null), TYPES[".json"]);
      let p = decodeURIComponent(url.pathname);
      if (p === "/") p = "/scripts/map3d/preview/index.html";
      // The app's public files keep their URLs (/map/festival-scene.json, /map/logos/...).
      let file = path.join(ROOT, p);
      const pub = path.join(PUBLIC, p);
      if (inside(PUBLIC, pub) && fs.existsSync(pub) && fs.statSync(pub).isFile()) file = pub;
      if (!inside(ROOT, file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(404, `not found: ${p}`);
      const ext = path.extname(file).toLowerCase();
      if (ext === ".ts") {
        try {
          return send(200, stripTypeScriptTypes(fs.readFileSync(file, "utf8"), { mode: "strip" }), TYPES[".ts"]);
        } catch (e) {
          const msg = `${p}: ${(e as Error).message}`;
          o.onLog?.(`[ts] ${msg}`);
          return send(200, `throw new Error(${JSON.stringify(msg)});`, TYPES[".ts"]);
        }
      }
      send(200, fs.readFileSync(file), TYPES[ext] ?? "application/octet-stream");
    } catch (e) {
      send(500, String(e));
    }
  });
  return new Promise((resolve) => {
    server.listen(o.port ?? 0, "127.0.0.1", () => {
      const a = server.address();
      resolve({ port: typeof a === "object" && a ? a.port : 0, close: () => { server.closeAllConnections(); server.close(); } });
    });
  });
}

if (path.resolve(process.argv[1] ?? "") === import.meta.filename) {
  const at = process.argv.indexOf("--port");
  const { port } = await startServer({ port: at > 0 ? Number(process.argv[at + 1]) : 5180, onLog: (l) => console.log(l) });
  console.log(`Previzualizare 3D: http://localhost:${port}/   (Ctrl+C pentru oprire)`);
}
