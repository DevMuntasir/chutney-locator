import http from 'node:http';
import { readFileSync } from 'node:fs';
import app from './worker/index.js';
// Read only the documented local settings. Never log or return credentials.
let cfg = {};
try {
  for (const line of readFileSync(new URL('./.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(GOOGLE_PLACES_CACHE_ENABLED|GOOGLE_MAPS_KEY|PORT|SUPABASE_URL|SUPABASE_SECRET_KEY)\s*=\s*(.*?)\s*$/);
    if (m) cfg[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { if (e.code !== 'ENOENT') throw e; }
const port = Number(process.env.PORT || cfg.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const env = Object.fromEntries(['GOOGLE_PLACES_CACHE_ENABLED','GOOGLE_MAPS_KEY','SUPABASE_URL','SUPABASE_SECRET_KEY'].map(key => [key, process.env[key] || cfg[key] || '']));
const server = http.createServer(async (req, res) => {
  try {
    const chunks = []; let length = 0;
    for await (const c of req) {
      length += c.length;
      if (length > 3200000) { res.writeHead(413);res.end('Request too large');return; }
      chunks.push(c);
    }
    const origin = `http://127.0.0.1:${port}`;
    const host = req.headers.host;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) { res.writeHead(403);res.end('Invalid host');return; }
    const base = `http://${host}`;
    const url = new URL(req.url, base);
    if (url.origin !== base) { res.writeHead(403);res.end('Invalid URL');return; }
    const options = { method: req.method, headers: req.headers };
    if (!['GET','HEAD'].includes(req.method)) options.body = Buffer.concat(chunks);
    const result = await app.fetch(new Request(url, options), env);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch { res.writeHead(500, {'content-type':'text/plain'});res.end('Request failed'); }
});
server.listen(port,'127.0.0.1',()=>console.log(`ChutneyAds Location Review: http://localhost:${port}`));
