import { isTrustedPanelRequest } from './panel-trust.js';
/**
 * 鱼获图鉴 / 成就存档的宿主侧备份。
 *
 * 浏览器 localStorage 一清就没了；这里把同一份 JSON 落到壁纸数据目录的 `dex.json`
 *（`DSH_WALLPAPER_DIR`，没设就是 `~/.dsh/wallpaper`）。它跟壁纸的 state.json 放一起，
 * 重装 DSH 只要数据目录还在，进度就还在。客户端启动时会和它合并；每次存档也会同步。
 *
 * 路由：GET /api/aquarium/dex  → { ok, data, at }
 *       PUT /api/aquarium/dex  body { data: {...} } → { ok, at }
 */

import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const ROUTE = '/api/aquarium/dex';
const MAX_BODY = 2 * 1024 * 1024;

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
function rootDir() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
}
function dexPath() { return join(rootDir(), 'dex.json'); }
function backupPath() { return dexPath() + '.bak'; }

function sendJson(res, code, body) {
  try {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch { /* 客户端已断开 */ }
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY) throw new Error('too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readStored() {
  for (const p of [dexPath(), backupPath()]) {
    try {
      const text = await readFile(p, 'utf8');
      const data = JSON.parse(text);
      if (data && typeof data === 'object' && !Array.isArray(data)) return { data, from: p };
    } catch { /* 试下一个 */ }
  }
  return { data: null, from: '' };
}

export function applyDexHost(ctx, log = () => {}) {
  let saveChain = Promise.resolve();
  const handle = async (req, res, peer) => {
    try {
      if (!peer && !isTrustedPanelRequest(req.headers)) { sendJson(res, 403, { ok: false }); return; }
      const method = String(req.method || 'GET').toUpperCase();
      if (method === 'GET' || method === 'HEAD') {
        const { data } = await readStored();
        sendJson(res, 200, { ok: true, data: data || null, at: Date.now() });
        return;
      }
      if (method !== 'PUT' && method !== 'POST') { sendJson(res, 405, { ok: false }); return; }
      let payload;
      try {
        const text = await readBody(req);
        payload = JSON.parse(text);
      } catch { sendJson(res, 400, { ok: false, error: 'bad json or too large' }); return; }
      const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? payload.data : null;
      if (!data) { sendJson(res, 400, { ok: false, error: 'missing data' }); return; }
      // 并发保存串行化 + 唯一临时名：多个标签页同时存档不抢同一个 .tmp，也不会互相 rename 失败。
      const run = async () => {
        await mkdir(rootDir(), { recursive: true });
        const text = JSON.stringify(data);
        const tmp = `${dexPath()}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
        await writeFile(tmp, text, 'utf8');
        try { await copyFile(dexPath(), backupPath()); } catch { /* 第一次写没有旧文件 */ }
        await rename(tmp, dexPath());
        return { ok: true, at: Date.now() };
      };
      const next = saveChain.then(run, run);
      saveChain = next.catch(() => {});
      sendJson(res, 200, await next);
    } catch (e) {
      try { log(`dex backup 失败: ${e?.message || e}`); } catch { /* ignore */ }
      sendJson(res, 500, { ok: false });
    }
  };

  let currentServer = null;
  function registerRoute(webServer) {
    if (!webServer || typeof webServer.register !== 'function') return;
    if (webServer === currentServer) return;
    currentServer = webServer;
    const unregister = webServer.register({ kind: 'prefix', path: ROUTE, handler: (req, res, peer) => void handle(req, res, peer) });
    ctx.effect(() => () => {
      try { unregister(); } catch { /* 旧实例可能已销毁 */ }
      if (currentServer === webServer) currentServer = null;
    }, 'dsh-aquarium: dex backup route');
    try { ctx.logger?.info?.('dsh-aquarium: 图鉴备份接口已注册 %s', ROUTE); } catch { /* ignore */ }
  }
  try { ctx.inject(['webServer'], (child) => registerRoute(child.webServer)); } catch { /* 无作用域注入 */ }
  registerRoute(ctx.get?.('webServer'));
  log(`dex backup -> ${dexPath()}`);
}
