/**
 * dsh-wallpaper —— 宿主半身。
 *
 * 只做三件事：
 *   1. 把本地视频存在 `$DSH_HOME/wallpaper/media/`，元数据记在 `state.json`；
 *   2. 用一条 `/api/wallpaper/*` 前缀路由给浏览器递列表、配置和视频本体；
 *   3. 支持 HTTP Range，让 `<video>` 能拖动、能 seek、不必整段下载。
 *
 * 为什么不让浏览器直接读文件：Web GUI 是网页，没有本地文件权限。所以"导入"
 * 只能是浏览器把字节 POST 上来，这里落盘 —— 与 CodexPage 的做法一致。
 *
 * 为什么前缀比内核 `/api` 长是安全的：webServer 按最长前缀分发，这些请求不会
 * 经过内核准入，所以每个请求都要自己过一遍同源/loopback 栅栏（见 `rejectionFor`）。
 *
 * @module index.js
 */

import { createReadStream, existsSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { appendFile, copyFile, mkdir, readFile, writeFile, readdir, stat, rename, rm, open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';

const PREFIX = '/api/wallpaper';
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const MAX_UPLOAD = 512 * 1024 * 1024;
const MAX_JSON = 64 * 1024;
const LOOPBACK = new Set(['127.0.0.1', '[::1]', '::1', 'localhost']);

/** 与 client.js 的 DEFAULTS 必须一致。 */
const DEFAULTS = {
  enabled: true,
  activeId: null,
  opacity: 1,
  dim: 0.35,
  blur: 0,
  fit: 'cover',
  rate: 1,
  chrome: true,
  states: true,
  items: [],
};

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
const rootDir = () => {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
};
const mediaDir = () => join(rootDir(), 'media');
const statePath = () => join(rootDir(), 'state.json');
const statePathFor = (root) => join(root, 'state.json');
// 包根目录（assets/ 就在它下面）
const HERE = dirname(fileURLToPath(import.meta.url));

/** 历代官方素材的 [字节数, sha256]：用来分清「旧版官方文件」和「用户自己换的」。 */
async function officialFiles(assets) {
  try { return JSON.parse(await readFile(join(assets, 'official.json'), 'utf8')).files || {}; } catch { return {}; }
}

/** 先拷到临时文件再改名：中途断电 / 退出不会留下半截视频。 */
async function copyAtomic(from, to) {
  const tmp = `${to}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  try { await copyFile(from, tmp); await rename(tmp, to); } catch (e) { await rm(tmp, { force: true }).catch(() => {}); throw e; }
}

/** 短的那个是不是长的那个的开头一截（上次没拷完留下的残片）。 */
async function isPrefixOf(shortPath, shortSize, longPath) {
  const [x, y] = await Promise.all([open(shortPath, 'r'), open(longPath, 'r')]);
  try {
    const A = Buffer.alloc(1 << 20), B = Buffer.alloc(1 << 20);
    for (let at = 0; at < shortSize;) {
      const n = Math.min(A.length, shortSize - at);
      const [r1, r2] = await Promise.all([x.read(A, 0, n, at), y.read(B, 0, n, at)]);
      if (!r1.bytesRead || r1.bytesRead !== r2.bytesRead || A.compare(B, 0, r2.bytesRead, 0, r1.bytesRead) !== 0) return false;
      at += r1.bytesRead;
    }
    return true;
  } finally { await x.close().catch(() => {}); await y.close().catch(() => {}); }
}

/**
 * 把包里自带的素材同步到数据目录：
 *   · 缺的补上；
 *   · 和某个旧官方版一模一样的，换成这一版（原版 ⇄ 轻量版互换、升级都靠它）；
 *   · 只拷了一半的残片，重拷；
 *   · 其余一律当作用户自己换的，不动。
 * 图库视频只在第一次运行时补：用户删掉的自带壁纸不会自己长回来。
 * 大小一致就不算哈希，平时启动只做 stat。
 */
export async function seedAssets({ root = rootDir(), assets = join(HERE, 'assets'), log = () => {} } = {}) {
  const stateSrc = join(assets, 'state.json');
  const firstRun = !existsSync(statePathFor(root)) && !existsSync(statePathFor(root) + '.bak');
  await mkdir(root, { recursive: true });   // 核心包没有 segments/gallery 目录时，先保证数据根目录存在
  const known = await officialFiles(assets);
  let copied = 0;
  const renewed = new Set();

  const sync = async (kind, to, addMissing) => {
    const from = join(assets, kind);
    let names = [];
    try { names = await readdir(from); } catch { return; }
    await mkdir(to, { recursive: true });
    for (const name of names) {
      const src = join(from, name), dst = join(to, name);
      try {
        const want = (await stat(src)).size;
        const have = await stat(dst).then((s) => s.size, () => -1);
        if (have < 0) {
          if (!addMissing) continue;
          await copyAtomic(src, dst); copied += 1; continue;
        }
        if (have === want) continue;
        const sameSize = (known[`${kind}/${name}`] || []).filter((k) => k[0] === have);
        let old = false;
        if (sameSize.length) { const h = await hashFile(dst); old = sameSize.some((k) => k[1] === h); }
        else if (have < want) old = await isPrefixOf(dst, have, src);
        if (!old) continue;
        await copyAtomic(src, dst); copied += 1; renewed.add(name);
      } catch (e) {
        log(`素材同步失败 ${name}: ${e?.message || e}`);
      }
    }
  };

  let galleryNames = [];
  try { galleryNames = await readdir(join(assets, 'gallery')); } catch { galleryNames = []; }
  await sync('segments', join(root, 'segments'), true);
  await sync('gallery', join(root, 'media'), firstRun);
  if (firstRun && existsSync(stateSrc)) {
    try {
      if (galleryNames.some((n) => /\.(mp4|webm|mov|m4v)$/i.test(n))) {
        // 包里还带图库：沿用旧的首次启动状态（开发源码/旧完整包）。
        await copyAtomic(stateSrc, statePathFor(root));
      } else {
        // 按需下载版核心包不带图库：首次启动给一个空图库 + 先不启用片段，
        // 用户下载「内置图库包」/导入自己的视频后再显示；片段由深/浅壁纸包提供。
        const raw = JSON.parse(await readFile(stateSrc, 'utf8'));
        const bare = { ...raw, activeId: null, items: [], states: false };
        const tmp = `${statePathFor(root)}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
        await writeFile(tmp, JSON.stringify(bare, null, 2), 'utf8');
        await rename(tmp, statePathFor(root));
      }
      copied += 1;
    } catch { /* ignore */ }
  }
  if (copied > 0) log(`同步 ${copied} 个自带素材到 ${root}${renewed.size ? `（其中 ${renewed.size} 个是旧版换新）` : ''}`);
  return copied;
}

