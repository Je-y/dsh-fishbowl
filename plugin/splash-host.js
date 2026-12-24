/**
 * dsh-splash 宿主半身：把插件自带的开屏视频用一条只读路由递出去。
 *
 * 视频放在 `media/splash.mp4`，浏览器通过 `/api/splash/video` 播放，支持 Range；
 * 日志底下的闭眼静止首帧在 `media/sleep-still.webp`，通过 `/api/splash/still` 读取。
 * 路由只做 loopback + 同源检查（不碰内核认证）：这是插件自带的静态素材，
 * 没有用户数据，也不接受写入。
 */
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const PREFIX = '/api/splash';
function runtimeRoot() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh'), 'wallpaper');
}
/** 开屏素材优先找按需下载的运行时 splash/，旧完整包/开发源码再从 media/ 回退。 */
async function mediaFile(name) {
  const downloaded = join(runtimeRoot(), 'splash', name);
  try { await stat(downloaded); return downloaded; } catch { /* fall through */ }
  return join(HERE, 'media', name);
}
const LOOPBACK = new Set(['127.0.0.1', '[::1]', '::1', 'localhost']);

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

/** 读流 → 响应：pipeline 负责错误与中断清理，避免未处理异常/句柄泄漏。 */
function pipeToResponse(stream, res, onError) {
  pipeline(stream, res).catch((error) => {
    if (error?.code === 'ERR_STREAM_PREMATURE_CLOSE') onError = null;   // 浏览器主动断开是正常情况
    try { onError?.(error); } catch { /* ignore */ }
    try { if (!res.destroyed) res.destroy(); } catch { /* ignore */ }
  });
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
  // 视频源靠 ?v= 区分：
  //   v1（默认）＝老的开屏 7.75s，不透明 mp4
  //   a  ＝日常版第一段（偷吃被抓 → 缩下去 → 只剩碗），不透明 mp4
  //   b  ＝日常版第二段（透明底 webm，浮在界面上演的彩蛋）
  //   knock / knock4 ＝第三版（一次敲击）/ 第四版（三下敲击）
  //   pillow ＝枕头深夜版；crosstalk ＝小绿龙串台（群主篇）
  const SOURCES = {
    v1: { file: 'splash.mp4', type: 'video/mp4' },
    a: { file: 'v2-a.mp4', type: 'video/mp4' },
    b: { file: 'v2-b.webm', type: 'video/webm' },
    knock: { file: 'knock.mp4', type: 'video/mp4' },
    knock4: { file: 'knock-v4.mp4', type: 'video/mp4' },
    pillow: { file: 'pillow.mp4', type: 'video/mp4' },
    crosstalk: { file: 'crosstalk-qunzhu.mp4', type: 'video/mp4' },
  };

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
    if (url.pathname === `${PREFIX}/still`) {
      const still = await mediaFile('sleep-still.webp');
      let info;
      try { info = await stat(still); } catch { res.writeHead(404); res.end(); return; }
      res.writeHead(200, {
        'content-type': 'image/webp',
        'content-length': String(info.size),
        'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
      });
      if (String(req.method ?? 'GET').toUpperCase() === 'HEAD') { res.end(); return; }
      pipeToResponse(createReadStream(still), res, (e) => { try { ctx?.logger?.warn?.(`[dsh-splash] still 流失败: ${e?.message || e}`); } catch { /* ignore */ } });
      return;
    }
    if (url.pathname === `${PREFIX}/poster`) {
      const poster = await mediaFile('pillow.jpg');
      let info;
      try { info = await stat(poster); } catch { res.writeHead(404); res.end(); return; }
      res.writeHead(200, {
        'content-type': 'image/jpeg',
        'content-length': String(info.size),
        'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
      });
      if (String(req.method ?? 'GET').toUpperCase() === 'HEAD') { res.end(); return; }
      pipeToResponse(createReadStream(poster), res, (e) => { try { ctx?.logger?.warn?.(`[dsh-splash] poster 流失败: ${e?.message || e}`); } catch { /* ignore */ } });
      return;
    }
    if (url.pathname !== `${PREFIX}/video`) {
      res.writeHead(404);
      res.end();
      return;
    }
    const src = SOURCES[(url.searchParams.get('v') || 'v1').toLowerCase()] || SOURCES.v1;
    const file = await mediaFile(src.file);
    let info;
    try {
      info = await stat(file);
    } catch {
      res.writeHead(404);
      res.end();
      return;
    }
    const range = parseRange(req.headers.range, info.size);
    const start = range ? range.start : 0;
    const end = range ? range.end : info.size - 1;
    const headers = {
      'content-type': src.type,
      'accept-ranges': 'bytes',
      'content-length': String(end - start + 1),
      'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
    };
    if (range) headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
    res.writeHead(range ? 206 : 200, headers);
    if (String(req.method ?? 'GET').toUpperCase() === 'HEAD') {
      res.end();
      return;
    }
    pipeToResponse(createReadStream(file, { start, end }), res, (e) => { try { ctx?.logger?.warn?.(`[dsh-splash] 视频流失败: ${e?.message || e}`); } catch { /* ignore */ } });
  };

  try {
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(
        () => scoped.webServer.register({ kind: 'prefix', path: PREFIX, handler }),
        'dsh-splash: video',
      );
    });
    ctx?.logger?.info?.('[dsh-splash] ready');
  } catch (e) {
    try {
      ctx?.logger?.error?.(`[dsh-splash] ${e?.stack ?? e}`);
    } catch {
      /* ignore */
    }
  }
}
