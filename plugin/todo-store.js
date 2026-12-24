/**
 * 持久待办的存储（插件自己的数据，不进会话）。
 *
 * 落到壁纸数据目录：`DSH_WALLPAPER_DIR`（没设就是 `~/.dsh/wallpaper`）下的 `todos.json`。
 * 不是定时提醒，只是“记下来、以后还能看到、能勾掉/删掉”。
 *
 * v2 结构（0.46.0 起）：
 *   {
 *     version: 2,
 *     receipt: { no: 88, day: 'YYYY-MM-DD' },   // 当前这张小票的单号和本地日期
 *     items: [{ id, text, source, createdAt, done, doneAt?, carriedFrom }]
 *   }
 * - source：来自哪个会话（会话标题；手动添加为空串）
 * - carriedFrom：昨日带过来的原单号（不是带过来的为 null）
 * - 跨天（本地时间 0 点）第一次读/写时自动开新单：老单号 +1；上个开关 `carryOver` 开着时
 *   没做完的带进新单并标 carriedFrom，昨天已完成的随旧单一起消失；关着时旧的全清掉。
 * - 旧版 v1（{ items:[{id,text,done,createdAt,doneAt?}] }）读的时候自动迁移，receipt 从 0001 起。
 */

import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { readAquariumSettings } from './aquarium-settings.js';

export const TODO_MAX_ITEMS = 100;
export const TODO_MAX_TEXT = 80;
export const TODO_MAX_SOURCE = 80;

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
function rootDir() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
}
export function todoDataPath() { return join(rootDir(), 'todos.json'); }

function normalizeText(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TODO_MAX_TEXT);
}
function normalizeSource(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TODO_MAX_SOURCE);
}

/** 本地日期 YYYY-MM-DD（跨天以本地时间 0 点为界）。 */
export function todoDayKey(d = new Date()) {
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function newTodoId() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function normalizeStoredItem(raw, seenIds) {
  if (!raw || typeof raw !== 'object') return null;
  const text = normalizeText(raw.text);
  if (!text) return null;
  let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
  if (!id || seenIds.has(id)) {
    id = newTodoId();
    let n = 1;
    while (seenIds.has(id) || seenIds.has(`${id}_${n}`)) {
      id = newTodoId() + '_' + n;
      n += 1;
    }
  }
  seenIds.add(id);
  const doneAt = raw.doneAt != null && Number.isFinite(Number(raw.doneAt)) && Number(raw.doneAt) > 0 ? Number(raw.doneAt) : null;
  const done = raw.done === true || doneAt != null;
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
  const carriedFrom = Number.isFinite(Number(raw.carriedFrom)) && Number(raw.carriedFrom) > 0 ? Math.floor(Number(raw.carriedFrom)) : null;
  const out = { id, text, source: normalizeSource(raw.source), createdAt, done, carriedFrom };
  if (done) out.doneAt = doneAt != null ? doneAt : createdAt;
  return out;
}

function normalizeReceipt(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const day = typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : '';
  const no = Number.isFinite(Number(raw.no)) && Number(raw.no) > 0 ? Math.floor(Number(raw.no)) : 0;
  return day && no ? { no, day } : null;
}

function uniqueSuffix() { return `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`; }

async function readJsonFile(path) {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8'));
    if (!raw || typeof raw !== 'object') return { ok: false, corrupt: true };
    return { ok: true, raw };
  } catch (error) {
    return error?.code === 'ENOENT' ? { ok: false, missing: true } : { ok: false, corrupt: true, error };
  }
}

/** 损坏文件改名保留，便于找回；改名失败也不阻塞（原文仍在盘上）。 */
async function quarantine(path) {
  const target = `${path}.corrupt-${uniqueSuffix()}`;
  try { await rename(path, target); return target; } catch { return ''; }
}