// 每次启动只同步一遍；同时进来的请求共用同一个 Promise，不会两边一起拷同一个文件。
let seeding = null, seededRoot = '';
async function ensureDirs() {
  const root = rootDir();
  if (!seeding || seededRoot !== root || !existsSync(statePath())) {
    if (!seeding || seededRoot !== root || seeding.done) {
      seededRoot = root;
      const p = seedAssets({ root, log: seedLog }).catch(() => 0).finally(() => { p.done = true; });
      seeding = p;
    }
  }
  await seeding;
  await mkdir(mediaDir(), { recursive: true });
}
let seedLog = () => {};

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function saneItems(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const id = typeof raw.id === 'string' ? raw.id : '';
    const file = typeof raw.file === 'string' ? raw.file : '';
    if (!/^[0-9a-f]{8,64}$/i.test(id) || seen.has(id)) continue;
    if (!/^[0-9a-f]{8,64}\.(mp4|webm|mov|m4v)$/i.test(file)) continue;
    seen.add(id);
    out.push({
      id,
      file,
      name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.slice(0, 120) : file,
      size: Number.isFinite(Number(raw.size)) ? Math.max(0, Math.floor(Number(raw.size))) : 0,
      addedAt: typeof raw.addedAt === 'string' ? raw.addedAt : null,
      sha256: typeof raw.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(raw.sha256) ? raw.sha256.toLowerCase() : null,
      // 描述也一起带出去：客户端优先读它，没有才回退到按名字猜（以前这里没放行，写进 state 也被丢掉）
      ...(typeof raw.desc === 'string' && raw.desc.trim() !== '' ? { desc: raw.desc.slice(0, 200) } : {}),
    });
  }
  return out;
}

