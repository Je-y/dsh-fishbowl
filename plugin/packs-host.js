/**
 * 素材包宿主：按需下载 / 安装 / 删除重素材包（0.65.0 第一阶段）。
 *
 *   GET  /api/aquarium/packs            列出包、是否已安装、下载任务进度
 *   POST /api/aquarium/packs/install    { id } 开始下载安装（后台任务）
 *   POST /api/aquarium/packs/remove     { id } 删除该包在运行时目录里的文件
 *
 * 包清单在包根的 packs.json；下载地址优先用环境变量 DSH_FISHBOWL_PACK_BASE
 * （本地测试/国内镜像），否则用清单里的 baseUrl（GitHub Release）。
 * 运行时根目录与壁纸一致：<DSH_WALLPAPER_DIR> 或 ~/.dsh/wallpaper。
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { once } from 'node:events';
import { dirname, join, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { isTrustedPanelRequest } from './panel-trust.js';
import { withStateLock } from './wallpaper-host.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PREFIX = '/api/aquarium/packs';
const STALL_MS = 60 * 1000;                 // 这么久没收到新数据就算断线
const TMP_KEEP_MS = 6 * 60 * 60 * 1000;     // 比这更旧的临时目录视为上次崩溃的残留

/** 写流的错误可能在任何时刻冒出来；没有监听器会变成未捕获异常，把 DSH 主进程带崩。 */
function safeWriteStream(file) {
  const ws = createWriteStream(file);
  ws.on('error', (e) => { ws.failure ??= e; });
  return ws;
}
async function writeChunk(ws, buf) {
  if (ws.failure) throw ws.failure;
  if (!ws.write(buf)) await once(ws, 'drain');
}
async function endStream(ws) {
  if (ws.failure) throw ws.failure;
  await new Promise((res, rej) => ws.end((err) => (err ? rej(err) : res())));
  if (ws.failure) throw ws.failure;
}
function friendly(e) {
  const code = e?.code || e?.cause?.code;
  if (code === 'ENOSPC') return '磁盘空间不够，清理后再试';
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') return '文件正在使用，关掉「让她待在这里」或重启 DSH 后再试';
  if (e?.message === 'terminated' || e?.message === 'fetch failed') return '网络断开了，请重试';
  return String(e?.message || e);
}

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
function defaultRoot() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
}
function defaultManifest() {
  return process.env.DSH_FISHBOWL_PACK_MANIFEST || join(HERE, 'packs.json');
}

function sendJson(res, code, body) {
  try {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch { /* client gone */ }
}
async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 64 * 1024) throw new Error('too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function safeRel(rel) {
  const text = String(rel || '').replace(/\\/g, '/');
  if (!text || text.startsWith('/') || /^[A-Za-z]:/.test(text)) throw new Error('bad pack path');
  const parts = text.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) throw new Error('bad pack path');
  return parts.join('/');
}
function destFor(root, rel) {
  const safe = safeRel(rel);
  const base = resolve(root);
  const target = resolve(base, ...safe.split('/'));
  if (target !== base && !target.startsWith(base + sep)) throw new Error('bad pack path');
  return target;
}

async function readManifest(manifestPath) {
  const raw = JSON.parse(await readFile(manifestPath, 'utf8'));
  const packs = Array.isArray(raw?.packs) ? raw.packs : [];
  return {
    ...raw,
    packs: packs
      .filter((p) => p && typeof p.id === 'string' && p.id)
      .map((p) => ({
        id: p.id,
        name: typeof p.name === 'string' ? p.name : p.id,
        desc: typeof p.desc === 'string' ? p.desc : '',
        file: typeof p.file === 'string' ? p.file : `${p.id}.tar.gz`,
        size: Number.isFinite(Number(p.size)) ? Number(p.size) : 0,
        sha256: typeof p.sha256 === 'string' ? p.sha256.toLowerCase() : '',
        files: Array.isArray(p.files)
          ? p.files.filter((f) => f && typeof f.path === 'string').map((f) => ({
            path: safeRel(f.path),
            size: Number.isFinite(Number(f.size)) ? Number(f.size) : 0,
            sha256: typeof f.sha256 === 'string' ? f.sha256.toLowerCase() : '',
          }))
          : [],
      })),
  };
}

