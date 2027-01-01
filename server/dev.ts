/** Runs the server on this computer, for the live test and local work. */
import { createServer } from 'node:http';
import { connect } from './src/firebase';
import { handle } from './src/handler';
createServer(async (req, res) => {
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks), method = req.method!;
  const r = await handle(new Request(`http://${req.headers.host}${req.url}`, { method, headers: req.headers as Record<string, string>, ...(method === 'GET' || method === 'HEAD' ? {} : { body }) }), connect());
  const headers: Record<string, string> = {}; r.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(method === 'GET' ? 200 : r.status, headers).end(Buffer.from(await r.arrayBuffer()));
}).listen(Number(process.argv[2] ?? 3201), '127.0.0.1');