async function bundledGalleryMeta() {
  try {
    const raw = JSON.parse(await readFile(join(HERE, 'assets', 'state.json'), 'utf8'));
    const map = new Map();
    for (const it of raw.items || []) {
      if (it && typeof it.id === 'string') map.set(it.id.toLowerCase(), it);
    }
    return map;
  } catch { return new Map(); }
}

/** 旧数据里自带图库的名字可能是 UUID 文件名；读的时候用包里的元数据补回「大肥鱼 · 浅色 / 深色」等名字和描述。 */
function enrichGalleryItems(items, bundled) {
  if (!bundled || !bundled.size) return items;
  return items.map((it) => {
    const meta = bundled.get(String(it.id || '').toLowerCase());
    if (!meta) return it;
    const weakName = !it.name || it.name === it.file || it.name === it.id || /^[0-9a-f-]{8,}\.(mp4|webm|mov|m4v)$/i.test(it.name);
    const out = { ...it };
    if (weakName && typeof meta.name === 'string' && meta.name.trim()) out.name = meta.name.slice(0, 120);
    if (!out.desc && typeof meta.desc === 'string' && meta.desc.trim()) out.desc = meta.desc.slice(0, 200);
    if (Number(meta.size) > 0) { out.size = Number(meta.size); out.sha256 = null; }   // 自带视频会随版本换新，旧哈希不作数
    if (!out.sha256 && typeof meta.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(meta.sha256)) out.sha256 = meta.sha256.toLowerCase();
    return out;
  });
}

async function readStateRaw() {
  let text;
  try { text = await readFile(statePath(), 'utf8'); } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
    const raw = JSON.parse(await readFile(statePath() + '.bak', 'utf8'));
    try { await copyAtomic(statePath() + '.bak', statePath()); } catch { /* ignore */ }
    return raw;
  }
  try { return JSON.parse(text); } catch {
    // 配置坏了：留底，再用上一份好的；都没有才回默认值
    try { await rename(statePath(), `${statePath()}.corrupt-${Date.now()}`); } catch { /* ignore */ }
    const raw = JSON.parse(await readFile(statePath() + '.bak', 'utf8'));
    try { await copyAtomic(statePath() + '.bak', statePath()); } catch { /* ignore */ }
    return raw;
  }
}

async function readState() {
  try {
    await ensureDirs();   // 先等素材就位：首次运行时抢先读，会得到「没有壁纸」，页面就把壁纸层藏起来了
    const raw = await readStateRaw();
    const state = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
    // 图库以运行时 media/ 里的真实文件为准：导入、装图库包或手动复制素材后，
    // state.json 可能还没有对应条目；只读 state 会让列表能看到但播放/选中/删除找不到。
    try {
      state.items = await listItems({ ...state, items: saneItems(state.items) });
    } catch {
      state.items = enrichGalleryItems(saneItems(state.items), await bundledGalleryMeta());
    }
    if (!state.activeId && state.items.length > 0) state.activeId = state.items[0].id;
    state.enabled = state.enabled !== false;
    state.chrome = state.chrome !== false;
    state.opacity = clamp(state.opacity, 0.05, 1, 1);
    state.dim = clamp(state.dim, 0, 1, 0.35);
    state.blur = clamp(state.blur, 0, 40, 0);
    state.rate = clamp(state.rate, 0.25, 2, 1);
    state.fit = state.fit === 'contain' ? 'contain' : 'cover';
    if (!state.items.some((it) => it.id === state.activeId)) state.activeId = null;
    return state;
  } catch {
    return { ...DEFAULTS, items: [] };
  }
}

