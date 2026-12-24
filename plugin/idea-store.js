/**
 * 灵感（写在壁纸玻璃上的荧光手写字）存储。
 *
 * 落到壁纸数据目录：`DSH_WALLPAPER_DIR`（没设就是 `~/.dsh/wallpaper`）下的 `ideas.json`。
 * 和待办分开存：灵感是想法/点子，不是要做的事；不是定时提醒。灵感是永久数据（最多 500 条）。
 *
 * v2 结构（0.46.0 起）：
 *   {
 *     version: 2,
 *     items: [{
 *       id, title,        // 短标题 ≤8 字（录的时候让模型一起生成，之后可改）
 *       full,             // 原文 ≤240 字
 *       source,           // 来自哪个会话（会话标题）
 *       createdAt,
 *       pinned,           // 置顶：优先上玻璃
 *       seen,             // 在玻璃上被看过一次（金星消失）
 *       realizedAt,       // 已实现的时间（null = 未实现）；兼容旧字段 done
 *       todoId            // 转成待办后的 todo id；那条待办完成时自动标已实现
 *     }]
 *   }
 * 旧版 v1（{ id, text, done, createdAt, doneAt? }）读取时自动迁移：text→full、前 8 字→title、
 * 旧数据统一 seen=true（不突然冒金星）、done→realizedAt。
 */

import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const IDEA_MAX_ITEMS = 500;
export const IDEA_TITLE_MAX = 8;
export const IDEA_MAX_FULL = 240;
export const IDEA_MAX_TEXT = IDEA_MAX_FULL;   // 旧导出名兼容
export const IDEA_MAX_SOURCE = 80;

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
}
function rootDir() {
  const custom = process.env.DSH_WALLPAPER_DIR;
  return custom && custom.trim() !== '' ? resolve(custom.trim()) : join(dshHome(), 'wallpaper');
}
export function ideaDataPath() { return join(rootDir(), 'ideas.json'); }

