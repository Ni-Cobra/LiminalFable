// Tiny static server (ES modules and workers need http://, not file://).  node serve.mjs [--debug] [port]
// --debug turns on the debug tools in the page (src/devtools.js: M x-ray, C noclip, V clean view, arrows change level).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
const debug = args.includes('--debug');
const port = +(args.find((a) => /^\d+$/.test(a)) || process.env.PORT || 5173);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) throw new Error('outside root');
    let data = await readFile(file);
    if (debug && extname(file) === '.html') data = data.toString().replace('</head>', '<script>window.__DEVTOOLS = true;</script>\n</head>');
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch (e) {
    res.writeHead(404); res.end('not found');
  }
}).listen(port, () => console.log(`open http://localhost:${port}` + (debug ? '  (debug tools: M x-ray, C noclip, V clean view, \u2190/\u2192 level)' : '')));
