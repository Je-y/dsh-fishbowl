/*!
 * PhoneUI 页面：菜谱（吃货属性）
 *
 * { page:'recipe', title, author, favs, tags:[...], ingredients:[[名, 量], ...], steps:[...],
 *   hero: 'xxx.png'（可选，换成真图；默认画一碗冒热气的拌饭，猪油会慢慢化开） }
 * 展示时：已经收藏好（她私下点的），停在顶部，热气和猪油在动。selfLive:true 才演点收藏→滚到步骤。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const ORANGE = '#FF7A45';
  const SHEET = 282, VIEW_BOT = 744;

  function compile(scene, env) {
    const th = env.th, M = env.measure;
    const title = scene.title || '三分钟猪油拌饭';
    const ingredients = scene.ingredients || [];
    const steps = (scene.steps || []).map((s) => ({ s, lines: U.wrap(M, s, 300, F(15, 450)) }));
    // 内容排版（相对 sheet 顶）
    let y = 128;
    const ingY = y; y += 34 + ingredients.length * 32 + 18;
    const stepY = y; y += 34;
    steps.forEach((st) => { st.y = y; st.h = st.lines.length * 23 + 22; y += st.h; });
    const contentH = y + 24;

    // 展示时她不会操作：默认已经收藏好、停在页面顶部（头图最馋人）；拿稳后只有热气和猪油在动
    const selfLive = !!scene.selfLive;
    const T_FAV = selfLive ? 600 : -1e9, T_SCROLL = selfLive ? 1500 : Infinity, SCROLL = 1300;
    const target = clamp(stepY - 40, 0, Math.max(0, SHEET + contentH - VIEW_BOT));
    const T_STEP = selfLive ? T_SCROLL + SCROLL + 200 : Infinity;
    const duration = selfLive ? T_STEP + 2400 : 5000;

    function bowl(ctx, cx, cy, t) {
      const T = 1800 + Math.max(0, U.amb(env, t));
      // 热气
      ctx.save(); ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const x0 = cx - 34 + k * 34, ph = (T / 1600 + k * 0.33) % 1;
        ctx.globalAlpha = 0.55 * Math.sin(ph * Math.PI);
        ctx.beginPath();
        for (let s = 0; s <= 20; s++) { const yy = cy - 70 - s * 3.2 - ph * 20; const xx = x0 + Math.sin(s / 3.5 + T / 500 + k) * 6; s ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
      }
      ctx.restore();
      // 米饭
      ctx.beginPath(); ctx.ellipse(cx, cy - 10, 86, 62, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#fffdf6'; ctx.fill();
      const r = U.rng('rice');
      ctx.fillStyle = 'rgba(200,190,170,0.55)';
      for (let k = 0; k < 70; k++) { const a = Math.PI + r() * Math.PI, rr = Math.sqrt(r()); const x = cx + Math.cos(a) * 80 * rr, yy = cy - 12 + Math.sin(a) * 56 * rr; ctx.beginPath(); ctx.ellipse(x, yy, 3.2, 1.6, r() * 3, 0, Math.PI * 2); ctx.fill(); }
      // 猪油：一块慢慢化开
      const melt = clamp(0.15 + Math.max(0, U.amb(env, t)) / 7000, 0, 0.9);
      ctx.save(); ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.ellipse(cx + 6, cy - 46 + melt * 8, lerp(18, 40, melt), lerp(13, 9, melt), 0, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(cx, cy - 50, 2, cx + 6, cy - 44, 40); g.addColorStop(0, '#fff8de'); g.addColorStop(1, 'rgba(255,226,140,0.75)');
      ctx.fillStyle = g; ctx.fill(); ctx.restore();
      // 葱花
      ctx.fillStyle = '#58b947';
      for (let k = 0; k < 14; k++) { const a = Math.PI + 0.2 + r() * (Math.PI - 0.4), rr = 0.3 + r() * 0.6; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 76 * rr, cy - 14 + Math.sin(a) * 52 * rr, 2.6, 0, Math.PI * 2); ctx.fill(); }
      // 碗
      ctx.beginPath(); ctx.moveTo(cx - 104, cy - 10); ctx.quadraticCurveTo(cx - 96, cy + 70, cx, cy + 74); ctx.quadraticCurveTo(cx + 96, cy + 70, cx + 104, cy - 10); ctx.closePath();
      const bg = ctx.createLinearGradient(cx - 104, 0, cx + 104, 0); bg.addColorStop(0, '#2f6fd6'); bg.addColorStop(0.5, '#4f8ff0'); bg.addColorStop(1, '#2a62c4');
      ctx.fillStyle = bg; ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy - 10, 104, 12, 0, 0, Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      // 碗上的小鲸鱼
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 32, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 15, cy + 30); ctx.lineTo(cx + 28, cy + 22); ctx.lineTo(cx + 26, cy + 36); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - 8, cy + 30, 1.6, 0, Math.PI * 2); ctx.fillStyle = '#2f6fd6'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy + 80, 70, 6, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fill();
    }

    function heart(ctx, cx, cy, s, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.9);
      ctx.bezierCurveTo(cx - s * 1.4, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.45);
      ctx.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.9);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.9; ctx.stroke(); }
    }

    function draw(ctx, t) {
      const scroll = target * ease.inOut(prog(t, T_SCROLL, SCROLL));
      // 头图（视差：滚得比内容慢）
      ctx.save();
      ctx.translate(0, -scroll * 0.45);
      ctx.fillStyle = U.vgrad(ctx, 0, SHEET + 30, th.dark ? '#5a3a22' : '#FFD79A', th.dark ? '#2b1d14' : '#FF9F6B');
      ctx.fillRect(0, 0, 400, SHEET + 30);
      if (scene.hero && env.assets.img(scene.hero)) U.cover(ctx, env.assets.img(scene.hero), 0, 0, 400, SHEET + 30);
      else bowl(ctx, 200, 196, t);
      ctx.restore();

      // 内容卡
      const top = SHEET - scroll;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 400, VIEW_BOT); ctx.clip();
      rrect(ctx, 0, top, 400, contentH + 400, [22, 22, 0, 0]); ctx.fillStyle = th.card; ctx.fill();
      text(ctx, title, 20, top + 36, F(22, 700), th.fg);
      const fav = t >= T_FAV || T_FAV < 0;
      const favs = (+scene.favs || 12345) + (fav ? 1 : 0);
      U.avatar(ctx, env.assets, P.charOf(scene.author || '深夜饭堂'), 32, top + 72, 12, th);
      text(ctx, `${scene.author || '深夜饭堂'}  ·  ${favs.toLocaleString()} 人收藏`, 52, top + 72, F(13), th.sub);
      // 收藏按钮
      const favU = T_FAV < 0 ? 1 : prog(t, T_FAV, 360);   // 结果态直接是 1
      const pop = fav ? ease.back(favU) : 0;
      rrect(ctx, 296, top + 56, 88, 32, 16);
      ctx.fillStyle = fav ? (th.dark ? 'rgba(255,90,106,0.18)' : '#FFECEE') : ORANGE; ctx.fill();
      heart(ctx, 318, top + 72, 6.5 * (fav ? lerp(1.5, 1, favU) * Math.min(1, pop + 0.4) : 1), fav ? '#FF4D5E' : '#fff');
      text(ctx, fav ? '已收藏' : '收藏', 350, top + 72, F(13.5, 650), fav ? '#FF4D5E' : '#fff', 'center');
      let tx = 20;
      (scene.tags || []).forEach((tg) => { const w = U.tw(ctx, tg, F(12, 500)) + 18; rrect(ctx, tx, top + 92, w, 22, 11); ctx.fillStyle = th.chip; ctx.fill(); text(ctx, tg, tx + w / 2, top + 103, F(12, 500), th.sub, 'center'); tx += w + 8; });
      // 用料
      text(ctx, '用料', 20, top + ingY + 14, F(17, 700), th.fg);
      ingredients.forEach(([n, q], i) => {
        const yy = top + ingY + 44 + i * 32;
        text(ctx, n, 20, yy, F(15, 450), th.fg); text(ctx, q, 380, yy, F(15, 450), th.sub, 'right');
        ctx.fillStyle = th.divider; ctx.fillRect(20, yy + 15, 360, 1);
      });
      // 步骤
      text(ctx, '步骤', 20, top + stepY + 14, F(17, 700), th.fg);
      steps.forEach((st, i) => {
        const yy = top + st.y;
        if (i === 0) {
          const u = prog(t, T_STEP, 1600); const hl = u > 0 ? Math.min(1, u * 3) * (u < 1 ? 1 : 0.6) : 0;
          if (hl > 0) { rrect(ctx, 10, yy - 6, 380, st.h - 4, 12); ctx.fillStyle = th.dark ? `rgba(255,122,69,${0.16 * hl})` : `rgba(255,122,69,${0.12 * hl})`; ctx.fill(); }
        }
        ctx.beginPath(); ctx.arc(32, yy + 11, 11, 0, Math.PI * 2); ctx.fillStyle = ORANGE; ctx.fill();
        text(ctx, String(i + 1), 32, yy + 11.5, N(12, 600), '#fff', 'center');
        st.lines.forEach((s, k) => text(ctx, s, 54, yy + 11 + k * 23, F(15, 450), th.fg));
      });
      ctx.restore();

      // 顶部按钮（浮在头图上）
      U.statusBar(env, ctx, { dark: true, color: '#ffffff' });
      const btn = (cx) => { ctx.beginPath(); ctx.arc(cx, 66, 17, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(); };
      btn(32); line(ctx, [[36, 59], [28, 66], [36, 73]], '#fff', 2.2);
      btn(326); heart(ctx, 326, 66, 6.5, fav ? '#FF4D5E' : null, fav ? null : '#fff');
      btn(368); line(ctx, [[362, 70], [362, 74], [374, 74], [374, 70]], '#fff', 2); line(ctx, [[368, 69], [368, 58]], '#fff', 2); line(ctx, [[364, 62], [368, 58], [372, 62]], '#fff', 2);

      // 底部
      ctx.fillStyle = th.card; ctx.fillRect(0, VIEW_BOT, 400, 826 - VIEW_BOT);
      ctx.fillStyle = th.divider; ctx.fillRect(0, VIEW_BOT, 400, 1);
      rrect(ctx, 20, 754, 360, 44, 22); ctx.fillStyle = ORANGE; ctx.fill();
      text(ctx, '开始烹饪', 200, 776, F(16, 700), '#fff', 'center');
      U.homeBar(ctx, th.home);
    }

    function glow() { return U.mixGlow(th.glow, th.glowK, [{ color: '#FFB066', w: 0.3 }]); }
    return { draw, glow, duration };
  }

  P.registerPage('recipe', { compile });
})();