async function installedState(root, pack) {
  if (!pack.files.length) return { installed: false, present: 0, bytes: 0 };
  let present = 0, bytes = 0;
  for (const f of pack.files) {
    try {
      const info = await stat(destFor(root, f.path));
      if (!info.isFile()) continue;
      if (f.size > 0 && info.size !== f.size) continue;
      present += 1;
      bytes += info.size;
    } catch { /* missing */ }
  }
  return { installed: present === pack.files.length, present, bytes };
}

function registryPath(root) { return join(root, '.packs-installed.json'); }
async function readRegistry(root) {
  try {
    const raw = JSON.parse(await readFile(registryPath(root), 'utf8'));
    return raw && typeof raw === 'object' && raw.packs && typeof raw.packs === 'object' ? raw : { packs: {} };
  } catch { return { packs: {} }; }
}
async function writeRegistry(root, reg) {
  const file = registryPath(root);
  const tmp = `${file}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  try { await writeFile(tmp, JSON.stringify(reg, null, 2), 'utf8'); await rename(tmp, file); }
  catch { await rm(tmp, { force: true }).catch(() => {}); }
}
async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
let officialCache = null;
async function officialHashes() {
  if (officialCache) return officialCache;
  try {
    const raw = JSON.parse(await readFile(join(HERE, 'assets', 'official.json'), 'utf8'));
    const out = new Map();
    for (const [key, versions] of Object.entries(raw?.files || {})) {
      if (Array.isArray(versions)) out.set(key, new Set(versions.map((v) => String(v[1] || '').toLowerCase())));
    }
    officialCache = out;
  } catch { officialCache = new Map(); }
  return officialCache;
}
/** packs.json 里所有素材包（含完整/轻量）登记过的「路径 → 官方 sha256 集合」。
 *  手动解压的官方文件没有安装记录，旧版 official.json 也没收录 splash/fonts；
 *  删除和换版本时用它识别，避免把官方素材当成用户自换文件。 */
function manifestFileHashes(manifest) {
  const out = new Map();
  for (const pack of manifest?.packs || []) {
    for (const f of pack.files || []) {
      const rel = String(f?.path || '');
      const hash = String(f?.sha256 || '').toLowerCase();
      if (!rel || !hash) continue;
      let set = out.get(rel);
      if (!set) out.set(rel, set = new Set());
      set.add(hash);
    }
  }
  return out;
}

function officialKeyFor(rel) {
  const safe = safeRel(rel);
  if (safe.startsWith('segments/')) return safe;
  if (safe.startsWith('media/')) return 'gallery/' + safe.slice('media/'.length);
  return '';
}
async function isOfficialExisting(root, rel, packId, reg, manifestHashes = null) {
  const target = destFor(root, rel);
  const info = await stat(target).catch(() => null);
  if (!info || !info.isFile()) return { exists: false };
  const hash = await hashFile(target);
  // 同一个路径可能来自完整包或轻量包：任一官方包的安装记录匹配都算官方文件，切换版本时不留 .user 备份。
  let recorded = false;
  for (const entry of Object.values(reg?.packs || {})) {
    const h = entry?.files?.[rel];
    if (h && String(h).toLowerCase() === hash) { recorded = true; break; }
  }
  if (recorded) return { exists: true, official: true, hash };
  const known = manifestHashes?.get(rel);
  if (known && known.has(hash)) return { exists: true, official: true, hash };
  const key = officialKeyFor(rel);
  const history = key ? await officialHashes() : null;
  if (history && history.has(key) && history.get(key).has(hash)) return { exists: true, official: true, hash };
  return { exists: true, official: false, hash };
}

/** 流式读取 tar.gz，只接受普通文件与目录，拒绝绝对路径 / .. / 奇怪类型。 */
class TarReader {
  constructor(stream) {
    this.it = stream[Symbol.asyncIterator]();
    this.buf = Buffer.alloc(0);
    this.done = false;
  }
  async fill(n) {
    while (this.buf.length < n && !this.done) {
      const r = await this.it.next();
      if (r.done) { this.done = true; break; }
      this.buf = this.buf.length ? Buffer.concat([this.buf, r.value]) : r.value;
    }
  }
  async take(n) {
    await this.fill(n);
    if (this.buf.length < n) throw new Error('素材包不完整');
    const out = this.buf.subarray(0, n);
    this.buf = this.buf.subarray(n);
    return out;
  }
  async writeInto(ws, n) {
    let rem = n;
    while (rem > 0) {
      const want = Math.min(rem, 1 << 20);
      await this.fill(want);
      if (!this.buf.length) throw new Error('素材包不完整');
      const part = this.buf.subarray(0, Math.min(this.buf.length, want));
      this.buf = this.buf.subarray(part.length);
      rem -= part.length;
      await writeChunk(ws, part);
    }
  }
}

async function extractTarGz(archive, dest) {
  const rs = createReadStream(archive);
  const gunzip = rs.pipe(createGunzip());
  rs.on('error', (e) => gunzip.destroy(e));
  const reader = new TarReader(gunzip);
  try {
    for (;;) {
      const header = await reader.take(512);
      if (header.every((b) => b === 0)) break;
      const nameRaw = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
      const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
      const name = safeRel(prefix ? `${prefix}/${nameRaw}` : nameRaw);
      const sizeText = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
      const size = sizeText ? parseInt(sizeText, 8) : 0;
      if (!Number.isFinite(size) || size < 0) throw new Error('素材包文件头损坏');
      const type = String.fromCharCode(header[156] || 48);
      const target = destFor(dest, name);
      if (type === '5') {
        await mkdir(target, { recursive: true });
      } else if (type === '0' || type === '\0') {
        await mkdir(dirname(target), { recursive: true });
        const ws = safeWriteStream(target);
        try {
          await reader.writeInto(ws, size);
          await endStream(ws);
        } catch (e) { ws.destroy(); throw e; }
        if (size % 512) await reader.take(512 - (size % 512));
      } else {
        // 不认识的元数据条目：跳过内容；正常包只有文件/目录。
        if (size) await reader.take(size);
        if (size % 512) await reader.take(512 - (size % 512));
      }
    }
  } finally {
    try { gunzip.destroy(); } catch { /* ignore */ }
    try { rs.destroy(); } catch { /* ignore */ }
  }
}

async function downloadToFile(url, file, job) {
  const ctl = new AbortController();
  let timer = 0;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(new Error('下载超过 1 分钟没有进展，请重试')), STALL_MS); };
  alive();
  try { return await downloadBody(await fetch(url, { redirect: 'follow', signal: ctl.signal }), file, job, alive); }
  catch (e) { throw ctl.signal.aborted ? ctl.signal.reason : e; }
  finally { clearTimeout(timer); }
}
async function downloadBody(res, file, job, alive) {
  if (!res.ok || !res.body) throw new Error(`下载失败 HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length'));
  if (Number.isFinite(total) && total > 0) job.total = total;
  const hash = createHash('sha256');
  const ws = safeWriteStream(file);
  let ended = false;
  try {
    for await (const chunk of Readable.fromWeb(res.body)) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      hash.update(buf);
      job.received += buf.length;
      alive();
      await writeChunk(ws, buf);
    }
    await endStream(ws);
    ended = true;
    return hash.digest('hex');
  } finally {
    if (!ended) { try { ws.destroy(); } catch { /* ignore */ } }
  }
}

