// Render extension/icons/icon.svg to icon-16/32/48/128.png with headless Edge
// (transparent background). Usage: node tools/icons.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'extension', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
const edge = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icons-'));

for (const size of [16, 32, 48, 128]) {
  const html = path.join(tmp, `i${size}.html`);
  fs.writeFileSync(html, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
  const out = path.join(dir, `icon-${size}.png`);
  execFileSync(edge, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--user-data-dir=${path.join(tmp, 'profile')}`,
    '--default-background-color=00000000', `--window-size=${size},${size}`,
    `--screenshot=${out}`, 'file:///' + html.replace(/\\/g, '/'),
  ], { stdio: 'ignore' });
  console.log(out, fs.statSync(out).size, 'bytes');
}
fs.rmSync(tmp, { recursive: true, force: true });
