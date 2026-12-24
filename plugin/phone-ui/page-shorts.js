/*!
 * PhoneUI 页面：竖屏短视频（画面占满屏幕，视频里屏幕小的时候也认得出）
 *
 * { page:'shorts', author:'@鲸鱼观察日记', caption, music, likes, comments, favs, shares,
 *   cover | coverHue/coverEmoji,          // 占位封面；插件可传 media.cover（正在播的 <video>）
 *   action: 'watch' | 'like' | 'swipe',   // like = 双击给自己点赞；swipe = 划到下一个
 *   next: { ...同样字段 },                 // swipe 之后出现的视频（插件可传 media.next）
 *   say }
 * 短视频平台是虚构的。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const START = 400, RED = '#FE2C55';
  const SAY = { watch: '在刷自己的视频。', like: '我给自己点了个赞，天经地义。', swipe: '这个看过了，下一个。' };

  function compile(scene, env) {
    const th = env.th, M = env.measure;
    let action = SAY[scene.action] ? scene.action : 'watch';
    const selfLive = !!scene.selfLive;
    const A = {};
    let cur = START;
    // 展示时她不会操作：点赞是之前点好的（爱心已经红了）；划走只能在 selfLive 镜头里出现，否则就当在看当前这个
    if (!selfLive && action === 'swipe') action = 'watch';
    if (action === 'like' && !selfLive) { A.tapAt = -1e9; cur += 4000; }
    else if (action === 'like') { A.tapAt = cur + 600; cur = A.tapAt + 2600; }
    else if (action === 'swipe') { A.swipeAt = cur + 1500; A.swipeMs = 520; cur = A.swipeAt + A.swipeMs + 3000; }
    else cur += 4000;
    const duration = cur + 600;
    const feathers = {};
    function featherOf(face) {
      if (feathers[face]) return feathers[face];
      const img = env.assets.img(face); if (!img || typeof document === 'undefined') return null;
      const c = document.createElement('canvas'); c.width = c.height = 420;
      const x = c.getContext('2d'); U.cover(x, img, 0, 0, 420, 420);
      x.globalCompositeOperation = 'destination-in';
      const g = x.createRadialGradient(210, 210, 140, 210, 210, 210); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 420, 420);
      return (feathers[face] = c);
    }

    function card(ctx, it, oy, t, media, liked, likePop) {
      ctx.save(); ctx.translate(0, oy);
      const T = 2000 + Math.max(0, t);
      const hue = it.coverHue == null ? 200 : it.coverHue;
      ctx.fillStyle = U.vgrad(ctx, 0, 826, `hsl(${hue},55%,26%)`, `hsl(${hue + 20},60%,8%)`); ctx.fillRect(0, 0, 400, 826);
      const fr = it.cover ? U.coverFrame(env.assets, it.cover, T) : null;   // 多帧数组轮播
      if (media) U.cover(ctx, media, 0, 0, 400, 826);
      else if (fr) U.drawCover(ctx, fr, 0, 0, 400, 826);
      else {
        const f = featherOf(P.charOf(it.star || '小鱼').face);
        if (f) { const s = 380 + Math.sin(T / 1400) * 8; ctx.drawImage(f, 200 - s / 2, 230 - s * 0.1 + Math.sin(T / 900) * 4, s, s); }
        if (it.coverEmoji) text(ctx, it.coverEmoji, 84, 600 + Math.sin(T / 700) * 6, F(52), '#000', 'center');   // 放左边，别压到右侧按钮栏
      }
      ctx.fillStyle = U.vgrad(ctx, 560, 826, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.6)'); ctx.fillRect(0, 560, 400, 266);
      ctx.fillStyle = U.vgrad(ctx, 0, 120, 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0)'); ctx.fillRect(0, 0, 400, 120);
      // 右侧操作栏
      const author = P.charOf(it.star || '小鱼');
      U.avatar(ctx, env.assets, author, 360, 420, 23, P.THEMES.dark, { w: 2, color: '#ffffff' });
      ctx.beginPath(); ctx.arc(360, 446, 9, 0, Math.PI * 2); ctx.fillStyle = RED; ctx.fill();
      line(ctx, [[355, 446], [365, 446]], '#fff', 2); line(ctx, [[360, 441], [360, 451]], '#fff', 2);
      const sc = liked ? lerp(1.5, 1, likePop) : 1;
      ctx.save(); ctx.translate(360, 498); ctx.scale(sc, sc); heart(ctx, 0, 0, 15, liked ? RED : '#ffffff'); ctx.restore();
      text(ctx, liked ? bump(it.likes || '3.2万') : (it.likes || '3.2万'), 360, 524, N(12, 600), '#fff', 'center');
      // 评论
      ctx.beginPath(); ctx.ellipse(360, 566, 15, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(352, 575); ctx.lineTo(348, 584); ctx.lineTo(358, 578); ctx.closePath(); ctx.fill();
      for (const k of [-6, 0, 6]) { ctx.beginPath(); ctx.arc(360 + k, 566, 1.8, 0, Math.PI * 2); ctx.fillStyle = '#333'; ctx.fill(); }
      text(ctx, it.comments || '2333', 360, 596, N(12, 600), '#fff', 'center');
      // 收藏
      ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 6.5 : 15; ctx.lineTo(360 + Math.cos(a) * r, 636 + Math.sin(a) * r); } ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
      text(ctx, it.favs || '9876', 360, 664, N(12, 600), '#fff', 'center');
      // 分享
      ctx.beginPath(); ctx.moveTo(348, 714); ctx.quadraticCurveTo(350, 698, 366, 698); ctx.lineTo(366, 692); ctx.lineTo(376, 702); ctx.lineTo(366, 712); ctx.lineTo(366, 706); ctx.quadraticCurveTo(354, 706, 348, 714); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
      text(ctx, it.shares || '666', 360, 730, N(12, 600), '#fff', 'center');
      // 左下文案
      text(ctx, it.author || '@鲸鱼观察日记', 16, 692, F(16, 700), '#fff');
      const lines = U.wrap(M, it.caption || '', 300, F(14.5, 450)).slice(0, 2);
      lines.forEach((l, k) => text(ctx, l, 16, 718 + k * 22, F(14.5, 450), '#ffffff'));
      const my = 718 + lines.length * 22 + 6;
      ctx.save(); ctx.beginPath(); ctx.rect(36, my - 10, 190, 20); ctx.clip();
      const mus = (it.music || '原声 - 大肥鱼') + '        ';
      const mw = U.tw(ctx, mus, F(12.5));
      const mx = 36 - ((Math.max(0, t) / 1000 * 30) % mw);
      text(ctx, mus + mus, mx, my, F(12.5), 'rgba(255,255,255,0.9)');
      ctx.restore();
      text(ctx, '♪', 20, my, F(13, 700), '#fff');
      // 进度
      const played = ((2000 + Math.max(0, t)) / 1000 / 24) % 1;
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, 798, 400, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 798, 400 * played, 2);
      ctx.restore();
    }
    function bump(s) { const m = String(s).match(/^(\d+)$/); return m ? String(+m[1] + 1) : s; }
    function heart(ctx, cx, cy, s, fill) {
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.9);
      ctx.bezierCurveTo(cx - s * 1.4, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.45);
      ctx.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.9);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }

    function draw(ctx, t) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 826);
      const sw = A.swipeAt != null ? ease.inOut(prog(t, A.swipeAt, A.swipeMs)) : 0;
      const liked = A.tapAt != null && t >= A.tapAt + 80;
      const likePop = liked ? (A.tapAt < -1e8 ? 1 : prog(t, A.tapAt + 80, 360)) : 0;
      if (sw < 1) card(ctx, scene, -sw * 826, U.amb(env, t), env.media && env.media.cover, liked, likePop);
      if (sw > 0 && scene.next) card(ctx, scene.next, 826 - sw * 826, t - A.swipeAt, env.media && env.media.next, false, 0);
      // 双击大爱心
      if (A.tapAt != null) {
        const u = prog(t, A.tapAt, 950);
        if (u > 0 && u < 1) {
          const s = u < 0.25 ? lerp(0.4, 1.15, ease.back(u / 0.25)) : lerp(1.15, 1.35, (u - 0.25) / 0.75);
          ctx.save(); ctx.globalAlpha = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4;
          ctx.translate(190, 400 - u * 30); ctx.rotate(-0.18); ctx.scale(s, s); heart(ctx, 0, 0, 46, RED); ctx.restore();
          const tp = prog(t, A.tapAt, 300);
          if (tp < 1) { ctx.beginPath(); ctx.arc(190, 400, 20 + 50 * tp, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.25 * (1 - tp)})`; ctx.fill(); }
        }
      }
      // 顶部（不随视频滑动）
      U.statusBar(env, ctx, { dark: true, color: '#ffffff' });
      [['关注', 140], ['推荐', 200], ['同城', 260]].forEach(([s, cx]) => {
        const on = s === '推荐';
        text(ctx, s, cx, 66, F(on ? 17 : 15.5, on ? 700 : 500), on ? '#ffffff' : 'rgba(255,255,255,0.65)', 'center');
        if (on) { rrect(ctx, cx - 11, 80, 22, 3, 1.5); ctx.fillStyle = '#fff'; ctx.fill(); }
      });
      ctx.beginPath(); ctx.arc(364, 64, 8, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); line(ctx, [[370, 70], [375, 75]], '#fff', 2);
      U.homeBar(ctx, 'rgba(255,255,255,0.7)');
    }

    function glow(t) {
      const sw = A.swipeAt != null ? prog(t, A.swipeAt, A.swipeMs) : 0;
      const h0 = scene.coverHue == null ? 200 : scene.coverHue, h1 = scene.next && scene.next.coverHue != null ? scene.next.coverHue : h0;
      const hue = lerp(h0, h1, sw);
      const extra = [{ color: `hsl(${hue},55%,40%)`.replace(/hsl\(([^,]+),([^,]+)%,([^)]+)%\)/, (m, h, s, l) => `rgb(${hsl(+h, +s / 100, +l / 100).join(',')})`), w: 0.45 }];
      if (A.tapAt != null) extra.push({ color: RED, w: 0.25 * Math.max(0, Math.sin(Math.PI * prog(t, A.tapAt, 700))) });
      return U.mixGlow(th.glow, 0.5, extra);
    }
    function hsl(h, s, l) { h = ((h % 360) + 360) % 360 / 360; const f = (n) => { const k = (n + h * 12) % 12; const a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; }

    return { draw, glow, duration, info: { action, say: scene.say || SAY[action] } };
  }

  P.registerPage('shorts', { compile });
})();
