/**
 * dsh-toss 宿主半身：翻资料场景的两条只读路由。
 *
 *   GET /api/toss/asset/<name>.webp              插件自带的 56 张纸片/道具贴图（含 0.54.0 新加的 8 对梗纸）（同一处 assets/toss/）
 *   GET /api/toss/stream?since=<n>&session=<id>  实时块事件（思考 / 正文 / 工具 / 报错 / 收尾）
 *
 * 为什么在宿主侧读流：客户端要拿实时块事件得走 `ctx.sessions`，但那个服务要先 retain
 * 一个会话引用，eventSource 每次给的还是整个窗口、要自己按 seq 去重。宿主 root ctx 上
 * 一句 `ctx.on('agent/assistant-stream')` 就全有了，客户端只要轮询一个自增的 n。
 *
 * 只读、只服务插件自带素材，不接受写入。鉴权和 splash-host 一样：只做 loopback + 同源。
 */
import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PREFIX = '/api/toss';
const ASSET_DIR = join(HERE, 'assets', 'toss');
const ASSET_RE = /^[a-z0-9_]{1,24}\.webp$/;
const LOOPBACK = new Set(['127.0.0.1', '[::1]', '::1', 'localhost']);
const KEEP = 400;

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

function rejected(req) {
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

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    'cache-control': 'no-store',
  });
  res.end(body);
}

export function apply(ctx, log = () => {}) {
  /** 环形缓冲：客户端拿 `since=n` 来追，落后太多也不报错，只是前面那段没了。 */
  let seq = 0;
  const buf = [];
  /** 子代理的会话要排除：`.header.origin === 'subagent'`，否则并行子任务会一起喂进场景。 */
  const subSessions = new Set();
  /**
   * 已经被流喂过的工具调用 id。
   * 流（assistant-stream）和落盘事件（session/event 的 tool/call）是同一件事的两个来源：
   * 流先到、落盘后到，按 callId 去重，免得同一次调用计两次分。
   * 反过来，如果哪天 assistant-stream 没送到插件，这条路还能兜住工具调用。
   */
  const seenCalls = new Set();

  const push = (item) => {
    item.n = ++seq;
    buf.push(item);
    if (buf.length > KEEP) buf.splice(0, buf.length - KEEP);
  };

  try {
    ctx.on('agent/assistant-stream', (payload) => {
      const frame = payload?.frame;
      if (!frame || frame.type !== 'chunk') return;   // start / end 不要
      const id = payload?.agent?.id;
      if (!id || subSessions.has(id)) return;
      const ch = frame.chunk;
      if (ch?.type === 'block-end' && ch.block?.type === 'tool-call' && ch.block.id) {
        seenCalls.add(String(ch.block.id));
        if (seenCalls.size > 500) seenCalls.clear();
      }
      push({ session: String(id), at: Date.now(), chunk: ch });
    });
  } catch (e) {
    log(`[dsh-toss] 订阅 assistant-stream 失败：${e?.message ?? e}`);
  }

  try {
    ctx.on('session/event', (session, event) => {
      try {
        const id = session?.id;
        if (!id) return;
        if (session?.header?.origin === 'subagent') { subSessions.add(String(id)); return; }
        if (event?.type === 'tool/result' && event?.data?.error) {
          const err = event.data.error;
          push({ session: String(id), at: Date.now(), event: 'tool-error', name: err.name, code: err.code });
        } else if (event?.type === 'tool/call') {
          const callId = String(event?.data?.callId ?? '');
          if (callId && seenCalls.has(callId)) return;   // 流已经喂过，别重复计分
          push({ session: String(id), at: Date.now(), event: 'tool', name: event?.data?.name || '' });
        } else if (event?.type === 'turn/end') {
          push({ session: String(id), at: Date.now(), event: 'turn-end', reason: event?.data?.reason?.kind });
        }
      } catch { /* 单条事件出错不影响别的 */ }
    });
  } catch (e) {
    log(`[dsh-toss] 订阅 session/event 失败：${e?.message ?? e}`);
  }

  const handler = async (req, res, peer) => {
    if (!peer && rejected(req)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    let url;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }

    if (url.pathname === `${PREFIX}/stream`) {
      const since = Number(url.searchParams.get('since') || 0) || 0;
      const session = url.searchParams.get('session') || '';
      const items = session ? buf.filter((it) => it.n > since && it.session === session) : [];
      sendJson(res, 200, { now: seq, session, items });
      return;
    }

    if (url.pathname.startsWith(`${PREFIX}/asset/`)) {
      let name;
      try {
        name = decodeURIComponent(url.pathname.slice(`${PREFIX}/asset/`.length));
      } catch {
        // 地址里有 %ZZ 之类的坏编码：当普通坏请求结束，别抛未捕获异常把请求挂住。
        res.writeHead(404);
        res.end();
        return;
      }
      if (!ASSET_RE.test(name)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const file = join(ASSET_DIR, name);
      let info;
      try {
        info = await stat(file);
      } catch {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'content-type': 'image/webp',
        'content-length': String(info.size),
        'cache-control': 'private, max-age=600',
      });
      if (String(req.method ?? 'GET').toUpperCase() === 'HEAD') { res.end(); return; }
      try {
        res.end(await readFile(file));
      } catch {
        try { res.destroy(); } catch { /* ignore */ }
      }
      return;
    }

    res.writeHead(404);
    res.end();
  };

  try {
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(
        () => scoped.webServer.register({ kind: 'prefix', path: PREFIX, handler }),
        'dsh-toss: routes',
      );
    });
    log('[dsh-toss] ready');
  } catch (e) {
    log(`[dsh-toss] 注册路由失败：${e?.message ?? e}`);
  }
}
