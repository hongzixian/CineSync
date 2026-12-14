import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const source = path.join(root, 'node_modules', 'hls.js', 'dist', 'hls.min.js');
const targetDir = path.join(root, 'public', 'vendor');
const target = path.join(targetDir, 'hls.min.js');

if (!fs.existsSync(source)) {
  console.error('[vendor] 找不到 hls.js，请先执行 npm install');
  process.exit(1);
}
fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, target);
const size = (fs.statSync(target).size / 1024).toFixed(0);
console.log(`[vendor] hls.js -> public/vendor/hls.min.js (${size} KB)`);
