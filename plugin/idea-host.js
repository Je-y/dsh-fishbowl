import { isTrustedPanelRequest } from './panel-trust.js';
/**
 * 灵感（壁纸玻璃上的荧光手写字）—— 宿主工具 + 设置页接口 + 文件存储。
 *
 * 灵感 = 想法 / 点子 / 创意，不是要做的事（要做的事走 todo 工具）。
 * 存储走 idea-store.js（~/.dsh/wallpaper/ideas.json，或 DSH_WALLPAPER_DIR）。
 *
 * 路由：GET  /api/aquarium/ideas → { ok, items, at }
 *       POST /api/aquarium/ideas  body { action, ... } → { ok, items, ... , at }
 *         action：add / list / done / undo / toggle / remove / clear /
 *                 pin / unpin / togglePin / title / seen / toTodo
 * 工具：idea（action: add / list / done / undo / remove / clear / toggle / pin / unpin / title）
 *       只在用户明确要记“灵感/想法/点子”时调用；宁缺毋滥，不要主动从聊天里猜。
 */

import {
  addIdeaItems,
  normalizeIdeaText,
  readIdeaStore,
  ideaDataPath,
  updateIdeaItems,
} from './idea-store.js';
import { addTodoItems, readTodoState } from './todo-store.js';

const PREFIX = '/api/aquarium/ideas';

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
    if (total > 64 * 1024) throw new Error('too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
function sessionTitleOf(ctx, exec) {
  try {
    const sid = String(exec?.agent?.id ?? exec?.agent?.session?.id ?? '');
    const sessions = ctx.get?.('sessions');
    const titles = ctx.get?.('sessionTitle');
    const session = (sid && sessions?.get?.(sid)) || exec?.agent?.session;
    const snap = session && titles?.get?.(session);
    return snap && snap.title ? String(snap.title) : '';
  } catch { return ''; }
}

function ideaText(items, includeDone = true) {
  if (!items.length) return '还没有记下灵感。';
  const open = items.filter((it) => !it.realizedAt).length;
  const done = items.length - open;
  const lines = [`灵感（未实现 ${open}，已实现 ${done}）：`];
  for (const it of items) {
    if (!includeDone && it.realizedAt) continue;
    lines.push(`- [${it.realizedAt ? 'x' : ' '}] ${it.title}：${it.full}  (id: ${it.id}${it.pinned ? ', 置顶' : ''})`);
  }
  return lines.join('\n');
}

function selectedPayload(args = {}) {
  const sel = {};
  if (Array.isArray(args.ids)) sel.ids = args.ids;
  if (typeof args.id === 'string' && args.id.trim()) sel.ids = [...(sel.ids || []), args.id];
  if (typeof args.match === 'string' && args.match.trim()) sel.match = args.match;
  return sel;
}
function hasSelector(sel) {
  return (Array.isArray(sel.ids) && sel.ids.length > 0) || !!sel.match;
}

const IDEA_TOOL_DESCRIPTION = `灵感便签：写在壁纸玻璃上的荧光手写字，跨会话保存（最多 500 条；短标题 ≤8 字，原文 ≤240 字）。灵感是“想法 / 点子 / 创意 / 想做的功能”，不是要做的事（待办 / 提醒用 todo 工具）。

什么时候调用（重要，宁缺毋滥）：
- 只在用户明确让你记下“灵感 / 想法 / 点子”时才调用：例如「有个想法…」「记一条灵感…」「把这个点子记下来」「记一下这个想法」「突然想到…」（自动记录灵感开着时）。
- 不要从普通聊天里自行总结、猜测“这句算不算灵感”；没把握就不要记。宁可漏掉，也不要把玻璃写满。
- 如果用户说的是要做的事 / 提醒（「记一下明早交水电费」「别忘了买猫粮」），用 todo 工具，不要记成灵感。
- 不要凭空编灵感；用户给一个想法就记 1 条，不要拆成多条，也不要替用户扩写。

action：
- "add"：items（1–4 条原文，每条 ≤240 字）加入灵感；titles 与 items 一一对应，每条 ≤8 字的短标题，要一起生成；未实现的同名原文会跳过；会自动带上当前会话名。
- "list"：查看（返回 id、短标题、原文、状态、是否置顶）；includeDone 默认 true。
- "done" / "undo" / "toggle"：标记已实现 / 改回未实现 / 切换；优先用 list 返回的 ids（或 match 文字片段）。
- "pin" / "unpin"：置顶 / 取消置顶（置顶的优先上玻璃）。
- "title"：改短标题（配 ids/match + title，≤8 字）。
- "remove"：删除匹配项。
- "clear"：清空（doneOnly:true 只清已实现）；只有用户明确要求清空时才用。
记完在回复正文里自然告诉用户即可；也可以在 设置里的「鱼缸 → 待办与灵感」 → 灵感 里查看/管理。`;

/**
 * @param {object} ctx Cordis context
 * @param {(m:string)=>void} log
 */
export function applyIdea(ctx, log = () => {}) {
  const handle = async (req, res, peer) => {
    try {
      if (!peer && !isTrustedPanelRequest(req.headers)) { sendJson(res, 403, { ok: false }); return; }
      const method = String(req.method || 'GET').toUpperCase();
      if (method === 'GET' || method === 'HEAD') {
        const items = await readIdeaStore();
        sendJson(res, 200, { ok: true, items, at: Date.now() });
        return;
      }
      if (method !== 'POST' && method !== 'PUT') { sendJson(res, 405, { ok: false }); return; }
      let payload;
      try { payload = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { ok: false, error: 'bad json' }); return; }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { sendJson(res, 400, { ok: false, error: 'bad payload' }); return; }
      const action = String(payload.action || '').toLowerCase();
      if (action === 'totodo') {
        const id = String(payload.id || (Array.isArray(payload.ids) ? payload.ids[0] : '') || '').trim();
        if (!id) { sendJson(res, 400, { ok: false, error: 'missing id' }); return; }
        const before = await readIdeaStore();
        const idea = before.find((it) => it.id === id);
        if (!idea) { sendJson(res, 404, { ok: false, error: 'idea not found' }); return; }
        let todoId = idea.todoId;
        if (!todoId || !(await readTodoState()).items.some((t) => t.id === todoId)) {
          const r = await addTodoItems([idea.full.slice(0, 80)], { source: idea.source });
          const added = r.added[0] || r.items.find((t) => !t.done && t.text === idea.full.slice(0, 80));
          if (added) {
            todoId = added.id;
            await updateIdeaItems('linkTodo', { ids: [id] }, { todoId });
          }
        }
        const st = await readTodoState();
        sendJson(res, 200, { ok: true, items: await readIdeaStore(), todoId: todoId || null, todos: st.items, receipt: st.receipt, at: Date.now() });
        return;
      }
      let items;
      if (action === 'add') {
        const r = await addIdeaItems(payload.items, { titles: payload.titles, source: typeof payload.source === 'string' ? payload.source : '' });
        items = r.items;
      } else if (action === 'list') {
        items = await readIdeaStore();
      } else if (['done', 'undo', 'toggle', 'remove', 'clear', 'pin', 'unpin', 'togglepin', 'title', 'seen'].includes(action)) {
        const sel = selectedPayload(payload);
        if (action !== 'clear' && action !== 'seen' && !hasSelector(sel)) { sendJson(res, 400, { ok: false, error: 'missing id/ids/match' }); return; }
        if (action === 'seen' && !hasSelector(sel)) { sendJson(res, 400, { ok: false, error: 'missing id/ids' }); return; }
        if (action === 'clear') sel.doneOnly = payload.doneOnly === true;
        const extra = {};
        if (action === 'title') extra.title = payload.title;
        const r = await updateIdeaItems(action === 'togglepin' ? 'togglePin' : action, sel, extra);
        items = r.items;
      } else {
        sendJson(res, 400, { ok: false, error: 'unknown action' });
        return;
      }
      sendJson(res, 200, { ok: true, items, at: Date.now() });
    } catch (e) {
      try { log(`ideas 接口失败: ${e?.message || e}`); } catch { /* ignore */ }
      sendJson(res, 500, { ok: false });
    }
  };

  let currentServer = null;
  function registerRoute(webServer) {
    if (!webServer || typeof webServer.register !== 'function') return;
    if (webServer === currentServer) return;
    currentServer = webServer;
    const unregister = webServer.register({ kind: 'prefix', path: PREFIX, handler: (req, res, peer) => void handle(req, res, peer) });
    ctx.effect(() => () => {
      try { unregister(); } catch { /* ignore */ }
      if (currentServer === webServer) currentServer = null;
    }, 'dsh-aquarium: ideas route');
  }
  try { ctx.inject(['webServer'], (child) => registerRoute(child.webServer)); } catch { /* ignore */ }
  try { registerRoute(ctx.get?.('webServer')); } catch { /* ignore */ }

  // ── Agent 工具 ───────────────────────────────────────────────
  try {
    ctx.inject(['tools'], (scoped) => {
      scoped.effect(() => {
        try {
          const dispose = scoped.tools.register({
            name: 'idea',
            description: IDEA_TOOL_DESCRIPTION,
            parameters: {
              type: 'object',
              properties: {
                action: { type: 'string', enum: ['add', 'list', 'done', 'undo', 'remove', 'clear', 'toggle', 'pin', 'unpin', 'title'], description: '要做的灵感操作' },
                items: { type: 'array', items: { type: 'string' }, description: 'action:"add"：1–4 条灵感原文，每条 ≤240 字；只在用户明确要记灵感时传' },
                titles: { type: 'array', items: { type: 'string' }, description: 'action:"add"：与 items 一一对应的短标题，每条 ≤8 字，要一起生成' },
                ids: { type: 'array', items: { type: 'string' }, description: 'action:"done"/"undo"/"remove"/"toggle"/"pin"/"unpin"/"title"：用 list 返回的 id 指定条目' },
                id: { type: 'string', description: '只有一条时可直接给单个 id' },
                match: { type: 'string', description: '按文字片段匹配条目（找不到 id 时用；可能匹配多条）' },
                title: { type: 'string', description: 'action:"title"：新的短标题（≤8 字）' },
                includeDone: { type: 'boolean', description: 'action:"list"：是否包含已实现（默认 true）' },
                doneOnly: { type: 'boolean', description: 'action:"clear"：只清已实现（默认 false = 全清）' },
              },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  ok: { type: 'boolean' },
                  text: { type: 'string' },
                },
              },
              render(args, value) {
                return [{ type: 'text', text: value && typeof value.text === 'string' ? value.text : '已完成。' }];
              },
            },
            timeoutMs: 15000,
            isConcurrencySafe() { return false; },
            async execute(args = {}, exec) {
              const action = String(args.action || 'list').trim().toLowerCase();
              if (action === 'add') {
                const source = sessionTitleOf(ctx, exec);
                const r = await addIdeaItems(args.items, { titles: args.titles, source });
                const skipped = r.skipped.length ? `；跳过 ${r.skipped.length} 条（重复或已满）` : '';
                return { ok: true, text: `已记下 ${r.added.length} 条灵感${skipped}。\n${ideaText(r.items)}` };
              }
              if (action === 'list') {
                const items = await readIdeaStore();
                return { ok: true, text: ideaText(items, args.includeDone !== false) };
              }
              const sel = selectedPayload(args);
              if (action !== 'clear' && !hasSelector(sel)) {
                return { ok: false, text: '需要 ids 或 match 来指定灵感条目（可以先 action:"list" 看 id）。' };
              }
              if (!['done', 'undo', 'remove', 'toggle', 'clear', 'pin', 'unpin', 'title'].includes(action)) {
                return { ok: false, text: 'action 只能是 add / list / done / undo / remove / toggle / pin / unpin / title / clear。' };
              }
              if (action === 'clear') sel.doneOnly = args.doneOnly === true;
              const r = await updateIdeaItems(action, sel, action === 'title' ? { title: args.title } : {});
              if (r.ambiguous.length) {
                return { ok: false, text: `「${args.match}」对上了 ${r.ambiguous.length} 条，还没有改动。请用 ids 指定，拿不准就问用户：\n${r.ambiguous.map((it) => `- ${it.id}：${it.title}`).join('\n')}` };
              }
              const verb = { done: '标记已实现', undo: '改回未实现', remove: '删除', toggle: '切换状态', clear: '清空', pin: '置顶', unpin: '取消置顶', title: '改短标题' }[action];
              const tail = r.changed.length ? `已${verb} ${r.changed.length} 条。` : `没有匹配到可${verb}的条目。`;
              return { ok: true, text: `${tail}\n${ideaText(r.items)}` };
            },
          });
          log(`[dsh-aquarium] 已注册 idea 工具（数据: ${ideaDataPath()}）`);
          return dispose;
        } catch (e) {
          const msg = String(e?.message ?? e);
          if (/already registered/i.test(msg)) { log('[dsh-aquarium] idea 工具已存在，跳过'); return () => {}; }
          throw e;
        }
      }, 'dsh-aquarium: idea tool');
    });
  } catch (e) {
    log(`[dsh-aquarium] 注册 idea 工具失败：${e?.message ?? e}`);
  }

  log(`idea store -> ${ideaDataPath()}`);
}

export { normalizeIdeaText };