// 所有「读 state → 改 → 写」串行，避免快速拖动滑杆 / 双窗口互相覆盖；临时名带随机后缀。
let stateWriteChain = Promise.resolve();
export function withStateLock(fn) {
  const next = stateWriteChain.then(fn, fn);
  stateWriteChain = next.catch(() => {});
  return next;
}

async function writeState(state) {
  await ensureDirs();
  const tmp = `${statePath()}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  if (!Array.isArray(state.items) || state.items.length === 0) {
    try {
      state.items = await listItems({ items: [] });
    } catch { /* ignore */ }
  }
  await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await rename(tmp, statePath());
  try { await copyFile(statePath(), statePath() + '.bak'); } catch { /* ignore */ }
}

/** 磁盘上的真实文件 → 元数据列表（以磁盘为准，state.json 只补充名字）。 */
async function listItems(state) {
  await ensureDirs();
  const files = await readdir(mediaDir()).catch(() => []);
  const byFile = new Map(state.items.map((it) => [it.file, it]));
  const items = [];
  for (const file of files) {
    const ext = extname(file).toLowerCase();
    const id = file.slice(0, file.length - ext.length);
    if (!VIDEO_EXT.has(ext) || !/^[0-9a-f]{8,64}$/i.test(id)) continue;
    const meta = byFile.get(file);
    let size = meta?.size ?? 0;
    try {
      size = (await stat(join(mediaDir(), file))).size;
    } catch {
      continue;
    }
    items.push({
      id,
      file,
      name: meta?.name ?? file,
      size,
      addedAt: meta?.addedAt ?? null,
      sha256: meta?.sha256 ?? null,
      ...(typeof meta?.desc === 'string' && meta.desc.trim() ? { desc: meta.desc.slice(0, 200) } : {}),
    });
  }
  // 已有自定义壁纸的人再装内置图库包时，新扫出的文件也要补回「大肥鱼 · 深色/浅色」名称。
  return enrichGalleryItems(items, await bundledGalleryMeta());
}

/** 读文件算 SHA-256（旧条目没有哈希时补一次）。 */
function hashFile(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(path);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/** 把文件流安全接到响应：读取出错或客户端中断都不能变成未处理异常；pipeline 会负责销毁两端。 */
function pipeToResponse(stream, res, onError) {
  pipeline(stream, res).catch((error) => {
    // 切片段、拖进度时浏览器会主动断开，这是正常情况，不记日志
    if (error?.code !== 'ERR_STREAM_PREMATURE_CLOSE') try { onError?.(error); } catch { /* ignore */ }
    try { if (!res.destroyed) res.destroy(); } catch { /* ignore */ }
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

/** 轻量访问日志：出问题时看"浏览器到底有没有来要视频"。追加写、排队写；超过 200 KB 只留后一半。 */
let accessChain = Promise.resolve();
function appendAccess(line) {
  accessChain = accessChain.then(async () => {
    const path = join(rootDir(), 'access.log');
    await appendFile(path, `${new Date().toISOString()} ${line}\n`, 'utf8');
    if ((await stat(path)).size > 200 * 1024) {
      const old = await readFile(path, 'utf8');
      await writeFile(path, old.slice(-100 * 1024), 'utf8');
    }
  }).catch(() => { /* 记日志失败不影响接口 */ });
}

function authority(value, fallbackScheme) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  let url;
  try {
    url = new URL(value.includes('://') ? value.trim() : `${fallbackScheme ?? 'http'}://${value.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const port = url.port === '' ? (url.protocol === 'https:' ? '443' : '80') : url.port;
  return { scheme: url.protocol.slice(0, -1), hostname: url.hostname.toLowerCase(), port };
}

