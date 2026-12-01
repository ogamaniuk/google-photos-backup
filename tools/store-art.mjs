// Store graphics from extension/icons/icon.svg, rendered with headless Edge:
//   docs/store/promo-440x280.png  (Chrome Web Store small promo tile)
//   docs/store/logo-300x300.png   (Microsoft Edge Add-ons store logo)
// Usage: node tools/store-art.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'extension', 'icons', 'icon.svg'), 'utf8');
const out = path.join(root, 'docs', 'store');
fs.mkdirSync(out, { recursive: true });
const edge = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'store-art-'));

const pages = {
  'promo-440x280.png': [440, 280, `
    <div style="width:440px;height:280px;box-sizing:border-box;padding:34px 30px;display:flex;align-items:center;gap:22px;
      background:linear-gradient(135deg,#f4f8ff 0%,#dde9fb 100%);font-family:'Segoe UI',system-ui,sans-serif;color:#16181d">
      <div style="width:112px;height:112px;flex:none">${svg.replace('<svg ', '<svg width="112" height="112" ')}</div>
      <div>
        <div style="font-size:30px;font-weight:700;letter-spacing:-0.02em;line-height:1.1">Photos Backup</div>
        <div style="font-size:16px;margin-top:10px;line-height:1.35;color:#3c4350">Your whole Google Photos library, original files, to your own S3, Azure or R2.</div>
        <div style="font-size:13.5px;margin-top:12px;font-weight:600;color:#1557c0">Your keys · no middleman · open source</div>
      </div>
    </div>`],
  'logo-300x300.png': [300, 300, `<div style="width:300px;height:300px">${svg.replace('<svg ', '<svg width="300" height="300" ')}</div>`],
};

for (const [name, [w, h, body]] of Object.entries(pages)) {
  const html = path.join(tmp, name + '.html');
  fs.writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style></head><body>${body}</body></html>`);
  const file = path.join(out, name);
  execFileSync(edge, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--user-data-dir=${path.join(tmp, 'profile')}`, '--default-background-color=00000000',
    `--window-size=${w},${h}`, `--screenshot=${file}`, 'file:///' + html.replace(/\\/g, '/'),
  ], { stdio: 'ignore' });
  console.log(file);
}
fs.rmSync(tmp, { recursive: true, force: true });
