/*!
 * PhoneUI 页面：聊天（单聊 / 群聊）
 *
 * 场景格式：
 * {
 *   page: 'chat', theme: 'auto'|'light'|'dark',
 *   kind: 'single'|'group'          // 省略时：非自己的发言人 ≥2 → 群聊
 *   peer: '小克',                    // 单聊对象（省略取第一个对方发言人）
 *   title, subtitle, todo, date,    // 省略有默认；todo:null 不显示群待办
 *   history: [ ... ],               // 拿稳前就在屏幕上的消息
 *   live:    [ ... ],               // 拿稳后依次出现
 *   typing: '小克',                  // 结尾常驻「正在输入」（界面自带，不占条目）
 *   merge: true,                    // 群聊同一人连发合并头衔/头像
 *   minFont: 20,                    // 自动收紧最小字号，再放不下就滚动
 * }
 * 规则：展示时她不会操作手机 → 她自己的消息不会在拿稳后出现，live 从她最后一条之后开始（selfLive:true 可关）。
 * 消息：{from, text} | {from, sticker, caption?} | {sys} ；可选 wait（前置停顿 ms）、hold（读停留 ms）、typingMs
 * from 是「我/她/小鱼/小钰/大肥鱼/DeepSeek」→ 右侧自己。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, clamp, lerp, prog, ease, rrect, paint, text, line } = U;

  const VIEW_BOTTOM = 692;        // 消息区底（输入栏 y=700 上方留 8）
  const PEER_X = 61, MINE_R = 339, MAXW = 240;
  const ENTER = 240;              // 气泡入场时长
  const MORPH = 220;              // 「正在输入」变成文字气泡

  function normItem(m, live) {
    if (m == null) return null;
    if (typeof m === 'string') m = { text: m };
    const it = { live, wait: m.wait || 0, hold: m.hold, typingMs: m.typingMs };
    if (m.sys != null) { it.type = 'sys'; it.text = String(m.sys); return it; }
    // 兼容两种输入：原始 dsh-show lines（from）与 DshShow.parse 后的 {me, name, text}
    const from = m.from_ != null ? m.from_ : (m.from != null ? m.from : m.name);
    it.me = m.me === true || (from != null && P.isSelf(from)) || (from == null && m.me !== false);
    it.ch = P.charOf(it.me ? '小鱼' : from);
    if (m.sticker != null) { it.type = 'sticker'; it.sticker = m.sticker; it.caption = m.caption ? String(m.caption) : ''; return it; }
    it.type = 'text'; it.text = String(m.text == null ? '' : m.text);
    return it;
  }

  /** 表情：可以是角色名（用其头像）、素材路径，或 happy/angry 这类表情名（暂无表情素材时回退到发言人头像） */
  function stickerPath(it, assets) {
    const s = String(it.sticker);
    if (/\.(png|jpe?g|webp|gif)$/i.test(s)) return s.includes('/') ? s : 'chat/' + s;
    // 表情包：全名 'xiaoke-refuse'，或情绪 'cry'（在发言人自己的表情里挑，见 core.js STICKERS）
    const p = P.resolveSticker(it.ch, s);
    if (p && assets && assets.img(p)) return p;
    const c = P.charOf(s);   // 写角色名 → 用其头像
    if (!c.generic && c.face) return c.face;
    return it.ch.face || null;   // 回退发言人头像；不认识的发言人没头像 → null（排版时改成「[表情]」文字，不拿别人的脸顶）
  }

  function compile(scene, env) {
    const th = env.th, dark = th.dark, M = env.measure;
    let history = scene.history, live = scene.live;
    if (!history && Array.isArray(scene.chat)) { const s = P.fromChatProtocol(scene.chat, scene); history = s.history; live = s.live; }
    const items = [...(history || []).map((m) => normItem(m, false)), ...(live || []).map((m) => normItem(m, true))].filter(Boolean);
    // 展示时手机朝着用户，她看不到也点不了：她自己的消息只能是之前发好的。
    // 所以 live 从「她最后一条消息之后」才开始，前面的都算已经在屏幕上（selfLive:true 可关，留给以后能看到她操作的镜头）
    if (!scene.selfLive) {
      let lastMe = -1; items.forEach((it, i) => { if (it.me && it.type !== 'sys') lastMe = i; });
      for (let i = 0; i <= lastMe; i++) items[i].live = false;
    }

    const peers = [...new Set(items.filter((i) => i.type !== 'sys' && !i.me).map((i) => i.ch.name))];
    const group = scene.kind ? scene.kind === 'group' : peers.length >= 2;
    const peer = P.charOf(scene.peer || peers[0] || '小克');
    const title = scene.title || (group ? '硅基小伙伴群 (6)' : peer.name);
    const subtitle = scene.subtitle || (group ? `在线 · ${scene.members || 6} 人` : '在线');
    const todo = group ? (scene.todo === undefined ? '钓鱼榜更新了…' : scene.todo) : null;
    const date = scene.date || U.chatDate(env.now, 4);
    const contentTop = todo ? 153 : 113;
    const merge = scene.merge !== false;
    const groupAvatars = (scene.groupAvatars || ['小克', '哈基米', '小白龙', '小绿龙']).map(P.charOf);
    const typingChar = scene.typing ? P.charOf(scene.typing) : null;

    // 最后一条自己的文字气泡下标「已读」
    let readIdx = -1;
    items.forEach((it, i) => { if ((it.type === 'text' || it.type === 'sticker') && it.me) readIdx = i; });   // 已读标在她最后一条（文字或表情）下面
    if (scene.read === false) readIdx = -1;

    // ---------------- 排版（给定字号）
    function layout(fs) {
      const lh = Math.round(fs * 29 / 22);
      const font = F(fs, 500);
      const blocks = [];
      let prev = null;
      items.forEach((it, i) => {
        const b = { it, i, fs, lh, font };
        if (it.type === 'sys') { b.h = 26; b.gap = 6; b.pre = 6; prev = null; blocks.push(b); return; }
        const cont = group && merge && prev && prev.type !== 'sys' && prev.me === it.me && prev.ch.name === it.ch.name;
        b.cont = cont;
        b.head = group && !cont ? 27 : 0;
        b.showAvatar = !cont;
        b.pre = cont ? -4 : 0;     // 连发：块间距 10 → 6
        if (it.type === 'text') {
          b.lines = U.wrap(M, it.text, MAXW, font);
          b.bw = Math.max(...b.lines.map((l) => M.measureText(l).width)) + 28;
          b.bh = b.lines.length * lh + 20;
        } else if (!stickerPath(it, env.assets)) {
          // 不认识的角色发了情绪表情 / 不存在的表情：像 QQ 加载不出来时那样显示「[表情]」
          it.type = 'text'; it.text = '[表情]';
          b.lines = U.wrap(M, it.text, MAXW, font);
          b.bw = Math.max(...b.lines.map((l) => M.measureText(l).width)) + 28;
          b.bh = b.lines.length * lh + 20;
        } else {
          const img = env.assets.img(stickerPath(it, env.assets));
          b.bw = 140 * (fs / 22) | 0;
          b.bh = img ? Math.round(b.bw * img.height / img.width) : b.bw;
          const maxH = 150 * (fs / 22);   // 竖长的表情（斗图那种）限高，别把消息都顶出屏幕
          if (b.bh > maxH) { b.bw = Math.round(b.bw * maxH / b.bh); b.bh = Math.round(maxH); }
        }
        b.receipt = i === readIdx ? 20 : 0;
        b.h = b.head + b.bh + b.receipt;
        b.gap = 10;
        blocks.push(b);
        prev = it;
      });
      if (typingChar) blocks.push({ typingTail: true, it: { ch: typingChar, me: false }, h: (group ? 27 : 0) + 36, head: group ? 27 : 0, gap: 10, pre: 0, showAvatar: true });
      const total = 27 + blocks.reduce((s, b) => s + (b.pre || 0) + b.h + b.gap, 0) - 10;
      return { blocks, total, fs, lh };
    }

    // ---------------- 自动收紧：22 → 21 → 20（minFont），再放不下就滚动（不截断）
    const avail = VIEW_BOTTOM - contentTop;
    const minFont = clamp(scene.minFont || 20, 16, 22);
    let L = null;
    for (let fs = scene.fontSize || 22; fs >= minFont; fs--) { L = layout(fs); if (L.total <= avail) break; }

    // ---------------- 时间线
    let cur = scene.startDelay == null ? 250 : scene.startDelay;
    let lastEnter = null;
    for (const b of L.blocks) {
      const it = b.it;
      if (b.typingTail || !it.live) { b.enterAt = -Infinity; continue; }
      cur += it.wait;
      if (it.type === 'text' && !it.me) {
        const len = [...it.text].length;
        b.typeAt = cur; b.enterAt = cur;
        b.revealAt = cur + (it.typingMs != null ? it.typingMs : clamp(450 + 70 * len, 700, 1700));
        cur = b.revealAt + MORPH + (it.hold != null ? it.hold : U.readMs(it.text));
      } else if (it.type === 'text' && it.me) {
        const len = [...it.text].length;
        b.inputAt = cur; b.enterAt = cur + 250 + len * 85;
        cur = b.enterAt + ENTER + (it.hold != null ? it.hold : U.readMs(it.text));
      } else if (it.type === 'sticker') {
        b.enterAt = cur; cur += ENTER + (it.hold != null ? it.hold : 1500);
      } else {
        b.enterAt = cur; cur += ENTER + (it.hold != null ? it.hold : clamp(800 + 60 * it.text.length, 1000, 2200));
      }
      lastEnter = b;
    }
    const duration = cur + (scene.tail == null ? 400 : scene.tail);

    // 某时刻块的实际占位高度（入场时从 0 长到满，滚动因此是连续的）
    function heightAt(b, t) {
      if (t < b.enterAt) return 0;
      let full = b.h;
      if (b.revealAt != null && t < b.revealAt + MORPH) {
        const u = ease.out(prog(t, b.revealAt, MORPH));
        full = b.head + lerp(36, b.bh, u) + b.receipt * u;
      }
      if (b.it.live && b.receipt && t < b.enterAt + 700) full -= b.receipt * (1 - prog(t, b.enterAt + 400, 300));
      const g = b.enterAt === -Infinity ? 1 : ease.out(prog(t, b.enterAt, ENTER));
      return ((b.pre || 0) + full + b.gap) * g;
    }

    // ---------------- 绘制
    function drawBubble(ctx, x, y, w, h, mine, skin, alpha) {
      const corners = mine ? [16, 5, 16, 16] : [5, 16, 16, 16];
      rrect(ctx, x, y, w, h, corners);
      ctx.fillStyle = mine ? th.mine : skin.fill; ctx.fill();
      if (!mine && skin.border) {
        rrect(ctx, x + 0.7, y + 0.7, w - 1.4, h - 1.4, corners.map((c) => c - 0.7));
        ctx.lineWidth = Array.isArray(skin.border) ? 1.5 : 1.4;
        ctx.strokeStyle = paint(ctx, skin.border, x, y, x + w, y + h);
        ctx.stroke();
      }
    }

    function drawNameRow(ctx, it, y, right) {
      const ch = it.ch, sk = ch[dark ? 'dark' : 'light'];
      const fb = F(10, 600), fnm = F(14, 620);
      const badgeW = ch.badge ? U.tw(ctx, ch.badge, fb) + 10 : 0;
      const nameW = U.tw(ctx, ch.name, fnm);
      let x = right ? MINE_R - (badgeW ? badgeW + 5 : 0) - nameW : PEER_X;
      if (ch.badge) {
        rrect(ctx, x, y, badgeW, 17, 5); ctx.fillStyle = paint(ctx, sk.badge, x, y, x + badgeW); ctx.fill();
        text(ctx, ch.badge, x + 5, y + 8.7, fb, '#ffffff');
        x += badgeW + 5;
      }
      text(ctx, ch.name, x, y + 8.5, fnm, paint(ctx, sk.name, x, 0, x + nameW));
    }

    function typingDots(ctx, x, y, t) {
      for (let i = 0; i < 3; i++) {
        const ta = U.amb(env, t);
        const ph = ta < 0 ? 0.35 : Math.max(0, Math.sin(ta / 1000 * Math.PI * 2 * 1.3 - i * 0.7));
        ctx.globalAlpha *= 1; ctx.beginPath(); ctx.arc(x + 17 + i * 12, y + 18 - ph * 2.6, 3, 0, Math.PI * 2);
        ctx.fillStyle = th.typingDot; const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.55 + 0.45 * ph); ctx.fill(); ctx.globalAlpha = a;
      }
    }

    function drawBlock(ctx, b, y, t) {
      const it = b.it;
      if (it.type === 'sys') { text(ctx, it.text, 200, y + 13, F(13), th.faint, 'center'); return; }
      const mine = it.me, sk = it.ch[dark ? 'dark' : 'light'];
      if (b.showAvatar) U.avatar(ctx, env.assets, it.ch, mine ? 366 : 34, y + 19, 19, th);
      if (b.head) drawNameRow(ctx, it, y, mine);
      const by = y + b.head;
      if (b.typingTail) {
        rrect(ctx, PEER_X, by, 62, 36, [5, 15, 15, 15]); ctx.fillStyle = th.typingBubble; ctx.fill();
        typingDots(ctx, PEER_X, by, t); return;
      }
      if (it.type === 'sticker') {
        const path = stickerPath(it, env.assets) || '';
        const img = path ? env.assets.img(path) : null;
        const x = mine ? MINE_R - b.bw : PEER_X;
        const real = path.startsWith('stickers/');
        const sname = (path.match(/sticker-([a-z0-9-]+)\.png$/) || [])[1];
        const card = !real || U.isOpaque(img, sname);   // 头像占位 / 自带背景的表情包 → 圆角卡片；透明底 → 直接画
        ctx.save();
        if (card) { rrect(ctx, x, by, b.bw, b.bh, 12); ctx.clip(); ctx.fillStyle = real ? '#ffffff' : (mine ? th.input : sk.fill); ctx.fillRect(x, by, b.bw, b.bh); }
        if (img) ctx.drawImage(img, x, by, b.bw, b.bh);
        ctx.restore();
        if (card && real && th.dark) { rrect(ctx, x + 0.5, by + 0.5, b.bw - 1, b.bh - 1, 12); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.stroke(); }
        if (b.receipt) text(ctx, '已读', MINE_R, by + b.bh + 11, F(12), th.read, 'right');
        const meta = P.STICKERS[(path.match(/sticker-([a-z0-9-]+)\.png$/) || [])[1]] || {};
        if (it.caption && !meta.text) {   // 配字：代码叠加，改梗不用重画（图上自带字的不叠）
          const f = F(Math.round(b.bw / 8.2), 800);
          ctx.font = f; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
          ctx.lineWidth = 4.5; ctx.strokeStyle = th.dark ? '#111' : '#ffffff'; ctx.strokeText(it.caption, x + b.bw / 2, by + b.bh - 14);
          ctx.fillStyle = th.dark ? '#ffffff' : '#1e2430'; ctx.fillText(it.caption, x + b.bw / 2, by + b.bh - 14);
        }
        return;
      }
      // 文字（可能处于「正在输入」→ 展开阶段）
      let u = 1;
      if (b.revealAt != null) {
        if (t < b.revealAt) {
          rrect(ctx, PEER_X, by, 62, 36, [5, 15, 15, 15]);
          ctx.fillStyle = sk.fill; ctx.fill();
          if (sk.border) { ctx.lineWidth = 1.2; ctx.strokeStyle = paint(ctx, sk.border, PEER_X, by, PEER_X + 62, by + 36); ctx.stroke(); }
          typingDots(ctx, PEER_X, by, t); return;
        }
        u = ease.out(prog(t, b.revealAt, MORPH));
      }
      const w = lerp(62, b.bw, u), h = lerp(36, b.bh, u);
      const x = mine ? MINE_R - w : PEER_X;
      drawBubble(ctx, x, by, w, h, mine, sk);
      ctx.save(); ctx.globalAlpha *= u; rrect(ctx, x, by, w, h, 6); ctx.clip();
      b.lines.forEach((l, k) => text(ctx, l, (mine ? MINE_R - b.bw : PEER_X) + 14, by + 10 + k * b.lh + b.lh / 2, b.font, mine ? th.mineText : sk.text));
      ctx.restore();
      if (b.receipt) {
        const a = it.live ? prog(t, b.enterAt + 700, 300) : 1;
        if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text(ctx, '已读', MINE_R, by + b.bh + 11, F(12), th.read, 'right'); ctx.restore(); }
      }
    }

    function drawHeader(ctx) {
      ctx.fillStyle = th.bar; ctx.fillRect(0, 34, 400, 64);
      ctx.fillStyle = th.line; ctx.fillRect(0, 97.4, 400, 1.2);
      U.backArrow(ctx, th.fg);
      if (!group) U.avatar(ctx, env.assets, peer, 58, 66, 22, th, { w: 1.5, color: th.bar });
      else {
        ctx.save(); ctx.beginPath(); ctx.arc(58, 66, 22, 0, Math.PI * 2); ctx.clip();
        groupAvatars.slice(0, 4).forEach((c, i) => {
          const x = 36 + 22 * (i % 2), y = 44 + 22 * ((i / 2) | 0);
          ctx.fillStyle = th.avatarBg; ctx.fillRect(x, y, 22, 22);
          const img = c.face && env.assets.img(c.face);
          if (img) U.cover(ctx, img, x, y, 22, 22); else { ctx.fillStyle = `hsl(${c.hue},50%,60%)`; ctx.fillRect(x, y, 22, 22); }
        });
        ctx.restore();
      }
      text(ctx, U.ellipsize(ctx, title, 260, F(21, 700)), 88, 57, F(21, 700), th.fg);
      if (!group) { ctx.beginPath(); ctx.arc(93, 80, 3, 0, Math.PI * 2); ctx.fillStyle = '#52c41a'; ctx.fill(); text(ctx, subtitle, 101, 80, F(12), th.sub); }
      else text(ctx, subtitle, 88, 80, F(12), th.sub);
      for (const yy of [60, 67, 74]) line(ctx, [[362, yy], [382, yy]], th.fg, 1.8, 'butt');
    }

    function drawTodo(ctx) {
      rrect(ctx, 10, 103, 380, 44, 12); ctx.fillStyle = th.todoBg; ctx.fill();
      if (th.todoBorder) { ctx.lineWidth = 1.2; ctx.strokeStyle = th.todoBorder; ctx.stroke(); }
      const yc = 125, sub = dark ? '#8a93a3' : th.faint;
      rrect(ctx, 24, yc - 8, 16, 16, 3); ctx.lineWidth = 1.8; ctx.strokeStyle = '#F2B705'; ctx.stroke();
      line(ctx, [[28, yc], [31.5, yc + 3.5], [37, yc - 3.5]], '#F2B705', 1.8);
      text(ctx, '群待办', 48, yc, F(14, 700), th.fg);
      ctx.fillStyle = th.todoSep; ctx.fillRect(111.3, yc - 8, 1.4, 16);
      ctx.beginPath(); ctx.moveTo(124, yc - 5); ctx.lineTo(135, yc - 9); ctx.lineTo(135, yc + 9); ctx.lineTo(124, yc + 5); ctx.closePath(); ctx.fillStyle = sub; ctx.fill();
      ctx.fillRect(121, yc - 4, 4, 8);
      text(ctx, U.ellipsize(ctx, todo, 200, F(14)), 144, yc, F(14), th.fg);
      line(ctx, [[364, yc - 6], [376, yc + 6]], sub, 1.6); line(ctx, [[376, yc - 6], [364, yc + 6]], sub, 1.6);
    }

    function drawBottom(ctx, t) {
      ctx.fillStyle = th.bottom; ctx.fillRect(0, 700, 400, 126);
      ctx.fillStyle = th.line; ctx.fillRect(0, 699.4, 400, 1.2);
      // 输入框里正在打的字（自己 live 消息）
      let typed = '', sending = false, caret = false;
      for (const b of L.blocks) {
        if (b.inputAt == null) continue;
        if (t >= b.inputAt && t < b.enterAt) {
          const chars = [...b.it.text];
          const n = Math.min(chars.length, Math.floor((t - b.inputAt) / 85));
          typed = chars.slice(0, n).join(''); caret = true; sending = n >= chars.length;
        }
      }
      const pillR = typed ? 316 : 386;
      rrect(ctx, 14, 708, pillR - 14, 44, 14); ctx.fillStyle = th.input; ctx.fill();
      if (typed) {
        const f = F(16, 500);
        const s = U.ellipsize(ctx, typed, pillR - 50, f);
        text(ctx, s, 30, 730, f, th.fg);
        if (caret && Math.floor(t / 450) % 2 === 0) { const x = 31 + U.tw(ctx, s, f); ctx.fillStyle = th.accent; ctx.fillRect(x, 720, 1.6, 20); }
        rrect(ctx, 324, 710, 62, 40, 12); ctx.fillStyle = sending ? th.mine : th.accent; ctx.fill();
        text(ctx, '发送', 355, 730, F(15, 600), '#ffffff', 'center');
      } else text(ctx, '发消息…', 30, 730, F(15), th.placeholder);
      const col = th.icon, wd = 1.9;
      const icons = ['mic', 'pic', 'cam', 'sticker', 'emoji', 'plus'];
      icons.forEach((k, i) => drawToolIcon(ctx, 44 + i * 62.4, 778, k, col, wd));
      U.homeBar(ctx, th.home);
    }

    function drawToolIcon(ctx, cx, cy, kind, col, wd) {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const circ = (r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); };
      if (kind === 'mic') {
        rrect(ctx, cx - 4.5, cy - 12, 9, 13, 4.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy - 1.5, 8.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        line(ctx, [[cx, cy + 7], [cx, cy + 12]], col, wd); line(ctx, [[cx - 4.5, cy + 12], [cx + 4.5, cy + 12]], col, wd);
      } else if (kind === 'pic') {
        rrect(ctx, cx - 11, cy - 9, 22, 18, 3); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + 4.5, cy - 3.5, 2.5, 0, Math.PI * 2); ctx.stroke();
        line(ctx, [[cx - 8, cy + 6], [cx - 2, cy - 1], [cx + 2, cy + 4], [cx + 5, cy + 1], [cx + 9, cy + 5]], col, wd);
      } else if (kind === 'cam') {
        rrect(ctx, cx - 11, cy - 8, 22, 17, 3); ctx.stroke();
        line(ctx, [[cx - 5, cy - 8], [cx - 3, cy - 11], [cx + 3, cy - 11], [cx + 5, cy - 8]], col, wd);
        ctx.beginPath(); ctx.arc(cx, cy + 2, 4.5, 0, Math.PI * 2); ctx.stroke();
      } else if (kind === 'sticker') {
        circ(11); line(ctx, [[cx - 8, cy - 2], [cx - 1, cy - 2]], col, 2.6); line(ctx, [[cx + 1, cy - 2], [cx + 8, cy - 2]], col, 2.6);
        line(ctx, [[cx - 4, cy + 5], [cx + 4, cy + 5]], col, wd); line(ctx, [[cx + 10, cy - 12], [cx + 13, cy - 15]], col, wd);
      } else if (kind === 'emoji') {
        circ(11);
        ctx.beginPath(); ctx.arc(cx - 4.5, cy - 2, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(cx + 4.5, cy - 2, 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx, cy + 1.5, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      } else if (kind === 'plus') {
        circ(11); line(ctx, [[cx - 5.5, cy], [cx + 5.5, cy]], col, wd); line(ctx, [[cx, cy - 5.5], [cx, cy + 5.5]], col, wd);
      }
    }

    function draw(ctx, t) {
      U.background(ctx, th);
      // 消息区：内容超过可视区时整体上移（底部贴着输入栏）
      const hs = L.blocks.map((b) => heightAt(b, t));
      const contentH = 27 + hs.reduce((a, v) => a + v, 0) - 10;
      const offset = Math.max(0, contentTop + contentH - VIEW_BOTTOM);
      ctx.save();
      const clipTop = todo ? 149 : 98;   // 有群待办时从待办条下沿开始裁，滚动时不会从缝里露出来
      ctx.beginPath(); ctx.rect(0, clipTop, 400, 700 - clipTop); ctx.clip();
      let y = contentTop - offset;
      text(ctx, date, 200, y + 13, F(13), th.faint, 'center');
      y += 27;
      L.blocks.forEach((b, k) => {
        if (hs[k] <= 0) return;
        const top = y + (b.pre || 0);
        const a = b.enterAt === -Infinity ? 1 : ease.out(prog(t, b.enterAt, ENTER));
        ctx.save();
        ctx.globalAlpha = a;
        const lift = (1 - a) * (b.it.me ? 14 : 10);
        ctx.translate(0, lift);
        drawBlock(ctx, b, top, t);
        ctx.restore();
        y += hs[k];
      });
      ctx.restore();
      if (todo) drawTodo(ctx);
      drawHeader(ctx);
      U.statusBar(env, ctx);
      if (scene.scrollButton) {
        ctx.beginPath(); ctx.arc(364, 664, 16, 0, Math.PI * 2); ctx.fillStyle = th.scrollBtn; ctx.fill();
        line(ctx, [[359, 661], [364, 666.5], [369, 661]], '#ffffff', 2.2);
      }
      drawBottom(ctx, t);
    }

    function glow(t) {
      // 新气泡出现时，屏幕光短暂偏向气泡颜色（蓝色自己 / 角色色）
      const extra = [];
      for (const b of L.blocks) {
        if (!b.it || !b.it.live || b.enterAt === -Infinity || b.it.type === 'sys') continue;
        const w = 0.22 * (1 - prog(t, (b.revealAt || b.enterAt), 700)) * (t >= (b.revealAt || b.enterAt) ? 1 : 0);
        if (w > 0) extra.push({ color: b.it.me ? th.mine : (Array.isArray(b.it.ch[dark ? 'dark' : 'light'].fill) ? '#b48cff' : b.it.ch[dark ? 'dark' : 'light'].fill), w });
      }
      return U.mixGlow(th.glow, th.glowK, extra);
    }

    return { draw, glow, duration, fontSize: L.fs, info: { group, title, items: items.length } };
  }

  P.registerPage('chat', { compile });
})();
