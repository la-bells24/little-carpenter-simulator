import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const engine = { chromium, firefox, webkit }[process.env.ENGINE || 'chromium'];
if (!engine) throw Error('Set ENGINE to chromium, firefox or webkit');
export const mobile = engine !== firefox;

const type = {
  '.html': 'text/html',
  '.webmanifest': 'application/manifest+json',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};
const base = '/little-carpenter-simulator/';
const root = fileURLToPath(new URL('../', import.meta.url));
export async function launch() {
  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (!pathname.startsWith(base)) throw Error();
      const path = resolve(root, pathname.slice(base.length) || 'index.html');
      if (!path.startsWith(root) || !type[extname(path)]) throw Error();
      const data = await readFile(path);
      res.writeHead(200, { 'Content-Type': type[extname(path)] });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  if (!process.env.URL) await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = process.env.URL || 'http://127.0.0.1:' + server.address().port + base;
  const browser = await engine.launch({
    executablePath: engine === chromium ? process.env.CHROMIUM_PATH || undefined : undefined,
  });
  return {
    browser,
    url,
    async close() {
      await browser.close();
      server.close();
    },
  };
}