/** 清掉上次崩溃 / 断电留下的临时目录（每个最多几百 MB）。 */
async function sweepTmp(root) {
  const dir = join(root, '.packs-tmp');
  for (const name of await readdir(dir).catch(() => [])) {
    const p = join(dir, name);
    const info = await stat(p).catch(() => null);
    if (info && Date.now() - info.mtimeMs > TMP_KEEP_MS) await rm(p, { recursive: true, force: true }).catch(() => {});
  }
}

async function cleanupGalleryState(root, pack, removed = null) {
  const mediaNames = new Set();
  for (const f of pack.files) {
    const rel = safeRel(f.path);
    if (!rel.startsWith('media/')) continue;
    const name = rel.slice('media/'.length).toLowerCase();
    if (!removed || removed.has(rel)) mediaNames.add(name);
  }
  if (!mediaNames.size) return;
  const stateFile = join(root, 'state.json');
  let state;
  try { state = JSON.parse(await readFile(stateFile, 'utf8')); } catch { return; }
  if (!state || !Array.isArray(state.items)) return;
  const keep = state.items.filter((it) => !mediaNames.has(String(it.file || '').toLowerCase()));
  const activeGone = state.activeId && !keep.some((it) => it.id === state.activeId);
  if (keep.length === state.items.length && !activeGone) return;
  state.items = keep;
  if (activeGone) state.activeId = keep[0]?.id ?? null;
  const tmp = `${stateFile}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  try { await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8'); await rename(tmp, stateFile); } catch { await rm(tmp, { force: true }).catch(() => {}); }
}

export function createPacksHost(opts = {}) {
  const rootDir = opts.rootDir || defaultRoot;
  const manifestPath = opts.manifestPath || defaultManifest;
  const log = opts.log || (() => {});
  const jobs = new Map();
  let busy = false;

  async function status() {
    const manifest = await readManifest(typeof manifestPath === 'function' ? manifestPath() : manifestPath);
    const root = rootDir();
    const packs = [];
    for (const pack of manifest.packs) {
      const st = await installedState(root, pack);
      packs.push({
        id: pack.id,
        name: pack.name,
        desc: pack.desc,
        size: pack.size,
        fileCount: pack.files.length,
        installed: st.installed,
        partial: st.present > 0 && !st.installed,
        present: st.present,
        installedBytes: st.bytes,
        job: jobs.get(pack.id) || null,
      });
    }
    return { ok: true, version: manifest.plugin || manifest.version || '', packs };
  }

  async function runInstall(pack, job, base, pluginVersion = '', manifestHashes = null) {
    const root = rootDir();
    const work = join(root, '.packs-tmp', `${pack.id}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
    const archive = join(work, pack.file);
    try {
      await sweepTmp(root);
      await mkdir(join(work, 'x'), { recursive: true });
      job.status = 'downloading';
      job.received = 0;
      job.total = pack.size || 0;
      const baseUrl = String(base || '').replace(/\/+$/, '');
      if (!baseUrl) throw new Error('没有配置素材包下载地址');
      const url = `${baseUrl}/${encodeURIComponent(pack.file)}`;
      const sha = await downloadToFile(url, archive, job);
      if (pack.sha256 && sha !== pack.sha256) throw new Error('下载校验失败（sha256 不一致）');
      job.status = 'extracting';
      const extractDir = join(work, 'x');
      await extractTarGz(archive, extractDir);
      for (const f of pack.files) {
        const p = destFor(extractDir, f.path);
        const info = await stat(p).catch(() => null);
        if (!info || !info.isFile()) throw new Error(`素材包缺少文件：${f.path}`);
        if (f.size > 0 && info.size !== f.size) throw new Error(`素材包文件大小不对：${f.path}`);
      }
      const reg = await readRegistry(root);
      const installedFiles = {};
      let backedUp = 0;
      for (const f of pack.files) {
        const src = destFor(extractDir, f.path);
        const dst = destFor(root, f.path);
        const srcHash = f.sha256 || await hashFile(src);
        const old = await isOfficialExisting(root, f.path, pack.id, reg, manifestHashes);
        if (old.exists) {
          if (old.hash === srcHash) {
            await rm(dst, { force: true });
          } else if (old.official) {
            await rm(dst, { force: true });
          } else {
            // 用户自己换过的同名文件：先改名留底，不直接覆盖掉
            let backup = `${dst}.user-${Date.now()}`;
            let seq = 0;
            while (await stat(backup).catch(() => null)) backup = `${dst}.user-${Date.now()}-${++seq}`;
            await rename(dst, backup);
            backedUp += 1;
          }
        }
        await mkdir(dirname(dst), { recursive: true });
        await rename(src, dst);
        installedFiles[f.path] = srcHash;
      }
      reg.packs[pack.id] = { version: pluginVersion, files: installedFiles, installedAt: new Date().toISOString() };
      await writeRegistry(root, reg);
      job.status = 'done';
      job.finishedAt = Date.now();
      job.backedUp = backedUp;
      log(`素材包已安装：${pack.id}`);
    } catch (e) {
      job.status = 'error';
      job.error = friendly(e);
      log(`素材包安装失败 ${pack.id}: ${job.error}`);
    } finally {
      await rm(work, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function handle(req, res, peer) {
    if (!peer && !isTrustedPanelRequest(req.headers)) { sendJson(res, 403, { ok: false }); return; }
    let url;
    try { url = new URL(req.url ?? '/', 'http://localhost'); } catch { sendJson(res, 400, { ok: false }); return; }
    const method = String(req.method || 'GET').toUpperCase();
    if (url.pathname === PREFIX && (method === 'GET' || method === 'HEAD')) {
      try { sendJson(res, 200, await status()); } catch (e) { sendJson(res, 500, { ok: false, error: String(e?.message || e) }); }
      return;
    }
    if (url.pathname === `${PREFIX}/install` && method === 'POST') {
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { ok: false, error: 'bad json' }); return; }
      const id = String(body?.id || '');
      try {
        const manifest = await readManifest(typeof manifestPath === 'function' ? manifestPath() : manifestPath);
        const pack = manifest.packs.find((p) => p.id === id);
        if (!pack) { sendJson(res, 404, { ok: false, error: '没有这个素材包' }); return; }
        const st = await installedState(rootDir(), pack);
        if (st.installed) { sendJson(res, 200, { ok: true, installed: true }); return; }
        const old = jobs.get(id);
        if (old && (old.status === 'downloading' || old.status === 'extracting')) { sendJson(res, 200, { ok: true, job: old }); return; }
        if (busy) { sendJson(res, 409, { ok: false, error: '另一个素材包正在安装，稍等一会儿' }); return; }
        const base = opts.baseUrl || process.env.DSH_FISHBOWL_PACK_BASE || manifest.baseUrl || '';
        const job = { id, status: 'downloading', received: 0, total: pack.size || 0, startedAt: Date.now(), error: '', backedUp: 0 };
        jobs.set(id, job);
        busy = true;
        void runInstall(pack, job, base, manifest.plugin || manifest.version || '', manifestFileHashes(manifest)).finally(() => { busy = false; });
        sendJson(res, 200, { ok: true, job });
      } catch (e) { sendJson(res, 500, { ok: false, error: String(e?.message || e) }); }
      return;
    }
    if (url.pathname === `${PREFIX}/remove` && method === 'POST') {
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { ok: false, error: 'bad json' }); return; }
      const id = String(body?.id || '');
      try {
        const manifest = await readManifest(typeof manifestPath === 'function' ? manifestPath() : manifestPath);
        const pack = manifest.packs.find((p) => p.id === id);
        if (!pack) { sendJson(res, 404, { ok: false, error: '没有这个素材包' }); return; }
        const active = jobs.get(id);
        if (active && (active.status === 'downloading' || active.status === 'extracting')) { sendJson(res, 409, { ok: false, error: '还在下载/解压，先等它结束' }); return; }
        const root = rootDir();
        const reg = await readRegistry(root);
        const manifestHashes = manifestFileHashes(manifest);
        let stuck = 0, kept = 0;
        const removed = new Set();
        for (const f of pack.files) {
          const target = destFor(root, f.path);
          const info = await stat(target).catch(() => null);
          if (!info || !info.isFile()) continue;
          const mine = await hashFile(target);
          const recorded = reg?.packs?.[id]?.files?.[f.path];
          const key = officialKeyFor(f.path);
          const history = key ? await officialHashes() : null;
          const known = manifestHashes.get(f.path);
          const official = (recorded && recorded.toLowerCase() === mine)
            || (known && known.has(mine))
            || (history && history.has(key) && history.get(key).has(mine));
          if (!official) { kept += 1; continue; }   // 用户换过的文件不删
          try { await rm(target, { force: true }); removed.add(f.path); }
          catch { stuck += 1; }
        }
        await withStateLock(() => cleanupGalleryState(root, pack, removed));   // 和壁纸设置共用一把锁，避免互相覆盖
        if (stuck) { sendJson(res, 409, { ok: false, error: `有 ${stuck} 个文件正在使用，没删掉。关掉「让她待在这里」或重启 DSH 后再删` }); return; }
        if (reg.packs[id]) { delete reg.packs[id]; await writeRegistry(root, reg); }
        jobs.delete(id);
        sendJson(res, 200, { ...(await status()), kept });
      } catch (e) { sendJson(res, 500, { ok: false, error: String(e?.message || e) }); }
      return;
    }
    sendJson(res, 404, { ok: false, error: 'not found' });
  }

  return { handle, status };
}

export function apply(ctx, log = () => {}) {
  const host = createPacksHost({ log });
  let currentServer = null;
  const register = (webServer) => {
    if (!webServer || typeof webServer.register !== 'function' || webServer === currentServer) return;
    currentServer = webServer;
    const unregister = webServer.register({ kind: 'prefix', path: PREFIX, handler: (req, res, peer) => void host.handle(req, res, peer) });
    ctx.effect(() => () => { try { unregister(); } catch { /* ignore */ } if (currentServer === webServer) currentServer = null; }, 'dsh-fishbowl: packs route');
  };
  try { ctx.inject(['webServer'], (scoped) => register(scoped.webServer)); } catch { /* ignore */ }
  try { if (typeof ctx.get === 'function') register(ctx.get('webServer')); } catch { /* ignore */ }
}
