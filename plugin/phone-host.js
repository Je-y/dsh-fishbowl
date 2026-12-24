/**
 * dsh-phone —— 宿主半身。
 *
 * 只做两件事：
 *   1. 读助手最终正文里的 ```dsh-show 标记（回复结束时发一条事件给客户端）；
 *   2. 递 `assets/phone/screens.json`（手机逐帧屏幕四角）。
 *
 * 给手机屏幕画什么、要不要拿手机，全由客户端决定。这里只读、只发事件，
 * 不写会话、不碰桌面。鉴权和 toss / splash 一样：只做 loopback + 同源。
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const PREFIX = '/api/phone';
const HERE = dirname(fileURLToPath(import.meta.url));
const SCREENS = join(HERE, 'assets', 'phone', 'screens.json');
function runtimeRoot() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh'), 'wallpaper');
}
const KEEP = 80;
const LOOPBACK = new Set(['127.0.0.1', '[::1]', '::1', 'localhost']);

const SHOW_PHONE_PAGES = ['contacts', 'moments', 'news', 'recipe', 'stock', 'video', 'shorts', 'live'];

/** 把 show_phone 工具参数规整成一段 dsh-show 负载（客户端仍会再清洗一次）。 */
function buildShowPhonePayload(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('show_phone 参数必须是对象');
  const kind = String(args.kind || '').trim().toLowerCase();
  const say = typeof args.say === 'string' ? args.say.trim().slice(0, 21) : '';
  const o = { kind };
  if (kind === 'say') {
    const t = String(args.text || '').trim();
    if (!t) throw new Error('kind:"say" 需要非空 text（≤21 字）');
    o.text = t.slice(0, 21);
    return o;
  }
  if (kind === 'note') {
    const text = String(args.text || '').trim();
    if (!text) throw new Error('kind:"note" 需要非空 text（≤40 字）');
    o.text = text.slice(0, 40);
    const title = String(args.title || '').trim();
    if (title) o.title = title.slice(0, 12);
    if (say) o.say = say;
    return o;
  }
  if (kind === 'list') {
    const items = (Array.isArray(args.items) ? args.items : [])
      .map((x) => String(x == null ? '' : x).trim()).filter(Boolean).slice(0, 3).map((x) => x.slice(0, 14));
    if (!items.length) throw new Error('kind:"list" 需要 1–3 条非空 items');
    o.title = String(args.title || '清单').trim().slice(0, 12) || '清单';
    o.items = items;
    if (say) o.say = say;
    return o;
  }
  if (kind === 'chat') {
    const lines = (Array.isArray(args.lines) ? args.lines : []).map((l) => {
      if (!l || typeof l !== 'object') return null;
      if (l.sys != null) {
        const t = String(l.sys).trim().slice(0, 30);
        return t ? { sys: t } : null;
      }
      const out = {};
      const from = String(l.from || '').trim().slice(0, 6);
      if (from) out.from = from;
      const sticker = String(l.sticker || '').trim().slice(0, 24);
      if (sticker) out.sticker = sticker;
      if (l.text != null) out.text = String(l.text).trim().slice(0, 16);
      if (!out.text && !out.sticker) return null;
      return out;
    }).filter(Boolean).slice(0, 6);
    if (!lines.length) throw new Error('kind:"chat" 需要 1–6 行 lines（{from,text} / {from,sticker} / {sys}）');
    const title = String(args.title || '').trim();
    if (title) o.title = title.slice(0, 12);
    o.lines = lines;
    if (say) o.say = say;
    return o;
  }
  if (kind === 'page') {
    const page = String(args.page || '').trim().toLowerCase();
    if (!SHOW_PHONE_PAGES.includes(page)) throw new Error('kind:"page" 的 page 必须是 contacts/moments/news/recipe/stock/video/shorts/live');
    o.page = page;
    if (page === 'news') {
      const news = (Array.isArray(args.news) ? args.news : []).map((it) => {
        if (!it || typeof it !== 'object') return null;
        const title = String(it.title || '').trim();
        if (!title) return null;
        const out = { title: title.slice(0, 120) };
        for (const k of ['source', 'time']) {
          const v = String(it[k] || '').trim();
          if (v) out[k] = v.slice(0, 40);
        }
        return out;
      }).filter(Boolean).slice(0, 8);
      if (!news.length) throw new Error('page:"news" 必须带 1–8 条真实新闻 news（title 必填，可带 source/time）；先用 web_search 查当天新闻，不要复用示例或编造');
      o.items = news;
    }
    if (args.mood != null) {
      const mood = String(args.mood).trim().toLowerCase();
      if (['up', 'down', 'crash', 'flat'].includes(mood)) o.mood = mood;
    }
    if (say) o.say = say;
    return o;
  }
  throw new Error('kind 必须是 note / list / chat / page / say');
}