function cleanLine(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function normalizeFull(value) { return cleanLine(value).slice(0, IDEA_MAX_FULL); }
function normalizeTitle(value, fallback = '') {
  let t = cleanLine(value);
  if (!t) t = cleanLine(fallback);
  return [...t].slice(0, IDEA_TITLE_MAX).join('');
}
function normalizeSource(value) { return cleanLine(value).slice(0, IDEA_MAX_SOURCE); }

function newIdeaId() {
  return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function normalizeStoredItem(raw, seenIds) {
  if (!raw || typeof raw !== 'object') return null;
  const legacy = raw.full == null && raw.text != null;
  const full = normalizeFull(raw.full != null ? raw.full : raw.text);
  if (!full) return null;
  let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : '';
  if (!id || seenIds.has(id)) {
    id = newIdeaId();
    let n = 1;
    while (seenIds.has(id) || seenIds.has(`${id}_${n}`)) {
      id = newIdeaId() + '_' + n;
      n += 1;
    }
  }
  seenIds.add(id);
  const title = normalizeTitle(raw.title, full);
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
  let realizedAt = null;
  if (raw.realizedAt != null && Number.isFinite(Number(raw.realizedAt)) && Number(raw.realizedAt) > 0) realizedAt = Number(raw.realizedAt);
  else if (raw.done === true) realizedAt = Number.isFinite(Number(raw.doneAt)) && Number(raw.doneAt) > 0 ? Number(raw.doneAt) : createdAt;
  const todoId = typeof raw.todoId === 'string' && raw.todoId.trim() ? raw.todoId.trim().slice(0, 80) : null;
  return {
    id, title, full, source: normalizeSource(raw.source), createdAt,
    pinned: raw.pinned === true,
    seen: legacy ? true : raw.seen === true,
    realizedAt,
    todoId,
  };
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

/** 坏文件改名保留，再从 .bak 恢复；只有确实不存在时才当第一次使用。 */
export async function readIdeaStore() {
  const main = ideaDataPath();
  const parsed = await readJsonFile(main);
  let raw = parsed.ok ? parsed.raw : null;
  let recovered = false;
  if (!parsed.ok && parsed.missing) {
    const bak = await readJsonFile(main + '.bak');
    if (!bak.ok) return [];
    raw = bak.raw; recovered = true;
  } else if (!parsed.ok) {
    const saved = await quarantine(main);
    if (saved) { try { console.warn(`[dsh-aquarium] 灵感文件损坏，已保留为 ${saved}`); } catch { /* ignore */ } }
    const bak = await readJsonFile(main + '.bak');
    if (bak.ok) { raw = bak.raw; recovered = true; }
  }
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
  const seen = new Set();
  const items = [];
  for (const it of list) {
    const norm = normalizeStoredItem(it, seen);
    if (!norm) continue;
    items.push(norm);
    if (items.length >= IDEA_MAX_ITEMS) break;
  }
  if (recovered) { try { await saveIdeaItems(items); } catch { /* 下次写入会再恢复 */ } }
  return items;
}

async function quarantine(path) {
  const target = `${path}.corrupt-${uniqueSuffix()}`;
  try { await rename(path, target); return target; } catch { return ''; }
}

async function saveIdeaItems(items) {
  const out = items.slice(0, IDEA_MAX_ITEMS);
  await mkdir(rootDir(), { recursive: true });
  const main = ideaDataPath();
  const text = JSON.stringify({ version: 2, items: out, updatedAt: Date.now() });
  const tmp = main + '.tmp-' + uniqueSuffix();
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, main);
  // 成功写完后同步一份最新备份；主文件以后损坏时从 .bak 恢复。
  try { await copyFile(main, main + '.bak'); } catch { /* ignore */ }
  return out;
}

// 所有写入串行，避免两个工具调用同时改文件。
let writeChain = Promise.resolve();
function withLock(fn) {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

function selectItems(items, sel = {}) {
  const ids = new Set(Array.isArray(sel.ids) ? sel.ids.map((x) => String(x).trim()).filter(Boolean) : []);
  const match = normalizeFull(sel.match).toLowerCase();
  return items.filter((it) => {
    if (ids.size && ids.has(it.id)) return true;
    if (match && (it.title.toLowerCase().includes(match) || it.full.toLowerCase().includes(match))) return true;
    return false;
  });
}

/**
 * 添加灵感。items 可以是字符串（原文，标题自动取前 8 字）或 { title, full }。
 * opts: { titles?: string[]（与 items 一一对应）, source?: string }
 * 未实现（realizedAt 为空）的完全同名原文会跳过。
 */
export async function addIdeaItems(items, opts = {}) {
  return withLock(async () => {
    const list = await readIdeaStore();
    const openFulls = new Set(list.filter((it) => !it.realizedAt).map((it) => it.full.toLowerCase()));
    const source = normalizeSource(opts.source);
    const titles = Array.isArray(opts.titles) ? opts.titles : [];
    const added = [];
    const skipped = [];
    let changed = false;
    const arr = Array.isArray(items) ? items : [];
    for (let i = 0; i < arr.length; i++) {
      const raw = arr[i];
      let fullRaw = '', titleRaw = '';
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        fullRaw = raw.full != null ? raw.full : raw.text;
        titleRaw = raw.title;
      } else {
        fullRaw = raw;
        titleRaw = titles[i];
      }
      const full = normalizeFull(fullRaw);
      if (!full) continue;
      if (openFulls.has(full.toLowerCase())) { skipped.push({ full, reason: 'duplicate' }); continue; }
      if (list.length >= IDEA_MAX_ITEMS) { skipped.push({ full, reason: 'full' }); continue; }
      const it = {
        id: newIdeaId(), title: normalizeTitle(titleRaw, full), full, source,
        createdAt: Date.now(), pinned: false, seen: false, realizedAt: null, todoId: null,
      };
      list.push(it);
      openFulls.add(full.toLowerCase());
      added.push(it);
      changed = true;
    }
    if (changed) await saveIdeaItems(list);
    return { items: list, added, skipped };
  });
}

/**
 * 各动作：done / undo / toggle / remove / clear / pin / unpin / togglePin / title / seen / linkTodo
 * - done → realizedAt = now；undo → 清空 realizedAt
 * - title：sel + extra.title
 * - linkTodo：sel 的第一条 + extra.todoId
 * - seen：选中的条目 seen=true
 */
export async function updateIdeaItems(action, sel = {}, extra = {}) {
  return withLock(async () => {
    let items = await readIdeaStore();
    let hit = selectItems(items, sel);
    // 只凭文字找到好几条时，删除 / 改标题先不动手，把候选交回去
    let ambiguous = [];
    if ((action === 'remove' || action === 'title') && !(Array.isArray(sel.ids) && sel.ids.length) && hit.length > 1) {
      const want = normalizeFull(sel.match).toLowerCase();
      const exact = hit.filter((it) => it.title.toLowerCase() === want || it.full.toLowerCase() === want);
      if (exact.length === 1) hit = exact; else { ambiguous = hit; hit = []; }
    }
    const hitIds = new Set(hit.map((it) => it.id));
    const changed = [];
    const now = Date.now();
    if (action === 'done') {
      items = items.map((it) => {
        if (!hitIds.has(it.id) || it.realizedAt) return it;
        changed.push(it.id);
        return { ...it, realizedAt: now };
      });
    } else if (action === 'undo') {
      items = items.map((it) => {
        if (!hitIds.has(it.id) || !it.realizedAt) return it;
        changed.push(it.id);
        return { ...it, realizedAt: null };
      });
    } else if (action === 'toggle') {
      items = items.map((it) => {
        if (!hitIds.has(it.id)) return it;
        changed.push(it.id);
        return { ...it, realizedAt: it.realizedAt ? null : now };
      });
    } else if (action === 'remove') {
      items = items.filter((it) => {
        if (!hitIds.has(it.id)) return true;
        changed.push(it.id);
        return false;
      });
    } else if (action === 'clear') {
      if (sel.doneOnly === true) {
        items = items.filter((it) => {
          if (!it.realizedAt) return true;
          changed.push(it.id);
          return false;
        });
      } else {
        changed.push(...items.map((it) => it.id));
        items = [];
      }
    } else if (action === 'pin' || action === 'unpin' || action === 'togglePin') {
      const on = action === 'pin' ? true : action === 'unpin' ? false : null;
      items = items.map((it) => {
        if (!hitIds.has(it.id)) return it;
        const nextPinned = on == null ? !it.pinned : on;
        if (nextPinned === it.pinned) return it;
        changed.push(it.id);
        return { ...it, pinned: nextPinned };
      });
    } else if (action === 'title') {
      const title = normalizeTitle(extra.title, hit[0] ? hit[0].full : '');
      if (title && hit.length) {
        items = items.map((it) => {
          if (!hitIds.has(it.id) || it.title === title) return it;
          changed.push(it.id);
          return { ...it, title };
        });
      }
    } else if (action === 'seen') {
      items = items.map((it) => {
        if (!hitIds.has(it.id) || it.seen) return it;
        changed.push(it.id);
        return { ...it, seen: true };
      });
    } else if (action === 'linkTodo') {
      const tok = typeof extra.todoId === 'string' && extra.todoId.trim() ? extra.todoId.trim().slice(0, 80) : '';
      if (tok && hit.length) {
        items = items.map((it) => {
          if (it.id !== hit[0].id || it.todoId === tok) return it;
          changed.push(it.id);
          return { ...it, todoId: tok };
        });
      }
    } else {
      throw new Error('unknown idea action');
    }
    if (changed.length) await saveIdeaItems(items);
    return { items, changed, ambiguous };
  });
}

/** 把转成待办、且那条待办已完成（doneIds）的灵感自动标成已实现。 */
export async function realizeIdeasByTodoIds(doneIds) {
  const ids = new Set(Array.isArray(doneIds) ? doneIds.map(String) : []);
  if (!ids.size) return { items: await readIdeaStore(), changed: [] };
  return withLock(async () => {
    const items = await readIdeaStore();
    const now = Date.now();
    const changed = [];
    const next = items.map((it) => {
      if (!it.todoId || !ids.has(it.todoId) || it.realizedAt) return it;
      changed.push(it.id);
      return { ...it, realizedAt: now };
    });
    if (changed.length) await saveIdeaItems(next);
    return { items: next, changed };
  });
}

/** 给旧相机看的轻量格式（保留导出名，别的地方可能还在用）。 */
export function ideaItemsForDisplay(items, max = 5) {
  const sorted = [...items].sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.createdAt - a.createdAt));
  return {
    items: sorted.slice(0, max).map((it) => ({ title: it.title, full: it.full, realized: !!it.realizedAt, seen: it.seen, pinned: it.pinned })),
    total: items.length,
    open: items.filter((it) => !it.realizedAt).length,
    done: items.filter((it) => !!it.realizedAt).length,
  };
}

export { normalizeFull as normalizeIdeaText, normalizeFull as normalizeIdeaFull };
