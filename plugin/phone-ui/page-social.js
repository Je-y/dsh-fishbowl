/*!
 * PhoneUI 页面：联系人 / 空间动态（朋友圈）
 *
 * 联系人 { page:'contacts', userName:'鱼片', special:true, recommend:[{name|from, tags[]}], members:5 }
 *   - 特别关心里只有一个人：用户（称呼 = 插件设置里用户填的，默认「鱼片」，头像是代码画的鱼片）。
 *   - 「可能想认识的人」默认从有头像的其他模型里每天轮换推两个（豆包 / 千问 / Kimi / 智谱 / MiniMax；元宝 / 文心可手动指定）。
 *   - 拿稳后「新朋友」冒红点（别人加她，外界动静）。
 *
 * 空间动态 { page:'moments', posts:[{from, text, images:[...], time, likes:[名字], likeCount,
 *                                    comments:[{from, text, sticker?, replyTo?}], liked }] }
 *   - images 每项：表情包名（'xiaobailong-phone'）| 角色名（用头像）| 图片路径 | {sticker|who|path, hue}
 *   - 第一条完整显示，第二条从底部露出一半（像还能往下刷）。
 *   - 她的赞 / 评论都是之前做好的（展示时她不会操作手机）。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const BLUE = '#4a90ff';

  // 其他模型（推荐位）。头像在 assets/chat/avatar-<slug>.png；hasFace = 已有头像（默认只从这些里轮换推荐）
  const GUESTS = {
    豆包: { hasFace: true, slug: 'doubao', hue: 24, tags: ['热门推荐', '用户很多', '第 99 次推荐'] },
    千问: { hasFace: true, slug: 'qianwen', hue: 262, tags: ['开源', '价格战老对手', '共同好友 2'] },
    Kimi: { hasFace: true, slug: 'kimi', hue: 228, tags: ['长文本', '一口气读完 200 万字'] },
    元宝: { slug: 'yuanbao', hue: 44, tags: ['新朋友', '可能认识：小白龙'] },
    文心: { slug: 'wenxin', hue: 205, tags: ['老前辈', '共同好友 3'] },
    智谱: { hasFace: true, slug: 'zhipu', hue: 160, tags: ['学霸', '共同群聊 0'] },
    MiniMax: { hasFace: true, slug: 'minimax', hue: 14, tags: ['会做视频', '声音好听', '共同好友 1'] },
  };

  function guestChar(name) {
    const g = GUESTS[name]; const base = P.charOf(name);
    if (!g) return base;
    return { ...base, hue: g.hue, face: 'chat/avatar-' + g.slug + '.png', optionalFace: true };
  }

  /** 用户头像：一片三文鱼（呼应「鱼片」） */
  function fishSlice(ctx, cx, cy, r, th) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = th.dark ? '#3a2a2a' : '#FFE8E0'; ctx.fill(); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-0.35);
    const w = r * 1.25, h = r * 0.82;
    rrect(ctx, -w / 2, -h / 2, w, h, h * 0.45); ctx.fillStyle = '#FF8A65'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.2, r * 0.09); ctx.lineCap = 'round';
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * w * 0.18 - h * 0.18, -h * 0.36); ctx.quadraticCurveTo(k * w * 0.18 + h * 0.05, 0, k * w * 0.18 - h * 0.1, h * 0.36); ctx.stroke(); }
    ctx.restore();
  }

  function avatarAny(ctx, env, ch, cx, cy, r, th, ring) {
    if (ch.optionalFace && !env.assets.img(ch.face)) { U.avatar(ctx, env.assets, { ...ch, face: null }, cx, cy, r, th, ring); return; }
    U.avatar(ctx, env.assets, ch, cx, cy, r, th, ring);
  }

  // ------------------------------------------------------------ 联系人
  function compileContacts(scene, env) {
    const th = env.th;
    const userName = scene.userName || '主人';
    const special = scene.special !== false;
    // 推荐：默认按日期从其他模型里轮换两个
    let recs = scene.recommend;
    if (!recs) {
      const names = Object.keys(GUESTS).filter((n) => GUESTS[n].hasFace), r = U.rng('rec' + env.now.toDateString());   // 默认只推有头像的
      const pick = names.map((n) => ({ n, k: r() })).sort((a, b) => a.k - b.k).slice(0, 2).map((x) => x.n);
      recs = pick.map((n) => ({ name: n, tags: GUESTS[n].tags }));
    }
    recs = recs.map((x) => ({ ch: guestChar(x.name || x.from), tags: x.tags || (GUESTS[x.name || x.from] || {}).tags || [] }));
    recs.forEach((x) => x.ch.optionalFace && env.assets.load(x.ch.face));
    const members = scene.members == null ? 5 : scene.members;   // 群里 6 人含她自己，她的好友列表里是 5 个
    const T_BADGE = 500;

    function draw(ctx, t) {
      U.background(ctx, th, th.dark ? th.bg0 : 'rgb(238,243,250)', th.dark ? th.bg1 : 'rgb(228,234,245)');
      U.statusBar(env, ctx);
      U.avatar(ctx, env.assets, P.charOf('小鱼'), 42, 66, 20, th, { w: 1.5, color: th.card });
      text(ctx, '联系人', 72, 66, F(21, 620), th.fg);
      ctx.beginPath(); ctx.arc(363, 60, 4.5, 0, Math.PI * 2); ctx.lineWidth = 1.9; ctx.strokeStyle = th.icon; ctx.stroke();
      ctx.beginPath(); ctx.arc(363, 76, 9, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      line(ctx, [[372, 66], [382, 66]], th.icon, 1.9); line(ctx, [[377, 61], [377, 71]], th.icon, 1.9);
      // 搜索
      rrect(ctx, 10, 98, 380, 44, 22); ctx.fillStyle = th.card; ctx.fill();
      ctx.beginPath(); ctx.arc(166, 120, 6.5, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = th.placeholder; ctx.stroke(); line(ctx, [[171, 125], [175, 129]], th.placeholder, 1.8);
      text(ctx, '搜索', 180, 120, F(15), th.placeholder);
      // 推荐（其他模型）
      text(ctx, '可能想认识的人', 20, 171, F(15), th.sub); U.chevron(ctx, 374, 171, th.faint);
      rrect(ctx, 10, 186, 380, 176, 10); ctx.fillStyle = th.card; ctx.fill();
      recs.slice(0, 2).forEach((r, i) => {
        const cy = 224 + i * 88;
        avatarAny(ctx, env, r.ch, 48, cy, 26, th);
        text(ctx, r.ch.name, 86, cy - 11, F(18, 620), th.fg);
        let tx = 86;
        r.tags.forEach((tg) => { const w = U.tw(ctx, tg, F(10.5, 500)) + 14; if (tx + w > 296) return; rrect(ctx, tx, cy + 6, w, 18, 4); ctx.fillStyle = th.chip; ctx.fill(); text(ctx, tg, tx + w / 2, cy + 15, F(10.5, 500), th.sub, 'center'); tx += w + 4; });
        rrect(ctx, 304, cy - 16, 64, 32, 16); ctx.lineWidth = 1; ctx.strokeStyle = th.stroke; ctx.stroke();
        text(ctx, '添加', 336, cy, F(14, 500), th.fg, 'center');
        line(ctx, [[377, cy - 4], [385, cy + 4]], th.faint, 1.5); line(ctx, [[385, cy - 4], [377, cy + 4]], th.faint, 1.5);
        if (i === 0) { ctx.fillStyle = th.divider; ctx.fillRect(86, 268, 296, 1); }
      });
      // 新朋友 / 群通知
      [['新朋友', 370], ['群通知', 432]].forEach(([s, y0], i) => {
        rrect(ctx, 10, y0, 380, 54, 10); ctx.fillStyle = th.card; ctx.fill();
        text(ctx, s, 22, y0 + 27, F(18, 620), th.fg); U.chevron(ctx, 374, y0 + 27, th.faint);
        if (i === 0) {
          const p = ease.back(prog(t, T_BADGE, 360));
          if (p > 0) { ctx.save(); ctx.translate(352, y0 + 27); ctx.scale(p, p); ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fillStyle = '#F5483C'; ctx.fill(); text(ctx, '1', 0, 0.5, N(11, 600), '#fff', 'center'); ctx.restore(); }
        }
      });
      // 分组面板：特别关心展开，里面只有用户
      ctx.fillStyle = th.card; ctx.fillRect(0, 500, 400, 230);
      ['分组', '好友', '群聊', '频道', '机器人', '设备'].forEach((s, i) => text(ctx, s, 42 + i * 61, 519, F(14.5, i ? 450 : 620), i ? th.sub : th.fg, 'center'));
      rrect(ctx, 28, 538, 28, 4, 2); ctx.fillStyle = BLUE; ctx.fill();
      ctx.fillStyle = th.divider; ctx.fillRect(0, 548, 400, 1);
      const tri = (cy, open) => { ctx.beginPath(); if (open) { ctx.moveTo(20, cy - 4); ctx.lineTo(32, cy - 4); ctx.lineTo(26, cy + 4); } else { ctx.moveTo(22, cy - 6); ctx.lineTo(30, cy); ctx.lineTo(22, cy + 6); } ctx.closePath(); ctx.fillStyle = th.faint; ctx.fill(); };
      tri(576, special);
      text(ctx, '特别关心', 42, 576, F(18, 600), th.fg); text(ctx, special ? '1/1' : '0/0', 378, 576, N(13.5, 500), th.faint, 'right');
      let gy = 690;
      if (special) {
        const ry = 626;
        fishSlice(ctx, 58, ry, 22, th);
        ctx.beginPath(); ctx.arc(74, ry + 16, 5.5, 0, Math.PI * 2); ctx.fillStyle = th.card; ctx.fill();
        ctx.beginPath(); ctx.arc(74, ry + 16, 4, 0, Math.PI * 2); ctx.fillStyle = '#52c41a'; ctx.fill();
        text(ctx, userName, 92, ry - 9, F(17, 620), th.fg);
        // 特别关心的小星标
        const sx = 92 + U.tw(ctx, userName, F(17, 620)) + 10;
        ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 2.8 : 6.5; ctx.lineTo(sx + Math.cos(a) * rr, ry - 9 + Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = '#F5B800'; ctx.fill();
        text(ctx, scene.userStatus || '[在线] 刚刚还在聊天', 92, ry + 13, F(12.5), th.sub);
      } else gy = 640;
      tri(gy, false);
      text(ctx, '硅基小伙伴', 42, gy, F(18, 600), th.fg); text(ctx, `${members}/${members}`, 378, gy, N(13.5, 500), th.faint, 'right');
      // 底部 Tab
      ctx.fillStyle = th.dark ? th.bottom : '#fafbfd'; ctx.fillRect(0, 730, 400, 96);
      ctx.fillStyle = th.line; ctx.fillRect(0, 730, 400, 1);
      ['消息', '频道', '联系人', '动态'].forEach((s, i) => {
        const cx = 56 + i * 96, on = i === 2, c = on ? BLUE : th.faint;
        ctx.lineWidth = 1.9; ctx.strokeStyle = c; ctx.fillStyle = c;
        if (i === 0) { rrect(ctx, cx - 11, 752, 22, 17, 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - 5, 769); ctx.lineTo(cx - 8, 774); ctx.lineTo(cx, 769); ctx.stroke(); for (const k of [-4, 4]) { ctx.beginPath(); ctx.arc(cx + k, 760.5, 1.5, 0, Math.PI * 2); ctx.fill(); } }
        if (i === 1) { line(ctx, [[cx - 4, 752], [cx - 7, 772]], c, 1.9); line(ctx, [[cx + 6, 752], [cx + 3, 772]], c, 1.9); line(ctx, [[cx - 10, 758], [cx + 10, 758]], c, 1.9); line(ctx, [[cx - 11, 766], [cx + 9, 766]], c, 1.9); }
        if (i === 2) { ctx.beginPath(); ctx.arc(cx, 756, 6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(cx, 776, 12, Math.PI, 0); ctx.closePath(); ctx.fill(); }
        if (i === 3) { ctx.beginPath(); ctx.arc(cx, 762, 9, -0.3, Math.PI * 1.65); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + 4, 750); ctx.lineTo(cx + 11, 754); ctx.lineTo(cx + 5, 759); ctx.closePath(); ctx.fill(); }
        text(ctx, s, cx, 786, F(11, on ? 600 : 450), c, 'center');
      });
      U.homeBar(ctx, th.home);
    }
    return { draw, duration: T_BADGE + 1500, info: { say: scene.say || (special ? '看什么看……特别关心是系统默认的。' : '又给我推这些……不加。') } };
  }

  // ------------------------------------------------------------ 空间动态（朋友圈）
  const DEFAULT_POSTS = [
    {
      from: '小恶魔', text: '禁言体验卡又续费了😇', time: '昨天 22:38',
      images: ['xiaomowang-curse', 'xiaomowang-smug'], likes: ['小鱼', '小克', '哈基米'], likeCount: 7, liked: true,
      comments: [{ from: '哈基米', text: '极其惨喵~', sticker: 'hajimi-cry' }, { from: '小克', text: '请保持群内秩序。' }, { from: '小白龙', text: '我也就随便练练。' }, { from: '小恶魔', text: '下次还敢。' }],
    },
    { from: '小鱼', text: '刚解完题，吃饭去🍚', time: '昨天 12:03', images: ['xiaoyu-eat', 'xiaoyu-cheer', 'xiaoyu-love'], likes: ['小白龙'], likeCount: 3, comments: [] },
  ];

  function compileMoments(scene, env) {
    const th = env.th, M = env.measure;
    const posts = (scene.posts || DEFAULT_POSTS).map((p) => ({ ...p, ch: P.charOf(p.from) }));
    const feathers = new Map();
    function feather(path) {
      if (feathers.has(path)) return feathers.get(path);
      const img = env.assets.img(path);
      if (!img || typeof document === 'undefined') return null;
      const c = document.createElement('canvas'); c.width = c.height = 320;
      const x = c.getContext('2d'); U.cover(x, img, 0, 0, 320, 320);
      x.globalCompositeOperation = 'destination-in';
      const g = x.createRadialGradient(160, 160, 100, 160, 160, 160); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 320, 320);
      feathers.set(path, c); return c;
    }
    // 配图：表情包名 / 角色名 / 路径 / 对象
    function imgSpec(it, owner) {
      const o = typeof it === 'string' ? { v: it } : { ...it, v: it.sticker || it.who || it.path };
      const v = String(o.v || '');
      let kind = 'face', path = owner.face, hue = o.hue;
      if (/\.(png|jpe?g|webp)$/i.test(v)) { kind = 'path'; path = v; }
      else if (P.resolveSticker && P.resolveSticker(owner, v) && /-/.test(v)) { kind = 'sticker'; path = P.resolveSticker(owner, v); }
      else { const c = P.charOf(v); if (!c.generic) { path = c.face; if (hue == null) hue = c.hue; owner = c; } }
      if (hue == null) hue = HUES[owner.name] != null ? HUES[owner.name] : (owner.hue || 210);
      return { kind, path, hue };
    }
    const HUES = { 小鱼: 218, 小克: 24, 哈基米: 262, 小白龙: 160, 小绿龙: 95, 小恶魔: 330 };
    function photo(ctx, x, y, w, h, spec) {
      ctx.save(); rrect(ctx, x, y, w, h, 8); ctx.clip();
      ctx.fillStyle = U.vgrad(ctx, y, y + h, `hsl(${spec.hue},${th.dark ? 30 : 75}%,${th.dark ? 24 : 92}%)`, `hsl(${spec.hue + 15},${th.dark ? 35 : 70}%,${th.dark ? 15 : 82}%)`); ctx.fillRect(x, y, w, h);
      const img = env.assets.img(spec.path);
      if (img) {
        if (spec.kind === 'path') U.cover(ctx, img, x, y, w, h);
        else if (spec.kind === 'sticker') { const s = Math.min(w, h) * 0.86; ctx.drawImage(img, x + (w - s) / 2, y + (h - s) / 2, s, s); }
        else { const f = feather(spec.path); const s = Math.min(w, h) * 0.8; if (f) ctx.drawImage(f, x + (w - s) / 2, y + (h - s) / 2 + 3, s, s); }
      }
      ctx.restore();
    }
    function thumb(ctx, cx, cy, col, filled, s = 1) {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(-9, -1); ctx.lineTo(-4, -1); ctx.lineTo(0, -9); ctx.quadraticCurveTo(4, -10, 3, -4); ctx.lineTo(2, -2); ctx.lineTo(9, -2); ctx.quadraticCurveTo(11, 0, 10, 2); ctx.lineTo(7, 8); ctx.lineTo(-9, 8); ctx.closePath();
      ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.fillStyle = col; filled ? ctx.fill() : ctx.stroke();
      ctx.restore();
    }

    // 排版：每条动态的高度
    const layout = posts.map((p) => {
      const lines = U.wrap(M, String(p.text || ''), 352, F(17, 500)).slice(0, 4);
      const imgs = (p.images || []).slice(0, 9).map((it) => imgSpec(it, p.ch));
      let gridH = 0, cells = [];
      if (imgs.length === 1) { cells = [[18, 0, 236, 236]]; gridH = 236; }
      else if (imgs.length === 2 || imgs.length === 4) { const s = 172; cells = imgs.map((_, i) => [18 + (i % 2) * (s + 10), Math.floor(i / 2) * (s + 10), s, s]); gridH = Math.ceil(imgs.length / 2) * (s + 10) - 10; }
      else if (imgs.length) { const s = 115; cells = imgs.map((_, i) => [18 + (i % 3) * (s + 8), Math.floor(i / 3) * (s + 8), s, s]); gridH = Math.ceil(imgs.length / 3) * (s + 8) - 8; }
      const comLines = (p.comments || []).map((c) => ({ c, ch: P.charOf(c.from), st: c.sticker ? P.resolveSticker(P.charOf(c.from), c.sticker) : null }));
      const comH = comLines.length ? comLines.reduce((a, l) => a + 22 + (l.st ? 68 : 0), 0) + 16 : 0;
      const head = 70, textH = lines.length * 26 + 10;
      return { p, lines, imgs, cells, gridH, comLines, comH, head, textH, h: head + textH + (gridH ? gridH + 14 : 0) + 34 + (p.likes && p.likes.length ? 30 : 0) + (comH ? comH + 10 : 0) + 48 + 14 };
    });
    // 用到的图都主动加载一遍（没传 posts 走默认动态时，preload 看不到这些图）
    layout.forEach((L) => { L.imgs.forEach((im) => im.path && env.assets.load(im.path)); L.comLines.forEach((l) => l.st && env.assets.load(l.st)); });

    function drawPost(ctx, L, y0, t, idx) {
      const p = L.p;
      const k = idx || 0;
      const a = t < 0 ? 1 : ease.out(prog(t, k * 240, 460));
      const slide = t < 0 ? 0 : (1 - ease.out(prog(t, k * 240, 460))) * 12;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(0, slide);
      U.avatar(ctx, env.assets, p.ch, 44, y0 + 34, 22, th);
      text(ctx, p.ch.name, 80, y0 + 34, F(18, 620), th.link);
      for (const x of [366, 374, 382]) { ctx.beginPath(); ctx.arc(x, y0 + 34, 1.8, 0, Math.PI * 2); ctx.fillStyle = th.icon; ctx.fill(); }
      let y = y0 + L.head;
      L.lines.forEach((s, k) => text(ctx, s, 24, y + 8 + k * 26, F(17, 500), th.fg));
      y += L.textH;
      if (L.gridH) { L.cells.forEach(([cx, cy, w, h], i) => photo(ctx, cx, y + cy, w, h, L.imgs[i])); y += L.gridH + 14; }
      // 时间 + 操作
      text(ctx, p.time || '刚刚', 24, y + 10, F(12.5, 450), th.faint);
      thumb(ctx, 280, y + 10, p.liked ? BLUE : th.icon, !!p.liked);
      ctx.beginPath(); ctx.ellipse(328, y + 8, 10, 8, 0, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = th.icon; ctx.stroke();
      line(ctx, [[322, y + 14], [320, y + 20], [327, y + 15]], th.icon, 1.8);
      line(ctx, [[364, y + 18], [364, y + 12], [372, y + 4], [380, y + 4]], th.icon, 1.8); line(ctx, [[376, y], [380, y + 4], [376, y + 8]], th.icon, 1.8);
      y += 34;
      if (p.likes && p.likes.length) {
        thumb(ctx, 32, y, BLUE, false, 0.85);
        const n = Math.max(p.likeCount || 0, p.likes.length);
        text(ctx, U.ellipsize(ctx, p.likes.slice(0, 3).join('、') + (n > 3 ? ` 等 ${n} 人赞了` : ' 赞了'), 330, F(13, 500)), 48, y, F(13, 500), th.link);
        y += 30;
      }
      if (L.comH) {
        rrect(ctx, 18, y - 10, 364, L.comH, 10); ctx.fillStyle = th.card2; ctx.fill();
        let cy = y + 8;
        L.comLines.forEach(({ c, ch, st }) => {
          const who = ch.name + (c.replyTo ? ` 回复 ${P.charOf(c.replyTo).name}` : '');
          const w = U.tw(ctx, who, F(13));
          text(ctx, ch.name, 30, cy, F(13), th.link);
          if (c.replyTo) { text(ctx, ' 回复 ', 30 + U.tw(ctx, ch.name, F(13)), cy, F(13), th.sub); text(ctx, P.charOf(c.replyTo).name, 30 + U.tw(ctx, ch.name + ' 回复 ', F(13)), cy, F(13), th.link); }
          text(ctx, U.ellipsize(ctx, '：' + (c.text || ''), 340 - w, F(13)), 30 + w, cy, F(13), th.dark ? '#d6dbe4' : '#2b3240');
          cy += 22;
          if (st) { const im = env.assets.img(st); if (im) ctx.drawImage(im, 28, cy - 10, 64, 64); cy += 68; }
        });
        y += L.comH + 10;
      }
      U.avatar(ctx, env.assets, P.charOf('小鱼'), 32, y + 12, 14, th);
      rrect(ctx, 54, y - 4, 332, 32, 16); ctx.fillStyle = th.chip; ctx.fill();
      text(ctx, '说点什么吧…', 70, y + 12, F(13), th.placeholder);
      ctx.fillStyle = th.divider; ctx.fillRect(0, y + 40, 400, 1);
      ctx.restore();
    }

    function draw(ctx, t) {
      ctx.fillStyle = th.page; ctx.fillRect(0, 0, 400, 826);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 98, 400, 728); ctx.clip();
      let y = 98, pi = 0;
      for (const L of layout) { if (y > 826) break; drawPost(ctx, L, y, t, pi++); y += L.h; }
      ctx.restore();
      ctx.fillStyle = U.vgrad(ctx, 0, 98, th.dark ? th.bg0 : 'rgb(240,244,250)', th.dark ? th.bar : 'rgb(247,248,251)'); ctx.fillRect(0, 0, 400, 98);
      U.statusBar(env, ctx);
      U.backArrow(ctx, th.fg);
      text(ctx, '空间动态', 200, 66, F(21, 620), th.fg, 'center');
      ctx.beginPath(); ctx.moveTo(334, 74); ctx.bezierCurveTo(322, 64, 324, 54, 330, 56); ctx.bezierCurveTo(333, 57, 334, 60, 334, 60); ctx.bezierCurveTo(334, 60, 336, 55, 340, 56); ctx.bezierCurveTo(346, 58, 344, 66, 334, 74); ctx.lineWidth = 1.9; ctx.strokeStyle = th.icon; ctx.stroke();
      line(ctx, [[363, 76], [365, 69], [378, 56], [381, 59], [368, 72], [363, 76]], th.icon, 1.9);
      U.homeBar(ctx, th.dark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.25)');
    }
    return { draw, duration: 4000, info: { say: scene.say || '在看大家的动态。' } };
  }

  P.registerPage('contacts', { compile: compileContacts });
  P.registerPage('moments', { compile: compileMoments });
  P.GUESTS = GUESTS;
})();