const SHOW_PHONE_TOOL_DESCRIPTION = `在一段普通对话回复之外，把手机屏幕上的内容拿给用户看（壁纸插件会播放拿手机动画）。
什么时候用：闲聊、而且确实有东西想给用户看时（聊天记录、联系人、朋友圈、新闻、菜谱、股票、视频/直播页面）。工作汇报、代码结果、正式回答不要用。便签/小清单不再由助手工具触发，改由壁纸插件按时间主动举手机展示。
用法：正常写你的回复正文，再调用本工具；工具参数不会出现在对话正文里。调用后继续把要说的话完整回复给用户，不要提到本工具，也不要因为展示手机而缩短、省略或改写正文。
- kind:"chat"：{title?, lines: 1–6 行 {from,text} / {from,sticker} / {sys}；from 自己写“她”}
- kind:"page"：{page, say?}；page=contacts/moments/news/recipe/stock/video/shorts/live；stock 可带 mood；page:"news" 必须带 news 字段（真实新闻；先用 web_search 查当天新闻，1–8 条 {title,source,time}；不要编造或复用示例；没搜到就不要调用本工具）
- kind:"say"：{text≤21}，不拿手机，只让小胖鱼单独说一句
- 可选 say（≤21 字）替换小胖鱼展示时的引子。
- 一次回复最多调用一次本工具；如果用户只是在正常聊天/工作，不要调用。`;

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
  /** 环形缓冲：客户端拿 since=n 来追。 */
  let seq = 0;
  const buf = [];
  /** 子代理不掏手机。 */
  const subSessions = new Set();
  /** 正在流式拼接的一次 attempt：按 block index 收 text-delta。 */
  const attempts = new Map();
  /** 本条 turn 最近一次 committed 的助手正文；turn/start 清掉，turn/end 取走。 */
  const latest = new Map();
  /** show_phone 工具本轮存下的展示负载（sessionId → { text, at }）；turn/end 成功后再推给客户端。 */
  const toolShows = new Map();

  const push = (item) => {
    item.n = ++seq;
    buf.push(item);
    if (buf.length > KEEP) buf.splice(0, buf.length - KEEP);
  };
  const attemptOf = (id) => {
    let a = attempts.get(id);
    if (!a) { a = { blocks: new Map() }; attempts.set(id, a); }
    return a;
  };

  try {
    ctx.on('agent/assistant-stream', (payload) => {
      const id = payload?.agent?.id;
      if (!id || subSessions.has(String(id))) return;
      const frame = payload?.frame;
      if (!frame) return;
      if (frame.type === 'start') {
        attempts.set(String(id), { blocks: new Map() });
        return;
      }
      if (frame.type === 'chunk') {
        const ch = frame.chunk;
        if (!ch) return;
        const a = attemptOf(String(id));
        if (ch.type === 'text-delta') {
          const cur = a.blocks.get(ch.index) ?? '';
          a.blocks.set(ch.index, cur + String(ch.text ?? ''));
        } else if (ch.type === 'block-end' && ch.block?.type === 'text' && typeof ch.block.text === 'string') {
          if (!a.blocks.has(ch.index)) a.blocks.set(ch.index, ch.block.text);
        }
        return;
      }
      if (frame.type === 'end') {
        const key = String(id);
        const a = attempts.get(key);
        attempts.delete(key);
        if (!a || frame.outcome?.kind !== 'committed') return;
        const text = [...a.blocks.entries()]
          .sort((x, y) => x[0] - y[0])
          .map(([, v]) => v)
          .join('\n');
        latest.set(key, { text, at: Date.now() });
      }
    });
  } catch (e) {
    log(`[dsh-phone] 订阅 assistant-stream 失败：${e?.message ?? e}`);
  }

  try {
    ctx.on('session/event', (session, event) => {
      try {
        const id = session?.id;
        if (!id) return;
        if (session?.header?.origin === 'subagent') { subSessions.add(String(id)); return; }
        if (event?.type === 'turn/start') {
          latest.delete(String(id));
          toolShows.delete(String(id));
        } else if (event?.type === 'turn/end') {
          const show = toolShows.get(String(id));
          toolShows.delete(String(id));
          const t = latest.get(String(id));
          latest.delete(String(id));
          if (event?.data?.reason?.kind !== 'completed') return;
          if (show) {
            // 工具侧通道：参数单独传给客户端，正文没有隐藏块。
            push({ session: String(id), at: show.at, text: show.text });
          } else if (t && t.text.includes('```dsh-show')) {
            // 兼容旧提示词/手写块：没有工具调用时才看正文里的隐藏块。
            push({ session: String(id), at: t.at, text: t.text.slice(-32000) });
          }
        }
      } catch { /* 单条事件出错不影响别的 */ }
    });
  } catch (e) {
    log(`[dsh-phone] 订阅 session/event 失败：${e?.message ?? e}`);
  }

  // 工具侧通道：模型调用 show_phone，参数不写进回复正文；正常回答不受影响。
  try {
    ctx.inject(['tools'], (scoped) => {
      scoped.effect(() => {
        try {
          const dispose = scoped.tools.register({
            name: 'show_phone',
            description: SHOW_PHONE_TOOL_DESCRIPTION,
            // 注意：tools.register() 直接收「编译好的 JSON Schema」，不会把属性表包成 type:'object'
            //（那步只有 defineTool() 做）。这里原来传的是裸属性表 → 根上出现对象型的 title，
            // 模型侧校验报 Invalid schema for function 'show_phone': at '/title' ... not of type "string"，
            // 导致整个会话每一轮都失败。所以这里手动包一层。
            parameters: {
              type: 'object',
              properties: {
                kind: { type: 'string', enum: ['chat', 'page', 'say'], description: '要展示什么；正常回复照常写，不要写进正文（便签由插件主动展示，不走这个工具）' },
                page: { type: 'string', enum: SHOW_PHONE_PAGES, description: 'kind:"page" 时必填' },
                title: { type: 'string', description: '≤12 字；chat 可选' },
                text: { type: 'string', description: 'kind:"say" 时是那句话 ≤21 字' },
                news: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                      title: { type: 'string' },
                      source: { type: 'string' },
                      time: { type: 'string' },
                    },
                  },
                  description: 'kind:"page" 且 page:"news"：1–8 条真实新闻，title 必填，可带 source/time；先 web_search 查当天新闻，禁止编造/复用示例',
                },
                lines: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                      from: { type: 'string' },
                      text: { type: 'string' },
                      sticker: { type: 'string' },
                      sys: { type: 'string' },
                    },
                  },
                  description: 'kind:"chat"：1–6 行；文字 {from,text}、表情 {from,sticker}、系统行 {sys}；自己 from 写“她”',
                },
                mood: { type: 'string', enum: ['up', 'down', 'crash', 'flat'], description: 'page:"stock" 可选' },
                say: { type: 'string', description: '可选 ≤21 字，替换小胖鱼展示时的引子' },
              },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  ok: { type: 'boolean' },
                  status: { type: 'string' },
                },
              },
              render(args, value) {
                return [{ type: 'text', text: '已安排手机展示。继续正常回复用户即可（不要提到本工具）。' }];
              },
            },
            timeoutMs: 15000,
            isConcurrencySafe() { return false; },
            async execute(args, exec) {
              const sid = String(exec?.agent?.id ?? '');
              if (!sid) throw new Error('show_phone 只能在会话里调用');
              const payload = buildShowPhonePayload(args);
              const text = '```dsh-show\n' + JSON.stringify(payload) + '\n```';
              toolShows.set(sid, { text, at: Date.now() });
              return { ok: true, status: 'queued' };
            },
          });
          log('[dsh-phone] 已注册工具 show_phone（工具侧通道）');
          return dispose;
        } catch (e) {
          const msg = String(e?.message ?? e);
          if (/already registered/i.test(msg)) { log('[dsh-phone] show_phone 已经注册过，跳过'); return () => {}; }
          throw e;
        }
      }, 'dsh-phone: show_phone tool');
    });
  } catch (e) {
    log(`[dsh-phone] 注册 show_phone 工具失败：${e?.message ?? e}`);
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

    if (url.pathname === `${PREFIX}/screens`) {
      try {
        const data = await readFile(SCREENS);
        res.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'content-length': String(data.length),
          'cache-control': 'no-store',
        });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end();
      }
      return;
    }

    // 手机屏幕内容工程（PhoneUI）：脚本与素材。
    // 脚本只开放白名单文件；素材只开放 assets/chat、assets/stickers、assets/fonts、assets/phone-covers 四个目录。
    if (url.pathname.startsWith(`${PREFIX}/ui/`)) {
      const name = url.pathname.slice(`${PREFIX}/ui/`.length);
      const UI_FILES = new Set(['core.js', 'page-chat.js', 'page-stock.js', 'page-video.js', 'page-news.js', 'page-recipe.js', 'page-social.js', 'page-live.js', 'page-shorts.js', 'page-memo.js', 'feed.js', 'scenes.js']);
      if (!UI_FILES.has(name)) { res.writeHead(404); res.end(); return; }
      try {
        const data = await readFile(join(HERE, 'phone-ui', name));
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'content-length': String(data.length),
          'cache-control': 'no-store',
        });
        res.end(data);
      } catch { res.writeHead(404); res.end(); }
      return;
    }

    if (url.pathname.startsWith(`${PREFIX}/assets/`)) {
      let rel = '';
      try { rel = decodeURIComponent(url.pathname.slice(`${PREFIX}/assets/`.length)); } catch { /* ignore */ }
      const ok = /^(chat|stickers|fonts|phone-covers)\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/.test(rel) && !rel.includes('..');
      if (!ok) { res.writeHead(404); res.end(); return; }
      const ext = (rel.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
      const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' }[ext];
      if (!type) { res.writeHead(404); res.end(); return; }
      try {
        let data;
        if (rel.startsWith('fonts/')) {
          const name = rel.slice('fonts/'.length);
          try { data = await readFile(join(runtimeRoot(), 'fonts', name)); }
          catch { data = await readFile(join(HERE, 'assets', rel)); }
        } else {
          data = await readFile(join(HERE, 'assets', rel));
        }
        res.writeHead(200, {
          'content-type': type,
          'content-length': String(data.length),
          'cache-control': 'no-store',
        });
        res.end(data);
      } catch { res.writeHead(404); res.end(); }
      return;
    }

    if (url.pathname.startsWith(`${PREFIX}/mood/`)) {
      const name = url.pathname.slice(`${PREFIX}/mood/`.length);
      if (!/^[a-z0-9-]+\.(?:jpg|json)$/i.test(name)) {
        res.writeHead(404);
        res.end();
        return;
      }
      try {
        const data = await readFile(join(HERE, 'assets', 'phone', 'phone-mood', name));
        res.writeHead(200, {
          'content-type': name.toLowerCase().endsWith('.json') ? 'application/json; charset=utf-8' : 'image/jpeg',
          'content-length': String(data.length),
          'cache-control': 'no-store',
        });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end();
      }
      return;
    }

    if (url.pathname === `${PREFIX}/stream`) {
      const rawSince = Number(url.searchParams.get('since') || 0) || 0;
      // 宿主/插件重启后 seq 会从 0 重新开始；旧客户端还拿着更大的 since 时，
      // 若不处理会把之后的新事件全部过滤掉（手机永远不出来）。since 大于当前 seq 时当作从头追。
      const since = rawSince > seq ? 0 : rawSince;
      const session = url.searchParams.get('session') || '';
      const items = session ? buf.filter((it) => it.n > since && it.session === session) : [];
      sendJson(res, 200, { now: seq, session, items });
      return;
    }

    res.writeHead(404);
    res.end();
  };

  try {
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(
        () => scoped.webServer.register({ kind: 'prefix', path: PREFIX, handler }),
        'dsh-phone: routes',
      );
    });
    log('[dsh-phone] ready');
  } catch (e) {
    log(`[dsh-phone] 注册路由失败：${e?.message ?? e}`);
  }
}
