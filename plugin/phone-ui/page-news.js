/*!
 * PhoneUI 页面：新闻（她把一条有意思的新闻指给你看）
 *
 * { page:'news', items:[{title, source, comments, time, tag:'热'|'沸'|'新', thumb:{hue, emoji, bg, items, ring, arrow, mosaic, stamp, cap, dur} | 'xxx.png'}],
 *   focus: 1,         // 她要给你看的那条：首帧就停在这条并高亮（selfLive:true 才演滚动和点击）
 *   refresh: true,    // 下拉刷新（只在 selfLive:true 时演）
 *   hot: '大家都在搜：蓝鲸午睡' }
 * items 可以由插件在运行时填真实新闻标题（只放标题/来源，不需要图）。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const LIST_TOP = 140, LIST_BOT = 740;
  const TAG = { 热: '#F04F43', 沸: '#FF8A00', 新: '#3D8BFF' };

  function compile(scene, env) {
    const th = env.th, M = env.measure;
    const items = (scene.items || []).map((it) => ({ ...it, title: String(it.title || '') }));
    items.forEach((it) => {
      const thumb = it.thumb != null;
      it.lines = U.wrap(M, it.title, thumb ? 236 : 360, F(17, 600)).slice(0, 3);
      it.h = Math.max(it.lines.length * 25 + 32, thumb ? 82 : 0) + 30;
    });
    let y = 0; items.forEach((it) => { it.y = y; y += it.h; });
    const listH = y;

    // 时间线。展示时她不会操作：selfLive=false 时没有下拉刷新、没有点击；
    // 但列表会自动滚到 focus 那条（纯展示动画，不是她的操作），再让那一行高亮呼吸一次。
    const selfLive = !!scene.selfLive;
    if (!selfLive) scene = { ...scene, refresh: false };
    const T_REFRESH = 300, REFRESH = scene.refresh ? 1500 : 0;
    const T_SCROLL = T_REFRESH + REFRESH + 300;
    const fi = scene.focus == null ? -1 : clamp(scene.focus | 0, 0, items.length - 1);
    const target = fi < 0 ? 0 : clamp(items[fi].y - 70, 0, Math.max(0, listH - (LIST_BOT - LIST_TOP)));
    const SCROLL = target > 0 ? 900 : 0;
    const T_HL = T_SCROLL + SCROLL + 200;
    const T_TAP = selfLive ? T_HL + 1600 : Infinity;
    const duration = fi < 0 ? T_SCROLL + 600 : (selfLive ? T_TAP + 1400 : T_HL + 2600);

    // ── 缩略图 ───────────────────────────────────────────
    // 老写法照旧：{ hue, emoji } 或图片名。新加的都是可选字段（坐标全是 0–1，相对缩略图）：
    //   bg:    'sea' 海底 | 'night' 夜空 | 'room' 室内 | 'chat' 聊天截图 | 'doc' 纸张/竹简 | 'screen' 屏幕代码 | 'sky' 天空 | 'stage' 舞台聚光
    //   items: [['🐟', x, y, 大小倍数, 旋转角度], ...]   多个 emoji 拼一张"现场图"（不写就用 emoji 居中）
    //   ring:  [x, y, r]      营销号红圈；arrow: [x, y] 红箭头从这里指向红圈（写 true 自动从右下角指）
    //   mosaic:[x, y, w, h]   马赛克打码
    //   stamp: '实拍'          左上角角标（震惊/速看/紧急/速删=红，实拍/现场=橙，独家=紫，截图/转载=灰，热议=粉）
    //   cap:   '看完沉默了'     底部黄字黑边大字幕
    //   dur:   '00:15'         视频新闻：中间播放键 + 右下角时长
    const W_T = 110, H_T = 76;
    const STAMP = { 震惊: '#E8332A', 速看: '#E8332A', 紧急: '#E8332A', 速删: '#E8332A', 爆: '#E8332A', 实拍: '#F07A16', 现场: '#F07A16', 独家: '#7B4DFF', 截图: '#7d8794', 转载: '#7d8794', 热议: '#F2508B', 官宣: '#2F7BF6' };
    function rng(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
    function bgFill(ctx, tb, hue, x, y, R) {
      const dk = th.dark, g = (a, b) => { const o = ctx.createLinearGradient(x, y, x, y + H_T); o.addColorStop(0, a); o.addColorStop(1, b); return o; };
      switch (tb.bg) {
        case 'sea':
          ctx.fillStyle = g(`hsl(${hue},70%,${dk ? 34 : 52}%)`, `hsl(${hue + 15},75%,${dk ? 14 : 26}%)`); ctx.fillRect(x, y, W_T, H_T);
          ctx.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 3; i++) { const sx = x + 14 + i * 34 + R() * 10; ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + 12, y); ctx.lineTo(sx + 30, y + H_T); ctx.lineTo(sx + 8, y + H_T); ctx.fill(); }
          ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + R() * W_T, y + R() * H_T, 1.2 + R() * 2.4, 0, Math.PI * 2); ctx.stroke(); }
          ctx.fillStyle = `hsla(40,40%,${dk ? 30 : 62}%,.9)`; ctx.beginPath(); ctx.moveTo(x, y + H_T); ctx.quadraticCurveTo(x + 40, y + H_T - 12, x + W_T, y + H_T - 4); ctx.lineTo(x + W_T, y + H_T); ctx.fill(); break;
        case 'night':
          ctx.fillStyle = g(dk ? '#0b1026' : '#1a2350', dk ? '#1c1440' : '#3a2a6e'); ctx.fillRect(x, y, W_T, H_T);
          for (let i = 0; i < 22; i++) { ctx.fillStyle = `rgba(255,255,255,${0.35 + R() * 0.6})`; const r = R() < 0.15 ? 1.4 : 0.7; ctx.fillRect(x + R() * W_T, y + R() * H_T * 0.85, r, r); } break;
        case 'sky':
          ctx.fillStyle = g(`hsl(${hue},75%,${dk ? 40 : 70}%)`, `hsl(${hue - 10},70%,${dk ? 55 : 88}%)`); ctx.fillRect(x, y, W_T, H_T);
          ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 2; i++) { const cx = x + 18 + R() * 70, cy = y + 12 + R() * 20; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 5, 0, 0, Math.PI * 2); ctx.ellipse(cx + 9, cy - 3, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); } break;
        case 'room':
          ctx.fillStyle = `hsl(${hue},${dk ? 18 : 35}%,${dk ? 26 : 80}%)`; ctx.fillRect(x, y, W_T, H_T * 0.66);
          ctx.fillStyle = `hsl(${hue + 20},${dk ? 20 : 30}%,${dk ? 18 : 62}%)`; ctx.fillRect(x, y + H_T * 0.66, W_T, H_T * 0.34);
          ctx.fillStyle = 'rgba(255,240,200,.18)'; ctx.beginPath(); ctx.ellipse(x + W_T * 0.7, y + 6, 34, 26, 0, 0, Math.PI * 2); ctx.fill(); break;
        case 'chat': {
          ctx.fillStyle = dk ? '#1b1f26' : '#ededed'; ctx.fillRect(x, y, W_T, H_T);
          ctx.fillStyle = dk ? '#262b33' : '#f7f7f7'; ctx.fillRect(x, y, W_T, 11); ctx.fillStyle = dk ? '#59606b' : '#c3c3c3'; ctx.fillRect(x + 40, y + 4, 30, 3);
          let yy = y + 16; for (let i = 0; i < 5 && yy < y + H_T - 8; i++) {
            const me = R() < 0.45, w = 22 + R() * 40;
            ctx.fillStyle = dk ? '#3a3f48' : '#d9d9d9'; ctx.fillRect(me ? x + W_T - 12 : x + 4, yy, 8, 8);
            rrect(ctx, me ? x + W_T - 16 - w : x + 16, yy, w, 10, 3); ctx.fillStyle = me ? (dk ? '#2f8f4e' : '#95ec69') : (dk ? '#2c313a' : '#ffffff'); ctx.fill(); yy += 14;
          } break; }
        case 'doc':
          ctx.fillStyle = dk ? '#4a4032' : '#efe3c4'; ctx.fillRect(x, y, W_T, H_T);
          ctx.strokeStyle = dk ? 'rgba(0,0,0,.35)' : 'rgba(120,90,40,.25)'; ctx.lineWidth = 1;
          for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + i * 18, y); ctx.lineTo(x + i * 18, y + H_T); ctx.stroke(); }
          ctx.fillStyle = dk ? 'rgba(20,12,4,.55)' : 'rgba(70,45,15,.45)'; for (let i = 0; i < 18; i++) ctx.fillRect(x + 6 + (i % 6) * 18 + R() * 4, y + 8 + Math.floor(i / 6) * 22 + R() * 6, 5, 3 + R() * 9); break;
        case 'screen':
          ctx.fillStyle = '#0d1117'; ctx.fillRect(x, y, W_T, H_T);
          for (let i = 0; i < 8; i++) { let cx = x + 6 + (R() < 0.4 ? 8 : 0); const cy = y + 7 + i * 8.4; for (let k = 0; k < 3; k++) { const w = 6 + R() * 22; ctx.fillStyle = ['#ff7b72', '#79c0ff', '#a5d6ff', '#d2a8ff', '#7ee787', '#8b949e'][Math.floor(R() * 6)]; ctx.fillRect(cx, cy, w, 3); cx += w + 4; if (cx > x + W_T - 10) break; } } break;
        case 'stage': {
          ctx.fillStyle = '#120d1e'; ctx.fillRect(x, y, W_T, H_T);
          const sp = ctx.createRadialGradient(x + W_T / 2, y + H_T * 0.55, 4, x + W_T / 2, y + H_T * 0.55, 46);
          sp.addColorStop(0, `hsla(${hue},90%,75%,.85)`); sp.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sp; ctx.fillRect(x, y, W_T, H_T); break; }
        default: {
          const o = ctx.createLinearGradient(x, y, x + W_T, y + H_T);
          o.addColorStop(0, `hsl(${hue},${dk ? 35 : 70}%,${dk ? 30 : 86}%)`); o.addColorStop(1, `hsl(${hue + 25},${dk ? 40 : 65}%,${dk ? 20 : 72}%)`);
          ctx.fillStyle = o; ctx.fillRect(x, y, W_T, H_T);
        }
      }
    }
    function emo(ctx, e, cx, cy, s, rot) {
      ctx.save(); ctx.translate(cx, cy); if (rot) ctx.rotate(rot * Math.PI / 180);
      text(ctx, e, 0, 1, F(34 * (s || 1)), '#000', 'center'); ctx.restore();
    }
    function drawThumb(ctx, it, x, y) {
      ctx.save(); rrect(ctx, x, y, W_T, H_T, 8); ctx.clip();
      const img = typeof it.thumb === 'string' && env.assets.img(it.thumb);
      if (img) U.cover(ctx, img, x, y, W_T, H_T);
      else {
        const tb = (it.thumb && typeof it.thumb === 'object') ? it.thumb : {}, hue = tb.hue != null ? tb.hue : 210, R = rng(it.title);
        bgFill(ctx, tb, hue, x, y, R);
        const X = (v) => x + v * W_T, Y = (v) => y + v * H_T;
        if (Array.isArray(tb.items)) tb.items.forEach((m) => emo(ctx, m[0], X(m[1] == null ? 0.5 : m[1]), Y(m[2] == null ? 0.5 : m[2]), m[3], m[4]));
        else if (tb.emoji) emo(ctx, tb.emoji, x + 55, y + 38, 1);
        if (Array.isArray(tb.mosaic)) {
          const [mx, my, mw, mh] = tb.mosaic, cs = 5;
          for (let px = X(mx); px < X(mx + mw); px += cs) for (let py = Y(my); py < Y(my + mh); py += cs) {
            ctx.fillStyle = `hsl(${hue + (R() - 0.5) * 40},${25 + R() * 30}%,${(th.dark ? 30 : 55) + (R() - 0.5) * 30}%)`; ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
          }
        }
        if (Array.isArray(tb.ring)) {
          const [rx, ry, rr] = tb.ring, cx = X(rx), cy = Y(ry), r = rr * W_T;
          ctx.strokeStyle = '#FF2A1F'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.92, -0.2, 0.15, Math.PI * 2.05); ctx.stroke();
          if (tb.arrow) {
            const [ax, ay] = tb.arrow === true ? [0.9, 0.9] : tb.arrow, sx = X(ax), sy = Y(ay), ang = Math.atan2(cy - sy, cx - sx);
            const ex = cx - Math.cos(ang) * (r + 3), ey = cy - Math.sin(ang) * (r + 3);
            ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.fillStyle = '#FF2A1F'; ctx.beginPath(); ctx.moveTo(ex + Math.cos(ang) * 3, ey + Math.sin(ang) * 3);
            ctx.lineTo(ex - Math.cos(ang - 0.5) * 10, ey - Math.sin(ang - 0.5) * 10); ctx.lineTo(ex - Math.cos(ang + 0.5) * 10, ey - Math.sin(ang + 0.5) * 10); ctx.fill();
          }
        }
        if (tb.dur) {
          ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.arc(x + 55, y + 38, 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + 51, y + 31); ctx.lineTo(x + 61, y + 38); ctx.lineTo(x + 51, y + 45); ctx.fill();
          ctx.font = F(9.5, 600); const w = ctx.measureText(tb.dur).width + 8; rrect(ctx, x + W_T - w - 4, y + H_T - 15, w, 12, 3); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
          text(ctx, tb.dur, x + W_T - 4 - w / 2, y + H_T - 9, F(9.5, 600), '#fff', 'center');
        }
        if (tb.cap) {
          const fs = tb.cap.length > 6 ? 11 : 12.5; ctx.save(); ctx.font = F(fs, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round'; ctx.lineWidth = 3.4; ctx.strokeStyle = '#000'; ctx.strokeText(tb.cap, x + W_T / 2, y + H_T - 10, W_T - 6);
          ctx.fillStyle = '#FFE14D'; ctx.fillText(tb.cap, x + W_T / 2, y + H_T - 10, W_T - 6); ctx.restore();
        }
        if (tb.stamp) {
          ctx.font = F(9.5, 800); const w = ctx.measureText(tb.stamp).width + 8;
          rrect(ctx, x + 4, y + 4, w, 14, 3); ctx.fillStyle = STAMP[tb.stamp] || '#E8332A'; ctx.fill();
          text(ctx, tb.stamp, x + 4 + w / 2, y + 11, F(9.5, 800), '#fff', 'center');
        }
        if (tb.bg && tb.bg !== 'chat' && tb.bg !== 'screen' && tb.bg !== 'doc') {   // 一点颗粒和暗角，像随手拍的照片
          const v = ctx.createRadialGradient(x + W_T / 2, y + H_T / 2, 20, x + W_T / 2, y + H_T / 2, 68); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)');
          ctx.fillStyle = v; ctx.fillRect(x, y, W_T, H_T);
          for (let i = 0; i < 40; i++) { ctx.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)'; ctx.fillRect(x + R() * W_T, y + R() * H_T, 1, 1); }
        }
      }
      ctx.restore();
    }

    function draw(ctx, t) {
      ctx.fillStyle = th.page; ctx.fillRect(0, 0, 400, 826);
      // 列表
      const pull = scene.refresh ? Math.sin(Math.PI * prog(t, T_REFRESH, REFRESH * 0.7)) * 56 : 0;
      const scroll = target * ease.inOut(prog(t, T_SCROLL, SCROLL));
      ctx.save(); ctx.beginPath(); ctx.rect(0, LIST_TOP, 400, LIST_BOT - LIST_TOP); ctx.clip();
      if (pull > 1) {
        const a = (t - T_REFRESH) / 1000 * Math.PI * 2.2;
        ctx.beginPath(); ctx.arc(200, LIST_TOP + pull / 2, 9, a, a + Math.PI * 1.4); ctx.strokeStyle = th.accent; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
      }
      items.forEach((it, i) => {
        const y0 = LIST_TOP + it.y - scroll + pull;
        if (y0 > LIST_BOT || y0 + it.h < LIST_TOP) return;
        ctx.fillStyle = th.card; ctx.fillRect(0, y0, 400, it.h);
        if (i === fi) {
          const u = prog(t, T_HL, 1400);
          const hl = selfLive ? (u > 0 && u < 1 ? Math.sin(u * Math.PI * 2) ** 2 : 0) : 0.35 + 0.65 * (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0);
          if (hl > 0) { ctx.fillStyle = th.dark ? `rgba(91,155,255,${0.18 * hl})` : `rgba(74,144,255,${0.12 * hl})`; ctx.fillRect(0, y0, 400, it.h); }
          const tp = prog(t, T_TAP, 600);
          if (tp > 0 && tp < 1) { ctx.fillStyle = `rgba(120,140,170,${0.22 * (1 - tp)})`; ctx.beginPath(); ctx.arc(160, y0 + it.h / 2, 30 + tp * 200, 0, Math.PI * 2); ctx.fill(); }
          if (tp >= 1) { ctx.fillStyle = th.dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)'; ctx.fillRect(0, y0, 400, it.h); }
        }
        it.lines.forEach((s, k) => text(ctx, s, 16, y0 + 28 + k * 25, F(17, 600), th.fg));
        let mx = 16; const my = y0 + 28 + it.lines.length * 25 + 10;
        if (it.tag && TAG[it.tag]) {
          rrect(ctx, mx, my - 9, 20, 18, 4); ctx.fillStyle = TAG[it.tag]; ctx.fill();
          text(ctx, it.tag, mx + 10, my, F(11.5, 700), '#fff', 'center'); mx += 28;
        }
        const meta = [it.source, it.comments != null ? `${it.comments}评` : null, it.time].filter(Boolean).join('  ');
        text(ctx, meta, mx, my, F(12.5), th.sub);
        if (it.thumb != null) drawThumb(ctx, it, 274, y0 + 16);
        ctx.fillStyle = th.divider; ctx.fillRect(16, y0 + it.h - 1, 368, 1);
      });
      ctx.restore();
      // 刷新提示
      if (scene.refresh) {
        const u = prog(t, T_REFRESH + REFRESH * 0.65, 1500);
        const a = u > 0 && u < 1 ? Math.min(1, Math.sin(u * Math.PI) * 2) : 0;
        if (a > 0) {
          ctx.save(); ctx.globalAlpha = a;
          rrect(ctx, 0, LIST_TOP, 400, 34, 0); ctx.fillStyle = th.dark ? '#1d2b45' : '#e8f1ff'; ctx.fill();
          text(ctx, `为你推荐了 ${Math.min(3, items.length)} 条新内容`, 200, LIST_TOP + 17, F(13, 500), th.accent, 'center');
          ctx.restore();
        }
      }

      // 顶部
      ctx.fillStyle = th.card; ctx.fillRect(0, 0, 400, 140);
      U.statusBar(env, ctx);
      rrect(ctx, 16, 46, 318, 38, 19); ctx.fillStyle = th.chip; ctx.fill();
      ctx.beginPath(); ctx.arc(37, 64, 6, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = th.sub; ctx.stroke(); line(ctx, [[41.5, 68.5], [45.5, 72.5]], th.sub, 1.8);
      text(ctx, U.ellipsize(ctx, scene.hot || '大家都在搜：蓝鲸午睡', 270, F(14)), 54, 65, F(14), th.placeholder);
      ctx.beginPath(); ctx.arc(366, 65, 12, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = th.icon; ctx.stroke();
      line(ctx, [[360, 65], [372, 65]], th.icon, 1.8); line(ctx, [[366, 59], [366, 71]], th.icon, 1.8);
      ['关注', '推荐', '热榜', '科技', 'AI', '游戏'].forEach((s, i) => {
        const cx = 38 + i * 64, on = i === 1;
        text(ctx, s, cx, 113, F(on ? 17 : 15, on ? 700 : 450), on ? th.fg : th.sub, 'center');
        if (on) { rrect(ctx, cx - 11, 128, 22, 3.5, 1.75); ctx.fillStyle = th.accent; ctx.fill(); }
      });
      ctx.fillStyle = th.divider; ctx.fillRect(0, 139, 400, 1);

      // 底部 Tab
      ctx.fillStyle = th.card; ctx.fillRect(0, 740, 400, 86);
      ctx.fillStyle = th.divider; ctx.fillRect(0, 740, 400, 1);
      ['首页', '视频', '热点', '我的'].forEach((s, i) => {
        const cx = 50 + i * 100, on = i === 0, c = on ? th.accent : th.faint;
        if (i === 0) { ctx.beginPath(); ctx.moveTo(cx - 10, 768); ctx.lineTo(cx, 758); ctx.lineTo(cx + 10, 768); ctx.lineTo(cx + 10, 778); ctx.lineTo(cx - 10, 778); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
        if (i === 1) { rrect(ctx, cx - 11, 759, 22, 18, 4); ctx.lineWidth = 1.8; ctx.strokeStyle = c; ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - 3, 763); ctx.lineTo(cx + 5, 768); ctx.lineTo(cx - 3, 773); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
        if (i === 2) { ctx.beginPath(); ctx.moveTo(cx, 757); ctx.bezierCurveTo(cx + 9, 765, cx + 9, 779, cx, 779); ctx.bezierCurveTo(cx - 9, 779, cx - 9, 768, cx - 3, 763); ctx.lineWidth = 1.8; ctx.strokeStyle = c; ctx.stroke(); }
        if (i === 3) { ctx.beginPath(); ctx.arc(cx, 763, 5, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = c; ctx.stroke(); ctx.beginPath(); ctx.arc(cx, 780, 10, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
        text(ctx, s, cx, 792, F(11, on ? 650 : 450), c, 'center');
      });
      U.homeBar(ctx, th.home);
    }

    return { draw, duration, info: { say: scene.say || '我翻了很多，／想看哪个和我说' } };
  }

  P.registerPage('news', { compile });
})();