async function readRawState() {
  const main = todoDataPath();
  const parsed = await readJsonFile(main);
  let raw = parsed.ok ? parsed.raw : null;
  let missing = !parsed.ok && parsed.missing === true;
  let corrupt = !parsed.ok && parsed.missing !== true;
  let recovered = false;
  if (missing) {
    // 主文件不见了但备份还在（恢复到一半被打断、被误删）：先用备份，都没有才算第一次使用
    const bak = await readJsonFile(main + '.bak');
    if (bak.ok) { raw = bak.raw; missing = false; recovered = true; }
  }
  if (corrupt) {
    const saved = await quarantine(main);
    if (saved) { try { console.warn(`[dsh-aquarium] 待办文件损坏，已保留为 ${saved}`); } catch { /* ignore */ } }
    const bak = await readJsonFile(main + '.bak');
    if (bak.ok) { raw = bak.raw; corrupt = false; recovered = true; }
  }
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
  const seen = new Set();
  const items = [];
  for (const it of list) {
    const norm = normalizeStoredItem(it, seen);
    if (!norm) continue;
    items.push(norm);
    if (items.length >= TODO_MAX_ITEMS) break;
  }
  const receipt = normalizeReceipt(raw && !Array.isArray(raw) ? raw.receipt : null);
  return { items, receipt, missing, corrupt, recovered };
}

async function saveState(state) {
  const out = state.items.slice(0, TODO_MAX_ITEMS).map((it) => {
    const o = { id: it.id, text: it.text, source: it.source || '', createdAt: it.createdAt, done: !!it.done, carriedFrom: it.carriedFrom == null ? null : it.carriedFrom };
    if (it.done && Number.isFinite(Number(it.doneAt))) o.doneAt = it.doneAt;
    return o;
  });
  await mkdir(rootDir(), { recursive: true });
  const main = todoDataPath();
  const text = JSON.stringify({ version: 2, receipt: { ...state.receipt }, items: out, updatedAt: Date.now() });
  const tmp = main + '.tmp-' + uniqueSuffix();
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, main);
  // 成功写完后同步一份最新备份；主文件以后损坏时从 .bak 恢复（旧版 .bak 也还能用）。
  try { await copyFile(main, main + '.bak'); } catch { /* ignore */ }
  state.items = out;
}

/** 本地跨天：开新单；按「跨天时把没做完的带到新单」开关决定带不带旧账。 */
async function rolloverLocked(state) {
  const today = todoDayKey();
  if (!state.receipt) {
    state.receipt = { no: 1, day: today };
    await saveState(state);
    return;
  }
  if (state.receipt.day === today) return;
  const oldNo = state.receipt.no;
  let carry = true;
  try { carry = readAquariumSettings().carryOver !== false; } catch { carry = true; }
  state.items = carry
    ? state.items.filter((it) => !it.done).map((it) => ({ ...it, carriedFrom: oldNo }))
    : [];
  state.receipt = { no: oldNo + 1, day: today };
  await saveState(state);
}

