import { isTrustedPanelRequest } from './panel-trust.js';
/**
 * 鱼缸的 AI 行为开关（宿主侧设置）+ 系统提示词注入 + /api/aquarium/settings。
 *
 * 为什么放宿主：像「自动整理待办 / 自动记录灵感 / 跨天带待办」会直接影响模型行为或
 * 宿主存储，客户端 localStorage 里的值宿主读不到。数据落和 todo/idea 同一个壁纸数据目录：
 *   <DSH_WALLPAPER_DIR 或 ~/.dsh/wallpaper>/aquarium-settings.json
 *   { autoTodo: true, carryOver: true, autoIdea: true }
 *
 * 读取用同步 fs：系统提示词 text() 是同步回调，设置文件很小，每次读也没关系；
 * 只在设置变更时写，写前 tmp + rename 原子替换。
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const AQUARIUM_SETTINGS_DEFAULTS = Object.freeze({
  autoTodo: true,     // 自动整理待办（用户说的 + 模型建议的都记）
  carryOver: true,    // 跨天时把没做完的带到新单
  met: false,         // 「第一次见面」走过没有（放宿主：换端口 / 清缓存后不会再问一遍）
  autoIdea: true,     // 自动记录灵感（只在用户说记一下/有个想法/突然想到时）
});

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
function rootDir() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
}
export function aquariumSettingsPath() { return join(rootDir(), 'aquarium-settings.json'); }

/** 同步读；坏文件/缺字段都回退默认值，不让设置拖垮插件。 */
export function readAquariumSettings() {
  let raw = {};
  try { raw = JSON.parse(readFileSync(aquariumSettingsPath(), 'utf8')) || {}; } catch { raw = {}; }
  const out = { ...AQUARIUM_SETTINGS_DEFAULTS };
  for (const k of Object.keys(AQUARIUM_SETTINGS_DEFAULTS)) {
    if (typeof raw[k] === 'boolean') out[k] = raw[k];
  }
  return out;
}

export function updateAquariumSettings(patch = {}) {
  // 读-改-写全程同步：Node 单线程下两个请求不会在中间交错，不需要异步写锁。
  // （多进程同时改配置不是支持场景；这里的 tmp + rename 只保证文件不会写坏。）
  const cur = readAquariumSettings();
  const next = { ...cur };
  for (const k of Object.keys(AQUARIUM_SETTINGS_DEFAULTS)) {
    if (patch && typeof patch[k] === 'boolean') next[k] = patch[k];
  }
  const path = aquariumSettingsPath();
  mkdirSync(dirname(path), { recursive: true });
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify({ version: 1, ...next }, null, 2), 'utf8');
  renameSync(tmp, path);
  return next;
}

function sendJson(res, code, body) {
  try {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch { /* ignore */ }
}
async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 16 * 1024) throw new Error('too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** 系统提示词里给模型的规则；开关变化时下一轮就会更新。 */
export function buildAutoPrompt(settings) {
  const s = settings || readAquariumSettings();
  const lines = ['【鱼缸 · 待办与灵感】'];
  if (s.autoTodo) {
    lines.push(
      '- 自动整理待办（开）：这一轮对话里如果你识别到「要做的事」，用 todo 工具（action:"add"）主动记下。' +
      '用户自己说的、以及你在回复里提出且值得去做的建议都算；同一件事不要重复记；只是随口一提、不确定要不要做的不记。',
    );
  } else {
    lines.push('- 自动整理待办（关）：只有用户明确让你记待办（「记一下」「别忘了」「帮我记着」）时才调用 todo，不要自行从对话里整理。');
  }
  if (s.autoIdea) {
    lines.push(
      '- 自动记录灵感（开）：只在用户明确说「记一下」「有个想法」「突然想到」，且内容像想法/点子/创意时才调用 idea 工具。' +
      '记录时同时给 title（短标题 ≤8 字）和 full（原文）；宁缺毋滥，不要从普通聊天里猜，也不要把要做的事记成灵感。',
    );
  } else {
    lines.push('- 自动记录灵感（关）：不要自动记录灵感；只有用户明确说「记一条灵感」「把这个想法记下来」之类时才调用 idea。');
  }
  return lines.join('\n');
}

/**
 * @param {object} ctx Cordis context
 * @param {(m:string)=>void} log
 */
export function applyAquariumSettings(ctx, log = () => {}) {
  const PREFIX = '/api/aquarium/settings';
  const handle = async (req, res, peer) => {
    if (!peer && !isTrustedPanelRequest(req.headers)) { sendJson(res, 403, { ok: false }); return; }
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') {
      sendJson(res, 200, { ok: true, settings: readAquariumSettings(), at: Date.now() });
      return;
    }
    if (method !== 'POST' && method !== 'PUT') { sendJson(res, 405, { ok: false }); return; }
    let payload;
    try { payload = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { ok: false, error: 'bad json' }); return; }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { sendJson(res, 400, { ok: false, error: 'bad payload' }); return; }
    const settings = updateAquariumSettings(payload);
    sendJson(res, 200, { ok: true, settings, at: Date.now() });
  };
  let currentServer = null;
  const registerRoute = (webServer) => {
    if (!webServer || typeof webServer.register !== 'function') return;
    if (webServer === currentServer) return;
    currentServer = webServer;
    const unregister = webServer.register({ kind: 'prefix', path: PREFIX, handler: (req, res, peer) => void handle(req, res, peer) });
    ctx.effect(() => () => {
      try { unregister(); } catch { /* ignore */ }
      if (currentServer === webServer) currentServer = null;
    }, 'dsh-aquarium: settings route');
  };
  try { ctx.inject(['webServer'], (child) => registerRoute(child.webServer)); } catch { /* ignore */ }
  try { registerRoute(ctx.get?.('webServer')); } catch { /* ignore */ }

  // 给模型的行为提示（放最后，尽量不破坏前面的前缀缓存；内容只在开关变化时变）
  try {
    ctx.inject(['systemPrompt'], (scoped) => {
      scoped.effect(() => {
        return scoped.systemPrompt.section({
          name: 'aquarium:todo-idea',
          order: 90000,
          interpolate: false,
          text: () => buildAutoPrompt(readAquariumSettings()),
        });
      }, 'dsh-aquarium: todo/idea prompt');
    });
  } catch (e) {
    log(`[dsh-aquarium] 自动整理提示词挂不上：${e?.message || e}`);
  }
  log(`aquarium settings -> ${aquariumSettingsPath()}`);
}
