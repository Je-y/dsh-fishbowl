// 生成按需下载的素材包（tar.gz）和包根目录的 packs.json 清单。
// 用法：node scripts/build-packs.mjs [--out <目录>] [--base <下载 URL 前缀>]
// 产物：5 个 .tar.gz（默认放 ../../../大肥鱼-开屏与壁纸/发布/素材包-<version>/）+ packs.json。
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createGzip } from 'node:zlib';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version || '0.0.0';
const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };
const OUT = resolve(arg('--out') || join(ROOT, '..', '..', '大肥鱼-开屏与壁纸', '发布', `素材包-${VERSION}`));
const BASE = arg('--base') || `https://github.com/Je-y/dsh-fishbowl/releases/download/v${VERSION}`;
// 轻量素材源（4 Mbps）：默认放 workspace/_tmp/lite-<version>/，结构同 assets/segments、assets/gallery、media。
const LITE_SRC = resolve(arg('--lite-src') || join(ROOT, '..', '..', '_tmp', `lite-${VERSION}`));
const HAS_LITE = existsSync(LITE_SRC);

const isFile = (name) => !name.startsWith('.');
const PACK_DEFS = [
  {
    id: 'segments-dark', name: '深色壁纸包',
    desc: '深色主题的全部壁纸片段：待机、睡觉、离开/回来、偷看、零食、手机展示、看书和玩掌机。',
    sources: [{ dir: 'assets/segments', dest: 'segments', filter: (n) => n.endsWith('.mp4') && !n.endsWith('-w.mp4') }],
  },
  {
    id: 'segments-light', name: '浅色壁纸包',
    desc: '浅色主题（白底）的全部 -w 片段；用浅色壁纸时下载。',
    sources: [{ dir: 'assets/segments', dest: 'segments', filter: (n) => n.endsWith('-w.mp4') }],
  },
  {
    id: 'segments-dark-lite', name: '深色壁纸包 · 轻量', lite: true,
    desc: '深色主题全部片段的轻量版（4 Mbps，约省一半空间）；画质略降、更省磁盘/带宽。',
    sources: [{ dir: 'assets/segments', dest: 'segments', filter: (n) => n.endsWith('.mp4') && !n.endsWith('-w.mp4') }],
  },
  {
    id: 'segments-light-lite', name: '浅色壁纸包 · 轻量', lite: true,
    desc: '浅色主题全部 -w 片段的轻量版（4 Mbps，约省一半空间）；用浅色壁纸时下载。',
    sources: [{ dir: 'assets/segments', dest: 'segments', filter: (n) => n.endsWith('-w.mp4') }],
  },
  {
    id: 'splash', name: '开屏动画包',
    desc: '启动时的开屏动画视频（V1–V5、枕头深夜版、小绿龙串台）和静帧图。',
    sources: [{ dir: 'media', dest: 'splash', filter: isFile }],
  },
  {
    id: 'splash-lite', name: '开屏动画包 · 轻量', lite: true,
    desc: '开屏动画视频的轻量版（4 Mbps）。',
    sources: [{ dir: 'media', dest: 'splash', filter: isFile }],
  },
  {
    id: 'fonts', name: '字体包',
    desc: '小赖手写体（灵感/开屏）和 Noto Sans SC / Inter（手机界面）；不装则回退到系统字体。',
    sources: [{ dir: 'assets/fonts', dest: 'fonts', filter: isFile }],
  },
  {
    id: 'gallery', name: '内置图库包',
    desc: '内置的两张大肥鱼壁纸（深色 / 浅色）。下载后会自动出现在图库里，不装也可以导入自己的视频。',
    sources: [{ dir: 'assets/gallery', dest: 'media', filter: isFile }],
  },
  {
    id: 'gallery-lite', name: '内置图库包 · 轻量', lite: true,
    desc: '内置两张壁纸的轻量版（4 Mbps，约省一半空间）。',
    sources: [{ dir: 'assets/gallery', dest: 'media', filter: isFile }],
  },
];

