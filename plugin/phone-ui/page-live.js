/*!
 * PhoneUI 页面：直播间（默认是小恶魔的，接群聊 A「今晚直播穿少点」）
 *
 * { page:'live', streamer:'小恶魔', title, viewers:'1.2万', likes:'2.3万', rank:'小时榜 第 3 名',
 *   history: [{from,text} | {sys}],
 *   live:    [{from,text} | {sys} | {gift:'小鱼干', from, count} | {ban:'直播内容违规，画面已暂停'}],
 *   say: '小胖鱼台词' }
 * 直播画面：插件 media.cover / 场景 cover，或者默认的主播大头 + 灯光。直播平台是虚构的。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const START = 300, PINK = '#FF4D8D', CHAT_TOP = 500, CHAT_BOT = 744;

  function compile(scene, env) {
    const th = env.th, M = env.measure;
    const host = P.charOf(scene.streamer || '小恶魔');
    const norm = (m, live) => {
      if (m.ban != null) return { type: 'ban', text: String(m.ban || '直播内容违规，画面已暂停'), live };
      if (m.gift != null) return { type: 'gift', gift: String(m.gift), ch: P.charOf(m.from), count: m.count || 1, live };
      if (m.sys != null) return { type: 'sys', text: String(m.sys), live };
      return { type: 'text', ch: P.charOf(m.from), text: String(m.text || ''), live };
    };
    const items = [...(scene.history || []).map((m) => norm(m, false)), ...(scene.live || []).map((m) => norm(m, true))];
    // 聊天行排版（礼物也在聊天里留一行）
    items.forEach((it) => {
      if (it.type === 'ban') { it.h = 0; return; }
      const s = it.type === 'sys' ? '系统：' + it.text : it.type === 'gift' ? `${it.ch.name} 送出 ${it.gift} ×${it.count}` : `${it.ch.name}：${it.text}`;
      it.full = s; it.lines = U.wrap(M, s, 258, F(13.5, 500)); it.h = it.lines.length * 19 + 12 + 6;
    });
    let cur = START, banAt = null;
    for (const it of items) {
      if (!it.live) { it.at = -Infinity; continue; }
      it.at = cur;
      if (it.type === 'ban') { banAt = cur; cur += 2600; }
      else if (it.type === 'gift') cur += 1900;
      else if (it.type === 'sys') cur += 1500;
      else cur += clamp(1000 + 70 * it.text.length, 1100, 2200);
    }
    const duration = cur + 1400;

    let feather = null;
    function hostImg() {
      if (feather) return feather;
      const img = host.face && env.assets.img(host.face);
      if (!img || typeof document === 'undefined') return null;
      const c = document.createElement('canvas'); c.width = c.height = 400;
      const x = c.getContext('2d'); U.cover(x, img, 0, 0, 400, 400);
      x.globalCompositeOperation = 'destination-in';
      const g = x.createRadialGradient(200, 200, 130, 200, 200, 200); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 400, 400);
      return (feather = c);
    }

    function draw(ctx, t) {
      const T = 3000 + Math.max(0, U.amb(env, t));
      const banned = banAt != null && t >= banAt;
      const bu = banned ? ease.out(prog(t, banAt, 600)) : 0;
      // 直播画面
      const media = (env.media && env.media.cover) || (scene.cover && env.assets.img(scene.cover));
      ctx.fillStyle = U.vgrad(ctx, 0, 826, '#3a1236', '#140a1f'); ctx.fillRect(0, 0, 400, 826);
      ctx.save();
      if (bu > 0 && 'filter' in ctx) ctx.filter = `grayscale(${bu}) brightness(${1 - 0.55 * bu})`;
      if (media) U.cover(ctx, media, 0, 0, 400, 826);
      else {
        const r = U.rng('bokeh');
        for (let k = 0; k < 16; k++) {
          const x = r() * 400, y = 80 + r() * 520, rad = 14 + r() * 40, hue = 290 + r() * 70;
          ctx.globalAlpha = 0.16 + 0.1 * Math.sin(T / 900 + k);
          ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fillStyle = `hsl(${hue},80%,65%)`; ctx.fill();
        }
        ctx.globalAlpha = 1;
        const im = hostImg(); if (im) { const bob = Math.sin(T / 800) * 4; ctx.drawImage(im, 40, 150 + bob, 320, 320); }
      }
      ctx.restore();
      if (bu > 0) {
        ctx.save(); ctx.globalAlpha = bu;
        rrect(ctx, 60, 260, 280, 108, 16); ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fill();
        text(ctx, '⚠', 200, 290, F(22, 700), '#FFD24D', 'center');
        const ban = items.find((i) => i.type === 'ban');
        text(ctx, ban.text, 200, 322, F(15, 700), '#ffffff', 'center');
        text(ctx, '主播暂时离开一下，马上回来', 200, 347, F(12.5), 'rgba(255,255,255,0.7)', 'center');
        ctx.restore();
      }
      // 顶部渐暗，保证白字看得清
      ctx.fillStyle = U.vgrad(ctx, 0, 130, 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0)'); ctx.fillRect(0, 0, 400, 130);
      ctx.fillStyle = U.vgrad(ctx, 440, 826, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'); ctx.fillRect(0, 440, 400, 386);
      U.statusBar(env, ctx, { dark: true, color: '#ffffff' });

      // 主播信息
      rrect(ctx, 12, 44, 178, 40, 20); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      U.avatar(ctx, env.assets, host, 32, 64, 16, THEME_DARK());
      text(ctx, host.name, 54, 57, F(14, 650), '#ffffff');
      text(ctx, `本场点赞 ${scene.likes || '2.3万'}`, 54, 74, F(10.5), 'rgba(255,255,255,0.7)');
      rrect(ctx, 140, 51, 44, 26, 13); ctx.fillStyle = PINK; ctx.fill(); text(ctx, '关注', 162, 64, F(12.5, 700), '#fff', 'center');
      ['哈基米', '小白龙', '小绿龙'].forEach((n, i) => U.avatar(ctx, env.assets, P.charOf(n), 254 + i * 24, 64, 12, THEME_DARK(), { w: 1.2, color: 'rgba(255,255,255,0.8)' }));
      rrect(ctx, 330, 52, 56, 24, 12); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      text(ctx, scene.viewers || '1.2万', 358, 64, N(12, 600), '#ffffff', 'center');
      rrect(ctx, 12, 92, 116, 22, 11); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      text(ctx, (scene.rank || '小时榜 第 3 名') + ' ›', 70, 103, F(11, 600), '#FFD24D', 'center');
      if (scene.title) text(ctx, U.ellipsize(ctx, scene.title, 240, F(12)), 140, 103, F(12), 'rgba(255,255,255,0.85)');

      // 礼物横幅
      for (const it of items) {
        if (it.type !== 'gift' || it.at === -Infinity) continue;
        const u = prog(t, it.at, 1900); if (u <= 0 || u >= 1) continue;
        const inU = ease.out(clamp(u / 0.18)), outA = u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1;
        const x = lerp(-260, 12, inU);
        ctx.save(); ctx.globalAlpha = outA;
        const g = ctx.createLinearGradient(x, 0, x + 230, 0); g.addColorStop(0, 'rgba(255,77,141,0.9)'); g.addColorStop(1, 'rgba(255,140,90,0.35)');
        rrect(ctx, x, 440, 230, 44, 22); ctx.fillStyle = g; ctx.fill();
        U.avatar(ctx, env.assets, it.ch, x + 22, 462, 17, THEME_DARK());
        text(ctx, it.ch.name, x + 46, 454, F(13, 700), '#fff');
        text(ctx, `送出 ${it.gift}`, x + 46, 472, F(11.5), 'rgba(255,255,255,0.85)');
        fish(ctx, x + 172, 462, 15);
        const pop = lerp(1.6, 1, ease.out(clamp((u - 0.18) / 0.15)));
        ctx.save(); ctx.translate(x + 214, 462); ctx.scale(pop, pop);
        ctx.font = `italic ${N(22, 700).replace(/^600 |^700 /, '700 ')}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(120,0,40,0.6)'; ctx.strokeText('×' + it.count, 0, 0); ctx.fillStyle = '#FFE27A'; ctx.fillText('×' + it.count, 0, 0);
        ctx.restore(); ctx.restore();
      }

      // 聊天区：新消息从底部顶上来
      const vis = items.filter((it) => it.h && t >= it.at);
      ctx.save(); ctx.beginPath(); ctx.rect(0, CHAT_TOP, 320, CHAT_BOT - CHAT_TOP); ctx.clip();
      // 顶部淡出遮罩用 destination-out 实现太绕，这里直接按位置给透明度
      let y = CHAT_BOT;
      for (let i = vis.length - 1; i >= 0; i--) {
        const it = vis[i];
        const g = it.at === -Infinity ? 1 : ease.out(prog(t, it.at, 260));
        y -= it.h * g;
        const fade = clamp((y - CHAT_TOP) / 40);
        ctx.save(); ctx.globalAlpha = g * (0.35 + 0.65 * fade);
        const w = Math.max(...it.lines.map((l) => U.tw(ctx, l, F(13.5, 500)))) + 20;
        rrect(ctx, 12, y, w, it.h - 6, 12); ctx.fillStyle = it.type === 'sys' ? 'rgba(80,50,0,0.45)' : 'rgba(0,0,0,0.3)'; ctx.fill();
        it.lines.forEach((l, k) => {
          const ly = y + 6 + k * 19 + 9.5;
          if (it.type === 'text' && k === 0) {
            const nm = it.ch.name + '：';
            const sk = it.ch.dark;
            text(ctx, nm, 22, ly, F(13.5, 600), Array.isArray(sk.name) ? '#C9A8FF' : sk.name);
            text(ctx, l.slice(nm.length), 22 + U.tw(ctx, nm, F(13.5, 600)), ly, F(13.5, 500), '#ffffff');
          } else text(ctx, l, 22, ly, F(13.5, it.type === 'sys' ? 600 : 500), it.type === 'sys' ? '#FFD24D' : it.type === 'gift' ? '#FFB3CF' : '#ffffff');
        });
        ctx.restore();
      }
      ctx.restore();

      // 右侧飘心（被封之后停）
      if (t >= 0 && !banned) {
        const r = U.rng('hearts');
        for (let k = 0; k < 7; k++) {
          const per = 1800 + r() * 900, ph = r() * per, u = ((T + ph) % per) / per;
          const x = 362 + Math.sin(u * 6 + k) * 10 * u, yy = 740 - u * 220, hue = [340, 20, 300, 200, 50][k % 5];
          ctx.save(); ctx.globalAlpha = (1 - u) * 0.9; heart(ctx, x, yy, 7 + 3 * (1 - u), `hsl(${hue},90%,65%)`); ctx.restore();
        }
      }

      // 底部
      rrect(ctx, 12, 758, 200, 38, 19); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
      text(ctx, '说点什么…', 28, 777, F(14), 'rgba(255,255,255,0.65)');
      [['share', 268], ['gift', 316], ['like', 364]].forEach(([k, cx]) => {
        ctx.beginPath(); ctx.arc(cx, 777, 19, 0, Math.PI * 2); ctx.fillStyle = k === 'gift' ? PINK : 'rgba(255,255,255,0.16)'; ctx.fill();
        if (k === 'gift') { rrect(ctx, cx - 8, 773, 16, 11, 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.fillRect(cx - 9, 769, 18, 4); }
        if (k === 'like') heart(ctx, cx, 777, 8, '#fff');
        if (k === 'share') { line(ctx, [[cx - 7, cx > 0 ? 783 : 0], [cx - 7, 777], [cx - 1, 772], [cx + 7, 772]], '#fff', 1.8); line(ctx, [[cx + 3, 768], [cx + 7, 772], [cx + 3, 776]], '#fff', 1.8); }
      });
      U.homeBar(ctx, 'rgba(255,255,255,0.7)');
    }

    function heart(ctx, cx, cy, s, fill) {
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.9);
      ctx.bezierCurveTo(cx - s * 1.4, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.45);
      ctx.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.9);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    function fish(ctx, cx, cy, s) {   // 礼物「小鱼干」
      ctx.beginPath(); ctx.ellipse(cx, cy, s, s * 0.55, 0, 0, Math.PI * 2); ctx.fillStyle = '#FFB347'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.8, cy); ctx.lineTo(cx + s * 1.5, cy - s * 0.6); ctx.lineTo(cx + s * 1.5, cy + s * 0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - s * 0.5, cy - s * 0.1, s * 0.13, 0, Math.PI * 2); ctx.fillStyle = '#5a2a00'; ctx.fill();
    }
    const THEME_DARK = () => P.THEMES.dark;

    function glow(t) {
      const banned = banAt != null && t >= banAt;
      const k = banned ? lerp(0.55, 0.2, prog(t, banAt, 600)) : 0.55;
      return U.mixGlow([200, 90, 190], k, banned ? [{ color: '#555555', w: prog(t, banAt, 600) }] : []);
    }
    return { draw, glow, duration, info: { say: scene.say || (banAt != null ? '小恶魔的直播间又被封了。' : '在看小恶魔直播。') } };
  }

  P.registerPage('live', { compile });
})();
