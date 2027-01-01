/** Serves web/out like Firebase Hosting does (clean addresses, 404 page). For tests and local checks. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
const root = path.join(import.meta.dirname, '../web/out'), TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
createServer((req, res) => {
  const file = path.join(root, path.normalize(decodeURIComponent(new URL(req.url!, 'http://x').pathname)));
  const hit = [file, `${file}.html`, path.join(file, 'index.html')].find((f) => f.startsWith(root) && existsSync(f) && statSync(f).isFile());
  const send = hit ?? path.join(root, '404.html');
  res.writeHead(hit ? 200 : 404, { 'content-type': TYPES[path.extname(send)] ?? 'application/octet-stream' }).end(readFileSync(send));
}).listen(Number(process.argv[2] ?? 3000), '127.0.0.1');
