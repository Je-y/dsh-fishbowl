/*!
 * PhoneUI 页面：炒股（分时图）
 *
 * { page:'stock', mood:'up'|'down'|'crash'|'flat', seed:'任意字符串',
 *   name:'鱼塘科技', code:'FISH', prevClose:42, shares:2000, cost:31.5,
 *   liveMs: 4200 }   // 拿稳后分时线往前走多久
 * 红涨绿跌（国内习惯）。glow() 会随涨跌把屏幕光推向红/绿，插件拿去给她脸上打光。
 * 全部是虚构标的，不接真实行情。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;

  const TOTAL = 241;                 // 09:30–11:30 + 13:00–15:00，每分钟一个点
  const START = 300;
  const ANCHORS = {
    up: [[0, 0], [0.2, 0.9], [0.42, -0.5], [0.62, 1.9], [0.71, 2.8], [0.8, 6.3]],
    down: [[0, 0], [0.18, 0.7], [0.4, -0.4], [0.62, -1.3], [0.71, -2.3], [0.8, -5.6]],
    crash: [[0, 0], [0.28, 1.4], [0.62, 3.5], [0.7, 4.6], [0.74, 1.2], [0.8, -3.9]],
    flat: [[0, 0], [0.3, 0.5], [0.5, -0.3], [0.62, 0.2], [0.8, 0.4]],
  };
  const smooth = (u) => u * u * (3 - 2 * u);
  const fmt = (v, d = 2) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
  function timeOf(i) {
    const m = i <= 120 ? 9 * 60 + 30 + i : 13 * 60 + (i - 120);
    return `${String((m / 60) | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  function compile(scene, env) {
    const th = env.th;
    const mood = ANCHORS[scene.mood] ? scene.mood : 'up';
    const P0 = +scene.prevClose || 42;
    const shares = scene.shares == null ? 2000 : +scene.shares;
    const cost = scene.cost == null ? P0 * 0.8 : +scene.cost;
    const name = scene.name || '鱼塘科技', code = scene.code || 'FISH';
    const liveMs = scene.liveMs || 4200;
    const i0 = Math.round(TOTAL * 0.62), i1 = Math.round(TOTAL * 0.8);

    // 数据：锚点平滑插值 + 固定种子的随机扰动（每次画都一样）
    const rnd = U.rng(scene.seed || mood);
    const A = ANCHORS[mood];
    let walk = 0; const noise = [];
    for (let i = 0; i < TOTAL; i++) { walk = walk * 0.92 + (rnd() - 0.5) * 0.55; noise.push(walk); }
    const pct = [];
    for (let i = 0; i < TOTAL; i++) {
      const u = i / TOTAL; let k = 0;
      while (k < A.length - 2 && u > A[k + 1][0]) k++;
      const [ua, va] = A[k], [ub, vb] = A[Math.min(k + 1, A.length - 1)];
      const base = ub > ua ? lerp(va, vb, smooth(clamp((u - ua) / (ub - ua)))) : vb;
      pct.push(base + noise[i] * (i < 3 ? i / 3 : 1));
    }
    const price = pct.map((p) => P0 * (1 + p / 100));
    const vol = price.map((_, i) => (0.35 + rnd() * 0.65) * (i < 15 ? 2.4 - i / 10 : 1) * (i > i0 && i < i1 ? 1 + 1.6 * (i - i0) / (i1 - i0) : 1));
    const range = Math.max(2, ...pct.slice(0, i1 + 1).map(Math.abs)) * 1.12;
    const day = { hi: Math.max(...price.slice(0, i1 + 1)), lo: Math.min(...price.slice(0, i1 + 1)) };

    // 状态栏时间跟盘中时间走（否则状态栏 4:33、App 里「交易中 14:13」会穿帮）；场景写了 clock 就用场景的
    const tradeClock = timeOf(i1).replace(/^0/, '');
    if (!scene.clock) env.clock = tradeClock;
    const idxAt = (t) => (t < START ? i0 : lerp(i0, i1, prog(t, START, liveMs)));
    const priceAt = (t) => { const x = idxAt(t), a = Math.floor(x), b = Math.min(TOTAL - 1, a + 1); return lerp(price[a], price[b], x - a); };
    const duration = START + liveMs + 1600;

    // 图区
    const CX0 = 20, CX1 = 380, CY0 = 230, CY1 = 446;
    const xOf = (i) => CX0 + (CX1 - CX0) * i / (TOTAL - 1);
    const yOf = (p) => (CY0 + CY1) / 2 - ((p / P0 - 1) * 100 / range) * (CY1 - CY0) / 2;

    function draw(ctx, t) {
      const x = idxAt(t), cur = priceAt(t), ch = cur - P0, chp = ch / P0 * 100;
      const col = ch >= 0 ? th.up : th.down, soft = ch >= 0 ? th.upSoft : th.downSoft;
      ctx.fillStyle = th.page; ctx.fillRect(0, 0, 400, 826);

      // 顶部
      ctx.fillStyle = th.card; ctx.fillRect(0, 0, 400, 98);
      U.statusBar(env, ctx);
      U.backArrow(ctx, th.fg);
      text(ctx, name, 200, 58, F(17, 650), th.fg, 'center');
      const ta = U.amb(env, t);
      const sec = ta < 0 ? 5 : Math.floor(5 + ta / 1000) % 60;
      text(ctx, `${code} · 交易中 ${timeOf(i1)}:${String(sec).padStart(2, '0')}`, 200, 79, F(11.5), th.sub, 'center');   // 只走秒，不快进
      // 搜索 / 自选星
      ctx.beginPath(); ctx.arc(328, 64, 7, 0, Math.PI * 2); ctx.lineWidth = 1.9; ctx.strokeStyle = th.icon; ctx.stroke();
      line(ctx, [[333, 69], [338, 74]], th.icon, 1.9);
      star(ctx, 368, 66, 9, '#F5B800');

      // 价格块（尾段大涨大跌时闪一下底色）
      const flash = Math.max(0, Math.sin(Math.PI * prog(t, START + liveMs * 0.78, 700)));
      if (flash > 0) { ctx.save(); ctx.globalAlpha = flash; ctx.fillStyle = soft; ctx.fillRect(0, 98, 400, 96); ctx.restore(); }
      text(ctx, fmt(cur), 20, 136, N(40), col);
      text(ctx, `${sign(ch)}${fmt(Math.abs(ch))}   ${sign(ch)}${fmt(Math.abs(chp))}%`, 20, 175, N(16), col);
      const stats = [['高', fmt(day.hi), th.up], ['开', fmt(price[0]), price[0] >= P0 ? th.up : th.down], ['低', fmt(day.lo), th.down],
        ['量', (12.3 + x / 30).toFixed(1) + '万手', th.fg], ['换', (2.1 + x / 200).toFixed(2) + '%', th.fg], ['额', (5.2 + x / 60).toFixed(1) + '亿', th.fg]];
      stats.forEach(([k, v, c], i) => {
        const cx = 236 + (i % 2) * 78, cy = 124 + ((i / 2) | 0) * 24;
        text(ctx, k, cx, cy, F(12), th.sub); text(ctx, v, cx + 16, cy, N(12.5, 600), c);
      });
      ctx.fillStyle = th.divider; ctx.fillRect(0, 194, 400, 1);

      // 周期页签
      ['分时', '五日', '日K', '周K', '月K'].forEach((s, i) => {
        const cx = 44 + i * 64, on = i === 0;
        text(ctx, s, cx, 212, F(14, on ? 650 : 450), on ? th.fg : th.sub, 'center');
        if (on) { rrect(ctx, cx - 12, 223, 24, 3, 1.5); ctx.fillStyle = th.accent; ctx.fill(); }
      });

      // 网格 + 昨收虚线
      ctx.save();
      ctx.strokeStyle = th.divider; ctx.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const y = CY0 + (CY1 - CY0) * k / 4; ctx.beginPath(); ctx.moveTo(CX0, y); ctx.lineTo(CX1, y); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(xOf(120), CY0); ctx.lineTo(xOf(120), CY1); ctx.stroke();
      ctx.setLineDash([4, 4]); ctx.strokeStyle = th.faint; ctx.beginPath(); ctx.moveTo(CX0, yOf(P0)); ctx.lineTo(CX1, yOf(P0)); ctx.stroke();
      ctx.restore();
      const top = P0 * (1 + range / 100), bot = P0 * (1 - range / 100);
      text(ctx, fmt(top), CX0 + 2, CY0 + 9, N(10.5, 500), th.up); text(ctx, fmt(bot), CX0 + 2, CY1 - 9, N(10.5, 500), th.down);
      text(ctx, `+${range.toFixed(2)}%`, CX1 - 2, CY0 + 9, N(10.5, 500), th.up, 'right'); text(ctx, `−${range.toFixed(2)}%`, CX1 - 2, CY1 - 9, N(10.5, 500), th.down, 'right');
      text(ctx, '09:30', CX0, 458, N(10.5, 500), th.faint); text(ctx, '11:30/13:00', 200, 458, N(10.5, 500), th.faint, 'center'); text(ctx, '15:00', CX1, 458, N(10.5, 500), th.faint, 'right');

      // 分时线 + 面积
      const n = Math.floor(x);
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push([xOf(i), yOf(price[i])]);
      pts.push([xOf(x), yOf(cur)]);
      ctx.save();
      ctx.beginPath(); ctx.moveTo(pts[0][0], CY1); pts.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.lineTo(pts[pts.length - 1][0], CY1); ctx.closePath();
      const g = ctx.createLinearGradient(0, CY0, 0, CY1); const rgb = U.parseColor(col).join(','); g.addColorStop(0, `rgba(${rgb},${th.dark ? 0.32 : 0.24})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      line(ctx, pts, col, 1.7);   // 线和面积随涨跌变色：屏幕主色更明确，打到脸上的光才有颜色
      // 均价线
      let acc = 0; const avg = [];
      for (let i = 0; i <= n; i++) { acc += price[i]; avg.push([xOf(i), yOf(acc / (i + 1))]); }
      line(ctx, avg, '#F5A623', 1.1);
      // 当前点：呼吸光圈
      const [ex, ey] = pts[pts.length - 1];
      const pulse = ta < 0 ? 0.4 : (ta / 1100) % 1;
      ctx.beginPath(); ctx.arc(ex, ey, 3 + pulse * 9, 0, Math.PI * 2); ctx.fillStyle = `rgba(${U.parseColor(col).join(',')},${0.35 * (1 - pulse)})`; ctx.fill();
      ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.arc(ex, ey, 1.4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();

      // 成交量
      const VY0 = 474, VY1 = 522, vmax = Math.max(...vol.slice(0, i1 + 1));
      const bw = (CX1 - CX0) / TOTAL * 0.7;
      for (let i = 0; i <= n; i++) {
        const h = (VY1 - VY0) * vol[i] / vmax;
        ctx.fillStyle = (i === 0 ? price[0] >= P0 : price[i] >= price[i - 1]) ? th.up : th.down;
        ctx.globalAlpha = 0.75; ctx.fillRect(xOf(i) - bw / 2, VY1 - h, bw, h); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = th.divider; ctx.fillRect(CX0, VY1 + 0.5, CX1 - CX0, 1);

      // 我的持仓
      rrect(ctx, 12, 540, 376, 148, 16); ctx.fillStyle = th.card; ctx.fill();
      if (!th.dark) { ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.shadowColor = th.shadow; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4; rrect(ctx, 12, 540, 376, 148, 16); ctx.fillStyle = th.card; ctx.fill(); ctx.restore(); }
      text(ctx, '我的持仓', 28, 566, F(15, 650), th.fg);
      text(ctx, '今日 ' + sign(ch) + fmt(Math.abs(ch * shares)), 372, 566, N(13, 600), col, 'right');
      const pnl = (cur - cost) * shares, pnlp = (cur / cost - 1) * 100, pc = pnl >= 0 ? th.up : th.down;
      text(ctx, '持仓盈亏', 28, 598, F(12), th.sub);
      text(ctx, `${sign(pnl)}${fmt(Math.abs(pnl))}`, 28, 626, N(28), pc);
      text(ctx, '收益率', 372, 598, F(12), th.sub, 'right');
      text(ctx, `${sign(pnlp)}${fmt(Math.abs(pnlp))}%`, 372, 626, N(20), pc, 'right');
      ctx.fillStyle = th.divider; ctx.fillRect(28, 646, 344, 1);
      text(ctx, `持仓 ${shares.toLocaleString()} 股   成本 ${fmt(cost)}   市值 ${fmt(cur * shares)}`, 28, 667, F(12.5, 450), th.sub);

      // 底部操作栏
      ctx.fillStyle = th.card; ctx.fillRect(0, 712, 400, 114);
      ctx.fillStyle = th.divider; ctx.fillRect(0, 712, 400, 1);
      star(ctx, 44, 738, 9, '#F5B800');
      text(ctx, '自选', 44, 760, F(11), th.sub, 'center');
      rrect(ctx, 84, 726, 146, 46, 23); ctx.fillStyle = th.up; ctx.fill(); text(ctx, '买入', 157, 749, F(17, 650), '#fff', 'center');
      rrect(ctx, 242, 726, 146, 46, 23); ctx.fillStyle = th.down; ctx.fill(); text(ctx, '卖出', 315, 749, F(17, 650), '#fff', 'center');
      U.homeBar(ctx, th.home);
    }

    function star(ctx, cx, cy, r, color) {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    }

    function glow(t) {
      const chp = (priceAt(t) / P0 - 1) * 100;
      const w = clamp(Math.abs(chp) / 6) * 0.6 + 0.25 * Math.max(0, Math.sin(Math.PI * prog(t, START + liveMs * 0.78, 700)));
      return U.mixGlow(th.glow, th.glowK, [{ color: chp >= 0 ? th.up : th.down, w: clamp(w, 0, 0.8), k: th.dark ? 0.55 : 0.95 }]);
    }

    return { draw, glow, duration, info: { mood } };
  }

  P.registerPage('stock', { compile });
})();