/** 内核准入的复刻：loopback + 不跨站 + Origin/Referer 同源。 */
function rejectedByStructure(req) {
  const headers = req?.headers ?? {};
  const host = authority(headers.host, 'http');
  if (host === null || !LOOPBACK.has(host.hostname)) return true;
  if (String(headers['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site') return true;
  for (const header of ['origin', 'referer']) {
    const raw = headers[header];
    if (typeof raw !== 'string' || raw.trim() === '') continue;
    const origin = authority(raw.trim());
    if (origin === null) return true;
    if (origin.scheme !== host.scheme || origin.hostname !== host.hostname || origin.port !== host.port) return true;
  }
  return false;
}

function rejectionFor(req, connection) {
  const admit = connection?.admit;
  if (typeof admit === 'function') {
    try {
      const admission = admit.call(connection, req);
      const status = admission && typeof admission === 'object' ? admission.rejection : undefined;
      if (status === undefined) return rejectedByStructure(req) ? 403 : undefined;
      return status;
    } catch {
      return 503;
    }
  }
  const reject = connection?.requestRejection;
  if (typeof reject === 'function') {
    try {
      const status = reject.call(connection, req);
      if (status === undefined) return rejectedByStructure(req) ? 403 : undefined;
      return status;
    } catch {
      return 503;
    }
  }
  return rejectedByStructure(req) ? 403 : undefined;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (text === '') return {};
  return JSON.parse(text);
}

function safeExtFromName(name) {
  const ext = extname(String(name || '')).toLowerCase();
  return VIDEO_EXT.has(ext) ? ext : '.mp4';
}

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match) return null;
  let start = match[1] === '' ? NaN : Number(match[1]);
  let end = match[2] === '' ? NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    start = Math.max(0, size - end);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  if (!(start >= 0 && start <= end && start < size)) return null;
  return { start, end };
}

