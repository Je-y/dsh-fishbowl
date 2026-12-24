import { isTrustedPanelRequest } from './panel-trust.js';
/**
 * 持久待办 —— 宿主工具 + 设置页接口 + 文件存储。
 *
 * 存储走 todo-store.js（~/.dsh/wallpaper/todos.json，或 DSH_WALLPAPER_DIR）。
 * 不是定时提醒；只负责“记下来、以后还能看到、勾掉、改、删”。
 *
 * 路由：GET  /api/aquarium/todos → { ok, items, receipt, at }
 *       POST /api/aquarium/todos  body { action, ids?, match?, id?, items?, text?, source?, doneOnly? } → { ok, items, receipt, at }
 * 工具：todo（action: add / list / done / undo / remove / clear / toggle / edit）
 *       - 来自哪个会话：工具调用时取当前会话标题（sessions + sessionTitle 服务）存 source；
 *         设置页手动添加的 source 为空。
 *       - 一条待办完成后，会把「转成待办」的灵感自动标为已实现（idea-store.realizeIdeasByTodoIds）。
 *       - 跨天换单由 todo-store 在读/写时自动处理（本地时间 0 点为界）。
 */

import {
  addTodoItems,
  normalizeTodoText,
  readTodoState,
  readTodoStore,
  todoDataPath,
  updateTodoItems,
} from './todo-store.js';
import { realizeIdeasByTodoIds } from './idea-store.js';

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

/** 当前会话标题（「来自哪个会话」）；拿不到就空串。 */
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

