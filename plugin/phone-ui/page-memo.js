/*!
 * PhoneUI 页面：便签（note）和小清单（list）
 *
 * { page:'note', title:'提醒', text:'今晚记得早点睡' }
 * { page:'list', title:'待办', items:['先吃饭','再修 bug','早点睡'] }
 *
 * 只是“当场举给用户看”的便签/清单：不是定时提醒，也不持久保存。
 * 版式跟 PhoneUI 其他页面统一（深浅色、状态栏、home 条），入场时便签扶正、文字/条目依次出现。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, prog, ease, rrect, text, wrap } = U;

  function frame(ctx, env, th) {
    ctx.fillStyle = th.page; ctx.fillRect(0, 0, 400, 826);
    U.statusBar(env, ctx);
  }

  /** 纸/胶带配色跟主题走 */
  function paper(th) {
    return {
      fill: th.card,
      line: th.stroke,
      text: th.fg,
      sub: th.sub,
      accent: th.accent,
      tape: th.dark ? 'rgba(91,155,255,.32)' : 'rgba(74,144,255,.24)',
      tape2: th.dark ? 'rgba(255,255,255,.10)' : 'rgba(30,50,90,.08)',
    };
  }

  function doodle(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(48, 30, 32, 20, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(75, 29); ctx.quadraticCurveTo(87, 18, 96, 11);
    ctx.quadraticCurveTo(90, 28, 96, 43); ctx.quadraticCurveTo(84, 34, 75, 33); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.beginPath(); ctx.arc(35, 26, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function paperCard(ctx, th, col, x, y, w, h, tilt, settle) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(tilt + (1 - settle) * 0.028);
    ctx.translate(-(x + w / 2), -(y + h / 2));
    ctx.save();
    ctx.shadowColor = th.dark ? 'rgba(0,0,0,.45)' : 'rgba(35,52,80,.18)';
    ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    rrect(ctx, x, y, w, h, 18); ctx.fillStyle = col.fill; ctx.fill();
    ctx.restore();
    rrect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 18); ctx.lineWidth = 1; ctx.strokeStyle = col.line; ctx.stroke();
    // 顶部胶带
    ctx.save(); ctx.translate(x + w / 2, y + 1); ctx.rotate(-0.035);
    rrect(ctx, -38, -9, 76, 18, 4); ctx.fillStyle = col.tape; ctx.fill();
    rrect(ctx, -38, -9, 38, 18, 4); ctx.fillStyle = col.tape2; ctx.fill();
    ctx.restore();
    return { reset() { ctx.restore(); } };
  }

  function compileNote(scene, env) {
    const th = env.th, M = env.measure;
    const col = paper(th);
    const title = String(scene.title || '').trim();
    const body = String(scene.text || scene.big || '').trim() || '你回来啦！';
    const titleLines = title ? wrap(M, title, 292, F(25, 700)).slice(0, 2) : [];
    const n = [...body].length;
    const bodyPx = n <= 10 ? 38 : n <= 24 ? 32 : 27;
    const bodyFont = F(bodyPx, 800);
    const bodyLines = wrap(M, body, 296, bodyFont).slice(0, 7);
    const lineH = Math.round(bodyPx * 1.34);
    const pad = 34;
    const titleBlock = titleLines.length ? titleLines.length * 32 + 26 : 4;
    const bodyH = bodyLines.length * lineH;
    const cardX = 24, cardY = 150, cardW = 352;
    const cardH = Math.max(290, Math.min(600, pad * 2 + titleBlock + bodyH + 12));
    const duration = 2700;

    function draw(ctx, t) {
      frame(ctx, env, th);
      const settle = t < 0 ? 1 : ease.out(prog(t, 0, 520));
      const card = paperCard(ctx, th, col, cardX, cardY, cardW, cardH, -0.025, settle);
      let y = cardY + pad;
      if (titleLines.length) {
        const a = t < 0 ? 1 : ease.out(prog(t, 80, 420));
        ctx.save(); ctx.globalAlpha = a;
        titleLines.forEach((l, i) => text(ctx, l, cardX + 28, y + 15 + i * 32, F(25, 700), th.sub));
        ctx.restore();
        y += titleLines.length * 32 + 4;
        const uw = (t < 0 ? 58 : 58 * ease.out(prog(t, 180, 520)));
        rrect(ctx, cardX + 28, y + 9, uw, 4, 2); ctx.fillStyle = th.accent; ctx.fill();
        y += 26;
      } else y += 4;
      const baseA = t < 0 ? 1 : ease.out(prog(t, 220, 480));
      const slide = t < 0 ? 0 : (1 - ease.out(prog(t, 220, 480))) * 9;
      bodyLines.forEach((l, i) => {
        const li = t < 0 ? 1 : ease.out(prog(t, 220 + i * 55, 420));
        ctx.save(); ctx.globalAlpha = baseA * li;
        text(ctx, l, cardX + 28, y + bodyPx * 0.66 + i * lineH + slide, bodyFont, th.fg);
        ctx.restore();
      });
      // 落款小鲸鱼
      ctx.save(); ctx.globalAlpha = t < 0 ? 1 : ease.out(prog(t, 560, 650));
      doodle(ctx, cardX + cardW - 110, cardY + cardH - 72, 0.86, th.dark ? 'rgba(143,178,255,.68)' : 'rgba(74,144,255,.55)');
      ctx.restore();
      card.reset();
      text(ctx, '小鱼的便签', 200, 704, F(13, 500), th.sub, 'center');
      U.homeBar(ctx, th.home);
    }
    return { draw, duration, info: { say: scene.say || '' } };
  }

  function compileList(scene, env) {
    const th = env.th, M = env.measure;
    const col = paper(th);
    const title = String(scene.title || '清单').trim() || '清单';
    const titleLines = wrap(M, title, 292, F(29, 800)).slice(0, 2);
    const items = (Array.isArray(scene.items) ? scene.items : []).slice(0, 3).map((s) => String(s == null ? '' : s));
    const itemFont = F(23, 620);
    const rows = items.map((s) => {
      const lines = wrap(M, s, 232, itemFont).slice(0, 2);
      return { lines, h: Math.max(84, lines.length * 31 + 34) };
    });
    const rowGap = 12;
    const pad = 32;
    const titleBlock = titleLines.length * 38 + 26;
    const rowsH = rows.reduce((s, r) => s + r.h, 0) + Math.max(0, rows.length - 1) * rowGap;
    const cardX = 22, cardY = 132, cardW = 356;
    const cardH = Math.max(300, Math.min(600, pad * 2 + titleBlock + rowsH + 54));
    const duration = 1700 + items.length * 380 + 700;

    function draw(ctx, t) {
      frame(ctx, env, th);
      const settle = t < 0 ? 1 : ease.out(prog(t, 0, 520));
      const card = paperCard(ctx, th, col, cardX, cardY, cardW, cardH, -0.012, settle);
      let y = cardY + pad;
      const ta = t < 0 ? 1 : ease.out(prog(t, 70, 420));
      ctx.save(); ctx.globalAlpha = ta;
      titleLines.forEach((l, i) => text(ctx, l, cardX + 28, y + 19 + i * 38, F(29, 800), th.fg));
      ctx.restore();
      y += titleBlock;
      const uw = (t < 0 ? 70 : 70 * ease.out(prog(t, 170, 520)));
      rrect(ctx, cardX + 28, y - 4, uw, 4, 2); ctx.fillStyle = th.accent; ctx.fill();
      y += 16;
      rows.forEach((row, i) => {
        const start = 260 + i * 380;
        const a = t < 0 ? 1 : ease.out(prog(t, start, 460));
        const slide = t < 0 ? 0 : (1 - ease.out(prog(t, start, 460))) * 14;
        ctx.save(); ctx.globalAlpha = a;
        const ry = y + i * (rows[i].h + rowGap) + slide;
        const rx = cardX + 20, rw = cardW - 40;
        rrect(ctx, rx, ry, rw, row.h, 16); ctx.fillStyle = th.chip; ctx.fill();
        // 出现完成后的一丝高亮扫过
        const sweep = t < 0 ? 1 : ease.out(prog(t, start + 420, 460));
        if (sweep > 0 && sweep < 1) {
          ctx.save(); rrect(ctx, rx, ry, rw, row.h, 16); ctx.clip();
          ctx.fillStyle = th.dark ? 'rgba(91,155,255,.10)' : 'rgba(74,144,255,.08)';
          ctx.fillRect(rx - rw + rw * 2 * sweep, ry, rw, row.h); ctx.restore();
        }
        // 勾选框
        rrect(ctx, rx + 16, ry + row.h / 2 - 13, 26, 26, 7);
        ctx.lineWidth = 2; ctx.strokeStyle = th.accent; ctx.stroke();
        // 条目前的短横线装饰
        rrect(ctx, rx + 54, ry + row.h / 2 - 11, 4, 22, 2); ctx.fillStyle = th.accent; ctx.fill();
        row.lines.forEach((l, k) => {
          const ly = ry + row.h / 2 + (k - (row.lines.length - 1) / 2) * 31;
          text(ctx, l, rx + 72, ly, itemFont, th.fg);
        });
        ctx.restore();
      });
      ctx.save(); ctx.globalAlpha = t < 0 ? 1 : ease.out(prog(t, 900 + items.length * 220, 650));
      doodle(ctx, cardX + cardW - 108, cardY + cardH - 66, 0.78, th.dark ? 'rgba(143,178,255,.62)' : 'rgba(74,144,255,.5)');
      ctx.restore();
      card.reset();
      text(ctx, '小鱼的清单', 200, 704, F(13, 500), th.sub, 'center');
      U.homeBar(ctx, th.home);
    }
    return { draw, duration, info: { say: scene.say || '' } };
  }

  P.registerPage('note', { compile: compileNote });
  P.registerPage('list', { compile: compileList });
})();