export function apply(ctx) {
  const log = (message) => {
    try {
      ctx?.logger?.info?.(`[dsh-wallpaper] ${message}`);
    } catch {
      /* 日志失败不影响功能 */
    }
  };
  seedLog = log;

  /** 最近一次 agent 运行状态：客户端按它切换壁纸片段。 */
  const activity = { running: false, since: Date.now(), seq: 0 };
  const onAgentStatus = (payload) => {
    const status = payload && typeof payload === 'object' && 'status' in payload ? payload.status : payload;
    const running = status === 'running';
    if (running !== activity.running) {
      activity.running = running;
      activity.since = Date.now();
      activity.seq += 1;
      log('agent ' + (running ? 'running' : 'idle'));
    }
  };
  try {
    ctx.on?.('agent/status', onAgentStatus);
  } catch (error) {
    log('订阅 agent/status 失败：' + (error?.message ?? error));
  }

  const handle = async (req, res, connection, peer) => {
    // DSH 0.3 WebServer 已经把请求认证/来源检查做完并把 peer 传进来；不再用旧的结构检查二次拒绝。
    const rejection = peer ? undefined : rejectionFor(req, connection);
    if (rejection !== undefined) {
      sendJson(res, rejection, { ok: false, rejected: ['请求不被信任'] });
      return;
    }

    let pathname;
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      sendJson(res, 400, { ok: false, rejected: ['请求路径无法解析'] });
      return;
    }
    const route = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname;
    const method = String(req.method ?? 'GET').toUpperCase();

    try {
      if (route === '/state' && (method === 'GET' || method === 'HEAD')) {
        const state = await readState();
        const items = await listItems(state);
        sendJson(res, 200, { ok: true, state: { ...state, items } });
        return;
      }

      if (route === '/list' && (method === 'GET' || method === 'HEAD')) {
        const state = await readState();
        const items = await listItems(state);
        sendJson(res, 200, { ok: true, items, activeId: state.activeId });
        return;
      }

      if (route === '/config' && method === 'POST') {
        const body = await readJson(req);
        const patch = body && typeof body === 'object' && body.patch && typeof body.patch === 'object' ? body.patch : {};
        const out = await withStateLock(async () => {
          const state = await readState();
          if ('enabled' in patch) state.enabled = patch.enabled !== false;
          if ('chrome' in patch) state.chrome = patch.chrome !== false;
          if ('states' in patch) state.states = patch.states !== false;
          if ('opacity' in patch) state.opacity = clamp(patch.opacity, 0.05, 1, state.opacity);
          if ('dim' in patch) state.dim = clamp(patch.dim, 0, 1, state.dim);
          if ('blur' in patch) state.blur = clamp(patch.blur, 0, 40, state.blur);
          if ('rate' in patch) state.rate = clamp(patch.rate, 0.25, 2, state.rate);
          if ('fit' in patch) state.fit = patch.fit === 'contain' ? 'contain' : 'cover';
          await writeState(state);
          return { ok: true, state: { ...state, items: await listItems(state) } };
        });
        sendJson(res, 200, out);
        return;
      }

      if (route === '/apply' && method === 'POST') {
        const body = await readJson(req);
        const id = typeof body.id === 'string' ? body.id : '';
        const out = await withStateLock(async () => {
          const state = await readState();
          const items = await listItems(state);
          if (!items.some((it) => it.id === id)) return { ok: false, rejected: ['这条壁纸不在库里'] };
          state.activeId = id;
          state.enabled = true;
          await writeState(state);
          return { ok: true, state: { ...state, items } };
        });
        sendJson(res, 200, out);
        return;
      }

      if (route === '/delete' && method === 'POST') {
        const body = await readJson(req);
        const id = typeof body.id === 'string' ? body.id : '';
        const out = await withStateLock(async () => {
          const state = await readState();
          const gone = state.items.find((it) => it.id === id);
          state.items = state.items.filter((it) => it.id !== id);
          if (state.activeId === id) state.activeId = null;
          if (gone) await rm(join(mediaDir(), gone.file), { force: true }).catch(() => {});
          await writeState(state);
          return { ok: true, state: { ...state, items: await listItems(state) } };
        });
        sendJson(res, 200, out);
        return;
      }

      if (route === '/import' && method === 'POST') {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const rawName = url.searchParams.get('name') ?? '';
        const ext = safeExtFromName(rawName);
        const id = randomUUID().replace(/-/g, '');
        const file = `${id}${ext}`;
        await ensureDirs();
        const target = join(mediaDir(), file);
        const handleStream = await open(target, 'w');
        const digest = createHash('sha256');
        let size = 0;
        let uploadDone = false;
        try {
          for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_UPLOAD) throw new Error('视频超过 512 MB');
            digest.update(chunk);
            await handleStream.write(chunk);
          }
          uploadDone = true;
        } finally {
          try { await handleStream.close(); } catch { /* ignore */ }
          // 超限 / 连接中断 / 写失败：别把半截文件留在 media/ 里
          if (!uploadDone) await rm(target, { force: true }).catch(() => {});
        }
        if (size === 0) {
          await rm(target, { force: true }).catch(() => {});
          sendJson(res, 400, { ok: false, rejected: ['空文件'] });
          return;
        }
        const sha256 = digest.digest('hex');
        const out = await withStateLock(async () => {
          const state = await readState();

          // readState 现在会扫到刚写进 media/ 的这个新文件；查重必须排除它自己，
          // 否则空图库第一次导入会被误判成「已有同一个视频」并删掉。
          const prior = state.items.filter((it) => it.id !== id && it.file !== file);
          // 同一个文件导第二遍：复用已有条目，别在图库里留两条一模一样的。
          let existing = prior.find((it) => it.sha256 === sha256);
          if (!existing) {
            for (const it of prior) {
              if (it.sha256) continue;
              try {
                const h = await hashFile(join(mediaDir(), it.file));
                if (h === sha256) {
                  existing = it;
                  it.sha256 = h;
                  break;
                }
              } catch {
                /* 读不到就跳过 */
              }
            }
            if (existing) await writeState({ ...state, items: [...prior, existing] });
          }
          if (existing) {
            await rm(target, { force: true }).catch(() => {});
            state.items = saneItems(prior);
            state.activeId = existing.id;
            state.enabled = true;
            await writeState(state);
            return {
              ok: true,
              id: existing.id,
              reused: true,
              state: { ...state, items: await listItems(state) },
            };
          }

          state.items = saneItems([
            ...prior,
            { id, file, name: rawName || file, size, addedAt: new Date().toISOString(), sha256 },
          ]);
          state.activeId = id;
          state.enabled = true;
          await writeState(state);
          return { ok: true, id, reused: false, state: { ...state, items: await listItems(state) } };
        });
        sendJson(res, 200, out);
        return;
      }

      if (route === '/activity' && (method === 'GET' || method === 'HEAD')) {
        sendJson(res, 200, { ok: true, running: activity.running, since: activity.since, seq: activity.seq, now: Date.now() });
        return;
      }

      if (route.startsWith('/segment/') && (method === 'GET' || method === 'HEAD')) {
        const name = route.slice('/segment/'.length).replace(/[^a-z0-9_-]/gi, '');
        const filePath = join(rootDir(), 'segments', name + '.mp4');
        let info;
        try {
          info = await stat(filePath);
        } catch {
          sendJson(res, 404, { ok: false, rejected: ['没有这个片段'] });
          return;
        }
        const range = parseRange(req.headers.range, info.size);
        const start = range ? range.start : 0;
        const end = range ? range.end : info.size - 1;
        const headers = {
          'content-type': 'video/mp4',
          'accept-ranges': 'bytes',
          'content-length': String(end - start + 1),
          'cache-control': 'no-store, max-age=0, must-revalidate',
        };
        if (range) headers['content-range'] = 'bytes ' + start + '-' + end + '/' + info.size;
        res.writeHead(range ? 206 : 200, headers);
        if (method === 'HEAD') {
          res.end();
          return;
        }
        pipeToResponse(createReadStream(filePath, { start, end }), res, (error) => log(`壁纸片段流失败: ${error?.message || error}`));
        return;
      }

      // 插件自带素材：等你回来的小爬虫（35 张透明 webp）。只读、只服务 assets/idle-crawler 下的 webp。
      if (route.startsWith('/asset/idle-crawler/') && (method === 'GET' || method === 'HEAD')) {
        const name = route.slice('/asset/idle-crawler/'.length);
        if (!/^[a-z0-9_]{1,32}\.(webp|png)$/.test(name)) {
          sendJson(res, 404, { ok: false, rejected: ['没有这个素材'] });
          return;
        }
        const filePath = join(HERE, 'assets', 'idle-crawler', name);
        const assetType = name.endsWith('.png') ? 'image/png' : 'image/webp';
        let info;
        try {
          info = await stat(filePath);
        } catch {
          sendJson(res, 404, { ok: false, rejected: ['没有这个素材'] });
          return;
        }
        res.writeHead(200, {
          'content-type': assetType,
          'content-length': String(info.size),
          'cache-control': 'private, max-age=0, must-revalidate',
        });
        if (method === 'HEAD') {
          res.end();
          return;
        }
        pipeToResponse(createReadStream(filePath), res, (error) => log(`素材流失败: ${error?.message || error}`));
        return;
      }

      // 插件自带素材：戳小胖鱼的反馈音效与爆炸特效（只读；支持 Range，<video> 拖动/重播更稳）。
      if (route.startsWith('/asset/poke/') && (method === 'GET' || method === 'HEAD')) {
        const name = route.slice('/asset/poke/'.length);
        if (!/^[a-z0-9_-]{1,32}\.(wav|webm)$/.test(name)) {
          sendJson(res, 404, { ok: false, rejected: ['没有这个素材'] });
          return;
        }
        const filePath = join(HERE, 'assets', 'poke', name);
        let info;
        try {
          info = await stat(filePath);
        } catch {
          sendJson(res, 404, { ok: false, rejected: ['没有这个素材'] });
          return;
        }
        const range = parseRange(req.headers.range, info.size);
        if (range === null && req.headers.range) {
          res.writeHead(416, { 'content-range': `bytes */${info.size}` });
          res.end();
          return;
        }
        const start = range ? range.start : 0;
        const end = range ? range.end : info.size - 1;
        const headers = {
          'content-type': name.endsWith('.wav') ? 'audio/wav' : 'video/webm',
          'accept-ranges': 'bytes',
          'content-length': String(end - start + 1),
          'cache-control': 'private, max-age=0, must-revalidate',
        };
        if (range) headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
        res.writeHead(range ? 206 : 200, headers);
        if (method === 'HEAD') {
          res.end();
          return;
        }
        pipeToResponse(createReadStream(filePath, { start, end }), res, (error) => log(`戳鱼素材流失败: ${error?.message || error}`));
        return;
      }

      if (route.startsWith('/media/') && (method === 'GET' || method === 'HEAD')) {
        const id = route.slice('/media/'.length).replace(/[^0-9a-f]/gi, '');
        void appendAccess(`${method} ${route} range=${req.headers.range ?? '-'}`);
        const state = await readState();
        const item = state.items.find((it) => it.id === id);
        if (!item) {
          sendJson(res, 404, { ok: false, rejected: ['没有这条壁纸'] });
          return;
        }
        const filePath = join(mediaDir(), item.file);
        let info;
        try {
          info = await stat(filePath);
        } catch {
          sendJson(res, 404, { ok: false, rejected: ['文件不见了'] });
          return;
        }
        const type = item.file.endsWith('.webm')
          ? 'video/webm'
          : item.file.endsWith('.mov')
            ? 'video/quicktime'
            : 'video/mp4';
        const range = parseRange(req.headers.range, info.size);
        if (range === null && req.headers.range) {
          res.writeHead(416, { 'content-range': `bytes */${info.size}` });
          res.end();
          return;
        }
        const start = range ? range.start : 0;
        const end = range ? range.end : info.size - 1;
        const headers = {
          'content-type': type,
          'accept-ranges': 'bytes',
          'content-length': String(end - start + 1),
          // 不做长缓存：万一有人直接替换同名文件，浏览器也不该继续放旧画面。
          'cache-control': 'private, max-age=0, must-revalidate',
        };
        if (range) headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
        res.writeHead(range ? 206 : 200, headers);
        if (method === 'HEAD') {
          res.end();
          return;
        }
        pipeToResponse(createReadStream(filePath, { start, end }), res, (error) => log(`壁纸视频流失败: ${error?.message || error}`));
        return;
      }

      sendJson(res, 404, { ok: false, rejected: [`没有这个接口：${route}`] });
    } catch (error) {
      log(`接口失败 ${route}: ${error?.stack ?? error}`);
      sendJson(res, 500, { ok: false, rejected: [String(error?.message ?? error)] });
    }
  };

  const install = () => {
    if (typeof ctx?.inject !== 'function') {
      log('宿主没有 ctx.inject，跳过 HTTP 接口');
      return;
    }
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(
        () =>
          scoped.webServer.register({
            kind: 'prefix',
            path: PREFIX,
            handler: (req, res, peer) => {
              let connection;
              try {
                connection = scoped.get('connection');
              } catch {
                connection = undefined;
              }
              void handle(req, res, connection, peer);
            },
          }),
        'dsh-wallpaper: routes',
      );
    });
  };

  install();
  log(`ready at ${rootDir()}`);
}
