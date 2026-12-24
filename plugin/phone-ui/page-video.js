/*!
 * PhoneUI 页面：刷视频看评论（她在看关于自己的视频）
 *
 * { page:'video', title, up, views, danmakuCount, date, likes, coins, favs, shares, commentCount,
 *   cover: 'xxx.png' | coverHue/coverEmoji（没有真画面时的占位封面）,
 *   danmaku: ['弹幕', ...], comments: [{from,text,likes,time,replies,pinned}], live: [{from,text,likes}],
 *   action: 'comments' | 'danmaku' | 'selfcoin' | 'badreview'   // 都是她私下做完的事，展示时只露出结果（selfLive:true 才现场演）,
 *   myDanmaku: '她自己发的弹幕', bad: {from,text,likes,time}（刷到的差评）, say: '小胖鱼台词' }
 * 插件可以 compile(scene, { media: { cover: <video> } }) 把她自己的动画片段直接放进手机里播。
 * 视频站是虚构的（不用真实平台的配色和标识）。
 */
(function () {
  'use strict';
  const P = window.PhoneUI, U = P.util;
  const { F, N, clamp, lerp, prog, ease, rrect, text, line } = U;
  const START = 400, ACC = '#2FB4E8', BAD = '#FF6B6B';
  // 展示时她不会操作手机：这些动作都是她私下刷的时候做完的，屏幕上只露出结果，台词是过去时
  const SAY = {
    comments: '刚在看大家怎么评价我。',
    danmaku: '我刚发了条弹幕，带框那条，你找找。',
    selfcoin: '刚给自己投了个币……不算作弊吧。',
    badreview: '你看这个人！性价比怎么了！性价比也是实力！',
  };
  const SAY_LIVE = { comments: '在看大家怎么评价我。', danmaku: '我就发一条，不算自吹。', selfcoin: '给自己投币……不算作弊吧。', badreview: '性价比怎么了！性价比也是实力！' };

  // 路人评论池：评论不够时补到 7 条左右，让评论区热闹（放不下的被底部截掉，像还能往下刷）
  const FILLER = [
    { from: '课代表', text: '0:42 名场面  1:15 高能  2:03 笑死  3:30 我哭了', likes: 1520, time: '3小时前', replies: 41, reply: { from: '鳍的形状研究员', text: '课代表辛苦了' } },
    { from: '今天也在摸鱼', text: '已三连，求更新', likes: 812, time: '2小时前' },
    { from: '海带缠潜艇', text: '她的鳍刚才动了一下你们看到没', likes: 640, time: '1小时前', replies: 23, reply: { from: '鳍的形状研究员', text: '看到了，开心的时候会扇' } },
    { from: '深夜饭搭子', text: '凌晨两点看这个，饿了', likes: 533, time: '50分钟前' },
    { from: '吃饱了再说', text: '这是我今天看过最治愈的东西', likes: 420, time: '40分钟前' },
    { from: '哈基米', text: '又是她喵~ 极其好看！', likes: 301, time: '35分钟前', replies: 12, reply: { from: '小恶魔', text: '因为你天天搜' } },
    { from: '小绿龙', text: '都好好休息。', likes: 256, time: '30分钟前' },
    { from: '鲸落不落', text: '什么时候出第二集', likes: 188, time: '20分钟前' },
    { from: '弹幕护体', text: '前方高能预警已收到', likes: 77, time: '12分钟前' },
    { from: '路过的鲨鱼', text: '就看看，不说话', likes: 31, time: '5分钟前' },
  ];

  function compile(scene, env) {
    const th = env.th, M = env.measure;
    const action = SAY[scene.action] ? scene.action : 'comments';
    const selfLive = !!scene.selfLive;   // true = 能看到她操作的镜头（现在没有）；默认她的操作已经做完
    const title = scene.title || '【大肥鱼】吃饭的时候顺手解完了一道高数题';
    const danmaku = scene.danmaku || ['前方高能', '她真的在吃饭', '三秒？？'];
    const norm = (c, kind) => ({ ch: P.charOf(c.from), text: String(c.text || ''), likes: +c.likes || 0, time: c.time || '刚刚', replies: c.replies || 0, pinned: c.pinned || null, reply: c.reply ? { ch: P.charOf(c.reply.from), text: String(c.reply.text || '') } : null, kind });
    const base = (scene.comments || []).map((c) => norm(c, 'base'));
    const padTo = scene.pad === false ? 0 : (scene.pad || 7);
    if (base.length < padTo) {
      const r = U.rng(title), have = new Set(base.map((c) => c.text));
      const pool = FILLER.filter((f) => !have.has(f.text)).map((f) => ({ f, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.f);
      pool.slice(0, padTo - base.length).sort((a, b) => b.likes - a.likes).forEach((f) => base.push(norm(f, 'base')));
    }
    const list = [...(scene.live || []).map((c) => norm(c, 'live')).reverse(), ...base];
    let badItem = null;
    if (action === 'badreview') { badItem = norm(scene.bad || { from: '路过的鲨鱼', text: '性价比之王？就这？', likes: 233, time: '10分钟前' }, 'bad'); list.splice(Math.min(2, list.length), 0, badItem); }

    // 评论排版
    const LX = 62, LW = 318;
    list.forEach((c) => {
      c.lines = U.wrap(M, c.text, LW, F(15, 450));
      c.boxH = c.pinned ? 26 : c.reply ? 46 : c.replies ? 26 : 0;
      c.h = 28 + c.lines.length * 21 + 4 + (c.boxH ? 12 + c.boxH + 10 : 14);   // 紧凑一点，一屏多放几条
    });

    // 时间线：先做她的动作，再进新评论
    let cur = START;
    const A = {};
    if (action === 'danmaku') A.text = String(scene.myDanmaku || '前方高能，但是是我');
    if (selfLive) {
      if (action === 'danmaku') { A.typeAt = cur + 300; A.sendAt = A.typeAt + 250 + [...A.text].length * 90; cur = A.sendAt + 4200; }
      else if (action === 'selfcoin') { A.tapAt = cur + 700; cur = A.tapAt + 2600; }
      else if (action === 'badreview') { A.scrollAt = cur + 500; A.scrollMs = 900; A.hlAt = A.scrollAt + A.scrollMs; cur = A.hlAt + 2600; }
      list.filter((c) => c.kind === 'live').slice().reverse().forEach((c) => { c.enterAt = cur; cur += 1800; });
    } else {
      // 结果态：弹幕已经在飘、币已经投了、评论区已经停在差评上；
      // 新评论也是她刷的时候就在的（真实评论区不会自己往里推），标「刚刚」并淡淡高亮
      if (action === 'danmaku') A.sendAt = -1e9;
      if (action === 'selfcoin') A.tapAt = -1e9;
      if (action === 'badreview') { A.scrollAt = -1e9; A.scrollMs = 1; A.hlAt = cur + 200; }   // 拿稳后高亮呼吸一次，帮视线找到那条（不是她的操作）
      cur += 3600;
    }
    list.forEach((c) => { if (c.enterAt == null) c.enterAt = -Infinity; });
    const duration = cur + 1800;

    let feather = null;
    function featherAvatar() {
      if (feather) return feather;
      const img = env.assets.img(P.CHARS['小鱼'].face);
      if (!img || typeof document === 'undefined') return null;
      const c = document.createElement('canvas'); c.width = c.height = 400;
      const x = c.getContext('2d');
      U.cover(x, img, 0, 0, 400, 400);
      x.globalCompositeOperation = 'destination-in';
      const g = x.createRadialGradient(200, 200, 120, 200, 200, 200); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 400, 400);
      return (feather = c);
    }

    // 视频区：真画面（插件传入 / 封面图）或占位（色调 + 她 + 主题小图标）
    function drawVideo(ctx, t) {
      const T = 2600 + Math.max(0, U.amb(env, t));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 34, 400, 225); ctx.clip();
      const hue = scene.coverHue == null ? 212 : scene.coverHue;
      ctx.fillStyle = U.vgrad(ctx, 34, 259, `hsl(${hue},68%,24%)`, `hsl(${hue + 10},75%,11%)`); ctx.fillRect(0, 34, 400, 225);
      const media = env.media && env.media.cover;
      const fr = scene.cover ? U.coverFrame(env.assets, scene.cover, T) : null;   // cover 可以是多帧数组，轮播像视频在播
      if (media) U.cover(ctx, media, 0, 34, 400, 225);
      else if (fr) U.drawCover(ctx, fr, 0, 34, 400, 225);
      else {
        ctx.save(); ctx.globalAlpha = 0.12;
        for (let k = 0; k < 4; k++) { const x0 = 40 + k * 95 + Math.sin(T / 1800 + k) * 10; ctx.beginPath(); ctx.moveTo(x0, 34); ctx.lineTo(x0 + 40, 34); ctx.lineTo(x0 + 110, 259); ctx.lineTo(x0 + 30, 259); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); }
        ctx.restore();
        const fa = featherAvatar();
        if (fa) { const bob = Math.sin(T / 900) * 3; ctx.drawImage(fa, 110, 44 + bob, 180, 180); }
        if (scene.coverEmoji) text(ctx, scene.coverEmoji, 316, 200 + Math.sin(T / 700) * 4, F(44), '#000', 'center');
        const r = U.rng('bubbles' + hue);
        for (let k = 0; k < 12; k++) {
          const bx = r() * 400, sp = 18 + r() * 30, rad = 1.5 + r() * 3.5, ph = r() * 225;
          const by = 259 - ((ph + T / 1000 * sp) % 235);
          ctx.beginPath(); ctx.arc(bx + Math.sin(T / 700 + k) * 4, by, rad, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(220,240,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
        }
      }
      // 弹幕（三条轨道，按字宽排队、循环滚动，避开顶部按钮）
      const lanes = [88, 114, 140], f = F(14, 600);
      const laneItems = [[], [], []];
      danmaku.forEach((s, i) => laneItems[i % 3].push({ s, i, w: U.tw(ctx, s, f) }));
      laneItems.forEach((arr, lane) => {
        if (!arr.length) return;
        const v = 62 + lane * 10;
        const span = Math.max(460, arr.reduce((a, d) => a + d.w + 60, 0));
        let off = lane * 70;
        arr.forEach((d) => {
          const x = ((off - v * T / 1000) % span + span) % span + 400 - span + 40;
          off += d.w + 60;
          const xx = x < -d.w - 20 ? x + span : x;
          ctx.font = f; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineJoin = 'round'; ctx.strokeText(d.s, xx, lanes[lane]);
          ctx.fillStyle = d.i === danmaku.length - 1 ? '#FFE27A' : '#ffffff'; ctx.fillText(d.s, xx, lanes[lane]);
        });
      });
      // 她自己发的弹幕：带描边框，从右边飞入，走中间那条（避开别的弹幕）
      if (A.sendAt != null && t >= A.sendAt) {
        const fb = F(15, 700), w = U.tw(ctx, A.text, fb);
        const span = 400 + w + 160;
        const x = selfLive ? 404 - (t - A.sendAt) / 1000 * 78 : 404 - ((1500 + T * 0.078) % span), y = 180;
        rrect(ctx, x - 6, y - 13, w + 12, 26, 6); ctx.lineWidth = 1.6; ctx.strokeStyle = ACC; ctx.stroke();
        ctx.font = fb; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(A.text, x, y);
        ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(A.text, x, y);
      }
      // 投币成功提示
      if (A.tapAt != null) {
        const u = prog(t, A.tapAt + 350, 1500);
        if (u > 0 && u < 1) {
          const a = Math.min(1, Math.sin(u * Math.PI) * 2.2);
          ctx.save(); ctx.globalAlpha = a; rrect(ctx, 140, 130, 120, 34, 17); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
          text(ctx, '投币成功 +1', 200, 147, F(14, 650), '#fff', 'center'); ctx.restore();
        }
      }
      // 顶部控件 + 进度条
      U.backArrow(ctx, '#ffffff', -6);
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(366 + k * 7, 52, 1.8, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
      const total = 320, played = 134 + T / 1000;
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 256, 400, 3);
      ctx.fillStyle = ACC; ctx.fillRect(0, 256, 400 * played / total, 3);
      ctx.beginPath(); ctx.arc(400 * played / total, 257.5, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      const mm = (s) => `${String((s / 60) | 0).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; rrect(ctx, 10, 230, 92, 20, 10); ctx.fill();
      text(ctx, `${mm(played)} / ${mm(total)}`, 56, 240, N(11, 500), '#fff', 'center');
      ctx.restore();
    }

    function icon(ctx, kind, cx, cy, col, on) {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (kind === 'like') {
        ctx.beginPath(); ctx.moveTo(cx - 10, cy - 1); ctx.lineTo(cx - 5, cy - 1); ctx.lineTo(cx - 1, cy - 10); ctx.quadraticCurveTo(cx + 3, cy - 11, cx + 2, cy - 5); ctx.lineTo(cx + 1, cy - 2); ctx.lineTo(cx + 9, cy - 2); ctx.quadraticCurveTo(cx + 11, cy, cx + 10, cy + 2); ctx.lineTo(cx + 7, cy + 9); ctx.lineTo(cx - 10, cy + 9); ctx.closePath();
        on ? ctx.fill() : ctx.stroke();
      } else if (kind === 'coin') {
        ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        if (on) { ctx.fill(); text(ctx, '币', cx, cy + 0.5, F(10.5, 700), '#fff', 'center'); } else { ctx.stroke(); text(ctx, '币', cx, cy + 0.5, F(10.5, 700), col, 'center'); }
      } else if (kind === 'fav') {
        ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4.6 : 10.5; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.closePath(); ctx.stroke();
      } else if (kind === 'share') {
        line(ctx, [[cx - 9, cy + 8], [cx - 9, cy + 1], [cx - 2, cy - 4], [cx + 9, cy - 4]], col, 1.8); line(ctx, [[cx + 4, cy - 9], [cx + 9, cy - 4], [cx + 4, cy + 1]], col, 1.8);
      }
    }

    function draw(ctx, t) {
      ctx.fillStyle = th.card; ctx.fillRect(0, 0, 400, 826);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 34);
      U.statusBar(env, ctx, { dark: true });
      drawVideo(ctx, t);

      // 页签 + 发弹幕框（发弹幕动作时会打字）
      text(ctx, '简介', 34, 279, F(15, 450), th.sub, 'center');
      text(ctx, '评论', 96, 279, F(15, 700), th.fg, 'center');
      text(ctx, scene.commentCount || '2333', 117, 280, N(11, 500), th.sub);
      rrect(ctx, 86, 293, 20, 3, 1.5); ctx.fillStyle = ACC; ctx.fill();
      const typing = A.typeAt != null && t >= A.typeAt && t < A.sendAt;
      const boxX = typing ? 150 : 270;
      rrect(ctx, boxX, 266, 386 - boxX, 28, 14); ctx.strokeStyle = typing ? ACC : th.stroke; ctx.lineWidth = typing ? 1.4 : 1; ctx.stroke();
      if (typing) {
        const chars = [...A.text], n = Math.min(chars.length, Math.floor((t - A.typeAt - 250) / 90));
        const s = chars.slice(0, Math.max(0, n)).join('');
        text(ctx, s, boxX + 12, 280, F(12.5, 500), th.fg);
        if (Math.floor(t / 450) % 2 === 0) { ctx.fillStyle = ACC; ctx.fillRect(boxX + 13 + U.tw(ctx, s, F(12.5, 500)), 272, 1.4, 16); }
        rrect(ctx, 344, 270, 38, 20, 10); ctx.fillStyle = ACC; ctx.fill(); text(ctx, '发送', 363, 280, F(11, 650), '#fff', 'center');
      } else {
        text(ctx, '点我发弹幕', 314, 280, F(12.5), th.placeholder, 'center');
        rrect(ctx, 357, 271, 22, 18, 5); ctx.fillStyle = th.chip; ctx.fill(); text(ctx, '弹', 368, 280, F(11, 650), th.sub, 'center');
      }
      ctx.fillStyle = th.divider; ctx.fillRect(0, 298, 400, 1);

      // 视频信息 + 三连
      const tl = U.wrap(ctx, title, 368, F(15.5, 650)).slice(0, 2);
      tl.forEach((s, k) => text(ctx, s, 16, 320 + k * 22, F(15.5, 650), th.fg));
      const sy = 320 + tl.length * 22 + 2;
      const yday = new Date(env.now.getTime() - 86400000);   // 默认「昨天发的」，不写死日期
      const dstr = scene.date || `${String(yday.getMonth() + 1).padStart(2, '0')}-${String(yday.getDate()).padStart(2, '0')}`;
      text(ctx, `${scene.up || 'UP主'}  ·  ${scene.views || '52.1万'}播放  ·  ${scene.danmakuCount || '8848'}弹幕  ·  ${dstr}`, 16, sy, F(12), th.sub);
      const coined = A.tapAt != null && t >= A.tapAt + 120;
      const acts = [['like', scene.likes || '3.2万'], ['coin', scene.coins || '1.1万'], ['fav', scene.favs || '9876'], ['share', scene.shares || '2333']];
      acts.forEach(([k, v], i) => {
        const cx = 56 + i * 96, cy = sy + 32;
        if (k === 'coin' && A.tapAt != null) {
          const tp = prog(t, A.tapAt, 520);
          if (tp > 0 && tp < 1) { ctx.beginPath(); ctx.arc(cx, cy, 10 + 26 * ease.out(tp), 0, Math.PI * 2); ctx.fillStyle = `rgba(47,180,232,${0.25 * (1 - tp)})`; ctx.fill(); }
          const pop = coined ? lerp(1.35, 1, A.tapAt < -1e8 ? 1 : prog(t, A.tapAt + 120, 320)) : 1;
          ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop); icon(ctx, 'coin', 0, 0, coined ? ACC : th.icon, coined); ctx.restore();
          const fl = prog(t, A.tapAt + 150, 900);
          if (fl > 0 && fl < 1) { ctx.save(); ctx.globalAlpha = 1 - fl; text(ctx, '+1', cx + 16, cy - 14 - fl * 26, N(15, 600), ACC, 'center'); ctx.restore(); }
          text(ctx, v, cx, sy + 56, F(11.5, coined ? 650 : 450), coined ? ACC : th.sub, 'center');
        } else { icon(ctx, k, cx, cy, th.icon); text(ctx, v, cx, sy + 56, F(11.5), th.sub, 'center'); }
      });
      const listTop = sy + 76;
      ctx.fillStyle = th.chip; ctx.fillRect(0, listTop, 400, 6);
      text(ctx, '热门评论', 16, listTop + 24, F(14, 650), th.fg);
      text(ctx, '按热度 ▾', 384, listTop + 24, F(12), th.sub, 'right');

      // 评论列表（新评论从顶部插入；刷到差评时往下滚到那条）
      let badY = 0; { let yy = 0; for (const c of list) { if (c === badItem) break; yy += c.h; } badY = yy; }
      const scroll = A.scrollAt == null ? 0 : Math.max(0, badY - 4) * (selfLive ? ease.inOut(prog(t, A.scrollAt, A.scrollMs)) : 1);   // 结果态：首帧就停在差评上
      ctx.save(); ctx.beginPath(); ctx.rect(0, listTop + 40, 400, 752 - listTop - 40); ctx.clip();
      let y = listTop + 44 - scroll;
      const firstBase = list.find((q) => q.kind === 'base');
      list.forEach((c) => {
        const g = c.enterAt === -Infinity ? 1 : ease.out(prog(t, c.enterAt, 320));
        if (g <= 0) return;
        ctx.save(); ctx.globalAlpha = g;
        const hl = c.kind === 'live' ? (selfLive ? 1 - prog(t, c.enterAt + 900, 1200) : 0.45) : 0;
        if (hl > 0) { ctx.fillStyle = `rgba(47,180,232,${(th.dark ? 0.16 : 0.12) * hl})`; ctx.fillRect(0, y - 6, 400, c.h); }
        if (c === badItem && A.hlAt != null) {
          const u = prog(t, A.hlAt, 1600); const b = selfLive ? (u > 0 ? (u < 1 ? Math.sin(u * Math.PI * 2) ** 2 : 0.5) : 0) : (u > 0 && u < 1 ? 0.5 + 0.5 * Math.sin(u * Math.PI) : 0.5);
          if (b > 0) { ctx.fillStyle = `rgba(255,107,107,${(th.dark ? 0.2 : 0.13) * b})`; ctx.fillRect(0, y - 6, 400, c.h); }
        }
        U.avatar(ctx, env.assets, c.ch, 34, y + 16, 17, th);
        const sk = c.ch[th.dark ? 'dark' : 'light'];
        const nameCol = c.ch.generic ? th.sub : U.paint(ctx, sk.name, LX, 0, LX + 60);
        text(ctx, c.ch.name, LX, y + 9, F(13.5, 600), nameCol);
        const nw = U.tw(ctx, c.ch.name, F(13.5, 600));
        const lv = c.ch.generic ? 'LV' + (3 + U.hash(c.ch.name) % 4) : 'LV6';
        rrect(ctx, LX + nw + 6, y + 2, 26, 14, 3); ctx.fillStyle = c.ch.generic ? th.chip : U.paint(ctx, sk.badge, LX + nw, 0, LX + nw + 26); ctx.fill();
        text(ctx, lv, LX + nw + 19, y + 9.5, N(9, 600), c.ch.generic ? th.sub : '#fff', 'center');
        c.lines.forEach((s, k) => text(ctx, s, LX, y + 28 + k * 21, F(15, 450), th.fg));
        const my = y + 28 + c.lines.length * 21 + 4;
        text(ctx, `${c.kind === 'live' && !selfLive ? '刚刚' : c.time}   回复`, LX, my, F(12), th.faint);
        const likes = c.likes + (c === firstBase && t > START ? Math.floor((t - START) / 380) : 0);
        icon(ctx, 'like', 330, my - 1, th.faint); text(ctx, String(likes), 346, my, N(12, 500), th.faint);
        if (c.boxH) {
          const by = my + 12;
          rrect(ctx, LX, by, LW, c.boxH, 6); ctx.fillStyle = th.card2; ctx.fill();
          if (c.pinned) {
            rrect(ctx, LX + 10, by + 6, 30, 14, 3); ctx.fillStyle = ACC; ctx.fill(); text(ctx, 'UP主', LX + 25, by + 13.5, F(9.5, 700), '#fff', 'center');
            text(ctx, U.ellipsize(ctx, String(c.pinned), LW - 60, F(12.5)), LX + 46, by + 13, F(12.5), th.fg);
          } else if (c.reply) {
            const nm = c.reply.ch.name + '：', nw2 = U.tw(ctx, nm, F(12.5, 600));
            text(ctx, nm, LX + 10, by + 13, F(12.5, 600), th.link);
            text(ctx, U.ellipsize(ctx, c.reply.text, LW - 24 - nw2, F(12.5)), LX + 10 + nw2, by + 13, F(12.5), th.fg);
            text(ctx, `共 ${c.replies || 2} 条回复 ›`, LX + 10, by + 33, F(12), ACC);
          } else text(ctx, `共 ${c.replies} 条回复 ›`, LX + 10, by + 13, F(12.5), ACC);
        }
        ctx.restore();
        y += c.h * g;
      });
      ctx.restore();

      // 底部评论框
      ctx.fillStyle = th.card; ctx.fillRect(0, 752, 400, 74);
      ctx.fillStyle = th.divider; ctx.fillRect(0, 752, 400, 1);
      rrect(ctx, 16, 762, 330, 36, 18); ctx.fillStyle = th.chip; ctx.fill();
      text(ctx, '发一条友善的评论', 34, 780, F(14), th.placeholder);
      ctx.beginPath(); ctx.arc(370, 780, 11, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = th.icon; ctx.stroke();
      ctx.beginPath(); ctx.arc(366, 777, 1.4, 0, Math.PI * 2); ctx.arc(374, 777, 1.4, 0, Math.PI * 2); ctx.fillStyle = th.icon; ctx.fill();
      ctx.beginPath(); ctx.arc(370, 781, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      U.homeBar(ctx, th.home);
    }

    function glow(t) {
      const T = 2600 + Math.max(0, t);
      const hue = scene.coverHue == null ? 212 : scene.coverHue;
      const extra = [{ color: `rgb(${hslRgb(hue, 0.55, 0.38).join(',')})`, w: 0.28 + 0.05 * Math.sin(T / 900) }];
      if (A.hlAt != null) extra.push({ color: BAD, w: 0.15 * Math.max(0, Math.sin(Math.PI * prog(t, A.hlAt, 1600))) });
      return U.mixGlow(th.glow, th.glowK, extra);
    }
    return { draw, glow, duration, info: { action, say: scene.say || (selfLive ? SAY_LIVE : SAY)[action] } };
  }

  function hslRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    const f = (n) => { const k = (n + h * 12) % 12; const a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }

  P.registerPage('video', { compile });
})();