function todoText(state, includeDone = true) {
  const items = Array.isArray(state) ? state : state.items;
  const receipt = Array.isArray(state) ? null : state.receipt;
  if (!items.length) return '待办是空的。';
  const open = items.filter((it) => !it.done).length;
  const done = items.length - open;
  const noText = receipt ? ` 小票 NO.${String(receipt.no).padStart(4, '0')}（${receipt.day}）` : '';
  const lines = [`待办（未完成 ${open}，已完成 ${done}）${noText}：`];
  for (const it of items) {
    if (!includeDone && it.done) continue;
    lines.push(`- [${it.done ? 'x' : ' '}] ${it.text}  (id: ${it.id})`);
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

const TODO_TOOL_DESCRIPTION = `持久待办列表（跨会话保存，不是定时提醒）。
什么时候用：
- 用户明确让你“记一下 / 别忘了 / 帮我记着”一条待办、说某件事做完了或要删掉、或者问“我还有哪些待办”时。
- 如果“自动整理待办”开着（设置里的「鱼缸 → 待办与灵感」），你在对话里识别到「要做的事」也要主动用 add 记下：用户自己说的、以及你在回复里建议且值得做的都算；简单的随口一提/不确定的不记；同一件事别重复记。
不要凭空替用户编待办；也不要把它说成会到点提醒。
如果用户说的是“灵感 / 想法 / 点子 / 创意”并要你记下来（「有个想法…」「记一条灵感…」「这个点子记一下」），用 idea 工具，不要记成待办。
action：
- "add"：items（1–8 条短句，每条 ≤80 字）加入未完成待办；未完成的同名项会跳过；会自动带上当前会话名。
- "list"：查看列表（返回 id、状态、小票单号）；includeDone 默认 true。
- "edit"：用 ids/match 选中，并用 text 给出新内容（≤80 字）。
- "done"：把 ids 或 match（文字片段）对应的未完成项标记完成；优先用 list 返回的 ids。
- "undo"：把已完成的标记回未完成。
- "remove"：删除匹配项。
- "clear"：清空（doneOnly:true 只清已完成）；只有用户明确要求清空时才用。
改完后在回复正文里自然告诉用户即可；未完成的待办会贴在壁纸玻璃上（收据小票），也可以在 设置里的「鱼缸 → 待办与灵感」 里查看/管理。`;

/**
 * @param {object} ctx Cordis context
 * @param {(m:string)=>void} log
 */
export function applyTodo(ctx, log = () => {}) {
  // ── 设置页接口 ───────────────────────────────────────────────
  const handle = async (req, res, peer) => {
    try {
      if (!peer && !isTrustedPanelRequest(req.headers)) { sendJson(res, 403, { ok: false }); return; }
      const method = String(req.method || 'GET').toUpperCase();
      if (method === 'GET' || method === 'HEAD') {
        const st = await readTodoState();
        sendJson(res, 200, { ok: true, items: st.items, receipt: st.receipt, at: Date.now() });
        return;
      }
      if (method !== 'POST' && method !== 'PUT') { sendJson(res, 405, { ok: false }); return; }
      let payload;
      try { payload = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { ok: false, error: 'bad json' }); return; }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { sendJson(res, 400, { ok: false, error: 'bad payload' }); return; }
      const action = String(payload.action || '').toLowerCase();
      let st;
      if (action === 'add') {
        const r = await addTodoItems(payload.items, { source: typeof payload.source === 'string' ? payload.source : '' });
        st = { items: r.items, receipt: r.receipt };
      } else if (action === 'list') {
        st = await readTodoState();
      } else if (['done', 'undo', 'remove', 'toggle', 'clear', 'edit'].includes(action)) {
        const sel = selectedPayload(payload);
        if (action !== 'clear' && !hasSelector(sel)) { sendJson(res, 400, { ok: false, error: 'missing id/ids/match' }); return; }
        if (action === 'clear') sel.doneOnly = payload.doneOnly === true;
        const r = await updateTodoItems(action, sel, action === 'edit' ? { text: payload.text } : {});
        if (r.ambiguous.length) { sendJson(res, 409, { ok: false, error: 'ambiguous match', candidates: r.ambiguous.map((it) => ({ id: it.id, text: it.text })) }); return; }
        st = { items: r.items, receipt: r.receipt };
      } else {
        sendJson(res, 400, { ok: false, error: 'unknown action' });
        return;
      }
      // 待办完成了 → 把「转成待办」的灵感自动标为已实现
      try {
        const doneIds = st.items.filter((it) => it.done).map((it) => it.id);
        if (doneIds.length) await realizeIdeasByTodoIds(doneIds);
      } catch { /* 不影响待办返回 */ }
      sendJson(res, 200, { ok: true, items: st.items, receipt: st.receipt, at: Date.now() });
    } catch (e) {
      try { log(`todos 接口失败: ${e?.message || e}`); } catch { /* ignore */ }
      sendJson(res, 500, { ok: false });
    }
  };

  let currentServer = null;
  function registerRoute(webServer) {
    if (!webServer || typeof webServer.register !== 'function') return;
    if (webServer === currentServer) return;
    currentServer = webServer;
    const unregister = webServer.register({ kind: 'prefix', path: '/api/aquarium/todos', handler: (req, res, peer) => void handle(req, res, peer) });
    ctx.effect(() => () => {
      try { unregister(); } catch { /* ignore */ }
      if (currentServer === webServer) currentServer = null;
    }, 'dsh-aquarium: todos route');
  }
  try { ctx.inject(['webServer'], (child) => registerRoute(child.webServer)); } catch { /* ignore */ }
  try { registerRoute(ctx.get?.('webServer')); } catch { /* ignore */ }

  // ── Agent 工具 ───────────────────────────────────────────────
  try {
    ctx.inject(['tools'], (scoped) => {
      scoped.effect(() => {
        try {
          const dispose = scoped.tools.register({
            name: 'todo',
            description: TODO_TOOL_DESCRIPTION,
            parameters: {
              type: 'object',
              properties: {
                action: { type: 'string', enum: ['add', 'list', 'done', 'undo', 'remove', 'clear', 'toggle', 'edit'], description: '要做的待办操作' },
                items: { type: 'array', items: { type: 'string' }, description: 'action:"add"：1–8 条待办短句，每条 ≤80 字' },
                ids: { type: 'array', items: { type: 'string' }, description: 'action:"done"/"undo"/"remove"/"toggle"/"edit"：用 list 返回的 id 指定条目' },
                id: { type: 'string', description: '只有一条时可直接给单个 id' },
                match: { type: 'string', description: '按文字片段匹配条目（找不到 id 时用）；对上多条时不会改动，会返回候选让你改用 ids' },
                text: { type: 'string', description: 'action:"edit"：新的待办内容（≤80 字）' },
                includeDone: { type: 'boolean', description: 'action:"list"：是否包含已完成（默认 true）' },
                doneOnly: { type: 'boolean', description: 'action:"clear"：只清已完成（默认 false = 全清）' },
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
                const r = await addTodoItems(args.items, { source });
                const skipped = r.skipped.length ? `；跳过 ${r.skipped.length} 条（重复或已满）` : '';
                return { ok: true, text: `已记下 ${r.added.length} 条待办${skipped}。\n${todoText({ items: r.items, receipt: r.receipt })}` };
              }
              if (action === 'list') {
                const st = await readTodoState();
                return { ok: true, text: todoText(st, args.includeDone !== false) };
              }
              const sel = selectedPayload(args);
              if (action !== 'clear' && !hasSelector(sel)) {
                return { ok: false, text: '需要 ids 或 match 来指定待办条目（可以先 action:"list" 看 id）。' };
              }
              if (!['done', 'undo', 'remove', 'toggle', 'clear', 'edit'].includes(action)) {
                return { ok: false, text: 'action 只能是 add / list / edit / done / undo / remove / toggle / clear。' };
              }
              if (action === 'clear') sel.doneOnly = args.doneOnly === true;
              const r = await updateTodoItems(action, sel, action === 'edit' ? { text: args.text } : {});
              if (r.ambiguous.length) {
                return { ok: false, text: `「${args.match}」对上了 ${r.ambiguous.length} 条，还没有改动。请用 ids 指定要处理的，拿不准就问用户：\n${r.ambiguous.map((it) => `- ${it.id}：${it.text}`).join('\n')}` };
              }
              try {
                const doneIds = r.items.filter((it) => it.done).map((it) => it.id);
                if (doneIds.length) await realizeIdeasByTodoIds(doneIds);
              } catch { /* ignore */ }
              const verb = { done: '标记完成', undo: '改回未完成', remove: '删除', toggle: '切换状态', clear: '清空', edit: '修改' }[action];
              const tail = r.changed.length ? `已${verb} ${r.changed.length} 条。` : `没有匹配到可${verb}的条目。`;
              return { ok: true, text: `${tail}\n${todoText({ items: r.items, receipt: r.receipt })}` };
            },
          });
          log(`[dsh-aquarium] 已注册 todo 工具（数据: ${todoDataPath()}）`);
          return dispose;
        } catch (e) {
          const msg = String(e?.message ?? e);
          if (/already registered/i.test(msg)) { log('[dsh-aquarium] todo 工具已存在，跳过'); return () => {}; }
          throw e;
        }
      }, 'dsh-aquarium: todo tool');
    });
  } catch (e) {
    log(`[dsh-aquarium] 注册 todo 工具失败：${e?.message ?? e}`);
  }

  log(`todo store -> ${todoDataPath()}`);
}

export { normalizeTodoText };