// 所有读写串行，避免两个工具调用同时改文件。
let writeChain = Promise.resolve();
function withLock(fn) {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

async function readAndRollLocked() {
  const st = await readRawState();
  const today = todoDayKey();
  if (st.missing) {
    if (!st.receipt) st.receipt = { no: 1, day: today };
    await saveState(st);
    return st;
  }
  if (st.recovered) {
    if (!st.receipt) st.receipt = { no: 1, day: today };
    await rolloverLocked(st);
    await saveState(st);
    return st;
  }
  if (st.corrupt) {
    // 主文件刚被改名为 .corrupt-*，又没有可用的 .bak：这次只返回内存空单，不覆盖任何东西。
    if (!st.receipt) st.receipt = { no: 1, day: today };
    return st;
  }
  if (!st.receipt) {
    st.receipt = { no: 1, day: today };
    await saveState(st);
    return st;
  }
  await rolloverLocked(st);
  return st;
}

/** 当前状态（items + receipt），会触发跨天换单。 */
export async function readTodoState() {
  return withLock(async () => {
    const st = await readAndRollLocked();
    return { items: st.items, receipt: { ...st.receipt } };
  });
}
export async function readTodoStore() { return (await readTodoState()).items; }
export async function readTodoItems() { return readTodoStore(); }

function selectItems(items, sel = {}) {
  if (sel.all === true) return [...items];
  const ids = new Set(Array.isArray(sel.ids) ? sel.ids.map((x) => String(x).trim()).filter(Boolean) : []);
  const match = normalizeText(sel.match).toLowerCase();
  return items.filter((it) => {
    if (ids.size && ids.has(it.id)) return true;
    if (match && it.text.toLowerCase().includes(match)) return true;
    return false;
  });
}

/** 按文字找时：有一字不差的就只算它；否则命中多条要先问清楚，不能一起删 / 改。 */
function pickHits(items, sel, action) {
  const hit = selectItems(items, sel);
  const byMatch = sel.all !== true && !(Array.isArray(sel.ids) && sel.ids.length) && sel.match;
  if (!byMatch || hit.length < 2) return { hit, ambiguous: [] };
  const want = normalizeText(sel.match).toLowerCase();
  const exact = hit.filter((it) => it.text.toLowerCase() === want);
  if (exact.length === 1) return { hit: exact, ambiguous: [] };
  return ['remove', 'edit', 'done', 'toggle', 'undo'].includes(action) ? { hit: [], ambiguous: hit } : { hit, ambiguous: [] };
}

/** 添加待办；未完成的完全同名项会跳过。空文本/超过上限会被忽略。opts.source 记来源会话。 */
export async function addTodoItems(texts, opts = {}) {
  return withLock(async () => {
    const st = await readAndRollLocked();
    const items = st.items;
    const source = normalizeSource(opts.source);
    const openTexts = new Set(items.filter((it) => !it.done).map((it) => it.text.toLowerCase()));
    const added = [];
    const skipped = [];
    let changed = false;
    for (const raw of Array.isArray(texts) ? texts : []) {
      const text = normalizeText(raw);
      if (!text) continue;
      if (openTexts.has(text.toLowerCase())) { skipped.push({ text, reason: 'duplicate' }); continue; }
      if (items.length >= TODO_MAX_ITEMS) { skipped.push({ text, reason: 'full' }); continue; }
      const it = { id: newTodoId(), text, source, createdAt: Date.now(), done: false, carriedFrom: null };
      items.push(it);
      openTexts.add(text.toLowerCase());
      added.push(it);
      changed = true;
    }
    if (changed) await saveState(st);
    return { items, added, skipped, receipt: { ...st.receipt } };
  });
}

/**
 * done / undo / remove / toggle / clear / edit：先用 ids / match / all 选中，再处理。
 * edit 时 extra.text 是新内容。
 */
export async function updateTodoItems(action, sel = {}, extra = {}) {
  return withLock(async () => {
    const st = await readAndRollLocked();
    let items = st.items;
    const { hit, ambiguous } = pickHits(items, sel, action);
    const hitIds = new Set(hit.map((it) => it.id));
    const changed = [];
    if (action === 'done') {
      const now = Date.now();
      items = items.map((it) => {
        if (!hitIds.has(it.id) || it.done) return it;
        changed.push(it.id);
        return { ...it, done: true, doneAt: now };
      });
    } else if (action === 'undo') {
      items = items.map((it) => {
        if (!hitIds.has(it.id) || !it.done) return it;
        changed.push(it.id);
        const out = { ...it, done: false };
        delete out.doneAt;
        return out;
      });
    } else if (action === 'remove') {
      items = items.filter((it) => {
        if (!hitIds.has(it.id)) return true;
        changed.push(it.id);
        return false;
      });
    } else if (action === 'toggle') {
      const now = Date.now();
      items = items.map((it) => {
        if (!hitIds.has(it.id)) return it;
        changed.push(it.id);
        if (it.done) { const out = { ...it, done: false }; delete out.doneAt; return out; }
        return { ...it, done: true, doneAt: now };
      });
    } else if (action === 'edit') {
      const text = normalizeText(extra.text != null ? extra.text : sel.text);
      if (text) {
        items = items.map((it) => {
          if (!hitIds.has(it.id) || it.text === text) return it;
          changed.push(it.id);
          return { ...it, text };
        });
      }
    } else if (action === 'clear') {
      if (sel.doneOnly === true) {
        items = items.filter((it) => {
          if (!it.done) return true;
          changed.push(it.id);
          return false;
        });
      } else {
        changed.push(...items.map((it) => it.id));
        items = [];
      }
    } else {
      throw new Error('unknown todo action');
    }
    if (changed.length) { st.items = items; await saveState(st); }
    return { items: st.items, changed, ambiguous, receipt: { ...st.receipt } };
  });
}

/** 给旧相机/设置页看的轻量格式：未完成按创建顺序排前面，已完成排后面。 */
export function todoItemsForDisplay(items, max = 8) {
  const sorted = [...items].sort((a, b) => (Number(a.done) - Number(b.done)) || (a.createdAt - b.createdAt));
  return {
    items: sorted.slice(0, max).map((it) => ({ text: it.text, done: !!it.done })),
    total: items.length,
    open: items.filter((it) => !it.done).length,
    done: items.filter((it) => it.done).length,
  };
}

export { normalizeText as normalizeTodoText };