function writeString(buf, text, offset, length) {
  const bytes = Buffer.from(String(text), 'utf8').subarray(0, length);
  bytes.copy(buf, offset);
  return bytes.length;
}
function tarHeader(name, size, mode = 0o644) {
  if (Buffer.byteLength(name) > 100) throw new Error(`tar 路径太长：${name}`);
  const h = Buffer.alloc(512, 0);
  writeString(h, name, 0, 100);
  writeString(h, `${mode.toString(8).padStart(7, '0')}\0`, 100, 8);
  writeString(h, '0000000\0', 108, 8);
  writeString(h, '0000000\0', 116, 8);
  writeString(h, `${size.toString(8).padStart(11, '0')}\0`, 124, 12);
  writeString(h, '00000000000\0', 136, 12);
  h.fill(0x20, 148, 156);
  h[156] = 0x30;              // typeflag '0'
  writeString(h, 'ustar\0', 257, 6);
  writeString(h, '00', 263, 2);
  let sum = 0;
  for (const b of h) sum += b;
  writeString(h, `${sum.toString(8).padStart(6, '0')}\0 `, 148, 8);
  return h;
}

async function* tarChunks(entries) {
  for (const entry of entries) {
    yield tarHeader(entry.name, entry.size);
    for await (const chunk of createReadStream(entry.src)) yield chunk;
    const pad = (512 - (entry.size % 512)) % 512;
    if (pad) yield Buffer.alloc(pad, 0);
  }
  yield Buffer.alloc(1024, 0);
}

async function collectFiles(def) {
  const entries = [];
  const baseRoot = def.lite ? LITE_SRC : ROOT;
  for (const src of def.sources) {
    const dir = join(baseRoot, src.dir);
    let names = [];
    try { names = await readdir(dir); } catch { names = []; }
    names = names.filter(src.filter).sort();
    for (const name of names) {
      const full = join(dir, name);
      const info = await stat(full).catch(() => null);
      if (!info || !info.isFile()) continue;
      entries.push({ src: full, name: `${src.dest}/${name}`, size: info.size, sha256: await sha256File(full) });
    }
  }
  return entries;
}

async function sha256File(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

await mkdir(OUT, { recursive: true });
const manifest = {
  plugin: VERSION,
  baseUrl: BASE.replace(/\/+$/, ''),
  packs: [],
};
console.log(`packs -> ${OUT}`);
for (const def of PACK_DEFS) {
  if (def.lite && !HAS_LITE) { console.warn(`未找到轻量素材目录，跳过：${def.id}（${LITE_SRC}）`); continue; }
  const entries = await collectFiles(def);
  if (!entries.length) { console.warn(`跳过空包：${def.id}`); continue; }
  const file = `dsh-fishbowl-${def.id}-${VERSION}.tar.gz`;
  const outPath = join(OUT, file);
  const tmpPath = outPath + '.tmp';
  await pipeline(Readable.from(tarChunks(entries)), createGzip({ level: 1 }), createWriteStream(tmpPath));
  // 写完后用唯一名字落盘，避免中途失败留下一个看起来完整的包
  const { rename } = await import('node:fs/promises');
  await rename(tmpPath, outPath);
  const info = await stat(outPath);
  const sha256 = await sha256File(outPath);
  manifest.packs.push({
    id: def.id,
    name: def.name,
    desc: def.desc,
    file,
    size: info.size,
    sha256,
    files: entries.map((e) => ({ path: e.name, size: e.size, sha256: e.sha256 })),
  });
  console.log(`  ${def.id.padEnd(16)} ${(info.size / 1048576).toFixed(1).padStart(7)} MB  ${entries.length} files  ${sha256.slice(0, 12)}…`);
}
await writeFile(join(ROOT, 'packs.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`manifest -> ${join(ROOT, 'packs.json')}`);
