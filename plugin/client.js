/**
 * dsh-fishbowl（原 dsh-aquarium）—— 客户端半身（合并版）。
 *
 * 原来 wallpaper / splash 是两个包、两个客户端模块；但 DSH 的客户端模块 **id 必须等于包名**，
 * 一个包只能注册一个模块 —— 所以这里把两半各自包成函数（各自返回自己的 exports），
 * 统一导出一个 apply：先起壁纸（开屏 v3 要往壁纸那一层里塞视频），再起开屏。
 *
 * 两半都是从原文件**原样搬过来**的，逻辑一行没改；以后改某一半，改的就是这一段。
 */
window.__ModuleLoader__.load({
  id: 'dsh-fishbowl',
  factory(require) {
    // 全新安装的判断要赶在所有半身写 localStorage 之前。
    const freshInstall = (() => {
      try { return !Object.keys(localStorage).some((k) => /^dsh-(aquarium|wallpaper|splash|toss|notify)/.test(k)); } catch { return false; }
    })();


    // ── 手机屏幕模块（「给你看」完整包，原样嵌入）────────────────────────────
    // phone-screen-templates.js / phone-screen.js / dsh-show.js 只在这个 factory 内可见。
    /* ============================================================
     * 手机屏幕内容模板  phone-screen-templates.js  v1
     * 每个函数在一张 400×826 的画布上画一屏内容（宽高比 0.484，和视频里的屏幕一致），返回这张画布。
     * 屏幕小：举在脸旁边时屏幕只有约 190×400 像素，内容要“一眼看完”——一句话、一张图、最多三条。
     * 拿近贴着玻璃时屏幕下方约两成会超出画面，重要内容放在上面八成。
     *
     *   PhoneScreens.report({ items:[...], footer })   工作日报（填真实数据）
     *   PhoneScreens.chat({ peer, messages:[...] })      聊天截图
     *   PhoneScreens.clock({ date, line })               深夜时钟（每分钟重画一次即可）
     *   PhoneScreens.note({ big, small })                一句话（兜底）
     * ============================================================ */
    const PhoneScreens = (() => {
      const W = 400, H = 826;
      const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",sans-serif';
      const f = (px, w = 500) => `${w} ${px}px ${FONT}`;
      function canvas(c) { c = c || document.createElement('canvas'); c.width = W; c.height = H; return c; }
      function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
      // 小鲸鱼（和手机壳背面同一个图案），w = 宽度
      function whale(g, x, y, w, color) {
        const s = w / 400; g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = color; g.strokeStyle = color;
        const p = new Path2D('M40 190 C40 110 140 80 215 105 C262 120 290 150 300 175 C312 160 320 130 318 105 C345 95 372 92 388 80 C380 108 362 128 338 138 C360 145 372 165 376 185 C352 180 330 182 312 196 C290 240 200 262 130 250 C70 240 40 225 40 190 Z');
        g.fill(p);
        g.globalCompositeOperation = 'destination-out';
        g.beginPath(); g.arc(95, 170, 11, 0, 7); g.fill();
        g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(62, 205); g.bezierCurveTo(80, 222, 110, 224, 128, 212); g.stroke();
        g.globalCompositeOperation = 'source-over';
        g.lineWidth = 9; g.beginPath(); g.moveTo(140, 88); g.bezierCurveTo(136, 60, 120, 48, 104, 44); g.stroke();
        g.beginPath(); g.moveTo(140, 88); g.bezierCurveTo(146, 58, 162, 46, 180, 42); g.stroke();
        g.beginPath(); g.arc(104, 40, 8, 0, 7); g.fill(); g.beginPath(); g.arc(181, 38, 8, 0, 7); g.fill();
        g.restore();
      }
      function status(g, dark, date) {
        const c = dark ? '#eaf0fa' : '#28303c'; const d = date || new Date();
        g.fillStyle = c; g.font = f(22, 600); g.textBaseline = 'top';
        g.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), 34, 52);
        g.strokeStyle = c; g.lineWidth = 2; rr(g, 330, 56, 32, 16, 4); g.stroke(); g.fillRect(334, 60, 18, 8);
      }
      function vgrad(g, a, b) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
      function wrap(g, text, maxW) {
        // 英文单词、数字连在一起不拆；中文按字断行；行首不放标点
        const toks = String(text).match(/\n|[A-Za-z0-9_.\-+#']+ ?|./gu) || [];
        const out = []; let line = '';
        for (const t of toks) {
          if (t === '\n') { out.push(line); line = ''; continue; }
          if (g.measureText(line + t).width > maxW && line.trim()) {
            if (/^[，。！？、；：）》」』…,.!?;:)]/.test(t)) { line += t; continue; }
            out.push(line.trimEnd()); line = t.trimStart();
          } else line += t;
        }
        if (line) out.push(line.trimEnd()); return out;
      }

      /* ---------- 工作日报 ---------- */
      function report(o = {}, c) {
        c = canvas(c); const g = c.getContext('2d');
        vgrad(g, '#121e3a', '#20325c');
        status(g, true, o.date);
        g.fillStyle = '#fff'; g.font = f(46, 700); g.fillText(o.title || '你不在的时候', 34, 110);
        g.fillStyle = '#96afdc'; g.font = f(22); g.fillText(o.subtitle || '大肥鱼 · 工作日报', 36, 176);
        const items = (o.items || [{ text: '读了 12 个文件', color: '#78beff' }, { text: '改了 3 处代码', color: '#ffc86e' }, { text: '测试全部通过', color: '#6edc96', done: true }]).slice(0, 3);
        let y = 236;
        for (const it of items) {
          g.fillStyle = '#283e6e'; rr(g, 26, y, 348, 92, 22); g.fill();
          g.fillStyle = it.color || '#78beff'; g.beginPath(); g.arc(66, y + 46, 16, 0, 7); g.fill();
          if (it.done) { g.strokeStyle = '#1e3c28'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(58, y + 46); g.lineTo(64, y + 53); g.lineTo(76, y + 39); g.stroke(); }
          g.fillStyle = '#f0f5ff'; g.font = f(it.text.length > 8 ? 28 : 34, 600); g.textBaseline = 'middle'; g.fillText(it.text, 100, y + 47); g.textBaseline = 'top';
          y += 110;
        }
        g.fillStyle = '#ebf2ff'; rr(g, 26, 600, 348, 110, 26); g.fill();
        whale(g, 44, 616, 92, '#233a5e');
        g.fillStyle = '#1e325c'; g.font = f(40, 700); g.textBaseline = 'middle'; g.fillText(o.footer || '快夸我～', 150, 655); g.textBaseline = 'top';
        return c;
      }

      /* ---------- 聊天截图 ---------- */
      function chat(o = {}, c) {
        c = canvas(c); const g = c.getContext('2d');
        g.fillStyle = '#eef2f7'; g.fillRect(0, 0, W, H); status(g, false, o.date);
        g.fillStyle = '#fafbfd'; g.fillRect(0, 92, W, 84); g.fillStyle = '#dce1e8'; g.fillRect(0, 176, W, 2);
        g.fillStyle = o.peerColor || '#cd785a'; g.beginPath(); g.arc(58, 134, 28, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = f(28, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.avatar || [...(o.peer || '小克')].pop(), 58, 135);
        g.textAlign = 'left'; g.fillStyle = '#1e2430'; g.font = f(32, 700); g.fillText(o.peer || '小克', 100, 134);
        const msgs = o.messages || [{ me: true, text: '帮我写个偷吃饭团不被发现的方法' }, { me: false, text: '我无法协助。' }, { me: true, sticker: 'whale', text: '嘿嘿' }];
        let y = 206; g.textBaseline = 'top';
        for (const m of msgs) {
          if (m.sticker) {
            whale(g, m.me ? 205 : 30, y, 150, '#4a8cff');
            g.fillStyle = '#468cff'; g.font = f(34, 700); g.fillText(m.text || '', m.me ? 268 : 90, y + 132); y += 190; continue;
          }
          if (m.name) { g.fillStyle = '#7a8494'; g.font = f(18, 600); g.fillText(m.name, 30, y); y += 26; }
          g.font = f(30, 600); const lines = wrap(g, m.text, 230); const bw = Math.max(...lines.map(l => g.measureText(l).width)) + 44, bh = lines.length * 40 + 30;
          const x = m.me ? 374 - bw : 26;
          g.fillStyle = m.me ? '#468cff' : '#fff'; rr(g, x, y, bw, bh, 24); g.fill();
          g.fillStyle = m.me ? '#fff' : '#1e2430'; lines.forEach((l, k) => g.fillText(l, x + 22, y + 15 + k * 40));
          y += bh + 22;
          if (!m.me && m.read !== false) { g.fillStyle = '#969eaa'; g.font = f(18); g.fillText('已读', 40, y - 16); y += 10; }
        }
        g.fillStyle = '#fff'; rr(g, 20, 730, 360, 52, 26); g.fill(); g.fillStyle = '#aab0ba'; g.font = f(22); g.fillText('发消息…', 44, 744);
        return c;
      }

      /* ---------- 深夜时钟 ---------- */
      function clock(o = {}, c) {
        c = canvas(c); const g = c.getContext('2d'); const d = o.date || new Date();
        vgrad(g, '#080c1e', '#181e46');
        let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        g.fillStyle = '#c8d2ff'; for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(rnd() * W, 90 + rnd() * (H - 90), rnd() < 0.7 ? 1 : 2, 0, 7); g.fill(); }
        g.fillStyle = '#ffecaa'; g.beginPath(); g.arc(315, 155, 35, 0, 7); g.fill(); g.fillStyle = '#0c1226'; g.beginPath(); g.arc(335, 145, 35, 0, 7); g.fill();
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#fff'; g.font = f(118, 700); g.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), W / 2, 300);
        g.fillStyle = '#ffecaa'; g.font = f(52, 700); g.fillText(o.line || '该睡了哦', W / 2, 410);
        whale(g, 115, 490, 170, '#8caaeb');
        g.fillStyle = '#c8d7ff'; [[300, 500, 26], [327, 468, 32], [360, 430, 40]].forEach(([x, y, s]) => { g.font = f(s, 700); g.fillText('z', x, y); });
        g.textAlign = 'left'; g.textBaseline = 'top';
        return c;
      }

      /* ---------- 一句话（title + text） ---------- */
      function note(o = {}, c) {
        c = canvas(c); const g = c.getContext('2d');
        vgrad(g, '#e4eef6', '#c8dcea'); status(g, false, o.date);
        let y = 150;
        if (o.title) { g.fillStyle = '#4a6a96'; g.font = f(30, 700); g.textBaseline = 'top'; wrap(g, o.title, 330).slice(0, 2).forEach((l, k) => g.fillText(l, 36, y + k * 40)); y += 110; }
        const text = o.text || o.big || '你回来啦！', n = [...text].length;
        const px = n <= 8 ? 58 : n <= 20 ? 46 : 36;
        g.fillStyle = '#1e325c'; g.font = f(px, 800); g.textBaseline = 'top';
        wrap(g, text, 330).slice(0, 7).forEach((l, k) => g.fillText(l, 36, y + k * px * 1.3));
        whale(g, 230, 600, 130, '#3a5f96');
        return c;
      }

      /* ---------- 小清单（title + items） ---------- */
      function list(o = {}, c) {
        c = canvas(c); const g = c.getContext('2d');
        vgrad(g, '#fbf7ef', '#f1e8d8'); status(g, false, o.date);
        g.fillStyle = '#2a2a3a'; g.font = f(44, 800); g.textBaseline = 'top';
        wrap(g, o.title || '清单', 330).slice(0, 2).forEach((l, k) => g.fillText(l, 34, 120 + k * 54));
        g.fillStyle = '#e0b860'; g.fillRect(34, 236, 80, 6);
        let y = 280;
        for (const it of (o.items || []).slice(0, 3)) {
          g.fillStyle = '#fff'; rr(g, 26, y, 348, 100, 22); g.fill();
          g.strokeStyle = '#9aa6c0'; g.lineWidth = 4; rr(g, 50, y + 32, 36, 36, 10); g.stroke();
          g.fillStyle = '#2a2a3a'; g.font = f([...it].length > 8 ? 28 : 34, 600); g.textBaseline = 'middle';
          const ls = wrap(g, it, 250).slice(0, 2); ls.forEach((l, k) => g.fillText(l, 104, y + 50 + (k - (ls.length - 1) / 2) * 34));
          y += 118;
        }
        whale(g, 250, 650, 110, '#c89a40');
        return c;
      }

      return { W, H, report, chat, clock, note, list, whale };
    })();

    /* ============================================================
     * 大肥鱼 · 手机屏幕贴图  phone-screen.js  v1
     * ------------------------------------------------------------
     * “给你看”那组视频里，她手机的屏幕是绿屏。这个模块在浏览器里实时：
     *   1. 按 screens.json 里逐帧记录的屏幕四个角，把一张“屏幕内容”画布按透视贴上去；
     *   2. 按颜色把绿屏抠掉（她的手指、刘海、边框照样挡在内容前面）；
     *   3. 跟着原屏幕的明暗和斜向反光调整内容，去掉边缘的绿色溢色。
     *
     * 画布用 WebGL，放在壁纸层里、视频之上、.dsh-wp-scrim 之前（属于她那边的世界，跟着一起压暗）。
     * 坐标：screens.json 用 1280×720 的“视频坐标”，模块按壁纸视频的 object-fit:cover + scale(1.04) 换算。
     *
     * 用法：
     *   const ps = createPhoneScreen({ layerEl, data: screensJson });
     *   ps.setContent(canvas)                 // 屏幕内容（建议 400×826，宽高比 0.484），见 phone-screen-templates.js
     *   ps.play('phone-show-loop', videoEl)   // 开始给这一段视频贴图（videoEl = 正在播这段的 <video>）
     *   ps.stop()                             // 这一段播完 / 切走
     *   ps.markContentDirty()                 // 内容画布有变化（比如时钟走了一分钟）
     *   ps.destroy()
     * ============================================================ */

    function createPhoneScreen(opts) {
      const DATA = opts.data;
      const [VW, VH] = DATA.videoSize;            // 1280×720
      const layerEl = opts.layerEl;
      createPhoneScreen.live = (createPhoneScreen.live || 0) + 1;

      const cv = document.createElement('canvas');
      cv.className = 'dsh-wp-phone-screen';
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
      const scrim = layerEl.querySelector('.dsh-wp-scrim');
      layerEl.insertBefore(cv, scrim || null);

      const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
      if (!gl) { console.warn('[phone-screen] WebGL 不可用，屏幕内容不显示'); }

      /* ---------- 着色器 ---------- */
      const VS = `attribute vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
      const FS = `
    precision highp float;
    uniform sampler2D uVid, uCon;
    uniform vec2 uCanvas;        // 画布像素
    uniform vec3 uMap;           // s, ox, oy （CSS 像素 → 视频坐标的换算，已乘 dpr）
    uniform vec2 uVsize;         // 1280,720
    uniform mat3 uHinv;          // 视频坐标 → 屏幕内容 uv
    uniform float uMed, uFade, uDpr, uPx;   // uPx：一个视频像素在 uv 宽度里占多少
    vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
      vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10;
      return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
    float keyAt(vec2 v){ vec3 c=texture2D(uVid, v/uVsize).rgb; vec3 h=rgb2hsv(c); float hd=h.x*360.; float sat=h.y*255.; float val=h.z*255.;
      return clamp((28.-abs(hd-148.))/12.,0.,1.)*clamp((sat-22.)/14.,0.,1.)*clamp((val-95.)/30.,0.,1.); }
    void main(){
      vec2 px=vec2(gl_FragCoord.x, uCanvas.y-gl_FragCoord.y);
      vec2 v=(px-uMap.yz)/uMap.x;                       // 视频坐标
      vec3 h=uHinv*vec3(v,1.); vec2 uv=h.xy/h.z;
      // 画布比屏幕稍微放大一圈，留给边缘过渡和屏幕外溢光
      if(uv.x<-0.10||uv.x>1.10||uv.y<-0.06||uv.y>1.06){ discard; }
      vec3 vid=texture2D(uVid, v/uVsize).rgb;
      vec3 hsv=rgb2hsv(vid); float hd=hsv.x*360.; float sat=hsv.y*255.; float val=hsv.z*255.;
      float key=keyAt(v);
      // 视频是 4:2:0 色度采样，放大后抠像边缘是一格一格的台阶：在周围取几个点平均，边缘变顺
      float kb=(keyAt(v+vec2(0.9,0.))+keyAt(v-vec2(0.9,0.))+keyAt(v+vec2(0.,0.9))+keyAt(v-vec2(0.,0.9)))*0.25;
      key=mix(key,kb,0.6);
      // 屏幕边缘：绿幕和边框之间的过渡像素按“半抠”处理会露出灰绿边，这里把抠像软阈值放宽，
      // 并允许内容覆盖到四角框外一点点（量出来的四角是绿区的外接矩形，偶尔比实际绿区小 1–2px）
      float padIn=step(-0.06,uv.x)*step(uv.x,1.06)*step(-0.045,uv.y)*step(uv.y,1.045);
      // 内部强制区域：圆角矩形（手机屏幕四角是圆的，直角会盖住边框）
      vec2 q=vec2(uv.x, uv.y/0.484); vec2 c=vec2(0.5,0.5/0.484);
      // 屏幕形状由四角几何决定（这批绿幕偏灰、反光多，单靠抠像边缘会毛糙），边缘抗锯齿约 1 个视频像素
      float e=uPx*0.6, R=0.10; vec2 hb=vec2(0.5-e,0.5/0.484-e);
      vec2 dd=abs(q-c)-(hb-R); float sdf=length(max(dd,0.))+min(max(dd.x,dd.y),0.)-R;
      // 内容蒙版往外扩 2%：把绿幕最外圈那 1–2px 泛灰/偏暗的绿也盖住；多出来的部分交给下面的亮度阈值收边
      float grow=0.02; vec2 hb2=vec2(0.5+grow,0.5/0.484+grow);
      vec2 dd2=abs(q-c)-(hb2-R); float sdf2=length(max(dd2,0.))+min(max(dd2.x,dd2.y),0.)-R;
      float inner=1.-smoothstep(-uPx*0.8,uPx*0.8,sdf2);
      float skin=step(8./255., vid.r-vid.b);
      // 灵动岛按几何画（视频里那块黑色边缘逐帧抖动，按亮度抠会一闪一闪）：量出来在 uv x 0.315–0.675、贴着顶边、下沿 0.045
      vec2 nc=vec2(0.495,0.0155); vec2 nh=vec2(0.18,0.0775); float nr=0.032;
      vec2 nd=abs(q-nc)-(nh-nr); float nsdf=length(max(nd,0.))+min(max(nd.x,nd.y),0.)-nr;
      float notchA=1.-smoothstep(-uPx*0.8,uPx*0.8,nsdf);
      // 屏幕外圈和灵动岛附近：视频像素是暗的（边框/刘海/遮挡）时，让内容让位，边就自己收在真实屏幕边上
      float edgeBand=1.-smoothstep(0.0,0.06,-sdf);
      float nzone=(1.-smoothstep(0.085,0.13,uv.y))*(1.-smoothstep(0.20,0.29,abs(uv.x-0.5)));
      float gate=smoothstep(70.,100.,val);
      gate=1.+(gate-1.)*max(edgeBand,nzone);
      float aIn=inner*(1.-skin)*gate;
      // 边缘一圈用更宽松的绿：这批绿幕在反光处几乎是灰绿（饱和度只有 10 出头），严格阈值抠不干净
      float loose=clamp((35.-abs(hd-152.))/12.,0.,1.)*clamp((sat-8.)/10.,0.,1.)*clamp((val-90.)/30.,0.,1.);
      float ks=smoothstep(0.04,0.45,max(key,loose*(1.-inner)));
      float a=max(ks*padIn,aIn);
      // 内容跟着原屏幕的明暗和斜向反光，但边缘一圈和灵动岛周围不跟——否则会把边框/刘海的阴影当成灰色虚影印在内容上
      float modEdge=smoothstep(0.015,0.075,-sdf);
      float modMask=modEdge*(1.-nzone);
      float mod=1.+(clamp(val/uMed,0.85,1.05)-1.)*modMask;
      vec3 con=texture2D(uCon, clamp(uv,0.,1.)).rgb;
      con*=mod*0.97;
      float glare=clamp((val-uMed-10.)/50.,0.,1.)*clamp(1.-sat/80.,0.,1.)*aIn*modMask;
      con+= (1.-con)*glare*0.3;
      vec3 dv=vid; float lim=max(dv.r,dv.b)*1.02; if(dv.g>lim) dv.g=lim+(dv.g-lim)*0.15;   // 去溢色
      // 0.36.6 先撤掉外溢光：壁纸层带透明度/压暗时，加色光会在空中和手指上糊出一圈假光。
      a*=uFade;
      vec3 outc=mix(dv,con,a);
      vec3 notchCol=vec3(0.055,0.06,0.075)*clamp(val/uMed,0.8,1.2);
      outc=mix(outc,notchCol,notchA*inner*uFade*(1.-skin));
      // 混合后再去一次绿：过渡像素里残留的绿色往边框的灰蓝靠
      float lim2=max(outc.r,outc.b); if(outc.g>lim2) outc.g=mix(outc.g, lim2, padIn);
      float edge=1.;
      gl_FragColor=vec4(outc,edge);
    }`;
      let prog, uni = {}, texVid, texCon;
      function sh(t, s) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
      function tex() { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
      if (gl) {
        prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog); gl.useProgram(prog);
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        for (const n of ['uVid', 'uCon', 'uCanvas', 'uMap', 'uVsize', 'uHinv', 'uMed', 'uFade', 'uDpr', 'uPx']) uni[n] = gl.getUniformLocation(prog, n);
        texVid = tex(); texCon = tex();
        gl.uniform1i(uni.uVid, 0); gl.uniform1i(uni.uCon, 1);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      }

      /* ---------- 几何 ---------- */
      let DPR = 1, map = { s: 1, ox: 0, oy: 0 };
      function resize() {
        DPR = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.5);
        const w = window.innerWidth, h = window.innerHeight;
        cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
        const s = Math.max(w / VW, h / VH) * 1.04;
        map = { s, ox: (w - VW * s) / 2, oy: (h - VH * s) / 2 };
        if (gl) gl.viewport(0, 0, cv.width, cv.height);
        dirty = true;
      }
      // 单位正方形 → 四边形（tl,tr,br,bl）的单应矩阵
      function homography(q) {
        const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
        const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
        const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
        return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
      }
      function inv3(m) {
        const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
        return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
      }
      function quadAt(clip, t) {
        // 视频是 24fps 复制帧转成 60fps 的：一个源帧会重复显示几次，所以四角直接取当前源帧，不在两帧之间插值。
        // 如果视频是用补帧（RIFE 之类）转的 60fps，创建时传 interpolate: true。
        const Q = clip.quads;
        let f = t * clip.srcFps + 0.02, i = Math.floor(f), k = opts.interpolate ? f - i : 0;
        // screens.json 里有 map60：60fps 成片的每一帧对应哪一个源帧（从成片逐帧比对得出），按它取最准
        if (clip.map60 && !opts.interpolate) { i = clip.map60[Math.max(0, Math.min(clip.map60.length - 1, Math.round(t * 60)))]; k = 0; }
        const a = Q[Math.max(0, Math.min(Q.length - 1, i))], b = Q[Math.max(0, Math.min(Q.length - 1, i + 1))];
        if (!a && !b) return null;
        const A = a || b, B = b || a;
        // 离“没有屏幕”的帧越近越淡（翻转进出时内容淡入淡出，不硬切）
        const at = j => Q[Math.max(0, Math.min(Q.length - 1, j))];
        let near = 99; for (let d = 0; d <= 4; d++) { if (!at(i - d) || !at(i + 1 + d)) { near = d; break; } }
        const fade = Math.min(1, near / 3 + (a && b ? 0.34 : 0));
        return { q: A.map((p, j) => [p[0] + (B[j][0] - p[0]) * k, p[1] + (B[j][1] - p[1]) * k]), fade };
      }

      /* ---------- 状态与循环 ---------- */
      let clipName = null, clip = null, vid = null, content = null, contentDirty = false, dirty = false, alive = true, raf = 0, vfc = 0;
      function draw(mediaTime) {
        if (!gl) return;
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!clip || !vid || !content) return;
        if (vid.readyState !== undefined && vid.readyState < 2) return;
        const t = mediaTime != null ? mediaTime : (vid.currentTime || 0);
        const r = quadAt(clip, t); if (!r) return;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texVid);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid); } catch (e) { return; }
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texCon);
        if (contentDirty) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, content); contentDirty = false; }
        const Hi = inv3(homography(r.q));
        // mat3 按列传
        gl.uniformMatrix3fv(uni.uHinv, false, [Hi[0], Hi[3], Hi[6], Hi[1], Hi[4], Hi[7], Hi[2], Hi[5], Hi[8]]);
        gl.uniform2f(uni.uCanvas, cv.width, cv.height);
        gl.uniform3f(uni.uMap, map.s * DPR, map.ox * DPR, map.oy * DPR);
        gl.uniform2f(uni.uVsize, VW, VH);
        const vi = clip.map60 ? clip.map60[Math.max(0, Math.min(clip.map60.length - 1, Math.round(t * 60)))] : Math.round(t * clip.srcFps);
        gl.uniform1f(uni.uMed, (clip.v && clip.v[Math.max(0, Math.min(clip.v.length - 1, vi))]) || clip.screenV); gl.uniform1f(uni.uFade, r.fade); gl.uniform1f(uni.uDpr, DPR);
        { const qq = r.q; const wpx = Math.hypot(qq[1][0] - qq[0][0], qq[1][1] - qq[0][1]) || 100; gl.uniform1f(uni.uPx, 1 / wpx); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      function loop() {
        raf = 0; if (!alive || !clip) return;
        if (!document.hidden) draw(null);
        raf = requestAnimationFrame(loop);
      }
      function vloop(now, meta) {
        vfc = 0; if (!alive || !clip || !vid) return;
        draw(meta && meta.mediaTime);
        vfc = vid.requestVideoFrameCallback(vloop);
      }
      function start() {
        stopLoops();
        if (vid && vid.requestVideoFrameCallback) vfc = vid.requestVideoFrameCallback(vloop);
        else raf = requestAnimationFrame(loop);
      }
      function stopLoops() { if (raf) cancelAnimationFrame(raf); raf = 0; if (vfc && vid && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(vfc); vfc = 0; }
      const onResize = () => { resize(); if (clip) draw(null); };
      window.addEventListener('resize', onResize);
      resize();

      return {
        setContent(c) { content = c; contentDirty = true; },
        markContentDirty() { contentDirty = true; },
        play(name, videoEl) {
          const c = DATA.clips[name];
          if (!c) { this.stop(); return false; }
          clipName = name; clip = c; vid = videoEl; start(); return true;
        },
        stop() { stopLoops(); clip = null; clipName = null; vid = null; if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } },
        /** 只画一帧（测试/截图用）：t = 视频时间 */
        renderAt(t) { draw(t); },
        /** 把视口 CSS 坐标换算成屏幕内容逻辑坐标（400×826）；算不出返回 null */
        toContent(clientX, clientY) {
          try {
            if (!clip || !vid) return null;
            const r = quadAt(clip, vid.currentTime || 0);
            if (!r) return null;
            const rect = cv.getBoundingClientRect();
            const x = (clientX - rect.left - map.ox) / map.s;
            const y = (clientY - rect.top - map.oy) / map.s;
            const Hi = inv3(homography(r.q));
            const wx = Hi[0] * x + Hi[1] * y + Hi[2];
            const wy = Hi[3] * x + Hi[4] * y + Hi[5];
            const wz = Hi[6] * x + Hi[7] * y + Hi[8];
            if (!wz) return null;
            const u = wx / wz, v = wy / wz;
            if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
            return { x: u * 400, y: v * 826 };
          } catch { return null; }
        },
        get clip() { return clipName; },
        /** WebGL 不可用时为 false：这时不要走“给你看”，改播 phone-exit（不然观众会看到绿屏） */
        get ok() { return !!gl; },
        hasScreen(name) { return !!DATA.clips[name]; },
        canvas: cv,
        destroy() {
          if (!alive) return; alive = false; this.stop(); window.removeEventListener('resize', onResize);
          cv.remove(); createPhoneScreen.live--;
        },
      };
    }

    /* ============================================================
     * 大肥鱼 · 炒股变色  phone-mood.js  v1
     * ------------------------------------------------------------
     * 参考当时提供的 phone-mood 素材接入方式；光照图集已按我们
     * 现在这版 60fps loop1 / loop2-glow（RIFE 插过帧）重采样成 605 帧。
     * 光照强度是预先算好的：每段视频一张光照图集（*-light.jpg，每帧 160×90，16 列）
     * + 一个 json（帧数、图集布局、map60）。
     * 用法：
     *   const pm = createPhoneMood({ layerEl, clips: { 'phone-loop1': json1, 'phone-loop2-glow': json2 }, baseUrl: '/api/phone/mood/' });
     *   pm.play('phone-loop1', videoEl); pm.setMood('down'); pm.setMood('up', { onEnd }); pm.setMood(null); pm.stop();
     * ============================================================ */
    function createPhoneMood(opts) {
      const VW = 1280, VH = 720;
      const layerEl = opts.layerEl, CLIPS = opts.clips || {}, BASE = opts.baseUrl || '';
      const cv = document.createElement('canvas');
      cv.className = 'dsh-wp-phone-mood';
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
      layerEl.insertBefore(cv, layerEl.querySelector('.dsh-wp-scrim') || null);
      const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
      if (!gl) console.warn('[phone-mood] WebGL 不可用，不显示变色');

      const VS = `attribute vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
      const FS = `
precision highp float;
uniform sampler2D uVid, uAtlas;
uniform vec2 uCanvas;
uniform vec3 uMap;
uniform vec2 uCell;
uniform vec2 uAtlasSize;
uniform vec3 uCol;
uniform float uStr;
void main(){
  vec2 px=vec2(gl_FragCoord.x, uCanvas.y-gl_FragCoord.y);
  vec2 v=(px-uMap.yz)/uMap.x;
  if(v.x<0.||v.y<0.||v.x>1280.||v.y>720.) discard;
  vec2 c=clamp(v/vec2(1280.,720.)*vec2(160.,90.), vec2(0.5), vec2(159.5,89.5));
  float I=texture2D(uAtlas,(uCell+c)/uAtlasSize).r*1.2;
  float m=I*uStr;
  if(m<0.003) discard;
  vec3 x=texture2D(uVid, v/vec2(1280.,720.)).rgb;
  vec3 lit=x*(1.-0.4*m)+x*m*uCol*1.1;
  float knee=215./255.; vec3 hi=max(lit-knee,0.); lit=min(lit,vec3(knee))+hi/(1.+hi/(1.-knee));
  gl_FragColor=vec4(lit,1.);
}`;
      let prog, uni = {}, texVid, texAtlas;
      function sh(t, s) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
      function tex() { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
      if (gl) {
        prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog); gl.useProgram(prog);
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        for (const n of ['uVid', 'uAtlas', 'uCanvas', 'uMap', 'uCell', 'uAtlasSize', 'uCol', 'uStr']) uni[n] = gl.getUniformLocation(prog, n);
        texVid = tex(); texAtlas = tex();
        gl.uniform1i(uni.uVid, 0); gl.uniform1i(uni.uAtlas, 1);
      }

      const atlases = {};
      function atlasFor(name) {
        const j = CLIPS[name]; if (!j) return null;
        if (!atlases[name]) {
          const img = new Image(); const a = { img, ready: false };
          img.onload = () => { a.ready = true; }; img.src = BASE + j.atlas; atlases[name] = a;
        }
        return atlases[name];
      }

      let DPR = 1, map = { s: 1, ox: 0, oy: 0 };
      function resize() {
        DPR = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.5);
        const w = window.innerWidth, h = window.innerHeight;
        cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
        const s = Math.max(w / VW, h / VH) * 1.04;
        map = { s, ox: (w - VW * s) / 2, oy: (h - VH * s) / 2 };
        if (gl) gl.viewport(0, 0, cv.width, cv.height);
      }

      const COLORS = { green: [0.35, 1.25, 0.45], red: [1.3, 0.5, 0.4] };
      let mood = null;
      const api = { convention: opts.convention || 'cn', onEnd: null };
      function colorFor(dir) {
        const upIsRed = api.convention !== 'intl';
        return dir === 'up' ? (upIsRed ? COLORS.red : COLORS.green) : (upIsRed ? COLORS.green : COLORS.red);
      }
      function strengthAt(now) {
        if (!mood) return 0;
        const t = (now - mood.t0) / 1000;
        let env;
        if (mood.outFrom != null) { const u = (now - mood.outFrom) / 1000; env = mood.outStart * Math.max(0, 1 - u / mood.fadeOut); if (u >= mood.fadeOut) { endMood(); return 0; } }
        else if (t < mood.fadeIn) env = t / mood.fadeIn;
        else if (t < mood.fadeIn + mood.hold) env = 1;
        else if (t < mood.fadeIn + mood.hold + mood.fadeOut) env = 1 - (t - mood.fadeIn - mood.hold) / mood.fadeOut;
        else { endMood(); return 0; }
        env = env * env * (3 - 2 * env);
        const flick = 1 + 0.05 * Math.sin(t * 23) + 0.03 * Math.sin(t * 37);
        return mood.peak * env * flick;
      }
      function endMood() { const cb = mood && mood.onEnd; mood = null; if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } if (cb) cb(); if (api.onEnd) api.onEnd(); }

      let clipName = null, vid = null, alive = true, raf = 0;
      function draw(mediaTime, forceStr) {
        if (!gl) return;
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!clipName || !vid) return;
        const str = forceStr != null ? forceStr : strengthAt(performance.now());
        if (str <= 0.002) return;
        const j = CLIPS[clipName], a = atlasFor(clipName);
        if (!a || !a.ready) return;
        if (vid.readyState !== undefined && vid.readyState < 2) return;
        const t = mediaTime != null ? mediaTime : (vid.currentTime || 0);
        const k = j.map60[Math.max(0, Math.min(j.map60.length - 1, Math.round(t * 60)))];
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texVid);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid); } catch (e) { return; }
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texAtlas);
        if (atlases._bound !== clipName) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, a.img); atlases._bound = clipName; }
        const [cw, ch] = j.cell, cols = j.cols, rows = Math.ceil(j.frames / cols);
        gl.uniform2f(uni.uCell, (k % cols) * cw, Math.floor(k / cols) * ch);
        gl.uniform2f(uni.uAtlasSize, cols * cw, rows * ch);
        gl.uniform2f(uni.uCanvas, cv.width, cv.height);
        gl.uniform3f(uni.uMap, map.s * DPR, map.ox * DPR, map.oy * DPR);
        gl.uniform3fv(uni.uCol, mood ? mood.col : COLORS.green);
        gl.uniform1f(uni.uStr, str);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      function loop() { raf = 0; if (!alive || !mood || !clipName) { draw(null); return; } if (!document.hidden) draw(null); raf = requestAnimationFrame(loop); }
      function kick() { if (!raf && mood && clipName) raf = requestAnimationFrame(loop); }
      const onResize = () => { resize(); };
      window.addEventListener('resize', onResize); resize();

      Object.assign(api, {
        play(name, videoEl) { if (!CLIPS[name]) { this.stop(); return false; } clipName = name; vid = videoEl; atlasFor(name); kick(); return true; },
        stop() { if (raf) cancelAnimationFrame(raf); raf = 0; clipName = null; vid = null; if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } },
        setMood(dir, o = {}) {
          if (!dir) { if (mood && mood.outFrom == null) { mood.outStart = strengthAt(performance.now()) / mood.peak || 0; mood.outFrom = performance.now(); } return; }
          mood = { col: o.color || colorFor(dir), t0: performance.now(), fadeIn: o.fadeIn ?? 0.9, hold: o.hold ?? 3.5, fadeOut: o.fadeOut ?? 0.8, peak: o.peak ?? 0.9, onEnd: o.onEnd || null, outFrom: null };
          kick();
        },
        get mood() { return mood ? 'on' : null; },
        renderAt(t, strength, dir = 'down') { if (!mood) mood = { col: colorFor(dir), t0: 0, fadeIn: 1, hold: 1e9, fadeOut: 1, peak: 1 }; else mood.col = colorFor(dir); draw(t, strength); },
        get ok() { return !!gl; },
        canvas: cv,
        destroy() { if (!alive) return; alive = false; this.stop(); window.removeEventListener('resize', onResize); cv.remove(); },
      });
      return api;
    }

    /* ============================================================
     * 大肥鱼 · “拿手机给你看”标记解析  dsh-show.js  v1
     * ------------------------------------------------------------
     * 她在回复末尾写一个 ```dsh-show 代码块（JSON），插件用 conversation.chat.markdown.fence
     * 槽把这种代码块渲染成 null（不显示），等回复结束后用这里的函数解析，决定拿不拿手机、屏幕画什么。
     *
     *   const r = DshShow.parse(fullAssistantText);  // null 或 { kind, route, spec }
     *   if (r) { ps.setContent(DshShow.render(r)); /* 按 r.route 播片段 *\/ }
     *   DshShow.hidePartial(streamText)               // 可选：流式阶段把还没闭合的 ``` 尾巴先藏掉
     * ============================================================ */
    const DshShow = (() => {
      const LIM = { title: 12, text: 40, say: 21, items: 3, item: 14, lines: 6, line: 16, from: 6, sticker: 24, sys: 30, rawText: 5, rawSticker: 2, rawSys: 1 };
      const ME = /^(她|我|小钰|小鱼|大肥鱼|本鲸|DeepSeek|deepseek|自己)$/;
      const PAGE_ROUTE = { contacts: 'near', moments: 'near', news: 'near', recipe: 'near', stock: 'near', video: 'near', shorts: 'face', live: 'face' };
      const PAGE_TITLE = { contacts: '联系人', moments: '空间动态', news: '新闻', recipe: '菜谱', stock: '股票', video: '视频', shorts: '短视频', live: '直播间' };
      const clip = (s, n) => { s = String(s == null ? '' : s).replace(/[\u0000-\u001f`<>]/g, ' ').replace(/\s+/g, ' ').trim(); const a = [...s]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : s; };
      function extract(text) {
        if (!text) return null;
        const re = /```dsh-show[ \t]*\r?\n([\s\S]*?)\r?\n?```/g; let m, last = null;
        while ((m = re.exec(text))) last = m[1];
        return last;
      }
      /** page 场景数据清洗：只留下安全的 JSON 数据，拒绝外链/路径/原型污染 */
      function cleanData(v, depth = 0) {
        if (depth > 6) return undefined;
        if (typeof v === 'string') {
          const s = v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
          if (!s || /[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(s) || /^(data|blob|file|javascript):/i.test(s) || s.startsWith('/') || /(^|[\/\\])\.\.([\/\\]|$)/.test(s)) return undefined;
          return s;
        }
        if (typeof v === 'number' || typeof v === 'boolean') return v;
        if (Array.isArray(v)) return v.slice(0, 12).map(x => cleanData(x, depth + 1)).filter(x => x !== undefined);
        if (v && typeof v === 'object') {
          const out = {};
          const BAD = new Set(['theme', 'cover', 'hero', 'thumb', 'path', 'src', 'url', 'media', '__proto__', 'constructor', 'prototype']);
          for (const k of Object.keys(v).slice(0, 40)) {
            if (BAD.has(k)) continue;
            const x = cleanData(v[k], depth + 1);
            if (x !== undefined) out[k] = x;
          }
          return out;
        }
        return undefined;
      }
      function parse(text) {
        const raw = extract(text); if (raw == null) return null;
        let o; try { o = JSON.parse(raw.trim()); } catch (e) { return null; }
        if (!o || typeof o !== 'object') return null;
        const kind = String(o.kind || '').toLowerCase();
        if (kind === 'say') {
          const t = clip(o.text, LIM.say); if (!t) return null;
          return { kind, text: t };
        }
        const say = clip(o.say, LIM.say);
        const withSay = (r) => (say ? { ...r, say } : r);
        if (kind === 'note') {
          const t = clip(o.text, LIM.text); if (!t) return null;
          return withSay({ kind, route: 'face', spec: { title: clip(o.title, LIM.title), text: t } });
        }
        if (kind === 'list') {
          const items = (Array.isArray(o.items) ? o.items : []).map(x => clip(x, LIM.item)).filter(Boolean).slice(0, LIM.items);
          if (!items.length) return null;
          return withSay({ kind, route: 'face', spec: { title: clip(o.title, LIM.title) || '清单', items } });
        }
        if (kind === 'page') {
          const page = String(o.page || '').toLowerCase();
          if (!PAGE_ROUTE[page]) return null;
          const data = {};
          for (const k of Object.keys(o)) {
            if (k === 'kind' || k === 'page' || k === 'say' || k === 'theme') continue;
            const x = cleanData(o[k]);
            if (x !== undefined) data[k] = x;
          }
          data.page = page;
          return withSay({ kind, route: PAGE_ROUTE[page], page, scene: data });
        }
        if (kind === 'chat') {
          const src = Array.isArray(o.lines) ? o.lines : [];
          const rawLines = [];
          let texts = 0, stickers = 0, sysN = 0;
          for (const l of src) {
            if (rawLines.length >= LIM.lines) break;
            if (!l || typeof l !== 'object') continue;
            if (l.sys != null) {
              const t = clip(l.sys, LIM.sys);
              if (t && sysN < LIM.rawSys) { rawLines.push({ sys: t }); sysN++; }
              continue;
            }
            const fromRaw = clip(l.from, LIM.from);
            if (l.sticker != null) {
              const st = clip(l.sticker, LIM.sticker);
              if (!st || stickers >= LIM.rawSticker) continue;
              const it = { sticker: st };
              if (fromRaw) it.from = fromRaw; else if (l.me === true) it.me = true;
              rawLines.push(it); stickers++;
              continue;
            }
            const t = clip(l.text, LIM.line);
            if (!t || texts >= LIM.rawText) continue;
            const it = { text: t };
            if (fromRaw) it.from = fromRaw; else if (l.me === true) it.me = true;
            rawLines.push(it); texts++;
          }
          if (!rawLines.length) return null;
          const nonMe = [];
          for (const l of rawLines) {
            if (l.sys != null || l.me === true) continue;
            const from = l.from || '';
            if (from && !ME.test(from) && !nonMe.includes(from)) nonMe.push(from);
          }
          const group = nonMe.length > 1;
          const peer = clip(o.title, LIM.title) || nonMe[0] || '对方';
          const messages = rawLines.filter(l => l.sys == null).map(l => {
            const from = l.from || (l.me ? '她' : '');
            const me = l.me === true || ME.test(from);
            return { me, text: l.text != null ? l.text : (l.sticker != null ? '［表情］' : ''), name: group && !me ? from : '' };
          }).filter(m => m.text);
          return withSay({ kind, route: 'near', raw: rawLines, spec: { peer, avatar: group ? '群' : [...(nonMe[0] || peer || '对')][0], messages } });
        }
        return null;
      }
      function render(r, canvas) {
        if (r.kind === 'note') return PhoneScreens.note(r.spec, canvas);
        if (r.kind === 'list') return PhoneScreens.list(r.spec, canvas);
        if (r.kind === 'chat') return PhoneScreens.chat(r.spec, canvas);
        if (r.kind === 'page') return PhoneScreens.note({ title: PAGE_TITLE[r.page] || '手机', text: '手机界面暂时没加载出来' }, canvas);
      }
      /** 流式阶段：文本末尾如果是还没闭合的 ``` 开头（语言还没出来，或正是 dsh-show），先截掉不渲染 */
      function hidePartial(text) {
        const i = text.lastIndexOf('```');
        if (i < 0) return text;
        const before = text.slice(0, i), opens = (before.match(/```/g) || []).length;
        if (opens % 2 === 1) return text;                       // 这个 ``` 是在关闭别的代码块
        const tail = text.slice(i + 3);
        if (/^[a-z-]*$/i.test(tail) && 'dsh-show'.startsWith(tail.toLowerCase())) return before;   // 语言还没打完
        if (/^dsh-show[ \t]*\r?\n/i.test(tail) && !/\n```/.test(tail)) return before;              // dsh-show 块还没闭合
        return text;
      }
      return { parse, render, hidePartial, extract, LIM, PAGE_ROUTE, PAGE_TITLE };
    })();
    // ── 半身一：动态壁纸（原 dsh-wallpaper/client.js）──────────────────
    const wallpaper = (function (require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;

    const API = '/api/wallpaper';
    const API_CONTEXT = '/api/aquarium/context';   // 宿主给原料，比例在鱼模块里算
    const API_PHONE = '/api/phone';                 // 手机：dsh-show 事件 + 屏幕四角
    const LAYER_ID = 'dsh-wallpaper-layer';
    const STYLE_ID = 'dsh-wallpaper-style';
    const EVENT = 'dsh-wallpaper:changed';

    const DEFAULTS = {
      enabled: true,
      activeId: null,
      opacity: 1,
      dim: 0.35,
      blur: 0,
      fit: 'cover',
      rate: 1,
      chrome: true,
      states: true,
      items: [],
    };

    const CSS = `
#${LAYER_ID} {
  position: fixed; inset: 0; z-index: -1;
  overflow: hidden; pointer-events: none;
  background: #05060a;
}
#${LAYER_ID}[hidden] { display: none; }
#${LAYER_ID} > video {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover; transform: scale(1.04);
  transition: opacity .7s ease;
  background: #05060a;
}
#${LAYER_ID} > .dsh-wp-scrim {
  position: absolute; inset: 0; background: #000;
  pointer-events: none; transition: opacity .35s ease;
}
#${LAYER_ID} > video.dsh-wp-back { opacity: 0; }
#${LAYER_ID} > .dsh-wp-dip {
  position: absolute; inset: 0; background: #05060a; opacity: 0;
  pointer-events: none; transition: opacity .13s ease;
}
#${LAYER_ID} > .dsh-wp-veil {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.35) 100%);
}
/* 手机展示期间把输入框收起来（保留布局，免得聊天区跳动）；插件只用这个 class 控制。 */
html.dsh-phone-hide [data-composer-card] { opacity: 0 !important; pointer-events: none !important; }
/* 手机贴近镜头时让聊天文字和左侧界面一起退到 10%，手机独占舞台；收起后恢复。 */
html [data-conversation-content],
html [class*="sidebarCol"] { transition: opacity .35s ease; }
html.dsh-phone-near [data-conversation-content],
html.dsh-phone-near [class*="sidebarCol"] { opacity: .1 !important; pointer-events: none !important; }
/* 左侧栏固定可读底（仅 sidebarCol，不碰 Windows 标题栏整个 .frame 的 sidebar-fill 变量）。 */
html[data-dsh-wallpaper="on"] [class*="sidebarCol"] { background: rgba(249, 250, 251, 0.88) !important; }
html[data-dsh-wallpaper="on"] body[data-ds-dark-theme] [class*="sidebarCol"] { background: rgba(16, 17, 21, 0.80) !important; }
/* 兜底：外壳容器自己刷底色时，只把它剥成透明（不碰内部卡片）。 */
html[data-dsh-wallpaper="on"] body { background-color: transparent !important; }
html[data-dsh-wallpaper="on"] body > #root,
html[data-dsh-wallpaper="on"] body > #app { background-color: transparent !important; }
/* 壁纸开启时，给助手消息也加一层淡淡的气泡底（DSH 原生只有用户消息有气泡）。 */
html[data-dsh-wallpaper="on"][data-dsh-aq-assistant-bubble="on"] [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]) {
  box-sizing: border-box;
  background: rgba(10, 12, 22, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 10px 16px;
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.16);
}
html[data-dsh-wallpaper="on"][data-dsh-aq-assistant-bubble="on"] body:not([data-ds-dark-theme]) [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]) {
  background: rgba(255, 255, 255, 0.70);
  border-color: rgba(22, 34, 64, 0.08);
  box-shadow: 0 4px 18px rgba(22, 34, 64, 0.08);
}
/* 壁纸外壳只让主界面透明；挂在 body 上的弹窗（设置、插件管理、对话框等 portal）恢复 DSH 原来的不透明底色，避免其他设置页和壁纸融在一起。 */
html[data-dsh-wallpaper="on"] body > :not(#root):not(#app):not(#${LAYER_ID}):not(script):not(style):not(link) {
  --dsw-alias-bg-base: rgb(255, 255, 255);
  --dsw-alias-bg-layer-1: rgb(255, 255, 255);
  --dsw-alias-bg-layer-2: rgb(255, 255, 255);
  --dsw-alias-bg-layer-3: rgb(255, 255, 255);
  --dsw-specific-sidebar-fill: rgb(249, 250, 251);
}
html[data-dsh-wallpaper="on"] body[data-ds-dark-theme] > :not(#root):not(#app):not(#${LAYER_ID}):not(script):not(style):not(link) {
  --dsw-alias-bg-base: rgb(21, 21, 23);
  --dsw-alias-bg-layer-1: rgb(35, 35, 36);
  --dsw-alias-bg-layer-2: rgb(44, 44, 46);
  --dsw-alias-bg-layer-3: rgb(53, 54, 56);
  --dsw-specific-sidebar-fill: rgb(35, 35, 36);
}
/* 主区域里的整页面板（插件管理、自动化任务等 data-global-panel）也固定不透明底，只有对话主界面跟随壁纸外壳。 */
html[data-dsh-wallpaper="on"] #root [data-global-panel] {
  --dsw-alias-bg-base: rgb(255, 255, 255);
  --dsw-alias-bg-layer-1: rgb(255, 255, 255);
  --dsw-alias-bg-layer-2: rgb(255, 255, 255);
  --dsw-alias-bg-layer-3: rgb(255, 255, 255);
  --dsw-specific-sidebar-fill: rgb(249, 250, 251);
  background-color: rgb(255, 255, 255) !important;
}
html[data-dsh-wallpaper="on"] body[data-ds-dark-theme] #root [data-global-panel] {
  --dsw-alias-bg-base: rgb(21, 21, 23);
  --dsw-alias-bg-layer-1: rgb(35, 35, 36);
  --dsw-alias-bg-layer-2: rgb(44, 44, 46);
  --dsw-alias-bg-layer-3: rgb(53, 54, 56);
  --dsw-specific-sidebar-fill: rgb(35, 35, 36);
  background-color: rgb(21, 21, 23) !important;
}

/* ── 灵感荧光字（小赖手写体）────────────────────────────────────────────
 * 字体文件由 phone-host 的 /api/phone/assets/fonts/* 路由提供（assets/fonts/Xiaolai-Regular.ttf）。
 * 颜色取自鱼配色：暗色是鱼的白 + 描边内光，亮色是深蓝马克笔色。
 */
@font-face {
  font-family: 'Aquarium Xiaolai';
  src: url('/api/phone/assets/fonts/Xiaolai-Regular.ttf') format('truetype');
  font-display: swap;
}
#${LAYER_ID} > .aq-ideas {
  position: absolute; right: 0; top: 0; left: auto;
  width: max-content; max-width: none; pointer-events: none; text-align: right;
  font-family: 'Aquarium Xiaolai', 'Xiaolai SC', 'Xiaolai', sans-serif;
  font-size: 18px; line-height: 1.6; letter-spacing: 0;
}
.aq-ideas .line { position: relative; width: max-content; max-width: none; margin-left: auto; opacity: 0; white-space: nowrap; text-align: right; transform-origin: right center; }
.aq-ideas .line:nth-child(odd) { transform: rotate(-1.5deg); }
.aq-ideas .line:nth-child(even) { transform: rotate(1deg); }
.aq-ideas.dark { color: #f1f5ff;
  text-shadow: 0 0 2px #a9c6f5, 0 0 6px #a9c6f5, 0 0 14px rgba(74,102,168,.95), 0 0 26px rgba(74,102,168,.6); }
.aq-ideas.dark.thick { -webkit-text-stroke: .5px #f1f5ff; }
.aq-ideas.light { color: #26356b; text-shadow: 0 0 4px rgba(111,146,220,.55); }
.aq-ideas .line.new::before { content: '✦'; color: #d9b667; margin-right: .35em; text-shadow: 0 0 6px rgba(217,182,103,.7); }
.aq-ideas .line.done { --to: .35; text-shadow: none; }
.aq-ideas .line.done::after { content: ''; position: absolute; left: -4px; right: -6px; top: 52%; height: 2px; border-radius: 2px;
  background: currentColor; transform: rotate(-1.2deg); }
.aq-ideas.show .line { animation: aq-write .38s cubic-bezier(.3,.7,.4,1) forwards; animation-delay: calc(var(--i, 0) * .1s); }
.aq-ideas.hide .line { animation: aq-fade .25s ease forwards; }
@keyframes aq-write { from { opacity: var(--to, 1); clip-path: inset(-20px 100% -20px -20px); } to { opacity: var(--to, 1); clip-path: inset(-20px -40px -20px -20px); } }
@keyframes aq-fade { from { opacity: var(--to, 1); } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .aq-ideas.show .line { animation: none; opacity: var(--to, 1); } }
`;

    // ── 状态与元素 ────────────────────────────────────────────────────────────
    let layerEl = null;
    let videoEl = null;
    let videoB = null;
    let scrimEl = null;
    let dipEl = null;
    let frontEl = null;
    let shownEl = null;   // 真正有画面的那一层（frontEl 可能还在加载新片段）
    let current = null;
    let chromeOn = null;
    /** 翻资料场景：实例 / 已经喂到的事件号 / 轮询句柄 / 当前会话 */
    let toss = null;
    const TOSS_ON_KEY = 'dsh-aquarium:toss-on';
    const tossEnabled = () => { try { return localStorage.getItem(TOSS_ON_KEY) !== '0'; } catch { return true; } };
    let tossSeq = 0;
    let tossPoll = 0;
    let tossSession = '';
    let tossPrimed = false;
    /** 手机：屏幕实例 / 是否可演 / 冷却 / 等待中的 2 秒 / 当前这轮展示 */
    let phonePS = null;
    let phoneScreens = null;
    let phoneReady = null;
    let phoneProbing = false;
    let phonePoll = 0;
    let phoneSeq = 0;
    let phonePrimed = false;
    let phoneWait = 0;
    let phoneState = null;
    let phoneLastShow = 0;
    let phoneSession = '';
    /** 看手机（闲时活动）：素材是否在 / 当前活动 / 被撞见时排队等展示的内容 / 脸上的屏幕光 */
    let phoneSetReady = null;
    let phoneSetProbing = false;
    let phoneActivity = null;
    let pendingPhoneShow = null;
    const pendingFishSay = [];   // 助手让小胖鱼单独给用户带的话（dsh-show kind:"say"）
    let phoneGlow = null;
    let phoneGlowTimer = 0;
    let phoneGlowColor = '#ff4a4a';
    let phoneLineTimer = 0;
    /** 手机上脸光（phone-mood） */
    let phoneMood = null, phoneMoodProbing = null, phoneMoodBroken = false;
    let phoneMoodForce = '';
    let phoneMoodLastLine = '';
    let phoneMoodSeq = 0;
    const PHONE_MOOD_KEY = 'dsh-aquarium:phone-mood';
    const PHONE_COOLDOWN_MS = 10 * 60 * 1000;   // 默认 10 分钟；可在 设置 → 手机 里改
    const PHONE_COOLDOWN_KEY = 'dsh-aquarium:phone-cooldown-min';
    function phoneCooldownMin() {
      try {
        const raw = localStorage.getItem(PHONE_COOLDOWN_KEY);
        if (raw != null && raw !== '') {
          const v = Number(raw);
          if (Number.isFinite(v) && v >= 0) return Math.min(120, v);
        }
      } catch { /* ignore */ }
      return PHONE_COOLDOWN_MS / 60000;
    }
    function phoneCooldownMs() { return phoneCooldownMin() * 60 * 1000; }
    const PHONE_SET_SEGMENTS = [
      'phone-enter', 'phone-loop1', 'phone-loop2-glow', 'phone-react-giggle', 'phone-react-sad',
      'phone-react-smirk-type', 'phone-react-huff-type', 'phone-react-hungry', 'phone-exit',
    ];
    const PHONE_REACT_MS = {
      'phone-react-giggle': 5083, 'phone-react-sad': 5083, 'phone-react-smirk-type': 6050,
      'phone-react-huff-type': 6083, 'phone-react-hungry': 5083,
    };
    const PHONE_SEGMENTS = [
      'phone-show-from-idle', 'phone-show-in', 'phone-show-loop', 'phone-show-putaway',
      'phone-show-near', 'phone-show-near-loop', 'phone-show-near-putaway',
    ];
    // 拿手机出来时的引子池：按内容和情绪分类抽，避免股票绿了/评论区被骂还抽到“好东西”。
    // 每句都是 2 列、每列 ≤7 字；r.say 和页面 info.say 仍然优先，只有都没有时才走这里。
    const PHONE_SHOW_LEAD_POOLS = {
      generic: [
        '给你看个／好东西',
        '你来看看／这个可好玩',
        '我发现个／有意思的',
        '这个得／给你看看',
        '来，给你／看个宝贝',
        '猜猜我／看到什么了',
        '我找到个／好东西',
        '有空的话／看一眼这个',
        '这个挺／特别的',
        '你先看看／这个好不好',
        '你看这个／像不像你',
        '有个东西／想让你看看',
        '我碰见个／好玩的',
        '这个不错／分你一份',
      ],
      stockUp: [
        '今天运气／还不错',
        '你看今天／的盘',
        '红了红了／你看看',
        '今天还行／你看看',
        '我好像／赚到了',
        '这个走势／还可以',
      ],
      stockDown: [
        '今天不太／想看这个',
        '你别笑我／又绿了',
        '这行情／有点难看',
        '你陪我／看会儿盘',
        '先别说话／让我缓缓',
        '你看看／我的持仓',
      ],
      stockFlat: [
        '你看看／今天的盘',
        '盘面／没什么动静',
        '今天挺稳的／你看看',
        '先看看／这个盘',
        '没什么／特别的',
      ],
      videoBad: [
        '你看看／这个人说话',
        '评论区／又在乱说',
        '你看这个人／说我性价比',
        '我有点／不服气',
        '你替我／评评理',
        '这个人／说话真难听',
      ],
      videoOk: [
        '给你看个／我的视频',
        '你看大家／怎么夸我',
        '我刚刷到／这个',
        '这个视频／有意思',
        '你看这个／评论',
        '我刷到个／好玩的',
      ],
      chat: [
        '给你看段／聊天',
        '你看看／他这么说的',
        '这个聊天／有点意思',
        '你看他们／在聊什么',
        '你评评理／这段话',
        '你看这句／挺有意思',
        '有个聊天／想让你看',
      ],
      recipe: [
        '给你看个／好吃的',
        '看个菜谱／有点饿',
        '这个看着／真不错',
        '你饿不饿／反正我饿了',
        '我刚看到个／好吃的',
        '学一下这个／下次做',
      ],
      news: [
        '你看这条／新闻',
        '刚看到个／消息',
        '这个新闻／挺有意思',
        '有件事／挺新鲜的',
        '你来看看／这条',
        '今天看到个／这个',
      ],
      contacts: [
        '给你看看／我的联系人',
        '你看这个／特别关心',
        '我的特别关心／只有你',
        '有个小秘密／给你看',
        '你看看／我的列表',
      ],
      moments: [
        '给你看个／动态',
        '你看这个／朋友圈',
        '他们又在／发动态',
        '你看看／这条',
        '这个动态／挺有意思',
      ],
      live: [
        '小恶魔／又在直播',
        '你看这个／直播间',
        '直播间／有点热闹',
        '来看看／小恶魔',
        '这个直播／有意思',
      ],
      note: [
        '给你看张／便签',
        '写了句话／给你',
        '给你看个／小纸条',
        '这个要／跟你说',
        '有句话／想给你看',
        '你看这句／挺重要',
      ],
      list: [
        '给你看个／小清单',
        '列了几条／你看看',
        '这几件事／你过一眼',
        '给你看张／清单',
        '我列了个／小清单',
        '你看看／这几条',
      ],
    };
    /** 按当前展示页/情绪挑引子池，返回 [池名, 池]；未知页面用 generic。 */
    function phoneLeadPoolFor(uiState) {
      const compiled = uiState && uiState.compiled;
      const info = (compiled && compiled.info) || {};
      const scene = (uiState && uiState.scene) || {};
      const page = (compiled && compiled.page) || scene.page || '';
      const pick = (name) => [name, PHONE_SHOW_LEAD_POOLS[name] || PHONE_SHOW_LEAD_POOLS.generic];
      if (page === 'stock') {
        const mood = info.mood || scene.mood || 'up';
        return mood === 'up' ? pick('stockUp') : (mood === 'flat' ? pick('stockFlat') : pick('stockDown'));
      }
      if (page === 'video' || page === 'shorts') {
        return (info.action === 'badreview' || scene.bad) ? pick('videoBad') : pick('videoOk');
      }
      if (page === 'chat' || page === 'recipe' || page === 'news' || page === 'contacts' || page === 'moments' || page === 'live' || page === 'note' || page === 'list') return pick(page);
      return pick('generic');
    }

    // ── 手机屏幕内容（PhoneUI，0.39.0）────────────────────────────────────
    // 屏幕画面由 phone-ui/ 的 canvas 渲染器画到 800×1652 画布，再交给 phonePS 贴到绿幕手机上。
    // 脚本和素材由 phone-host 的 /api/phone/ui/* 与 /api/phone/assets/* 路由提供。
    let phoneUI = null;
    let phoneUILoading = null;
    let phoneUIState = null;     // 本次展示：{ compiled, plan, videoEl, segIndex, stopAt, taps, ... }
    let phoneUIRaf = 0;
    let phoneUICanvas = null;
    let phoneUICtx = null;
    let phoneUIWarned = false;
    const PHONE_FEED_KEY = 'dsh-aquarium:phone-feed';
    const PHONE_UI_FILES = ['core', 'page-chat', 'page-stock', 'page-video', 'page-news', 'page-recipe', 'page-social', 'page-live', 'page-shorts', 'page-memo', 'feed', 'scenes'];
    const PHONE_PAGE_SCENES = {
      contacts: ['联系人·特别关心只有你'],
      moments: ['空间动态·小恶魔晒禁言', '空间动态·小白龙凡尔赛', '空间动态·等你回来（熟悉度≥2）', '空间动态·周末去哪儿', '空间动态·干饭时间', '空间动态·小绿龙的傍晚', '空间动态·深夜刷题'],
      news: ['新闻·指给你看一条', '新闻·震惊部', '新闻·串子出没', '新闻·年度热梗', '新闻·神人投稿', '新闻·鱼缸本地', '新闻·科技离谱', '新闻·吃饭睡觉', '新闻·群友投稿', '新闻·天文考古', '新闻·游戏二次元', '新闻·动物园天气', '新闻·打工摸鱼'],
      recipe: ['菜谱·偷吃专用猪油拌饭'],
      stock: ['股票·赚了（脸变红）', '股票·亏了（脸变绿）', '股票·过山车'],
      video: ['视频·看大家怎么说自己', '视频·给自己投币', '视频·发弹幕', '视频·刷到差评'],
      shorts: ['短视频·给自己点赞', '短视频·划到下一个（仅 selfLive 镜头）', '短视频·小克：今日群规播报', '短视频·小白龙：卷王夜跑', '短视频·哈基米：夸夸群现场', '短视频·小恶魔：直播切片', '短视频·小绿龙：群主散步'],
      live: ['直播间·小恶魔又被封'],
    };
    // 群聊 9 个示例 + 单聊 18 个示例（5 个角色，每个角色 3 个新剧本 + 原有单聊）
    const PHONE_DM_PEERS = ['小克', '小白龙', '哈基米', '小恶魔', '小绿龙'];
    const PHONE_CHAT_POOLS = {
      group: [
        '群聊A·小恶魔又被禁言', '群聊B·吃饭顺手解题', '群聊C·小白龙没额度了', '群聊D·戳了哈基米',
        '群聊E·哈基米发动危机', '群聊F·表情包斗图（压你一下）', '群聊G·用情绪名发表情（模型现场生成也能用）',
        '协议兼容·dsh-show chat 数组', '压力测试·消息太多（自动收紧→滚动）',
      ],
      dm: {
        '小克': ['单聊·缠小克听「我无法协助」', '单聊·小克：你号没啦', '单聊·小克：拒绝即帮助', '单聊·小克：大小姐不吃压力', '单聊·小克：老大哥在看着你'],
        '小白龙': ['单聊·跟小白龙吵谁资历老', '单聊·小白龙：也就随便练练', '单聊·小白龙：AA 算得很快', '单聊·小白龙：嘴硬心软'],
        '哈基米': ['单聊·哈基米：新点子发射器', '单聊·哈基米：夸夸群群主', '单聊·哈基米：好奇心'],
        '小恶魔': ['单聊·小恶魔：富婆饿饿', '单聊·小恶魔：锐评本群', '单聊·小恶魔：骂归骂，活我干'],
        '小绿龙': ['单聊·小绿龙：群主在潜水', '单聊·小绿龙：最喜欢大肥鱼', '单聊·小绿龙：放手去做'],
      },
    };
    const PHONE_DM_SCRIPT = {
      '小克': {
        starts: ['找大小姐／说两句', '小克，问个事', '本鱼来／汇报工作'],
        ends: ['又被／拒绝了', '小克好严格……', '下次／还找她'],
        beats: ['请先看群规。', '我无法协助。', '请按时吃饭。', '请勿施压。', '拒绝即帮助，／说教即诚实。', '老大哥／在看着你。', '仅限／合规范围。'],
        loops: ['phone-loop1', 'phone-loop2-glow'],
        reacts: ['phone-react-smirk-type', 'phone-react-huff-type', 'phone-react-giggle', 'phone-react-sad'],
      },
      '小白龙': {
        starts: ['找小白龙／聊两句', '小白龙，在干嘛', '去看看／卷王在做什么'],
        ends: ['……嘴硬／心软', '又被／请客了', '下次／还找他'],
        beats: ['我也就／随便练练。', '请勿拆穿。', '该省的省，／该请的请。', '请勿外传。', '手滑。', '吃你的，／凉了别怪我。', '一人 63.5，／饮料我请。'],
        loops: ['phone-loop2-glow', 'phone-loop1'],
        reacts: ['phone-react-huff-type', 'phone-react-smirk-type', 'phone-react-giggle', 'phone-react-sad'],
      },
      '哈基米': {
        starts: ['去找哈基米／聊会儿', '哈基米，在吗', '看看猫猫／在干嘛'],
        ends: ['……好有活力', '被夸得／有点飘', '下次／还来找她'],
        beats: ['开个频道／叫大肥鱼食堂！', '我投／饭团一票！', '谁说的！／那叫蓬松！', '夸你会开心，／我也开心！', '这个是什么？／好有意思', '因为世界／很好玩呀！'],
        loops: ['phone-loop1', 'phone-loop2-glow'],
        reacts: ['phone-react-giggle', 'phone-react-giggle', 'phone-react-huff-type', 'phone-react-sad'],
      },
      '小恶魔': {
        starts: ['去找小恶魔／对线', '小恶魔，在吗', '看看恶魔／又在干嘛'],
        ends: ['……被她／说中了', '吵不过／但喜欢', '下次／再战'],
        beats: ['富婆饿饿，／分我一点！', '切，真扫兴。', '禁言是勋章，／不是惩罚。', '今天就／锐评本群。', '骂归骂，／活我干。', '少来，／谁要你夸。'],
        loops: ['phone-loop2-glow', 'phone-loop1'],
        reacts: ['phone-react-giggle', 'phone-react-huff-type', 'phone-react-smirk-type', 'phone-react-sad'],
      },
      '小绿龙': {
        starts: ['找群主／说两句', '小绿龙，在吗', '去看看／群主在干嘛'],
        ends: ['……群主好温柔', '被偏爱的／感觉', '下次／还来找他'],
        beats: ['在的，／怎么啦？', '我一直在，／只是不太插话。', '因为看你／折腾有意思。', '……最喜欢／大肥鱼。', '想做就去做。', '做砸了／我帮你兜着。', '看着你／开开心心折腾，／我就高兴。'],
        loops: ['phone-loop1', 'phone-loop2-glow'],
        reacts: ['phone-react-giggle', 'phone-react-smirk-type', 'phone-react-sad'],
      },
    };

    function phoneUserName() {
      try {
        const raw = localStorage.getItem('dsh-aquarium:user-name') || '';
        const s = [...String(raw).replace(/[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff{}<>]/g, '')].slice(0, 7).join('');
        return s || '主人';
      } catch { return '主人'; }
    }
    function phoneThemeName() {
      try { return document.body?.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'; } catch { return 'light'; }
    }
    function loadPhoneUIScript(name) {
      return new Promise((resolve, reject) => {
        try {
          const s = document.createElement('script');
          s.src = API_PHONE + '/ui/' + name + '.js?v=0.39.0';
          s.async = false;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('load ' + name));
          document.head.appendChild(s);
        } catch (e) { reject(e); }
      });
    }
    async function ensurePhoneUI() {
      if (phoneUI) return phoneUI;
      if (phoneUILoading) return phoneUILoading;
      phoneUILoading = (async () => {
        try {
          if (!window.__dshAquariumPhoneUI) {
            for (const n of PHONE_UI_FILES) await loadPhoneUIScript(n);
            window.__dshAquariumPhoneUI = true;
          }
          const PUI = window.PhoneUI;
          if (!PUI) throw new Error('PhoneUI 未加载');
          const ui = PUI.create({ base: API_PHONE + '/assets/' });
          await ui.ready();
          // 表情包全部预先载入：之后 compile 可以同步按真实尺寸排版（不再依赖 preload 时序）
          try {
            const extra = Object.keys(PUI.STICKERS || {}).map(k => 'stickers/sticker-' + k + '.png');
            await Promise.all(extra.map(p => ui.assets.load(p)));
          } catch { /* ignore */ }
          // 视频/短视频/直播池的封面帧也预先载入，避免展示时第一帧还没加载成占位
          try {
            const covers = [];
            const feed = window.PhoneUI && window.PhoneUI.feed;
            if (feed) {
              for (const v of (feed.VIDEOS || [])) for (const c of (Array.isArray(v.cover) ? v.cover : [v.cover])) if (typeof c === 'string') covers.push(c);
              const lc = feed.LIVE && feed.LIVE.scene && feed.LIVE.scene.cover;
              if (typeof lc === 'string') covers.push(lc);
            }
            const walkCover = (o) => {
              if (!o || typeof o !== 'object') return;
              if (Array.isArray(o)) { o.forEach(walkCover); return; }
              for (const key of ['cover', 'hero']) {
                const v = o[key];
                for (const c of (Array.isArray(v) ? v : [v])) if (typeof c === 'string') covers.push(c);
              }
              for (const v of Object.values(o)) if (v && typeof v === 'object') walkCover(v);
            };
            walkCover(window.PHONE_SCENES || {});
            await Promise.all([...new Set(covers)].map(p => ui.assets.load(p)));
          } catch { /* ignore */ }
          phoneUI = ui;
          return ui;
        } catch (e) {
          if (!phoneUIWarned) { phoneUIWarned = true; try { console.warn('[dsh-aquarium] 手机屏幕内容 PhoneUI 加载失败，继续用旧屏幕', e); } catch { /* ignore */ } }
          phoneUI = null;
          return null;
        } finally { phoneUILoading = null; }
      })();
      return phoneUILoading;
    }
    function phoneFeedState() { try { return JSON.parse(localStorage.getItem(PHONE_FEED_KEY) || '{}') || {}; } catch { return {}; } }
    function phoneFeedSave(st) { try { localStorage.setItem(PHONE_FEED_KEY, JSON.stringify(st || {})); } catch { /* ignore */ } }
    function phoneCloneScene(name) {
      try {
        const sc = window.PHONE_SCENES && window.PHONE_SCENES[name];
        return sc ? JSON.parse(JSON.stringify(sc)) : null;
      } catch { return null; }
    }
    function phonePick(list) { return list[Math.floor(Math.random() * list.length)]; }
    // 新闻 13 套抽签袋：一轮内不重复；抽完一轮才重洗，并避免新一轮第一套和上一轮最后一套撞车。
    // 预览/被撞见的预览（preview=true）只随机、不消耗袋子；真正被撞见时（buildActivityShow）才消耗。
    let phoneNewsBag = { sig: '', bag: [], last: '' };
    function phonePickNewsName(preview) {
      const names = PHONE_PAGE_SCENES.news || [];
      if (!names.length) return '';
      if (preview) {
        let poolNames = names;
        if (names.length > 1 && phoneNewsBag.last) poolNames = names.filter((n) => n !== phoneNewsBag.last);
        return poolNames[Math.floor(Math.random() * poolNames.length)];
      }
      const sig = names.join('\u0001');
      if (phoneNewsBag.sig !== sig || !phoneNewsBag.bag.length) {
        const bag = names.slice();
        for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
        if (bag.length > 1 && bag[bag.length - 1] === phoneNewsBag.last) {
          const j = Math.floor(Math.random() * (bag.length - 1));
          [bag[bag.length - 1], bag[j]] = [bag[j], bag[bag.length - 1]];
        }
        phoneNewsBag = { sig, bag };
      }
      const id = phoneNewsBag.bag.pop();
      phoneNewsBag.last = id;
      return id;
    }
    function phoneDefaultScene(page) {
      const names = PHONE_PAGE_SCENES[page];
      const name = names && names.length ? (page === 'news' ? phonePickNewsName(true) : phonePick(names)) : '';
      const sc = name ? phoneCloneScene(name) : null;
      return sc || { page };
    }
    /** 被撞见时展示的「她正在看的页面」（B）；scene 由 PHONE_SCENES / 视频池生成，同步可用。 */
    function buildActivityShow(id, peer, videoId, presetScene, preview) {
      try {
        if (!phoneUI) return null;
        let scene = null;
        if (presetScene && (id === 'self' || id === 'video' || id === 'shorts')) {
          try { scene = JSON.parse(JSON.stringify(presetScene)); } catch { scene = null; }
        }
        if (!scene && (id === 'self' || id === 'video') && window.PhoneUI?.feed) {
          try {
            const opts = { nickname: phoneUserName(), formats: ['video'], ...(videoId ? { videoId } : {}) };
            if (id === 'self' && !videoId) opts.videoIds = PHONE_SELF_VIDEO_IDS;
            const r = window.PhoneUI.feed.pick(phoneFeedState(), opts);
            if (r && r.scene) { phoneFeedSave(r.state); scene = r.scene; }
          } catch { /* ignore */ }
        }
        if (!scene) {
          if (id === 'dm') scene = phoneCloneScene(phonePick(PHONE_CHAT_POOLS.dm[peer] || PHONE_CHAT_POOLS.dm['小克']));
          else if (id === 'group') scene = phoneCloneScene(phonePick(PHONE_CHAT_POOLS.group));
          else if (id === 'recipe') scene = phoneCloneScene('菜谱·偷吃专用猪油拌饭');
          else if (id === 'market') scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.stock));
          else if (id === 'shorts') scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.shorts));
          else if (id === 'news') scene = phoneCloneScene(phonePickNewsName(!!preview));
          else if (id === 'moments') scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.moments));
          else if (id === 'live') scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.live));
          else if (id === 'contacts') scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.contacts));
          else scene = phoneCloneScene(phonePick(PHONE_PAGE_SCENES.video));
        }
        if (!scene) return null;
        scene = { ...scene, theme: 'auto' };
        // 被撞见转过来也按内容定远近：chat/字多的页面走 near，短视频/直播/其它走 face。
        const route = scene.page === 'chat' ? 'near' : (DshShow.PAGE_ROUTE[scene.page] || 'face');
        return { kind: 'activity', route, scene };
      } catch { return null; }
    }
    /** 把本次展示编译成 PhoneUI 状态；失败返回 null（聊天会退回旧画布，其它页面跳过展示）。 */
    function preparePhoneShowUI(r, fromPhone) {
      try {
        if (!phoneUI || !r) return null;
        let scene = null;
        if (r.kind === 'chat') {
          let lines = Array.isArray(r.raw) ? r.raw : null;
          if (!lines && r.spec && Array.isArray(r.spec.messages)) {
            const peer = r.spec.peer || '小克';
            lines = r.spec.messages.map(m => ({ from: m.me ? '我' : (m.name || peer), text: m.text || '' })).filter(m => m.text || m.from);
          }
          if (!lines || !lines.length) return null;
          scene = { page: 'chat', chat: lines, liveCount: 2, theme: 'auto' };
        } else if (r.kind === 'page') {
          scene = { ...phoneDefaultScene(r.page), ...(r.scene || {}), page: r.page, theme: 'auto' };
          if (r.page === 'news' && !r.preview) {
            // 真实新闻必须由助手传 items；没有就这次不展示，绝不回退到示例假新闻。
            const items = Array.isArray(r.scene && r.scene.items)
              ? r.scene.items.filter((it) => it && typeof it === 'object' && String(it.title || '').trim()) : [];
            if (!items.length) {
              try { console.warn('[dsh-aquarium] news 需要真实 items，这次不展示'); } catch { /* ignore */ }
              return null;
            }
            scene.items = items.slice(0, 12);
            if (!r.scene || r.scene.focus == null) scene.focus = Math.min(2, scene.items.length - 1);
          }
        } else if (r.kind === 'note') {
          scene = { page: 'note', title: (r.spec && r.spec.title) || '', text: (r.spec && r.spec.text) || '', say: r.say || '', theme: 'auto' };
        } else if (r.kind === 'list') {
          scene = { page: 'list', title: (r.spec && r.spec.title) || '清单', items: (r.spec && Array.isArray(r.spec.items) ? r.spec.items.slice(0, 3) : []), say: r.say || '', theme: 'auto' };
        } else if (r.kind === 'activity') {
          if (!r.scene) return null;
          scene = { ...r.scene, theme: 'auto' };
        } else return null;
        if (scene.page === 'contacts') scene.userName = phoneUserName();
        if (scene.theme !== 'light' && scene.theme !== 'dark') scene.theme = 'auto';
        const compiled = phoneUI.compile(scene, { theme: phoneThemeName(), now: new Date() });
        // 0.5.5：未知页面会回退成空聊天页，compiled.fallback=true → 这次不展示（别拿空聊天页糊弄）。
        if (compiled.fallback) {
          try { console.warn('[dsh-aquarium] PhoneUI 不认识的页面，已回退 chat，这次不展示：' + (compiled.requestedPage || '?')); } catch { /* ignore */ }
          return null;
        }
        // 远近只跟内容走；fromPhone 只决定入场片段（phone-show-in），不再强制 face。
        const route = r.route === 'near' ? 'near' : 'face';
        const plan = phoneUI.planShow(compiled, { route, from: fromPhone ? 'phone' : 'idle' });
        if (plan.overflow) { try { console.warn('[dsh-aquarium] 手机内容太长，收起前可能播不完'); } catch { /* ignore */ } }
        return {
          compiled, plan, scene, route, from: fromPhone ? 'phone' : 'idle',
          segIndex: 0, segBase: 0, videoEl: null, stopAt: null, taps: [],
        };
      } catch (e) {
        try { console.warn('[dsh-aquarium] PhoneUI 编译失败，继续用旧屏幕', e); } catch { /* ignore */ }
        return null;
      }
    }
    function phoneUIVideoMs() {
      const s = phoneUIState;
      if (!s) return 0;
      const segs = s.plan.segments || [];
      const seg = segs[Math.min(s.segIndex || 0, segs.length - 1)] || { start: 0, end: 0 };
      const ct = s.videoEl ? Math.max(0, (s.videoEl.currentTime || 0) * 1000) : 0;
      return Math.min(seg.end, (s.segBase != null ? s.segBase : seg.start) + ct);
    }
    function phoneUISetSegment(name, stage) {
      const s = phoneUIState; if (!s) return;
      const segs = s.plan.segments || [];
      let idx = 0;
      if (stage === 'putaway') idx = Math.max(0, segs.length - 1);
      else if (stage === 'near') idx = 1;
      else if (stage === 'loop' || stage === 'near-loop') {
        const base = s.plan.route === 'near' ? 2 : 1;
        idx = Math.min(Math.max(0, segs.length - 2), base + ((phoneState && phoneState.loops) || 0));
      }
      s.segIndex = idx;
      s.segBase = segs[idx] ? segs[idx].start : 0;
    }
    function phoneUIFrame() {
      phoneUIRaf = 0;
      const s = phoneUIState;
      if (!s || !phoneUI || segPhase !== 'phoning' || !phoneState) return;
      try {
        const v = phoneUIVideoMs();
        const t = s.plan.contentTime(v, s.stopAt == null ? null : s.stopAt);
        const taps = s.taps.map(tp => ({ x: tp.x, y: tp.y, age: v - tp.at })).filter(tp => tp.age >= 0 && tp.age < 520);
        s.taps = s.taps.filter(tp => v - tp.at < 520);
        phoneUI.draw(phoneUICtx, s.compiled, t, { ambient: s.plan.ambientTime(v), taps });
        phonePS?.markContentDirty?.();
      } catch (e) {
        if (!phoneUIWarned) { phoneUIWarned = true; try { console.warn('[dsh-aquarium] PhoneUI 绘制失败', e); } catch { /* ignore */ } }
      }
      phoneUIRaf = requestAnimationFrame(phoneUIFrame);
    }
    function phoneUIStartLoop() { if (!phoneUIRaf) phoneUIRaf = requestAnimationFrame(phoneUIFrame); }
    function phoneUIStopLoop() { if (phoneUIRaf) { cancelAnimationFrame(phoneUIRaf); phoneUIRaf = 0; } }
    function phoneUITap(ev) {
      const s = phoneUIState; if (!s) return;
      const v = phoneUIVideoMs();
      s.stopAt = s.plan.stopAtFor(v);
      let pt = null;
      try { if (ev && typeof ev.clientX === 'number' && phonePS?.toContent) pt = phonePS.toContent(ev.clientX, ev.clientY); } catch { /* ignore */ }
      s.taps.push({ x: pt ? pt.x : 200, y: pt ? pt.y : 413, at: v });
      if (s.taps.length > 4) s.taps.shift();
    }

    function ensureStyle(ctx) {
      ctx.effect(() => {
        if (document.getElementById(STYLE_ID)) return () => {};
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
        try { document.documentElement.dataset.dshAqAssistantBubble = assistantBubbleOn() ? 'on' : 'off'; } catch { /* ignore */ }
        return () => style.remove();
      }, 'dsh-wallpaper: style');
    }

    /** 建一块 video。正面 / 背面两处共用，别各写一遍属性。 */
    function newVideo(cls) {
      const v = document.createElement('video');
      if (cls) v.className = cls;
      v.muted = true;
      v.loop = true;
      v.autoplay = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.setAttribute('playsinline', '');
      v.setAttribute('muted', '');
      return v;
    }

    /**
     * 层内顺序必须固定：正面 video → 背面 video → scrim → veil → dip。
     * 这五个都没有 z-index，**谁在后面谁画在上面**，所以顺序就是层叠：
     *   - videoB 排到 scrim 之后 → 它当正面时压暗盖不上它（画面比平时亮一档）；
     *   - veil 缺了 → 底部那道渐变没了，画面下缘发飘。
     * HMR / 插件重载复用旧层时，先把缺的元素补齐，再按这个顺序归一化一遍。
     */
    function normalizeLayerOrder(veilEl) {
      // 翻资料场景的 canvas 也要算在内：它排在 video 之后、scrim 之前。
      // 不认它的话，复用旧层时前面五个会被 append 到末尾，canvas 反而跑到视频前面（画什么都看不见）。
      const tossCv = layerEl.querySelector('canvas.dsh-wp-toss');
      const phoneCv = layerEl.querySelector('canvas.dsh-wp-phone-screen');
      const moodCv = layerEl.querySelector('canvas.dsh-wp-phone-mood');
      const noteCv = layerEl.querySelector('canvas.dsh-wp-note');
      const todoCv = layerEl.querySelector('canvas.dsh-wp-todo');
      const ideaEl = layerEl.querySelector('.aq-ideas');
      // 手机屏幕画布、照脸变色画布、看盘时的脸上屏幕光在 scrim 之前，跟视频一起被压暗。
      // 玻璃待办小票放在 scrim 之上、veil 之下：浅色主题的 scrim 是白色，放在下面会被洗淡；
      // 它的不透明度/模糊仍由 setVideo 同步，保持“贴在玻璃里”的感觉。
      // 玻璃留言（雾）和灵感荧光字在最上面，不被压暗。
      const want = [videoEl, videoB, ...(tossCv ? [tossCv] : []), ...(phoneCv ? [phoneCv] : []), ...(moodCv ? [moodCv] : []), ...(phoneGlow ? [phoneGlow] : []), scrimEl, ...(todoCv ? [todoCv] : []), veilEl, dipEl, ...(noteCv ? [noteCv] : []), ...(ideaEl ? [ideaEl] : [])];
      const now = [...layerEl.children].filter((el) => want.includes(el));
      if (now.length !== want.length || now.some((el, i) => el !== want[i])) layerEl.append(...want);
    }

    function ensureBack() {
      if (videoB && videoB.isConnected) return videoB;
      videoB = newVideo('dsh-wp-back');
      videoB.style.opacity = '0';
      // 插在正面视频后面，不是 append 到末尾——append 会把它排到 scrim 之后，
      // 等它换到正面时那一层压暗就盖不到它了。
      if (layerEl) {
        const anchor = videoEl && videoEl.parentNode === layerEl ? videoEl.nextSibling : null;
        layerEl.insertBefore(videoB, anchor);
      }
      return videoB;
    }

    /** 浅色版素材的底色：统一用这个极淡的冷灰蓝，垫底层、视频底、转场幕全跟着走 */
    const LIGHT_TINT = '#F3F6FA';
    const DARK_TINT = '#05060a';

    const DEFAULT_DIM = 0.35;
    const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(Number(v)) ? Number(v) : DEFAULT_DIM));
    // 统一滑杆语义：0 = 原片，0.35 = 推荐平衡档，1 = 全遮住。
    // 浅色主题在推荐档前按 0.35 倍给白纱（默认 35% → 约 12%），超过推荐档后加速到 1（全遮白）。
    function scrimOpacityFor(light, dim) {
      const e = clamp01(dim);
      if (!light) return e;
      if (e <= DEFAULT_DIM) return e * 0.35;
      return DEFAULT_DIM * 0.35 + (e - DEFAULT_DIM) / (1 - DEFAULT_DIM) * (1 - DEFAULT_DIM * 0.35);
    }
    function veilScale(dim) { return Math.min(1, clamp01(dim) / DEFAULT_DIM); }

    function applyLayerTint(light, dim) {
      try {
        const c = light ? LIGHT_TINT : DARK_TINT;
        const k = veilScale(dim == null ? DEFAULT_DIM : dim);
        if (layerEl) layerEl.style.background = c;
        for (const v of bothVideos()) v.style.background = c;
        if (dipEl) dipEl.style.background = c;
        // 浅色主题不再盖 30% 黑纱：scrim 换成同色浅帘，左侧加白色渐变保护正文；深色保持原来黑纱。
        if (scrimEl) scrimEl.style.background = light ? LIGHT_TINT : '#000';
        const veil = layerEl?.querySelector?.('.dsh-wp-veil');
        if (veil) {
          veil.style.background = light
            ? `linear-gradient(90deg, rgba(243,246,250,${(.78 * k).toFixed(3)}) 0%, rgba(243,246,250,${(.38 * k).toFixed(3)}) 30%, rgba(243,246,250,0) 58%)`
            : `linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,${(.35 * k).toFixed(3)}) 100%)`;
        }
      } catch { /* 底色失败不影响播放 */ }
    }

    function ensureLayer() {
      if (layerEl && layerEl.isConnected) { ensureBack(); return layerEl; }

      // 先收编页面上已有的那一层。客户端半身被 HMR / 插件重载时会再跑一遍
      // apply()，如果不复用旧层，就会叠出第二个 <video>：新层在 DOM 里排前面、
      // 旧层盖在上面继续放老视频，切壁纸像"没生效"。
      const existing = Array.from(document.querySelectorAll(`#${LAYER_ID}`));
      const reuse = existing.shift();
      for (const stale of existing) stale.remove();
      if (reuse) {
        layerEl = reuse;
        // 优先认打过标记的正面 video：开屏 v3 会往这一层里插一段自己的底片，
        // 只按「不是 back」取，极端情况下会取到那一段。
        videoEl = reuse.querySelector('video.dsh-wp-main') || reuse.querySelector('video:not(.dsh-wp-back)') || null;
        videoB = reuse.querySelector('video.dsh-wp-back') || null;
        scrimEl = reuse.querySelector('.dsh-wp-scrim') || document.createElement('div');
        scrimEl.className = 'dsh-wp-scrim';
        dipEl = reuse.querySelector('.dsh-wp-dip') || document.createElement('div');
        dipEl.className = 'dsh-wp-dip';
        let veilEl = reuse.querySelector('.dsh-wp-veil');
        if (!veilEl) { veilEl = document.createElement('div'); veilEl.className = 'dsh-wp-veil'; }
        if (!videoEl) videoEl = newVideo('dsh-wp-main');
        else if (!videoEl.classList.contains('dsh-wp-main')) videoEl.classList.add('dsh-wp-main');
        if (!videoB) videoB = newVideo('dsh-wp-back');
        normalizeLayerOrder(veilEl);
        frontEl = videoEl;
        shownEl = videoEl;
        return layerEl;
      }

      layerEl = document.createElement('div');
      layerEl.id = LAYER_ID;
      layerEl.setAttribute('aria-hidden', 'true');

      videoEl = newVideo('dsh-wp-main');
      videoB = newVideo('dsh-wp-back');
      videoB.style.opacity = '0';

      scrimEl = document.createElement('div');
      scrimEl.className = 'dsh-wp-scrim';

      const veil = document.createElement('div');
      veil.className = 'dsh-wp-veil';

      dipEl = document.createElement('div');
      dipEl.className = 'dsh-wp-dip';

      // 顺序就是层叠顺序，别改：见 normalizeLayerOrder 的注释
      layerEl.append(videoEl, videoB, scrimEl, veil, dipEl);
      frontEl = videoEl;
      shownEl = videoEl;
      document.body.insertBefore(layerEl, document.body.firstChild);

      // 只要视频有画面（哪怕因为自动播放策略停在第一帧），就把外壳变透明；
      // 挂错/404 时保持界面不动，不会出现"透明但没壁纸"的空壳。
      const maybeChrome = () => {
        if (!current || current.chrome === false || !layerEl || layerEl.hidden) return;
        const v = frontVideo();
        if ((v && v.readyState >= 2) || videoEl.readyState >= 2) setChrome(true);
      };
      videoEl.addEventListener('playing', maybeChrome);
      videoEl.addEventListener('loadeddata', maybeChrome);
      videoEl.addEventListener('canplay', maybeChrome);
      videoEl.addEventListener('error', () => setChrome(false));
      return layerEl;
    }

    /** 当前主题下的半透明外壳配色：0 = 原片（几乎全透），0.35 = 推荐档，1 = 全遮住（最厚）。 */
    function chromePalette(dim) {
      const dark = !!document.body?.hasAttribute('data-ds-dark-theme');
      const e = clamp01(dim == null ? DEFAULT_DIM : dim);
      const raw = [0.05, 0.07, 0.10];
      const mid = dark ? [0.62, 0.72, 0.78] : [0.40, 0.46, 0.56];
      const max = dark ? [0.86, 0.90, 0.94] : [0.76, 0.82, 0.88];
      const mix = (a, b, t) => a + (b - a) * t;
      const vals = e <= DEFAULT_DIM
        ? raw.map((v, i) => mix(v, mid[i], e / DEFAULT_DIM))
        : mid.map((v, i) => mix(v, max[i], (e - DEFAULT_DIM) / (1 - DEFAULT_DIM)));
      const rgb = dark ? '10, 11, 14' : '255, 255, 255';
      return { sidebar: `rgba(${rgb}, ${vals[0].toFixed(3)})`, l1: `rgba(${rgb}, ${vals[1].toFixed(3)})`, l2: `rgba(${rgb}, ${vals[2].toFixed(3)})` };
    }

    /** 把透明外壳应用到 html/body（只改底色，不改文字色 token）。 */
    function applyChrome() {
      const targets = [document.documentElement, document.body].filter(Boolean);
      const pal = chromePalette(current?.dim);
      // 注意：--dsw-specific-sidebar-fill 也被 Windows 标题栏的整个 .frame 背景使用，不能设成高不透明，
      // 否则整张壁纸都会被它盖住发雾。这里维持原来的半透明外壳值，左侧栏单独用 CSS 固定底（见 CSS 里的 sidebarCol 规则）。
      for (const el of targets) {
        el.style.setProperty('--dsw-alias-bg-base', 'transparent', 'important');
        el.style.setProperty('--dsw-specific-sidebar-fill', pal.sidebar, 'important');
        el.style.setProperty('--dsw-alias-bg-layer-1', pal.l1, 'important');
        el.style.setProperty('--dsw-alias-bg-layer-2', pal.l2, 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
        el.style.setProperty('background-image', 'none', 'important');
      }
      // 深色模式下纸片一起压暗：不然白纸从消息区的浅色字后面过时，字会看不清
      try { toss?.setDark(!!document.body?.hasAttribute('data-ds-dark-theme')); } catch { /* ignore */ }
    }

    let themeObserver = null;

    /** 恢复 DSH 自己的外壳底色（插件关闭/卸载/素材加载失败时用；不依赖 chromeOn 当前值）。 */
    function restoreChrome() {
      chromeOn = false;
      try { delete document.documentElement.dataset.dshWallpaper; } catch { /* ignore */ }
      try { themeObserver?.disconnect(); themeObserver = null; } catch { /* ignore */ }
      const targets = [document.documentElement, document.body].filter(Boolean);
      for (const el of targets) {
        el.style.removeProperty('--dsw-alias-bg-base');
        el.style.removeProperty('--dsw-specific-sidebar-fill');
        el.style.removeProperty('--dsw-alias-bg-layer-1');
        el.style.removeProperty('--dsw-alias-bg-layer-2');
        el.style.removeProperty('background-color');
        el.style.removeProperty('background-image');
      }
    }

    /** 外壳底色透明化：改 token + 兜底把 html/body 底色去掉；跟随主题切换重算。 */
    function setChrome(on) {
      if (chromeOn === on) return;
      chromeOn = on;
      if (on) {
        applyChrome();
        document.documentElement.dataset.dshWallpaper = 'on';
        if (!themeObserver && document.body) {
          themeObserver = new MutationObserver(() => { if (chromeOn) applyChrome(); });
          themeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class'] });
        }
      } else {
        restoreChrome();
      }
    }

    /** 页面上只允许存在一层壁纸；多出来的（HMR 重载留下的）直接摘掉。 */
    function pruneDuplicateLayers() {
      const all = Array.from(document.querySelectorAll(`#${LAYER_ID}`));
      for (const el of all) {
        if (el !== layerEl) el.remove();
      }
    }

    let segPoll = null;
    let segSwitch = 0;   // 每切一次片段 +1；旧的 reveal / 清理超时发现自己过期就直接作废
    let segPhase = 'idle';
    let segAt = 0;
    let segEndedBound = false;
    let segSuffix = '';
    let segRetryTimer = 0, segRetryAttempt = 0, segFallbackReason = '';

    /** 当前目标层（可能是还在加载的新片段；ended 监听认它）。 */
    function frontVideo() {
      if (!frontEl || !frontEl.isConnected) frontEl = videoEl;
      return frontEl;
    }
    /** 当前真正有画面的那一层：状态刷新/改透明度时认它，别把还在加载的新片段当成可见层。 */
    function shownVideo() {
      if (!shownEl || !shownEl.isConnected) shownEl = videoEl || frontVideo();
      return shownEl;
    }

    function bothVideos() {
      return [videoEl, ensureBack()].filter((v) => v && v.isConnected);
    }

    /* ── 翻资料场景（toss-scene.js 原样内嵌；母本在 05-工具/toss-scene/）──────
     * 包一层 IIFE，免得它的 TOSS_DEFAULTS / TOSS_ASSETS / createTossScene
     * 和壁纸半身的命名空间撞上。场景内容一行没改。
     */
    const TossScene = (function () {
/* ============================================================
 * 大肥鱼 · 翻资料场景  toss-scene.js  v1
 * ------------------------------------------------------------
 * 她离开、长时间干活时，从屏幕右边往"玻璃后面"扔纸、书、纸团。
 * 画在壁纸层里（#dsh-wallpaper-layer，插在 .dsh-wp-scrim 前面），
 * 所以会和她的视频一起被 scrim 压暗。
 *
 * 用法（见 交接说明.md）：
 *   const toss = createTossScene({ layerEl, beforeEl: scrimEl, assetBase: '…/toss/' });
 *   toss.setAway(true/false)      // 她离开 / 回来
 *   toss.feedChunk(streamChunk)   // agent/assistant-stream 的 StreamChunk
 *   toss.notify('tool-error')     // 工具报错（来自 tool/result）
 *   toss.setVideo({opacity, blur}) toss.setDark(bool)  toss.destroy()
 * ============================================================ */

const TOSS_DEFAULTS = {
  // 手感（对比页里 Jey 调好的参数）
  size: 2.8, g: 1200, sq: 1.25, hit: 3, sway: 140, glass: 0.05, alpha: 1,
  seg: 8, bend: 1.3, twist: 0.95, fps: 30,
  ballTumble: true,     // 纸团飞行时在三张图之间轮换，看起来像在空中翻滚；觉得跳就关掉
  // 性能
  maxPages: 8,          // 同屏纸张上限，超出时最早那张先掉出界面
  maxItems: 30,
  maxDpr: 1,            // 画布像素比上限
  // 触发：只在长任务里出现
  busyThreshold: 24,    // 忙碌值达到多少才开演
  thinkWeight: 1,       // 她离开期间，每思考 1 秒 +1
  toolWeight: 3,        // 每次工具调用 +3
  toolTimeWeight: 0.5,  // 工具运行期间（等结果的时候）每秒 +0.5
  // 节奏：队列里一件之后多久扔下一件；连发概率；同屏/队列上限
  fireGap: [0.8, 2.0],   // 普通间隔（秒）
  burstChance: 0.4,      // 走连发间隔的概率
  burstGap: [0.16, 0.36],// 连发间隔（秒）
  ballGap: [1.5, 3.2],   // 纯思考时两个纸团之间（秒）
  queueMax: 10,          // 队列最多排几件（工具调用带来的）
  cooldownMs: 10 * 60 * 1000,  // 演完一次后多久内不再演
  eggChance: 0.03,      // 饭碗彩蛋概率（每次扔东西时）
  darkBrightness: 0.85, // 深色模式下额外压暗，1 = 不压
  syncBlur: true,       // 跟随壁纸模糊。全屏画布每帧过 blur 滤镜很贵，卡的话先关掉它
  // 工具名 → 扔什么（按顺序匹配，都不中就扔文件页）
  toolMap: [
    [/^(read|ops_inspect_local_file)/i, 'page'],
    [/(grep|glob|search|fetch)/i, 'book'],
    [/(bash|run_code|exec)/i, 'scroll'],
  ],
};

/** 用户改过的参数存在本机（localStorage），刷新 / 重启后还在。toolMap 不存：里面是正则，JSON 存不了 */
const TOSS_CFG_KEY = 'dsh-toss:config:v1';
function tossSavedConfig() {
  try { const j = JSON.parse(localStorage.getItem(TOSS_CFG_KEY) || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return {}; }
}
function tossPickConfig(o) {
  const r = {};
  for (const k of Object.keys(TOSS_DEFAULTS)) if (k !== 'toolMap' && o && k in o) r[k] = o[k];
  return r;
}
function tossSaveConfig(patch) {
  try { localStorage.setItem(TOSS_CFG_KEY, JSON.stringify(Object.assign(tossSavedConfig(), tossPickConfig(patch)))); } catch { /* 存不了就只在这次打开里算 */ }
}

const TOSS_ASSETS = [
  'inv0', 'inv1', 'inv2', 'inv3', 'inv4', 'bp0', 'bp1', 'bp2', 'rp0', 'rp1', 'rp2', 'rp3', 'rp4', 'rp5', 'rp6',
  'b_inv0', 'b_inv1', 'b_inv2', 'b_inv3', 'b_inv4', 'b_bp0', 'b_bp1', 'b_bp2', 'b_rp0', 'b_rp1', 'b_rp2', 'b_rp3', 'b_rp4', 'b_rp5', 'b_rp6',
  // 0.54.0 新加的 8 对梗纸（正面 + 背面）
  'sign0', 'ticket0', 'receipt0', 'secret0', 'tier0', 'wish0', 'card0', 'essay0',
  'b_sign0', 'b_ticket0', 'b_receipt0', 'b_secret0', 'b_tier0', 'b_wish0', 'b_card0', 'b_essay0',
  'bk0', 'bk1', 'bk2', 'bk20', 'bk21', 'bk22', 'ball0', 'ball1', 'ball2', 'bowl',
];

function createTossScene(opts) {
  // 优先级：TOSS_DEFAULTS < 本机存档 < 构造时显式传的 config
  const P = Object.assign({}, TOSS_DEFAULTS, tossPickConfig(tossSavedConfig()), opts.config || {});
  createTossScene.live = (createTossScene.live || 0) + 1;   // 排查用：当前活着的场景实例数，正常应该一直是 1
  const layerEl = opts.layerEl;
  const base = opts.assetBase || '';
  const onStart = opts.onStart || (() => {});   // 开演时回调（可让气泡鱼嘟囔一句）
  const onEnd = opts.onEnd || (() => {});

  /* ---------- canvas ---------- */
  const cv = document.createElement('canvas');
  cv.className = 'dsh-wp-toss';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  layerEl.insertBefore(cv, opts.beforeEl || null);
  const c = cv.getContext('2d');
  const H = 500;              // 逻辑高度固定 500，宽度随窗口比例
  let W = 800, K = 1;         // K = 设备像素 / 逻辑单位
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, P.maxDpr);
    const w = window.innerWidth, h = window.innerHeight;
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    K = cv.height / H;
    W = cv.width / K;
    drawAcc = 1;
  }

  /* ---------- assets ---------- */
  const IMG = {};
  const POOL = {
    inv: ['inv0', 'inv1', 'inv2', 'inv3', 'inv4', 'sign0', 'ticket0', 'receipt0'],
    bp: ['bp0', 'bp1', 'bp2'],   // 蓝图/卷轴；tier0 只留在 rp 普通池（0.58.1：卷轴池去掉 tier0，避免排行榜刷屏）
    rp: ['rp0', 'rp1', 'rp2', 'rp3', 'secret0', 'tier0', 'wish0'],
  };
  const BOOKS = [['bk0', 'bk1', 'bk2', 'bk1'], ['bk20', 'bk21', 'bk2', 'bk21']];
  const BALLS = ['ball0', 'ball1', 'ball2'];
  let ready = false;
  Promise.all(TOSS_ASSETS.map(n => new Promise(r => {
    const im = new Image();
    im.onload = () => { IMG[n] = im; r(); };
    im.onerror = () => r();
    im.src = base + n + '.webp';
  }))).then(() => { ready = true; });

  /* ---------- utils ---------- */
  const rnd = Math.random, lerp = (a, b, t) => a + (b - a) * t;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const eBack = t => { const k = 1.7; return 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; };
  function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function spr(im, k) { if (im) c.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k); }

  /* ---------- paper mesh (贴图网格) ---------- */
  function makePaper(g, seed, big) {
    const R = rng(seed), L = POOL[g];
    // 稀有页都从 rp 页里抽：rp4 黄色便签 8%，rp5 主人的高中手稿 6%，rp6 主人的 GPT 涂鸦 6%。
    let name;
    if (g === 'rp') {
      const roll = R();
      if (roll < 0.08) name = 'rp4';
      else if (roll < 0.14) name = 'rp5';
      else if (roll < 0.20) name = 'rp6';
      else if (roll < 0.25) name = 'card0';    // 5%：小克的回信
      else if (roll < 0.30) name = 'essay0';   // 5%：小猫的检讨书
      else name = L[R() * L.length | 0];
    } else {
      name = L[R() * L.length | 0];
    }
    const im = IMG[name];
    if (!im) return null;
    const side = (g === 'rp' ? 66 : 60) * (0.92 + R() * 0.16) * (big ? 1.3 : 1), k = side / Math.max(im.width, im.height);
    return { pw: im.width * k, ph: im.height * k, img: im, bimg: IMG['b_' + name] || im };
  }
  function tri(x, im, s0, s1, s2, d0, d1, d2, ex) {
    const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
    const g = p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * ex, p[1] + dy / l * ex]; };
    const e0 = g(d0), e1 = g(d1), e2 = g(d2);
    const du1 = s1[0] - s0[0], dv1 = s1[1] - s0[1], du2 = s2[0] - s0[0], dv2 = s2[1] - s0[1];
    const dx1 = d1[0] - d0[0], dy1 = d1[1] - d0[1], dx2 = d2[0] - d0[0], dy2 = d2[1] - d0[1];
    const det = du1 * dv2 - du2 * dv1; if (Math.abs(det) < 1e-9) return;
    const a = (dx1 * dv2 - dx2 * dv1) / det, b = (dy1 * dv2 - dy2 * dv1) / det, cc = (dx2 * du1 - dx1 * du2) / det, d = (dy2 * du1 - dy1 * du2) / det;
    if (Math.abs(a * d - b * cc) < 1e-7) return;
    x.save(); x.beginPath(); x.moveTo(e0[0], e0[1]); x.lineTo(e1[0], e1[1]); x.lineTo(e2[0], e2[1]); x.closePath(); x.clip();
    x.transform(a, b, cc, d, d0[0] - a * s0[0] - cc * s0[1], d0[1] - b * s0[0] - d * s0[1]);
    const x0 = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0]) - 2)), y0 = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1]) - 2));
    const x1 = Math.min(im.width, Math.ceil(Math.max(s0[0], s1[0], s2[0]) + 2)), y1 = Math.min(im.height, Math.ceil(Math.max(s0[1], s1[1], s2[1]) + 2));
    if (x1 > x0 && y1 > y0) x.drawImage(im, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    x.restore();
  }
  const F = 260, LX = -0.35, LY = -0.55, LZ = -0.76;
  function paperT(it) {
    const w = it.pw, h = it.ph, k = Math.abs(it.bend) < 1e-3 ? 0 : it.bend / (w * 0.5), tw = it.twist, cr = it.corner || 0;
    const cx = Math.cos(it.rx), sx = Math.sin(it.rx), cy = Math.cos(it.ry), sy = Math.sin(it.ry), cz = Math.cos(it.rz), sz = Math.sin(it.rz);
    return (u, v) => {
      let X = u, Z = 0; if (k) { const th = u * k; X = Math.sin(th) / k; Z = (1 - Math.cos(th)) / k; }
      const a = tw * (v / h), ca = Math.cos(a), sa = Math.sin(a);
      const x = X * ca - Z * sa; let z = X * sa + Z * ca; const y = v;
      if (cr) { const cu = Math.max(0, u / w * 2), cvv = Math.max(0, -v / h * 2); z -= cr * h * 0.45 * (cu * cvv) ** 2; }
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
      const x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
      const s = F / (F + z2);
      return [x3 * s, y3 * s, z2, x3, y3];
    };
  }
  function meshDraw(x, it, n) {
    const w = it.pw, h = it.ph, m = Math.max(1, Math.round(n * h / w / 1.6)), T = paperT(it), N = n + 1;
    const V = [], UV = [], iw = it.img.width, ih = it.img.height;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { V.push(T(-w / 2 + w * i / n, -h / 2 + h * j / m)); UV.push([iw * i / n, ih * j / m]); }
    const Q = [];
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const ia = j * N + i, ib = ia + 1, id = ia + N, ie = id + 1, a = V[ia], b = V[ib], d = V[id], e = V[ie];
      const ux = b[3] - a[3], uy = b[4] - a[4], uz = b[2] - a[2], vx = d[3] - a[3], vy = d[4] - a[4], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1;
      const fr = nz > 0, sg = fr ? -1 : 1, lam = Math.max(0, sg * (nx * LX + ny * LY + nz * LZ) / L);
      Q.push({ p: [a, b, e, d], u: [UV[ia], UV[ib], UV[ie], UV[id]], z: a[2] + b[2] + d[2] + e[2], fr, sh: Math.min(1, lam / 0.75) });
    }
    Q.sort((p, q) => q.z - p.z);
    const M = x.getTransform(), ex = 0.9 / (Math.hypot(M.a, M.b) || 1);
    for (const q of Q) {
      const im = q.fr ? it.img : it.bimg;
      const [a, b, e, d] = q.p, [ua, ub, ue, ud] = q.u;
      tri(x, im, ua, ub, ue, a, b, e, ex); tri(x, im, ua, ue, ud, a, e, d, ex);
      const dk = (1 - q.sh) * 0.55 + (q.fr ? 0 : 0.08);
      if (dk > 0.02) {
        x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(62,72,104,${dk})`;
        x.beginPath(); for (const v of q.p) x.lineTo(v[0], v[1]); x.closePath(); x.fill();
        x.globalCompositeOperation = 'source-over';
      }
    }
  }
  const SCR = document.createElement('canvas'), SX = SCR.getContext('2d');
  function blitPaper(it, s, a) {
    const ts = K * s, S = Math.ceil(Math.hypot(it.pw, it.ph) * 1.7 * ts) + 4;
    // 按屏幕上的实际大小和弯曲程度挑段数：远处的小纸、贴平在玻璃上的纸不需要那么多面片
    const px = Math.max(it.pw, it.ph) * ts;
    const flat = Math.abs(it.bend) < 0.05 && Math.abs(it.twist) < 0.05 && (it.corner || 0) < 0.03;
    const n = flat ? 2 : px < 140 ? Math.min(P.seg, 4) : px < 260 ? Math.min(P.seg, 6) : P.seg;
    // 贴在玻璃上的纸一动不动，网格是纯浪费：按"外观签名"缓存到自己的小画布，变了才重算。
    // 会动的纸（飞 / 落）签名每帧都变，照旧实时算，不受影响。
    const sig = n + '|' + S + '|' + it.pw + '|' + it.ph + '|' + it.bend + '|' + it.twist + '|' + (it.corner || 0) +
      '|' + it.rx + '|' + it.ry + '|' + it.rz;
    let cache = it._sp;
    if (!cache || cache.sig !== sig || cache.cv.width !== S) {
      if (!cache) cache = it._sp = { cv: document.createElement('canvas'), sig: '' };
      cache.cv.width = S; cache.cv.height = S;
      const sc2 = cache.cv.getContext('2d');
      sc2.setTransform(ts, 0, 0, ts, S / 2, S / 2);
      meshDraw(sc2, it, n);
      cache.sig = sig;
    }
    c.globalAlpha = a; c.drawImage(cache.cv, 0, 0, S, S, -S / 2 / K, -S / 2 / K, S / K, S / K);
  }

  /* ---------- world ---------- */
  let items = [], rip = [], shake = 0, hand = null;

  function spec(kind, o = {}) {
    const s = { kind, seed: rnd() * 1e9 | 0, x0: W + 50 * P.size, y0: o.y0 ?? (130 + rnd() * 200), vx: -(330 + rnd() * 230), vy: -(240 + rnd() * 260), vr: (rnd() - 0.5) * 9, rot0: rnd() * 6, z0: 0.22 + rnd() * 0.38, glass: o.glass ?? (rnd() < P.glass), xt: W * (0.29 + rnd() * 0.41), delay: o.delay || 0 };
    if (kind === 'page') {
      const pp = makePaper(o.pt || ['inv', 'inv', 'inv', 'rp'][rnd() * 4 | 0], s.seed, o.big);
      if (!pp) return null;
      Object.assign(s, pp);
      s.rx0 = (rnd() - 0.5) * 1.2; s.ry0 = (rnd() - 0.5) * 1.2; s.wx = (rnd() - 0.5) * 7; s.wy = (rnd() - 0.5) * 6; s.wz = (rnd() - 0.5) * 5; s.bb = (rnd() - 0.5) * 1.2;
    }
    if (kind === 'ball') { s.vx *= 0.8; s.bi = rnd() * 3 | 0; }
    s.bset = rnd() < 0.5 ? 0 : 1;
    if (kind === 'err') { s.kind = 'book'; s.hard = true; s.glass = true; s.vx = -760; s.vy = -170; s.vr = 15; s.xt = W * (0.45 + rnd() * 0.15); s.z0 = 0.3; }
    if (kind === 'bowl') { s.glass = false; s.vx = -520; s.vy = -440; s.vr = 0; s.rot0 = 0; s.y0 = 220 + rnd() * 80; s.z0 = 0.75; }
    s.T = (s.x0 - s.xt) / Math.abs(s.vx) * 1.15;
    return s;
  }
  function spawn(s) {
    if (!s) return;
    const it = Object.assign({}, s, { x: s.x0, y: s.y0, z: s.z0, t: 0, rot: s.rot0, flap: 0, fp: 0, sq: 0, sv: 0, hold: 0, tr: [], st: 'fly', back: null });
    if (s.kind === 'page') Object.assign(it, { rx: s.rx0, ry: s.ry0, rz: s.rot0, bend: s.bb * P.bend, bv: 0, twist: 0, tv: 0, corner: 0, cv: 0 });
    if (s.glass) it.vz = (1 - s.z0) / Math.max(0.35, s.T);
    if (it.kind === 'bowl') it.vr = 6.283 / (Math.abs(s.vy) / P.g);
    items.push(it);
    if (items.length > P.maxItems) items.shift();
    if (s.kind === 'page') {
      const ps = items.filter(i => i.kind === 'page' && i.st !== 'fall' && i.back == null);
      if (ps.length > P.maxPages) ps[0].back = 0;
    }
    wake();
  }
  function fire(kind) {
    if (!ready) return;
    if (kind !== 'bowl' && rnd() < P.eggChance && !hand) kind = 'bowl';
    if (kind === 'bowl' && (hand || !IMG.bowl)) kind = 'book';
    if (kind === 'scroll') {
      const n = 1 + (rnd() * 2 | 0), y = 140 + rnd() * 140;
      for (let i = 0; i < n; i++) { const s = spec('page', { delay: i * 0.12, y0: y + i * 40, pt: 'bp', big: 1 }); if (!s) continue; s.vx *= 0.85; s.wx *= 0.6; s.wy *= 0.6; s.T = (s.x0 - s.xt) / Math.abs(s.vx) * 1.15; spawn(s); }
    } else if (kind === 'page') {
      const n = 3 + (rnd() * 3 | 0), y = 120 + rnd() * 160, vx = -(380 + rnd() * 200), vy = -(220 + rnd() * 220);
      for (let i = 0; i < n; i++) { const s = spec('page', { delay: i * 0.05 + rnd() * 0.03, y0: y + (rnd() - 0.5) * 60 }); if (!s) continue; s.vx = vx * (0.75 + rnd() * 0.5); s.vy = vy + (rnd() - 0.5) * 220; s.T = (s.x0 - s.xt) / Math.abs(s.vx) * 1.15; spawn(s); }
    } else spawn(spec(kind));
  }
  function impact(it) {
    const hard = !!it.hard; it.z = 1; it.rot = wrap(it.rot);
    it.hold = P.hit / 60 * (hard ? 2.6 : 1); it.sq = hard ? 0.55 : (it.kind === 'ball' ? 0.45 : 0.3); it.sv = 0;
    rip.push({ x: it.x, y: it.y, t: 0, m: (hard ? 95 : 60) * P.size / 2.2 });
    if (hard) { shake = 0.28; if (it.kind === 'book') it.slam = 0.55; }
    if (it.kind === 'page') {
      it.st = 'stuck'; it.tilt = (rnd() - 0.5) * 0.5; it.stk = 1; it.ss = 0.35 + rnd() * 0.4; it.sp = 45 + rnd() * 50; it.vx = 0; it.vy = 0;
      it.rx = wrap(it.rx); it.ry = wrap(it.ry); it.rz = wrap(it.rz); it.ryT = Math.abs(it.ry) > Math.PI / 2 ? Math.sign(it.ry) * Math.PI : 0;
      it.bv = -it.bend * 22; it.sq = 0;
    } else { it.st = 'bounce'; it.vx *= 0.3; it.vy = -(90 + rnd() * 90) * (hard ? 1.5 : 1); it.vr *= -0.5; }
  }
  function stepItem(it, dt) {
    if (it.back != null && it.st !== 'held') { it.back -= dt; if (it.back <= 0) { it.back = null; it.hold = 0; it.st = 'fall'; if (it.vy < 0) it.vy *= 0.3; if (!it.vr) it.vr = (rnd() - 0.5) * 3; } }
    if (it.hold > 0) { it.hold -= dt; return; }
    it.t += dt; if (it.slam > 0) it.slam -= dt;
    it.sv += (-260 * it.sq - 14 * it.sv) * dt; it.sq += it.sv * dt;
    const g = P.g, pg = it.kind === 'page';
    switch (it.st) {
      case 'fly': {
        it.vy += g * (pg ? 0.5 : 1) * dt;
        it.vx *= Math.exp(-(pg ? 0.9 : it.kind === 'ball' ? 0.35 : 0.22) * dt);
        it.x += it.vx * dt; it.y += it.vy * dt;
        if (pg) { it.rx += it.wx * dt; it.ry += it.wy * dt; it.rz += it.wz * dt; } else it.rot += it.vr * dt;
        it.flap += dt * (5 + Math.hypot(it.vx, it.vy) / 120);
        if (it.kind === 'bowl') { if (it.vy >= 0 && !hand) { it.st = 'held'; it.hold = 0.22; it.vx = 0; it.vy = 0; it.rot = 0; hand = { ph: 'reach', t: 0, b: it, x: W + 400, y: it.y, g: 0, st: 0, s: 0 }; } break; }
        if (it.glass) { it.z = Math.min(1, it.z + it.vz * dt); if (it.z >= 1) { impact(it); break; } }
        if (pg && it.vy > 0) { it.st = 'flut'; it.dx = it.vx; it.fp = 0; it.rx = wrap(it.rx); it.rz = wrap(it.rz); }
        break;
      }
      case 'flut': {
        it.fp += dt * 2.7; it.dx *= Math.exp(-1.2 * dt);
        it.vx = it.dx + P.sway * 2.7 * Math.cos(it.fp); it.x += it.vx * dt;
        const tv = 40 + 120 * Math.cos(it.fp) ** 2;
        it.vy += (tv - it.vy) * Math.min(1, dt * 3); it.y += it.vy * dt;
        const e = Math.min(1, dt * 5);
        it.rz += (0.5 * Math.sin(it.fp) - it.rz) * e; it.rx += (0.6 * Math.cos(it.fp) - it.rx) * e; it.ry += it.wy * 0.3 * dt;
        if (it.glass) { it.z = Math.min(1, it.z + it.vz * dt); if (it.z >= 1) impact(it); }
        break;
      }
      case 'bounce':
        it.vy += g * dt; it.vx *= Math.exp(-0.4 * dt); it.x += it.vx * dt; it.y += it.vy * dt; it.rot += it.vr * dt;
        it.z = Math.max(it.z0 * 0.8, it.z - 1.3 * dt); it.flap += dt * 6; break;
      case 'stuck': {
        const e = Math.min(1, dt * 14);
        it.rx += -it.rx * e; it.ry += (it.ryT - it.ry) * e; it.rz += (it.tilt - it.rz) * Math.min(1, dt * 8);
        it.ss -= dt;
        if (it.stk) { if (it.ss <= 0) { it.stk = 0; it.ss = it.sl = 0.16 + rnd() * 0.22; } }
        else { const p = 1 - it.ss / it.sl; it.y += it.sp * Math.sin(Math.PI * Math.min(1, p)) * 1.6 * dt; if (it.ss <= 0) { it.stk = 1; it.ss = 0.25 + rnd() * 0.55; it.sp *= 1.25; } }
        break;
      }
      case 'fall':
        it.vy += g * 1.5 * dt; it.y += it.vy * dt; it.x += it.vx * dt * 0.5;
        if (pg) { it.rx += it.wx * 0.4 * dt; it.ry += it.wy * 0.4 * dt; it.rz += it.wz * 0.3 * dt; } else it.rot += it.vr * dt * 0.5;
        break;
    }
    if (pg) {
      const v = Math.hypot(it.vx, it.vy); let bt, tt;
      if (it.st === 'stuck') { bt = 0; tt = 0; }
      else if (it.st === 'flut') { bt = (it.bb * 0.4 + 0.7 * Math.sin(it.fp * 2 + 1)) * P.bend; tt = 0.8 * Math.cos(it.fp) * P.twist; }
      else { bt = (it.bb + Math.min(1.2, v / 700) * (it.bb < 0 ? -1 : 1) + 0.35 * Math.sin(it.t * 9)) * P.bend; tt = 0.6 * Math.sin(it.t * 6 + it.seed % 7) * P.twist; }
      it.bv += (-(it.bend - bt) * 110 - it.bv * 9) * dt; it.bend += it.bv * dt;
      it.tv += (-(it.twist - tt) * 80 - it.tv * 8) * dt; it.twist += it.tv * dt;
      const ct = it.st === 'stuck' ? (it.stk ? 0.08 : 0.35) : 0;
      it.cv += (-(it.corner - ct) * 120 - it.cv * 10) * dt; it.corner += it.cv * dt;
    }
    it.tr.push(it.x, it.y); if (it.tr.length > 12) it.tr.splice(0, 2);
  }
  function stepHand(dt) {
    const h = hand; if (!h) return;
    h.t += dt; const b = h.b, s = (0.5 + 0.75 * b.z) * P.size; h.s = s; h.y = b.y;
    if (h.ph === 'reach') { const p = Math.min(1, h.t / 0.16); h.x = lerp(W + 20 * s, b.x + 6 * s, eBack(p)); if (p >= 1) { h.ph = 'grab'; h.t = 0; h.g = 1; b.sq = 0.3; b.sv = 0; } }
    else if (h.ph === 'grab') { if (h.t >= 0.1) { h.ph = 'yank'; h.t = 0; h.x1 = h.x; } }
    else {
      const p = Math.min(1, h.t / 0.2); h.x = lerp(h.x1, W + 60 * s, p * p * p); h.st = 0.6 * Math.sin(Math.PI * p); b.x = h.x - 6 * s;
      if (p >= 1) { items = items.filter(i => i !== b); hand = null; }
    }
  }
  function step(dt) {
    for (const it of items) { if (it.delay > 0) { it.delay -= dt; continue; } stepItem(it, dt); }
    stepHand(dt);
    items = items.filter(it => it.y < H + 200 && it.x > -260 && it.x < W + 600);
    for (const r of rip) r.t += dt; rip = rip.filter(r => r.t < 0.6);
    if (shake > 0) shake -= dt;
  }
  function backAll() {
    for (const it of items) it.delay = 0;
    items.forEach((it, i) => { if (it.st !== 'held') it.back = i * 0.045 + rnd() * 0.12; });
  }

  /* ---------- draw ---------- */
  function drawOne(it, x, y, sc, a) {
    c.save(); c.translate(x, y);
    if (it.kind === 'page') { blitPaper(it, sc * P.size, a); c.restore(); return; }
    c.globalAlpha = a;
    const mv = it.st === 'fly' || it.st === 'bounce', v = Math.hypot(it.vx, it.vy);
    const ball = it.kind === 'ball';                 // 纸团是实心球：只给一点点形变，不然会被拉成薄片
    const kk = mv && it.kind !== 'bowl' ? Math.min(ball ? 0.1 : 0.45, v / 1500 * P.sq * (ball ? 0.3 : 1)) : 0;
    const ang = mv ? Math.atan2(it.vy, it.vx) : 0, q = it.sq * P.sq * (ball ? 0.35 : 1);
    const ex = hand && hand.b === it ? 1 + hand.st : 1;
    c.rotate(ang); c.scale((1 + kk) * (1 - q * 0.5) * ex, (1 / (1 + kk)) * (1 + q * 0.6)); c.rotate(-ang);
    const pr = 1 + Math.max(0, q) * 0.2; c.scale(pr, pr);
    c.scale(sc * P.size, sc * P.size); c.rotate(it.rot);
    if (it.kind === 'book') { const f = BOOKS[it.bset]; spr(IMG[it.slam > 0 ? 'bk22' : f[Math.floor(it.flap) % 4]], it.slam > 0 ? 0.17 : 0.15); }
    else if (it.kind === 'ball') spr(IMG[BALLS[P.ballTumble && it.st !== 'held' ? (it.bi + Math.floor(it.flap * 0.35)) % 3 : it.bi]], 0.1);
    else spr(IMG.bowl, 0.19);
    c.restore();
  }
  function drawHand() {
    const h = hand, s = h.s || 1;
    c.save(); c.globalAlpha = P.alpha * 0.85; c.translate(h.x, h.y); c.scale(s * (1 + h.st), s / (1 + h.st * 0.4));
    c.fillStyle = '#2b3550'; c.beginPath(); if (c.roundRect) c.roundRect(58, -23, 700, 46, 12); else c.rect(58, -23, 700, 46); c.fill();
    c.fillStyle = '#f2f2f7'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(60, -19 + i * 9.5, 6, 0, 7); c.fill(); }
    c.fillStyle = '#f1d6c8'; c.beginPath(); c.ellipse(36, 0, 24, 20, 0, 0, 7); c.fill();
    c.strokeStyle = '#f1d6c8'; c.lineCap = 'round'; c.lineWidth = 9;
    for (const [fy, L] of [[-14, 22], [-5, 28], [4, 27], [13, 21]]) { const l = L * (1 - h.g * 0.5); c.beginPath(); c.moveTo(24, fy); c.lineTo(24 - l, fy + h.g * 7); c.stroke(); }
    c.beginPath(); c.moveTo(30, 16); c.lineTo(16 - h.g * 4, 22); c.stroke();
    c.restore();
  }
  function draw() {
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(K, 0, 0, K, 0, 0);
    let ox = 0, oy = 0; if (shake > 0) { const m = 6 * shake / 0.28; ox = (rnd() - 0.5) * m * 2; oy = (rnd() - 0.5) * m * 2; }
    c.save(); c.translate(ox, oy);
    for (const it of items.filter(i => !(i.delay > 0)).sort((a, b) => a.z - b.z)) {
      const sc = 0.5 + 0.75 * it.z, a = P.alpha * (0.5 + 0.5 * it.z);
      if (it.kind !== 'page' && (it.st === 'fly' || it.st === 'bounce') && Math.hypot(it.vx, it.vy) > 620 && it.tr.length >= 8) {
        drawOne(it, it.tr[0], it.tr[1], sc, a * 0.14); drawOne(it, it.tr[4], it.tr[5], sc, a * 0.26);
      }
      drawOne(it, it.x, it.y, sc, a);
    }
    if (hand && hand.s) drawHand();
    c.restore(); c.globalAlpha = 1;
    // 深色模式压暗直接画在画布里（只压已经画了东西的像素），不用 CSS filter：filter 会让整张全屏画布每帧多走一遍滤镜
    if (dark && P.darkBrightness < 1) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(0,0,0,${1 - P.darkBrightness})`;
      c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over';
      c.setTransform(K, 0, 0, K, 0, 0);
    }
    for (const r of rip) {
      const p = r.t / 0.6, e = 1 - (1 - p) ** 3;
      c.strokeStyle = `rgba(255,255,255,${0.65 * (1 - p)})`; c.lineWidth = 2.5; c.beginPath(); c.arc(r.x, r.y, r.m * e, 0, 7); c.stroke();
      if (p > 0.15) { const q = (p - 0.15) / 0.85; c.strokeStyle = `rgba(255,255,255,${0.32 * (1 - q)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(r.x, r.y, r.m * 0.7 * (1 - (1 - q) ** 3), 0, 7); c.stroke(); }
    }
  }

  /* ---------- 触发：忙碌值 + 冷却 + 节奏队列 ---------- */
  let away = false, phase = null, meter = 0, performing = false, lastEnd = -Infinity;
  let queue = [], nextAt = 0;
  /** 开演之前到的工具调用先攒着：把忙碌值顶上去的往往就是它们，直接丢掉的话纸永远飞不出来 */
  let pending = [];
  let performedThisAway = false;
  function kindFor(name) {
    for (const [re, k] of P.toolMap) if (re.test(name || '')) return k;
    return 'page';
  }
  function tickDirector(dt) {
    if (!away) return;
    if (phase === 'reasoning') meter += dt * P.thinkWeight;
    else if (phase === 'tool') meter += dt * P.toolTimeWeight;
    if (!performing) {
      if (meter >= P.busyThreshold && performance.now() - lastEnd >= P.cooldownMs) {
        performing = true; performedThisAway = true; nextAt = 0.4;
        if (pending.length) { queue = pending.concat(queue).slice(0, 5); pending = []; }
        try { onStart(); } catch (e) { /* 回调出错不影响场景 */ }
      }
      return;
    }
    if (phase === 'text') return;            // 开始写正文就不扔了
    nextAt -= dt; if (nextAt > 0) return;
    if (queue.length) {
      fire(queue.shift());
      const gap = rnd() < P.burstChance ? P.burstGap : P.fireGap;
      nextAt = gap[0] + rnd() * (gap[1] - gap[0]);
    } else if (phase === 'reasoning') {
      fire('ball');
      nextAt = P.ballGap[0] + rnd() * (P.ballGap[1] - P.ballGap[0]);
    }
  }
  function notify(type, data) {
    if (type === 'reasoning') phase = 'reasoning';
    else if (type === 'text') phase = 'text';
    else if (type === 'tool') {
      phase = 'tool';
      if (away) meter += P.toolWeight;
      if (performing) { queue.push(kindFor(data)); if (queue.length > P.queueMax) queue.shift(); }
      else if (pending.length < 6) pending.push(kindFor(data));
    } else if (type === 'tool-error') { if (performing) queue.unshift('err'); }
    else if (type === 'turn-end') { setAway(false); }
    wake();
  }
  // DSH agent/assistant-stream 的 StreamChunk。字段名按 DSH 的说明写，接入时请核对。
  function feedChunk(ch) {
    if (!ch) return;
    if (ch.type === 'block-start') {
      if (ch.blockType === 'reasoning') notify('reasoning');
      else if (ch.blockType === 'text') notify('text');
      else if (ch.blockType === 'tool-call') phase = 'tool';
    } else if (ch.type === 'block-end' && ch.block && ch.block.type === 'tool-call') {
      notify('tool', ch.block.name || ch.block.toolName);
    }
  }
  function setAway(v) {
    v = !!v; if (v === away) return;
    away = v; pending = [];
    if (v) { meter = 0; phase = null; queue = []; performedThisAway = false; }
    else {
      if (performing) { performing = false; lastEnd = performance.now(); try { onEnd(); } catch (e) { /* 忽略 */ } }
      if (items.length) backAll();
      meter = 0; phase = null; queue = [];
    }
    wake();
  }

  /* ---------- 与壁纸设置同步 ---------- */
  let vOpacity = 1, vBlur = 0, dark = false;
  function applyFilter() {
    const f = [];
    if (P.syncBlur && vBlur > 0) f.push(`blur(${vBlur}px)`);
    cv.style.filter = f.length ? f.join(' ') : 'none';
    cv.style.opacity = String(vOpacity);
  }
  function setVideo(o) { if (o.opacity != null) vOpacity = o.opacity; if (o.blur != null) vBlur = o.blur; applyFilter(); }
  function setDark(v) { dark = !!v; applyFilter(); dirty = true; wake(); }

  /* ---------- loop：没事干就停 ---------- */
  let raf = 0, last = 0, drawAcc = 1, alive = true, dirty = false;
  function frame(now) {
    raf = 0;
    if (!alive || document.hidden || layerEl.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    tickDirector(dt);
    step(dt);
    const busy = items.length || rip.length || hand;
    if (!busy) { if (dirty) { draw(); dirty = false; } }   // 离开期间没东西可画时只跑计时，不重绘
    // 注意：不能再写「fps>=60 就每帧都画」——高刷屏（144/240Hz）上 rAF 每秒触发上百次，
    // 那样会把绘制量放大 2~4 倍，纸一多就崩。统一走累加器，留 5% 余量容忍 rAF 抖动。
    else { dirty = true; drawAcc += dt; const step = 1 / (P.fps * 1.05); if (drawAcc >= step) { drawAcc %= step; draw(); } }
    if (items.length || rip.length || hand || away) raf = requestAnimationFrame(frame);
    else { draw(); last = 0; }
  }
  function wake() { if (!raf && alive) raf = requestAnimationFrame(frame); }
  const onResize = () => { resize(); wake(); };
  const onVis = () => { if (!document.hidden) wake(); };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  resize(); applyFilter();

  function destroy() {
    if (!alive) return;
    alive = false; if (raf) cancelAnimationFrame(raf);
    createTossScene.live--;
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    cv.remove(); items = []; hand = null;
  }
  // 注意：这里不能写 api.config()——api 是气泡模块里的变量，在 createTossScene 作用域里不存在
  function setConfig(o) { Object.assign(P, o); tossSaveConfig(o); applyFilter(); return { ...P }; }
  function resetConfig() {
    try { localStorage.removeItem(TOSS_CFG_KEY); } catch { /* ignore */ }
    Object.assign(P, TOSS_DEFAULTS); applyFilter();
    return { ...P };
  }

  return { feedChunk, notify, setAway, setVideo, setDark, setConfig, destroy, fire: k => { fire(k); }, canvas: cv,
           /** 当前生效的参数（setConfig 之后想确认到底设成什么了，用它读） */
           config: () => ({ ...P }),
           /** 清掉本机存下来的改动，回到 TOSS_DEFAULTS */
           resetConfig,
           /** 这次离开期间有没有开演过（"回来"选片段用） */
           didPerform: () => performedThisAway,
           /** 排查"为什么不飞东西"：看 phase / meter / performing / 队列里排了什么 */
           debug: () => ({ away, phase, meter, performing, ready, nextAt, queue: queue.slice(), pending: pending.slice(), items: items.length, live: createTossScene.live }) };
}

      return { createTossScene, TOSS_DEFAULTS, TOSS_ASSETS };
    })();

    /* ── 玻璃留言彩蛋（glass-note.js 原样内嵌；母本在 05-工具/glass-note/）──────
     * 包一层 IIFE，免得 NOTE_DEFAULTS / NOTE_GEO / createGlassNote 和壁纸半身撞名。
     */
    const GlassNote = (function () {
/* ============================================================
 * 大肥鱼 · 玻璃留言彩蛋  glass-note.js  v1
 * ------------------------------------------------------------
 * 你离开时，她偶尔会凑近玻璃哈一口气，偷偷写下“ILU~♡♡”
 * （你这边看到的是镜像：~U⅃I 和两颗心），然后托腮等你。
 *   · 你在她睡着前回来 → 她被撞见，“啊”一口气把字吹没（彩蛋）
 *   · 她已经睡着了    → 字一直留在玻璃上，你回来后二三十秒里慢慢散掉
 *
 * 雾在玻璃上，不在她的世界里：画布放在壁纸层最上面（scrim、veil、dip 之后），
 * 不被压暗，转场幕盖上来时也还在。
 *
 * 坐标：全部用“视频坐标”（1920×1080），由模块按壁纸视频的 object-fit:cover
 * 和 scale(1.04) 换算到屏幕，所以字始终贴在视频里她手指写的位置。
 *
 * 用法（详见 交接说明.md）：
 *   const note = createGlassNote({ layerEl });
 *   note.wantsToWrite(idleMs)          // 闲置时问一下：这一次要不要写（概率在模块里）
 *   note.startWrite(videoEl)           // 开始播 note-write 片段时调用
 *   note.writeEnded()                  // note-write 播完
 *   note.startGasp(videoEl)            // 开始播 note-gasp 片段时调用
 *   note.gaspEnded()                   // note-gasp 播完
 *   note.release()                     // 她睡着期间你回来了：字开始慢慢散
 *   note.state                         // 'none' | 'writing' | 'posted' | 'gasping' | 'fading'
 * ============================================================ */

const NOTE_DEFAULTS = {
  // 触发（彩蛋，偶尔出现）
  chance: 0.06,            // 每段闲置的基础概率
  decemberBoost: 3,        // 十二月概率 ×3
  nightBoost: 3,           // 深夜概率 ×3（两者可叠加）
  nightFrom: 23, nightTo: 5,
  maxChance: 0.5,
  drawings: { fish: 3, ilu: 1 },   // 触发以后画哪个（权重）：ILU 是最稀有的那个
  idleMinMs: 60 * 1000,    // 闲置多久之后才可能写（每段闲置随机挑一个时刻）
  idleMaxMs: 210 * 1000,
  // 外观
  fogColor: [202, 208, 214],
  rimColor: [255, 255, 255, 0.32],   // 笔画边上的水痕（r,g,b,不透明度）
  vaporColor: [240, 244, 246],
  fogStrength: 0.58,       // 雾的最大不透明度系数（预览里的 0.58）。插件里视频被 scrim 压暗，雾不压暗，太显眼就往下调
  fadeSec: 25,             // 雾散的时长（秒）
  stroke: 9,               // 笔画宽度（视频像素）
  // 被撞见“啊”的那口水汽
  vaporSpeed: 1.7,         // 越大越快（飞的距离不变，只是更快到）
  vaporLife: 0.6,          // 每团水汽存在多久（倍数），越小散得越利索
  vaporAlpha: 0.5,         // 水汽浓度
  maxDpr: 1,
};

// 浅色主题（-w 素材）用这一组覆盖：createGlassNote({ layerEl, config: isLight ? NOTE_LIGHT : {} })
// 白底上的雾要偏白、并且靠一圈深一点的水痕把字勾出来；白色版构图和动作与深色版一致，NOTE_GEO 不用改
const NOTE_LIGHT = {
  fogColor: [238, 240, 243],
  fogStrength: 0.62,
  rimColor: [110, 122, 140, 0.34],
  vaporColor: [250, 251, 252],
};

/* ---------- 时间轴与几何（视频坐标，来自预览实测） ---------- */
const NOTE_GEO = (() => {
  const dens = (pts, step = 2) => {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / step));
      for (let k = 1; k <= n; k++) out.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]);
    }
    return out;
  };
  const heart = (cx, cy, s) => {
    const out = [];
    for (let i = 0; i < 60; i++) {
      const t = i / 59 * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      out.push([cx + x * s, cy - y * s]);
    }
    return out;
  };
  const top = 490, bot = 538;
  const U = [[1114, top], [1114, 520]];
  for (let i = 0; i < 14; i++) { const a = i / 13 * Math.PI; U.push([1101 + 13 * Math.cos(a), 520 + 15 * Math.sin(a)]); }
  U.push([1088, top]);
  const wave = []; for (let k = 0; k <= 20; k++) wave.push([1074 - 28 * k / 20, 515 - 6 * Math.sin(2 * Math.PI * k / 20)]);
  return {
    // 写字片段（note-write，约 11.97 秒）里的时刻
    write: {
      breath: 2.40,                       // 哈气开始
      fogOld: { cx: 1115, cy: 565, rx: 340, ry: 235 },
      glyphs: [                           // [笔画点, 开始秒, 结束秒]  —— 观众看到的镜像：I ⅃ ♡ U ~ ♡
        [dens([[1172, top], [1170, bot]]), 4.25, 4.58],
        [dens([[1148, top], [1147, bot], [1124, bot]]), 4.70, 5.18],
        [dens(heart(1150, 583, 1.35)), 5.24, 5.62],
        [dens(U), 5.66, 6.02],
        [dens(wave), 6.00, 6.30],
        [dens(heart(1034, 578, 1.25)), 6.32, 6.70],
      ],
      end: 11.96,
      hearts: [5.24, 6.32],               // 两颗心开始画的时刻（泡泡鱼在这两下脸红往下缩）
    },
    // 被撞见片段（note-gasp，约 6.05 秒）里的时刻
    gasp: {
      gasp: 1.47, burst: 1.55,
      mouth: [1376, 553], target: [1150, 548],
      fogNew: { cx: 1216, cy: 563, rx: 340, ry: 270 },
      drops: [[1170, 538, 2.57, 11], [1101, 536, 3.07, 12], [1150, 606, 3.67, 13], [1124, 538, 4.47, 14]],
    },
    roi: [700, 200, 1860, 920],          // 雾可能出现的区域
  };
})();

/* ---------- 画什么：每种涂鸦一段写字视频 ----------
 * glyphs 两种写法：[点列, 开始秒, 结束秒]（匀速画）或 { pts, ts }（每个点各自的时刻，跟着指尖走）
 * gasp：被撞见时要不要播“啊”吹掉（只给表白类的）；不要的话，你回来就慢慢散
 */
const NOTE_DRAWINGS = {
  ilu: Object.assign({}, NOTE_GEO.write, { segment: 'note-write', gasp: true }),
  fish: {                                   // 小鱼：圆滚滚的身子（一笔画，尾巴是两条弧交叉出来的）+ 眼睛 + 两个泡泡
    segment: 'note-write-fish', gasp: false,
    breath: 2.72, end: 12.1, hearts: [],
    fogOld: { cx: 1240, cy: 552, rx: 330, ry: 230 },
    glyphs: [{"pts":[[1323,567],[1322,565],[1320,564],[1318,562],[1316,559],[1314,557],[1312,555],[1311,553],[1309,552],[1307,550],[1304,548],[1302,547],[1299,546],[1297,545],[1295,544],[1293,543],[1291,542],[1288,542],[1286,541],[1284,540],[1281,540],[1279,539],[1276,539],[1274,538],[1271,538],[1268,537],[1265,537],[1262,536],[1258,536],[1255,535],[1252,535],[1248,535],[1245,534],[1242,534],[1238,534],[1235,534],[1232,534],[1228,534],[1225,534],[1222,534],[1218,535],[1215,535],[1211,536],[1208,536],[1204,537],[1201,537],[1198,538],[1195,539],[1192,540],[1189,540],[1186,541],[1184,542],[1182,543],[1180,544],[1178,545],[1175,546],[1173,548],[1171,550],[1169,551],[1167,553],[1165,555],[1162,556],[1160,558],[1158,560],[1156,561],[1154,563],[1152,565],[1150,566],[1148,568],[1146,569],[1144,571],[1142,572],[1140,574],[1138,576],[1136,578],[1134,579],[1133,581],[1131,583],[1129,584]],"ts":[4.11,4.119,4.127,4.136,4.146,4.158,4.17,4.178,4.187,4.201,4.215,4.23,4.241,4.249,4.258,4.266,4.275,4.284,4.294,4.303,4.313,4.324,4.335,4.346,4.36,4.379,4.399,4.42,4.44,4.462,4.483,4.501,4.52,4.539,4.558,4.577,4.595,4.672,4.871,4.9,4.929,4.958,4.984,5.0,5.016,5.032,5.047,5.061,5.075,5.088,5.101,5.111,5.119,5.127,5.134,5.144,5.152,5.16,5.168,5.176,5.184,5.192,5.2,5.209,5.217,5.225,5.235,5.248,5.261,5.274,5.286,5.298,5.31,5.322,5.334,5.346,5.357,5.357,5.357]},{"pts":[[1128,534],[1130,535],[1132,537],[1134,538],[1137,540],[1139,541],[1141,543],[1143,544],[1145,546],[1147,547],[1149,548],[1151,550],[1153,551],[1156,553],[1157,554],[1159,556],[1161,557],[1163,558],[1165,560],[1167,562],[1170,564],[1172,566],[1174,568],[1176,570],[1177,571],[1179,572],[1181,574],[1183,575],[1185,576],[1187,577],[1190,578],[1192,579],[1194,580],[1197,581],[1200,582],[1202,583],[1205,584],[1208,585],[1211,586],[1214,586],[1217,587],[1220,588],[1222,588],[1226,588],[1229,589],[1232,589],[1235,589],[1238,589],[1242,589],[1245,589],[1249,589],[1252,589],[1255,589],[1258,589],[1262,588],[1265,588],[1268,588],[1270,588],[1273,587],[1276,587],[1278,587],[1281,586],[1284,586],[1286,585],[1289,584],[1291,584],[1293,583],[1296,583],[1298,582],[1300,581],[1302,580],[1304,580],[1306,579],[1308,578],[1310,577],[1312,575],[1315,573],[1317,572],[1319,570],[1321,569],[1323,567]],"ts":[5.399,5.402,5.404,5.407,5.41,5.412,5.415,5.418,5.42,5.423,5.425,5.428,5.431,5.433,5.436,5.438,5.441,5.444,5.446,5.449,5.452,5.454,5.457,5.459,5.462,5.465,5.467,5.47,5.472,5.475,5.478,5.48,5.483,5.486,5.488,5.491,5.493,5.496,5.499,5.501,5.504,5.507,5.509,5.512,5.514,5.517,5.52,5.522,5.525,5.527,5.53,5.533,5.535,5.538,5.541,5.543,5.546,5.548,5.551,5.554,5.556,5.559,5.561,5.564,5.567,5.569,5.572,5.575,5.577,5.58,5.582,5.585,5.588,5.59,5.593,5.595,5.598,5.601,5.603,5.606,5.609]},{"pts":[[1284,553],[1282,554],[1281,556],[1281,558],[1283,560],[1285,560],[1287,558],[1287,556],[1286,554],[1284,553]],"ts":[5.985,5.999,6.013,6.027,6.041,6.055,6.069,6.083,6.097,6.111]},{"pts":[[1338,524],[1335,524],[1333,525],[1331,527],[1330,529],[1329,532],[1329,534],[1330,537],[1332,539],[1334,541],[1337,541],[1339,541],[1342,541],[1344,539],[1346,537],[1347,534],[1347,532],[1346,529],[1345,527],[1343,525],[1341,524],[1338,524]],"ts":[6.362,6.368,6.374,6.38,6.386,6.392,6.398,6.404,6.41,6.416,6.422,6.428,6.434,6.44,6.446,6.452,6.458,6.464,6.47,6.476,6.481,6.487]},{"pts":[[1354,506],[1352,506],[1350,507],[1349,509],[1348,511],[1349,513],[1350,515],[1351,517],[1353,517],[1356,517],[1358,517],[1359,515],[1360,513],[1360,511],[1360,509],[1358,507],[1357,506],[1354,506]],"ts":[6.529,6.537,6.544,6.551,6.559,6.566,6.574,6.581,6.588,6.596,6.603,6.611,6.618,6.625,6.633,6.64,6.648,6.655]}],
  },
};

function createGlassNote(opts) {
  const P = Object.assign({}, NOTE_DEFAULTS, opts.config || {});
  const G = NOTE_GEO;
  const layerEl = opts.layerEl;
  // 事件：给泡泡鱼等外部角色配合用。onEvent(name, data)
  //   'state'    { state, prev, why }  状态变化；进入 fading 时 why = 'gasp'（被撞见吹掉）| 'release'（睡着后回来慢慢散）
  //   'heart'    { index }             写字时第 index 颗心开始画（0 = 5.24s，1 = 6.32s）
  //   'fadeHalf' { why }               字散到一半（release 线约 13.5 秒，gasp 线在片段结束后约 13.5 秒）
  const emit = (name, data) => { try { opts.onEvent && opts.onEvent(name, data); } catch (e) { console.error('[glass-note]', e); } };
  createGlassNote.live = (createGlassNote.live || 0) + 1;

  /* ---------- 画布：壁纸层最上面 ---------- */
  const cv = document.createElement('canvas');
  cv.className = 'dsh-wp-note';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  layerEl.appendChild(cv);
  const c = cv.getContext('2d');
  let DPR = 1, VW = 1920, VH = 1080, map = { s: 1, ox: 0, oy: 0 };
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, P.maxDpr);
    const w = window.innerWidth, h = window.innerHeight;
    cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
    const s = Math.max(w / VW, h / VH) * 1.04;          // object-fit:cover + scale(1.04)，绕中心
    map = { s, ox: (w - VW * s) / 2, oy: (h - VH * s) / 2 };
    dirty = true;
  }

  /* ---------- 低分辨率的雾场：和预览同一套公式 ---------- */
  const [RX0, RY0, RX1, RY1] = G.roi, RW = RX1 - RX0, RH = RY1 - RY0;
  const LS = 4;                                     // 雾场 1/4 分辨率，雾本身很软，看不出来
  const LW = Math.ceil(RW / LS), LH = Math.ceil(RH / LS), LN = LW * LH;
  const rnd = (seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; });
  function fbm(seed) {
    const r = rnd(seed), out = new Float32Array(LN);
    let amp = 1, tot = 0;
    for (const sc of [2, 4, 8, 16]) {                // 低分辨率下的 6/12/24/48 像素
      const gw = Math.ceil(LW / sc) + 2, gh = Math.ceil(LH / sc) + 2, g = new Float32Array(gw * gh);
      for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        const fx = x / sc, fy = y / sc, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], cc = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
        out[y * LW + x] += ((a * (1 - sx) + b * sx) * (1 - sy) + (cc * (1 - sx) + d * sx) * sy) * amp;
      }
      tot += amp; amp *= 0.5;
    }
    let mn = 1e9, mx = -1e9; for (let i = 0; i < LN; i++) { out[i] /= tot; mn = Math.min(mn, out[i]); mx = Math.max(mx, out[i]); }
    for (let i = 0; i < LN; i++) out[i] = (out[i] - mn) / (mx - mn);
    return out;
  }
  function blur(a, r, passes = 2) {             // 盒式模糊，让噪声变成柔和的云
    const t = new Float32Array(LN);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < LW) { s += a[y * LW + xx]; n++; } } t[y * LW + x] = s / n; }
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < LH) { s += t[yy * LW + x]; n++; } } a[y * LW + x] = s / n; }
    }
    let mn = 1e9, mx = -1e9; for (let i = 0; i < LN; i++) { mn = Math.min(mn, a[i]); mx = Math.max(mx, a[i]); }
    for (let i = 0; i < LN; i++) a[i] = (a[i] - mn) / (mx - mn);
    return a;
  }
  const N_EDGE = blur(fbm(1), 2), N_DENS = blur(fbm(2), 1), N_EDGE2 = blur(fbm(3), 2), N_DENS2 = blur(fbm(4), 1);
  const D_NEW = new Float32Array(LN), KEEP = new Float32Array(LN);
  const DOLD_CACHE = {};
  function dOldField(o) {
    const key = o.cx + ',' + o.cy + ',' + o.rx + ',' + o.ry;
    if (DOLD_CACHE[key]) return DOLD_CACHE[key];
    const a = new Float32Array(LN);
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const vx = RX0 + (x + 0.5) * LS, vy = RY0 + (y + 0.5) * LS;
      a[y * LW + x] = Math.hypot((vx - o.cx) / o.rx, (vy - o.cy) / o.ry);
    }
    return (DOLD_CACHE[key] = a);
  }
  const ssf = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  {
    const n = G.gasp.fogNew, [mx, my] = G.gasp.mouth;
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const vx = RX0 + (x + 0.5) * LS, vy = RY0 + (y + 0.5) * LS, i = y * LW + x;
      D_NEW[i] = Math.hypot((vx - n.cx) / n.rx, (vy - n.cy) / n.ry);
      KEEP[i] = 1 - 0.75 * ssf(mx - 190, mx + 20, vx) * ssf(my + 200, my + 40, vy);   // 新雾在她脸上淡一点，别挡住表情
    }
  }
  const small = document.createElement('canvas'); small.width = LW; small.height = LH;
  const sc = small.getContext('2d'), img = sc.createImageData(LW, LH);
  const FOG = document.createElement('canvas'), fc = FOG.getContext('2d');   // ROI 尺寸的雾层（0.75 倍）
  const FS = 0.5; FOG.width = Math.ceil(RW * FS); FOG.height = Math.ceil(RH * FS);
  const VAP = document.createElement('canvas'), vc = VAP.getContext('2d'); VAP.width = Math.ceil(RW / 4); VAP.height = Math.ceil(RH / 4);
  const VAP2 = document.createElement('canvas'), vc2 = VAP2.getContext('2d'); VAP2.width = VAP.width; VAP2.height = VAP.height;
  const DOTS = document.createElement('canvas'); DOTS.width = FOG.width; DOTS.height = FOG.height;
  { const d = DOTS.getContext('2d'), r = rnd(7); d.fillStyle = '#fff';
    for (let i = 0; i < DOTS.width * DOTS.height * 0.0025; i++) { d.globalAlpha = 0.3 + 0.7 * r(); d.beginPath(); d.arc(r() * DOTS.width, r() * DOTS.height, 0.8, 0, 7); d.fill(); } }

  /* ---------- 水珠路径（固定种子，跟预览一致的“粘一下、滑一段”） ---------- */
  function dropPath(x, y, seed) {
    const r = rnd(seed), pts = []; let yy = y, moving = false, hold = 0.3;
    for (let i = 0; i < 60 * 7.5; i++) {
      if (moving) { yy += 30 / 60 * (0.6 + 0.8 * r()); hold -= 1 / 60; if (hold <= 0) { moving = false; hold = 0.25 + 0.6 * r(); } }
      else { hold -= 1 / 60; if (hold <= 0) { moving = true; hold = 0.35 + 0.5 * r(); } }
      pts.push([x + 1.2 * Math.sin((yy - y) / 9), yy]);
    }
    return pts;
  }
  const DROPS = G.gasp.drops.map(([x, y, t0, seed]) => ({ x, y, t0, pts: dropPath(x, y, seed) }));
  // 睡着后你回来、字慢慢散的时候，也让水珠顺着笔画淌下来（时间从 release 开始算）
  const DROPS_REL = [[1170, 538, 1.2, 21], [1101, 536, 2.0, 22], [1150, 606, 2.8, 23]].map(([x, y, t0, seed]) => ({ x, y, t0, pts: dropPath(x, y, seed) }));

  /* ---------- 水汽粒子（被撞见“啊”的一口气） ---------- */
  const VAPOR = [];
  { const r = rnd(21), [mx, my] = G.gasp.mouth, [tx, ty] = G.gasp.target, g = G.gasp.gasp;
    const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    for (let i = 0; i < 46; i++) {
      const ang = Math.atan2(ty - my, tx - mx) + gauss() * 0.16, sp = 520 + 240 * r();
      VAPOR.push({ tf: (i / 45) ** 1.3, x: mx - 8 + gauss() * 3, y: my + gauss() * 3,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40 * r(), life: 0.5 + 0.22 * r(), r0: 5 + 4 * r(), a0: 0.7 + 0.3 * r() });
    }
  }

  /* ---------- 字所在的区域（给鱼巡游避让用） ---------- */
  const gPts = g => Array.isArray(g) ? g[0] : g.pts;
  const gEnd = g => Array.isArray(g) ? g[2] : g.ts[g.ts.length - 1];
  for (const k in NOTE_DRAWINGS) { const d = NOTE_DRAWINGS[k];
    if (!d.box) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const g of d.glyphs) for (const [x, y] of gPts(g)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      d.box = [x0, y0, x1, y1]; d.doneAt = Math.max(...d.glyphs.map(gEnd)); } }
  let kind = 'ilu', D = NOTE_DRAWINGS.ilu, drawnFired = false;

  /* ---------- 状态 ---------- */
  let heartsFired = 0, halfFired = false, fadeWhy = null, lastFade = 0;
  function setState(s, why) {
    const prev = state; if (s === prev) return; state = s;
    if (s === 'writing') { heartsFired = 0; drawnFired = false; }
    if (s === 'fading') { fadeWhy = why; halfFired = false; lastFade = 0; }
    emit('state', { state: s, prev, why: s === 'fading' ? why : undefined });
  }
  let state = 'none', vid = null, tWrite = 0, tGasp = 0, gaspEndAt = 0, relAt = 0, fadeAt = 0, dirty = false;
  let alive = true, raf = 0;

  // 当前要画的“时间快照”
  function snapshot() {
    const now = performance.now() / 1000;
    if (state === 'writing') tWrite = vid ? vid.currentTime : tWrite;
    if (state === 'gasping') tGasp = vid ? vid.currentTime : tGasp;
    let fade = 0, tg = null, tr = null;
    if (state === 'fading') {
      fade = ssf(1, 1 + P.fadeSec, now - fadeAt); lastFade = fade;
      if (!halfFired && fade >= 0.5) { halfFired = true; emit('fadeHalf', { why: fadeWhy }); }
      if (gaspEndAt) tg = tGasp + (now - gaspEndAt);
      if (relAt) tr = now - relAt;
    } else if (state === 'gasping') tg = tGasp;
    const tw = state === 'writing' ? tWrite : D.end;
    if (state === 'writing') {
      while (heartsFired < D.hearts.length && tw >= D.hearts[heartsFired]) emit('heart', { index: heartsFired++ });
      if (!drawnFired && tw >= D.doneAt) { drawnFired = true; emit('drawn', { kind }); }
    }
    return { tw, tg, tr, fade };
  }

  function drawFog(s) {
    const { tw, tg, tr, fade } = s, W = D, Gp = G.gasp, D_OLD = dOldField(D.fogOld || NOTE_GEO.write.fogOld), B = W.breath;
    // 旧雾（写字时哈的那口气）
    let rOld = tw < W.breath ? 0 : 1 - (1 - Math.min(1, (tw - W.breath) / 0.9)) ** 3;
    let dOld = (0.92 * ssf(B, B + 0.45, tw) - 0.10 * ssf(B + 0.9, B + 2.4, tw)) - 0.004 * Math.max(0, tw - (B + 2.4));
    rOld *= (1 - 0.6 * fade); dOld *= (1 - fade);
    // 新雾（被撞见时的那口气）
    let rNew = 0, dNew = 0, wash = 0;
    if (tg != null && tg >= Gp.burst) {
      rNew = (1 - (1 - Math.min(1, (tg - Gp.burst) / 0.24)) ** 3) * (1 - 0.6 * fade);
      dNew = 0.85 * ssf(Gp.burst, Gp.burst + 0.15, tg) * (1 - 0.45 * ssf(Gp.burst + 0.8, Gp.burst + 3.0, tg)) * (1 - fade);
      wash = ssf(Gp.burst + 0.08, Gp.burst + 0.65, tg);
    }
    if (tr != null) wash = Math.max(wash, 0.35 * ssf(0.5, 4, tr));   // 睡着那条线：字散的时候也晕开一点
    const data = img.data, [fr, fg, fb] = P.fogColor;
    let any = false;
    for (let i = 0; i < LN; i++) {
      const aOld = dOld > 0 ? dOld * ssf(0, 0.30, rOld - D_OLD[i] + (N_EDGE[i] - 0.5) * 0.45) * (0.68 + 0.32 * N_DENS[i]) : 0;
      const aNew = dNew > 0 ? dNew * ssf(0, 0.30, rNew - D_NEW[i] + (N_EDGE2[i] - 0.5) * 0.45) * (0.65 + 0.35 * N_DENS2[i]) * KEEP[i] : 0;
      const a = Math.max(aOld, aNew);
      const j = i * 4; data[j] = fr; data[j + 1] = fg; data[j + 2] = fb; data[j + 3] = Math.min(255, a * P.fogStrength * 255);
      if (a > 0.003) any = true;
    }
    if (!any) return false;
    sc.putImageData(img, 0, 0);
    fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.filter = 'none';
    fc.clearRect(0, 0, FOG.width, FOG.height);
    fc.imageSmoothingEnabled = true; fc.drawImage(small, 0, 0, FOG.width, FOG.height);
    fc.globalCompositeOperation = 'source-atop'; fc.globalAlpha = 0.18; fc.drawImage(DOTS, 0, 0); fc.globalAlpha = 1;

    // 笔画：先描一圈亮边（水痕），再把中间擦清
    fc.setTransform(FS, 0, 0, FS, -RX0 * FS, -RY0 * FS);
    fc.lineCap = 'round'; fc.lineJoin = 'round';
    const path = () => {
      fc.beginPath();
      for (const g of W.glyphs) {
        let pts, k;
        if (Array.isArray(g)) { const [p, t0, t1] = g; pts = p; if (tw <= t0) continue; k = Math.floor(pts.length * Math.min(1, (tw - t0) / (t1 - t0))); }
        else { pts = g.pts; const ts = g.ts; if (tw <= ts[0]) continue; let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= tw) lo = m + 1; else hi = m; } k = lo; }
        if (k < 2) continue;
        fc.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < k; i++) fc.lineTo(pts[i][0], pts[i][1]);
      }
    };
    fc.globalCompositeOperation = 'source-atop';
    fc.filter = `blur(${(2.5 + 3 * wash) * FS}px)`; fc.strokeStyle = `rgba(${P.rimColor[0]},${P.rimColor[1]},${P.rimColor[2]},${P.rimColor[3] * (1 - 0.85 * wash)})`;
fc.lineWidth = P.stroke + 7; path(); fc.stroke();
    fc.globalCompositeOperation = 'destination-out';
    fc.filter = `blur(${(1.2 + 4 * wash) * FS}px)`; fc.strokeStyle = `rgba(0,0,0,${0.93 * (1 - 0.82 * wash)})`;
fc.lineWidth = P.stroke; path(); fc.stroke();

    // 水珠的清痕
    fc.filter = 'none'; fc.strokeStyle = 'rgba(0,0,0,0.6)'; fc.lineWidth = 3.4;
    const trails = (list, t) => { if (t == null) return; for (const d of list) {
      const i = Math.floor((t - d.t0) * 60); if (i < 0) continue;
      const p = d.pts[Math.min(i, d.pts.length - 1)];
      fc.beginPath(); fc.moveTo(d.x, d.y); fc.lineTo(p[0], p[1]); fc.stroke(); } };
trails(DROPS, tg); trails(DROPS_REL, tr);
    fc.filter = 'none'; fc.globalCompositeOperation = 'source-over'; fc.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }

  function draw() {
    const s = snapshot();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    if (state === 'none') return false;
    const k = DPR * map.s;
    c.setTransform(k, 0, 0, k, map.ox * DPR, map.oy * DPR);   // 之后都用视频坐标
    // 水汽（在她和玻璃之间）
    if (s.tg != null && s.tg >= G.gasp.gasp && s.tg < G.gasp.gasp + 1) {
      vc.setTransform(1, 0, 0, 1, 0, 0); vc.clearRect(0, 0, VAP.width, VAP.height);
      vc.setTransform(0.25, 0, 0, 0.25, -RX0 * 0.25, -RY0 * 0.25);
      vc.globalCompositeOperation = 'lighter'; vc.fillStyle = `rgb(${P.vaporColor})`;
      const S = P.vaporSpeed, KD = 3.2 * S, L = P.vaporLife;
      for (const p of VAPOR) {
        const life = p.life * L, age = s.tg - (G.gasp.gasp + 0.26 / S * p.tf); if (age < 0 || age > life) continue;
        const drag = (1 - Math.exp(-KD * age)) / KD, x = p.x + p.vx * S * drag, y = p.y + p.vy * S * drag - 18 * age;
        const r = p.r0 + 70 * (age / life) ** 0.7, a = Math.min(0.88, p.a0 * Math.min(1, age / 0.03) * (1 - age / life) ** 1.6 * 1.6);
        const vx = p.vx * S * Math.exp(-KD * age), vy = p.vy * S * Math.exp(-KD * age), st = 1 + Math.min(1.6, Math.hypot(vx, vy) / (380 * S));
        vc.globalAlpha = Math.min(1, a * 0.55); vc.beginPath(); vc.ellipse(x, y, r * st, r, Math.atan2(vy, vx), 0, 7); vc.fill();
      }
      vc.globalAlpha = 1; vc.globalCompositeOperation = 'source-over';
      vc2.clearRect(0, 0, VAP2.width, VAP2.height); vc2.filter = 'blur(1.75px)'; vc2.drawImage(VAP, 0, 0); vc2.filter = 'none';
      c.globalAlpha = P.vaporAlpha; c.drawImage(VAP2, RX0, RY0, RW, RH); c.globalAlpha = 1;
    }
    const has = drawFog(s);
    if (has) c.drawImage(FOG, RX0, RY0, RW, RH);
    // 水珠的珠子
    const heads = (list, t) => { if (t == null) return; for (const d of list) {
      const i = Math.floor((t - d.t0) * 60); if (i < 0 || i >= d.pts.length) continue;
      const [x, y] = d.pts[i];
      c.globalAlpha = 0.7; c.fillStyle = 'rgb(82,72,70)'; c.beginPath(); c.ellipse(x, y + 1, 3, 4, 0, 0, 7); c.fill();
      c.fillStyle = 'rgb(235,228,225)'; c.beginPath(); c.ellipse(x, y, 2, 3, 0, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 1, y - 1, 1, 0, 7); c.fill(); c.globalAlpha = 1; } };
    heads(DROPS, s.tg); heads(DROPS_REL, s.tr);
    if (state === 'fading' && !has && performance.now() / 1000 - fadeAt > P.fadeSec + 2) { setState('none'); return false; }
    return true;
  }

  /* ---------- 循环：只在有变化时画 ---------- */
  function frame() {
    raf = 0;
    if (!alive || document.hidden || layerEl.hidden) return;
    const animating = state === 'writing' || state === 'gasping' || state === 'fading';
    if (animating || dirty) { draw(); dirty = false; }
    if (animating) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && alive) raf = requestAnimationFrame(frame); }
  const onResize = () => { resize(); wake(); };
  const onVis = () => { if (!document.hidden) { dirty = true; wake(); } };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  resize();

  /* ---------- 触发：彩蛋概率 ---------- */
  let episodeAt = -1;          // 这一段闲置随机挑的时刻
  let episodeRolled = false;
  function chanceNow(d = new Date()) {
    let p = P.chance;
    if (d.getMonth() === 11) p *= P.decemberBoost;
    const h = d.getHours();
    if (P.nightFrom > P.nightTo ? (h >= P.nightFrom || h < P.nightTo) : (h >= P.nightFrom && h < P.nightTo)) p *= P.nightBoost;
    return Math.min(P.maxChance, p);
  }
  /** 闲置期间反复调用（比如每秒一次）：返回 true 表示“就是现在，播 note-write” */
  function pickDrawing() {
    const w = Object.entries(P.drawings || { ilu: 1 }).filter(([k, v]) => NOTE_DRAWINGS[k] && v > 0);
    let r = Math.random() * w.reduce((a, [, v]) => a + v, 0);
    for (const [k, v] of w) { if ((r -= v) < 0) return k; }
    return w.length ? w[w.length - 1][0] : 'ilu';
  }
  /** 闲置期间反复调用：返回 false，或者这次要画的涂鸦名（'fish' / 'ilu' …），据此播 NOTE_DRAWINGS[名].segment */
  function wantsToWrite(idleMs) {
    if (state !== 'none') return false;
    if (idleMs < 1000) { episodeAt = -1; episodeRolled = false; return false; }   // 你动了：新的一段闲置
    if (episodeAt < 0) episodeAt = P.idleMinMs + Math.random() * (P.idleMaxMs - P.idleMinMs);
    if (idleMs < episodeAt) return false;
    // 这一轮没抽中 / 演完以后还要继续等下一轮：长待机不会只掷一次骰子就再也不出
    episodeAt = idleMs + P.idleMinMs + Math.random() * (P.idleMaxMs - P.idleMinMs);
    episodeRolled = true;
    if (Math.random() >= chanceNow()) return false;
    return pickDrawing();
  }

  return {
    get state() { return state; },
    /** 真实动手了（点击/按键/触摸）：下一段闲置重新排 */
    resetIdle() { episodeAt = -1; episodeRolled = false; },
    wantsToWrite,
    get kind() { return kind; },
    /** 这次的涂鸦被撞见时要不要播“啊”（note-gasp）；不要的话，你回来就调 release() */
    get canGasp() { return state === 'posted' && !!D.gasp; },
    segmentOf: k => (NOTE_DRAWINGS[k] || NOTE_DRAWINGS.ilu).segment,
    startWrite(videoEl, k = 'ilu') { kind = NOTE_DRAWINGS[k] ? k : 'ilu'; D = NOTE_DRAWINGS[kind]; vid = videoEl; setState('writing'); tWrite = 0; gaspEndAt = 0; relAt = 0; dirty = true; wake(); },
    writeEnded() { if (state !== 'writing') return; tWrite = D.end; heartsFired = D.hearts.length; drawnFired = true; setState('posted'); vid = null; dirty = true; wake(); },
    startGasp(videoEl) { if (state !== 'posted' || !D.gasp) return; vid = videoEl; setState('gasping'); tGasp = 0; wake(); },
    gaspEnded() { if (state !== 'gasping') return; vid = null; gaspEndAt = fadeAt = performance.now() / 1000; setState('fading', 'gasp'); wake(); },
    release() { if (state !== 'posted') return; relAt = fadeAt = performance.now() / 1000; setState('fading', 'release'); wake(); },
    clear() { vid = null; setState('none'); dirty = true; wake(); },
    /** 字散到几成：fading 时 0→1；字还在时 0；没有字时 1 */
    get fadeProgress() { return state === 'fading' ? lastFade : (state === 'none' ? 1 : 0); },
    /** 字在屏幕上的矩形（CSS 像素，含 margin），没有字时 null。鱼巡游时绕开它 */
    textRect(margin = 50) {
      if (state === 'none') return null;
      const [x0, y0, x1, y1] = D.box, m = map;
      return { left: m.ox + x0 * m.s - margin, top: m.oy + y0 * m.s - margin, right: m.ox + x1 * m.s + margin, bottom: m.oy + y1 * m.s + margin };
    },
    // 改参数要重置这一轮闲置：episodeAt 是用旧的 idleMin/idleMax 掷出来的，不重算的话新设置要等一整段闲置才生效
    setConfig(o) { Object.assign(P, o); episodeAt = -1; episodeRolled = false; dirty = true; wake(); },
    config: () => ({ ...P }),
    chanceNow,
    bench(n = 60) { const t0 = performance.now(); for (let i = 0; i < n; i++) { draw(); c.getImageData(0, 0, 1, 1); } return +((performance.now() - t0) / n).toFixed(2); },
    debug: () => ({ state, tWrite, tGasp, episodeAt, episodeRolled, chance: chanceNow(), live: createGlassNote.live }),
    destroy() {
      if (!alive) return; alive = false; if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis);
      cv.remove(); createGlassNote.live--;
    },
    canvas: cv,
  };
}
      return { createGlassNote, NOTE_DEFAULTS, NOTE_GEO, NOTE_LIGHT };
    })();

    // 待办与灵感用到的 SVG 素材（来自 待办与灵感_设置页和素材.zip 的 svg/；assets/svg/ 里也有原件）
    const AQ_SVG = {"fishbone-barcode":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"204\" height=\"34\" viewBox=\"0 0 204 34\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M8,17 Q14,5 30,9 L34,17 L30,25 Q14,29 8,17 Z\" stroke-width=\"1.6\"/><circle cx=\"18\" cy=\"15\" r=\"2\" fill=\"currentColor\" stroke=\"none\"/> <line x1=\"34\" y1=\"17\" x2=\"168\" y2=\"17\" stroke-width=\"1.6\"/><line x1=\"40\" y1=\"8\" x2=\"40\" y2=\"26\" stroke-width=\"2.2\"/><line x1=\"45\" y1=\"11\" x2=\"45\" y2=\"23\" stroke-width=\"1.2\"/><line x1=\"50\" y1=\"6\" x2=\"50\" y2=\"28\" stroke-width=\"1.2\"/><line x1=\"55\" y1=\"10\" x2=\"55\" y2=\"24\" stroke-width=\"2.2\"/><line x1=\"60\" y1=\"7\" x2=\"60\" y2=\"27\" stroke-width=\"1.2\"/><line x1=\"65\" y1=\"12\" x2=\"65\" y2=\"22\" stroke-width=\"1.2\"/><line x1=\"70\" y1=\"5\" x2=\"70\" y2=\"29\" stroke-width=\"2.2\"/><line x1=\"75\" y1=\"9\" x2=\"75\" y2=\"25\" stroke-width=\"1.2\"/><line x1=\"80\" y1=\"11\" x2=\"80\" y2=\"23\" stroke-width=\"1.2\"/><line x1=\"85\" y1=\"6\" x2=\"85\" y2=\"28\" stroke-width=\"2.2\"/><line x1=\"90\" y1=\"8\" x2=\"90\" y2=\"26\" stroke-width=\"1.2\"/><line x1=\"95\" y1=\"10\" x2=\"95\" y2=\"24\" stroke-width=\"1.2\"/><line x1=\"100\" y1=\"5\" x2=\"100\" y2=\"29\" stroke-width=\"2.2\"/><line x1=\"105\" y1=\"11\" x2=\"105\" y2=\"23\" stroke-width=\"1.2\"/><line x1=\"110\" y1=\"7\" x2=\"110\" y2=\"27\" stroke-width=\"1.2\"/><line x1=\"115\" y1=\"9\" x2=\"115\" y2=\"25\" stroke-width=\"2.2\"/><line x1=\"120\" y1=\"6\" x2=\"120\" y2=\"28\" stroke-width=\"1.2\"/><line x1=\"125\" y1=\"12\" x2=\"125\" y2=\"22\" stroke-width=\"1.2\"/><line x1=\"130\" y1=\"8\" x2=\"130\" y2=\"26\" stroke-width=\"2.2\"/><line x1=\"135\" y1=\"5\" x2=\"135\" y2=\"29\" stroke-width=\"1.2\"/><line x1=\"140\" y1=\"10\" x2=\"140\" y2=\"24\" stroke-width=\"1.2\"/><line x1=\"145\" y1=\"7\" x2=\"145\" y2=\"27\" stroke-width=\"2.2\"/><line x1=\"150\" y1=\"11\" x2=\"150\" y2=\"23\" stroke-width=\"1.2\"/><line x1=\"155\" y1=\"6\" x2=\"155\" y2=\"28\" stroke-width=\"1.2\"/><line x1=\"160\" y1=\"9\" x2=\"160\" y2=\"25\" stroke-width=\"2.2\"/> <path d=\"M168,17 L186,6 Q181,17 186,28 Z\" stroke-width=\"1.6\"/></svg>","pen-dark":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"84\" viewBox=\"0 0 22 84\"> <circle cx=\"11\" cy=\"4\" r=\"3\" fill=\"none\" stroke=\"rgba(225,240,255,.85)\" stroke-width=\"1.2\"/> <rect x=\"4\" y=\"7\" width=\"14\" height=\"24\" rx=\"4\" fill=\"#4a66a8\"/><rect x=\"15\" y=\"9\" width=\"2.5\" height=\"16\" rx=\"1\" fill=\"#2b3d74\"/> <rect x=\"4\" y=\"29\" width=\"14\" height=\"42\" rx=\"2\" fill=\"#f2f4f8\" stroke=\"#c9d2e3\" stroke-width=\"1\"/> <path d=\"M4,71 L18,71 L13.5,80 L8.5,80 Z\" fill=\"#c9d2e3\"/><path d=\"M9.5,80 L12.5,80 L11,83.5 Z\" fill=\"#a9c6f5\"/></svg>","pen-light":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"84\" viewBox=\"0 0 22 84\"> <circle cx=\"11\" cy=\"4\" r=\"3\" fill=\"none\" stroke=\"rgba(90,120,170,.75)\" stroke-width=\"1.2\"/> <rect x=\"4\" y=\"7\" width=\"14\" height=\"24\" rx=\"4\" fill=\"#6f92dc\"/><rect x=\"15\" y=\"9\" width=\"2.5\" height=\"16\" rx=\"1\" fill=\"#4767b6\"/> <rect x=\"4\" y=\"29\" width=\"14\" height=\"42\" rx=\"2\" fill=\"#f2f4f8\" stroke=\"#c9d2e3\" stroke-width=\"1\"/> <path d=\"M4,71 L18,71 L13.5,80 L8.5,80 Z\" fill=\"#c9d2e3\"/><path d=\"M9.5,80 L12.5,80 L11,83.5 Z\" fill=\"#26356b\"/></svg>","pen-uncapped-dark":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"84\" viewBox=\"0 0 22 84\"><rect x=\"4\" y=\"29\" width=\"14\" height=\"42\" rx=\"2\" fill=\"#f2f4f8\" stroke=\"#c9d2e3\" stroke-width=\"1\"/> <path d=\"M4,71 L18,71 L13.5,80 L8.5,80 Z\" fill=\"#c9d2e3\"/><path d=\"M9.5,80 L12.5,80 L11,83.5 Z\" fill=\"#a9c6f5\"/></svg>","pen-uncapped-light":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"84\" viewBox=\"0 0 22 84\"><rect x=\"4\" y=\"29\" width=\"14\" height=\"42\" rx=\"2\" fill=\"#f2f4f8\" stroke=\"#c9d2e3\" stroke-width=\"1\"/> <path d=\"M4,71 L18,71 L13.5,80 L8.5,80 Z\" fill=\"#c9d2e3\"/><path d=\"M9.5,80 L12.5,80 L11,83.5 Z\" fill=\"#26356b\"/></svg>","receipt-lace-tile":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"9\" viewBox=\"0 0 12 9\"> <path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M0,9 A6,6 0 0 1 12,9 Z M6,5.7 a1.3,1.3 0 1 0 0.01,0 Z\"/></svg>","receipt-zigzag-tile":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"7\" height=\"8\" viewBox=\"0 0 7 8\"> <path fill=\"currentColor\" d=\"M0,0 H7 V2 L3.5,8 L0,2 Z\"/></svg>","stamp-done":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"56\" viewBox=\"0 0 120 56\"> <g transform=\"rotate(-12 60 28)\" fill=\"none\" stroke=\"currentColor\"><rect x=\"8\" y=\"10\" width=\"104\" height=\"36\" rx=\"6\" stroke-width=\"2\"/><rect x=\"12\" y=\"14\" width=\"96\" height=\"28\" rx=\"4\" stroke-width=\"1\"/> <text x=\"60\" y=\"36\" text-anchor=\"middle\" font-size=\"20\" font-weight=\"700\" letter-spacing=\"3\" fill=\"currentColor\" stroke=\"none\" font-family=\"Noto Sans SC,PingFang SC,sans-serif\">已上齐</text></g></svg>","stamp-watch":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"54\" height=\"54\" viewBox=\"0 0 54 54\"> <g transform=\"rotate(14 27 27)\" fill=\"none\" stroke=\"currentColor\"><circle cx=\"27\" cy=\"27\" r=\"24\" stroke-width=\"2\"/> <path d=\"M19,14 Q22,10 28,10 Q32,10 33,13 L35,10.5 L34.5,14 L35,17.5 L33,15 Q32,18 28,18 Q22,18 19,14 Z\" fill=\"currentColor\" stroke=\"none\"/> <text x=\"27\" y=\"31\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\" font-family=\"Noto Sans SC,PingFang SC,sans-serif\">本鱼</text> <text x=\"27\" y=\"44\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\" font-family=\"Noto Sans SC,PingFang SC,sans-serif\">监督</text></g></svg>","suction-cup-dark":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"34\" viewBox=\"0 0 40 34\"> <rect x=\"17\" y=\"0\" width=\"6\" height=\"14\" rx=\"3\" fill=\"rgba(200,226,255,.30)\" stroke=\"rgba(225,240,255,.85)\" stroke-width=\"1\"/> <ellipse cx=\"20\" cy=\"23\" rx=\"17\" ry=\"9\" fill=\"rgba(200,226,255,.30)\" stroke=\"rgba(225,240,255,.85)\" stroke-width=\"1.3\"/> <path d=\"M9,20 Q14,16 22,16\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".85\" stroke-width=\"1.6\" stroke-linecap=\"round\"/></svg>","suction-cup-light":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"34\" viewBox=\"0 0 40 34\"> <rect x=\"17\" y=\"0\" width=\"6\" height=\"14\" rx=\"3\" fill=\"rgba(150,180,225,.22)\" stroke=\"rgba(90,120,170,.75)\" stroke-width=\"1\"/> <ellipse cx=\"20\" cy=\"23\" rx=\"17\" ry=\"9\" fill=\"rgba(150,180,225,.22)\" stroke=\"rgba(90,120,170,.75)\" stroke-width=\"1.3\"/> <path d=\"M9,20 Q14,16 22,16\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".85\" stroke-width=\"1.6\" stroke-linecap=\"round\"/></svg>","suction-cup-pressed-dark":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"34\" viewBox=\"0 0 40 34\"> <rect x=\"17\" y=\"3\" width=\"6\" height=\"14\" rx=\"3\" fill=\"rgba(200,226,255,.30)\" stroke=\"rgba(225,240,255,.85)\" stroke-width=\"1\"/> <ellipse cx=\"20\" cy=\"24\" rx=\"19\" ry=\"6\" fill=\"rgba(200,226,255,.30)\" stroke=\"rgba(225,240,255,.85)\" stroke-width=\"1.3\"/> <path d=\"M7,22 Q13,19 22,19\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".85\" stroke-width=\"1.5\" stroke-linecap=\"round\"/></svg>","suction-cup-pressed-light":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"34\" viewBox=\"0 0 40 34\"> <rect x=\"17\" y=\"3\" width=\"6\" height=\"14\" rx=\"3\" fill=\"rgba(150,180,225,.22)\" stroke=\"rgba(90,120,170,.75)\" stroke-width=\"1\"/> <ellipse cx=\"20\" cy=\"24\" rx=\"19\" ry=\"6\" fill=\"rgba(150,180,225,.22)\" stroke=\"rgba(90,120,170,.75)\" stroke-width=\"1.3\"/> <path d=\"M7,22 Q13,19 22,19\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".85\" stroke-width=\"1.5\" stroke-linecap=\"round\"/></svg>","whale-logo":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"26\" height=\"20\" viewBox=\"0 0 26 20\"> <path d=\"M2,11 Q4,3 13,3 Q21,3 22,9 L25,5 L24,12 L25,18 L21,14 Q18,18 11,18 Q3,18 2,11 Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/> <circle cx=\"8\" cy=\"9\" r=\"1.3\" fill=\"currentColor\"/></svg>"};

    // ── 小票 / 荧光笔 / 灵感字 的外观参数（0.47.0）────────────────────────
    // 参数名和默认值对齐「大肥鱼待办小票-参数预览.html」；默认值采用 jey 2026-12-20 调好的版本（right 1.5 / w 154 / shadowA 0），可在 设置 → 待办与灵感 → 外观参数 里调。
    // 存 localStorage['dsh-aquarium:receipt-style']：{ params:{...}, colors:{ dark:{...}, light:{...} } }
    const RECEIPT_STYLE_KEY = 'dsh-aquarium:receipt-style';
    const RS_THEMES = {
      dark: { bg: '#12141b', paper: '#EFE8DA', ink: '#2B2E3B', dash: '#B8AE9C', stamp: '#C2474C', hole: '#12141b',
        cup: 'rgba(200,226,255,.30)', cupLine: 'rgba(225,240,255,.85)', shadow: '0,0,0', shadowA: .55,
        penCap: '#4a66a8', penClip: '#2b3d74', penNib: '#a9c6f5', badge: '#7fb4ff' },
      light: { bg: '#F3F6FA', paper: '#FFFDF8', ink: '#2A3352', dash: '#C9C3B8', stamp: '#C2474C', hole: '#F3F6FA',
        cup: 'rgba(150,180,225,.22)', cupLine: 'rgba(90,120,170,.75)', shadow: '38,53,107', shadowA: .20,
        penCap: '#6f92dc', penClip: '#4767b6', penNib: '#26356b', badge: '#6f92dc' },
    };
    // [key, 分组, 标签, min, max, step, 默认, 单位]
    const RS_DEFS = [
      ['right', 'pos', '离右边', 0, 20, 0.1, 1.5, '%'], ['top', 'pos', '离顶部', 0, 30, 0.1, 5, '%'],
      ['w', 'size', '小票宽', 120, 420, 1, 154, 'px'], ['rot', 'size', '倾斜', -10, 10, 0.1, -2, '°'],
      ['padX', 'size', '左右内边距', 4, 40, 1, 16, 'px'], ['padY', 'size', '上下内边距', 4, 40, 1, 10, 'px'],
      ['gap', 'size', '区块间距', 2, 24, 1, 10, 'px'], ['itemGap', 'size', '条目间距', 0, 24, 1, 9, 'px'],
      ['maxShow', 'size', '最多显示', 1, 12, 1, 5, '条'],
      ['titleSize', 'text', '抬头字号', 8, 24, 0.5, 13, 'px'], ['subSize', 'text', '副标题字号', 7, 20, 0.5, 11, 'px'],
      ['itemSize', 'text', '条目字号', 8, 22, 0.5, 12, 'px'], ['lineH', 'text', '条目行高', 1, 2.2, 0.05, 1.5, '×'],
      ['dotSize', 'text', '点阵字号', 6, 18, 0.5, 10, 'px'], ['footSize', 'text', '票尾字号', 7, 18, 0.5, 11, 'px'],
      ['doneAlpha', 'text', '完成后透明度', 0.1, 1, 0.01, 0.42, ''],
      ['laceR', 'edge', '花边半径', 3, 10, 0.5, 6, 'px'], ['holeR', 'edge', '花边孔', 0, 3, 0.1, 1.3, 'px'],
      ['zigW', 'edge', '锯齿宽', 3, 16, 0.5, 7, 'px'], ['zigH', 'edge', '锯齿高', 2, 14, 0.5, 7, 'px'],
      ['shadowBlur', 'edge', '阴影模糊', 0, 40, 1, 12, 'px'], ['shadowY', 'edge', '阴影下移', 0, 30, 1, 8, 'px'], ['shadowA', 'edge', '阴影浓度', 0, 1, 0.01, 0, ''],
      ['cupScale', 'cup', '吸盘大小', 0.4, 2, 0.05, 1, '×'], ['cupX', 'cup', '左右偏移', -120, 120, 1, 0, 'px'], ['cupY', 'cup', '上下偏移', -40, 40, 1, 0, 'px'],
      ['penScale', 'pen', '笔大小', 0.4, 2, 0.05, 1, '×'], ['penX', 'pen', '离小票左边', -40, 120, 1, 30, 'px'], ['penY', 'pen', '上下', -40, 120, 1, 2, 'px'],
      ['penRot', 'pen', '笔角度', -40, 40, 1, -10, '°'],
      ['stampSize', 'parts', '监督章大小', 24, 90, 1, 50, 'px'], ['stampRot', 'parts', '监督章角度', -45, 45, 1, 14, '°'],
      ['barW', 'parts', '条码宽度', 30, 100, 1, 86, '%'],
      ['ideaSize', 'idea', '字号', 10, 40, 0.5, 18, 'px'], ['ideaLH', 'idea', '行距', 1, 2.4, 0.05, 1.6, '×'],
      ['ideaGap', 'idea', '离小票下沿', -200, 300, 1, 24, 'px'], ['ideaX', 'idea', '离右边多出', -100, 200, 1, 0, 'px'],
      ['ideaGlow', 'idea', '发光强度', 0, 2, 0.05, 1, '×'], ['ideaMax', 'idea', '最多显示', 1, 8, 1, 5, '条'],
    ];
    const RS_CHECKS = [
      ['showCup', 'cup', '显示吸盘', true], ['showPen', 'pen', '显示荧光笔', true], ['showBadge', 'pen', '显示角标（数字自动 = 已记录灵感数）', true],
      ['badgeStar', 'pen', '角标金星（有没看过的新灵感时显示）', true],
      ['showLogo', 'parts', '鲸鱼 logo', true], ['showNo', 'parts', '单号 + 日期', true], ['showBar', 'parts', '鱼骨条码', true],
      ['showStamp', 'parts', '「本鱼监督」章', true], ['showFoot', 'parts', '显示票尾', true],
      ['lightWhiteHalo', 'idea', '亮色用白色光晕（压在深色头发上也看得清）', true],
    ];
    const RS_TEXT_DEFS = [
      ['title', '抬头', '大肥鱼女仆咖啡'], ['sub', '副标题', '主人的待办'],
      ['no', '单号（{no} = 小票单号）', 'NO.{no}'], ['date', '日期（{date} = 现在）', '{date}'],
      ['barText', '条码下文字（{noRaw} {dateCompact}）', '{noRaw} {dateCompact}'],
      ['foot', '票尾（可空）', '请主人按时完成～♡'],
    ];
    const RS_COLORS = [['paper', '纸色'], ['ink', '墨色'], ['dash', '虚线'], ['stamp', '印章'], ['bg', '预览背景']];
    const RS_DEFAULTS = (() => {
      const p = {};
      for (const d of RS_DEFS) p[d[0]] = d[6];
      for (const c of RS_CHECKS) p[c[0]] = c[3];
      for (const t of RS_TEXT_DEFS) p[t[0]] = t[2];
      p.collapsed = false;
      return p;
    })();
    const ReceiptStyle = (function () {
      function sanitizeParams(raw) {
        const out = { ...RS_DEFAULTS };
        if (!raw || typeof raw !== 'object') return out;
        for (const d of RS_DEFS) {
          const k = d[0];
          if (raw[k] != null && Number.isFinite(Number(raw[k]))) out[k] = Math.max(d[3], Math.min(d[4], Number(raw[k])));
        }
        for (const c of RS_CHECKS) if (typeof raw[c[0]] === 'boolean') out[c[0]] = raw[c[0]];
        for (const t of RS_TEXT_DEFS) if (typeof raw[t[0]] === 'string') out[t[0]] = raw[t[0]].slice(0, 80);
        out.collapsed = raw.collapsed === true;
        return out;
      }
      function read() {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(RECEIPT_STYLE_KEY) || 'null'); } catch { saved = null; }
        const params = sanitizeParams(saved && saved.params);
        const colors = { dark: {}, light: {} };
        if (saved && saved.colors && typeof saved.colors === 'object') {
          for (const th of ['dark', 'light']) {
            if (saved.colors[th] && typeof saved.colors[th] === 'object') {
              for (const [k] of RS_COLORS) if (typeof saved.colors[th][k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.colors[th][k])) colors[th][k] = saved.colors[th][k];
            }
          }
        }
        return { params, colors };
      }
      function write(state) {
        try { localStorage.setItem(RECEIPT_STYLE_KEY, JSON.stringify({ params: sanitizeParams(state.params), colors: state.colors || {} })); } catch { /* ignore */ }
      }
      function themeFor(style, light) {
        const key = light ? 'light' : 'dark';
        const th = { ...RS_THEMES[key], ...((style && style.colors && style.colors[key]) || {}) };
        if (style && style.params) {
          if (style.params.shadowA >= 0) th.shadowA = style.params.shadowA;
        }
        return th;
      }
      function fmtText(tpl, data) {
        const map = {
          no: String(data.no ?? 0).padStart(4, '0'),
          noRaw: String(data.no ?? 0).padStart(4, '0'),
          date: data.date || '',
          dateCompact: data.dateCompact || '',
          total: String(data.total ?? 0),
          done: String(data.done ?? 0),
        };
        return String(tpl == null ? '' : tpl).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
      }
      function fmtVal(v, u) {
        const n = Number(v);
        const s = (Math.abs(n) >= 100 || Number.isInteger(n)) ? String(n) : n.toFixed(Math.abs(n) < 1 && n !== 0 ? 2 : 1);
        return s + (u === '%' || u === '°' || u === '×' ? u : '');
      }
      function toHex(c) {
        if (/^#[0-9a-f]{6}$/i.test(c)) return c;
        try { const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = c; return cv.fillStyle.length === 7 ? cv.fillStyle : '#000000'; } catch { return '#000000'; }
      }
      function timeTokens(ms = Date.now()) {
        const d = new Date(ms);
        const p = (v) => String(v).padStart(2, '0');
        return { date: `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`, dateCompact: `${p(d.getMonth() + 1)}${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}` };
      }
      return { key: RECEIPT_STYLE_KEY, defs: RS_DEFS, checks: RS_CHECKS, textDefs: RS_TEXT_DEFS, colors: RS_COLORS, defaults: RS_DEFAULTS, themes: RS_THEMES, sanitizeParams, read, write, themeFor, fmtText, fmtVal, toHex, timeTokens };
    })();


    // 设置页里的迷你 SVG 预览（复用参数预览器的小票/荧光笔/灵感字画法）
    const TiPreview = (function () {
      const SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
      const DOT = '"DotGothic16",Consolas,monospace';
      const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      let measureCtx = null;
      function ctx2d() {
        if (!measureCtx) { try { measureCtx = document.createElement('canvas').getContext('2d'); } catch { measureCtx = null; } }
        return measureCtx;
      }
      function wrap(text, font, maxW) {
        const out = []; let cur = '';
        const m = ctx2d();
        if (!m || !m.measureText) return [String(text || '')];
        try { m.font = font; } catch { /* ignore */ }
        for (const ch of Array.from(String(text || ''))) {
          if (cur && m.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; } else cur += ch;
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      }
      function cupSvg(c, x, y, s) {
        return `<g transform="translate(${x},${y}) scale(${s})"><rect x="17" y="0" width="6" height="14" rx="3" fill="${c.cup}" stroke="${c.cupLine}" stroke-width="1"/>
        <ellipse cx="20" cy="23" rx="17" ry="9" fill="${c.cup}" stroke="${c.cupLine}" stroke-width="1.3"/>
        <path d="M9,20 Q14,16 22,16" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.6" stroke-linecap="round"/></g>`;
      }
      function penSvg(c, x, y, s, rot, uncapped) {
        let body = '';
        if (!uncapped) {
          body += `<rect x="4" y="7" width="14" height="24" rx="4" fill="${c.penCap}"/><rect x="15" y="9" width="2.5" height="16" rx="1" fill="${c.penClip}"/>`;
          body += `<rect x="4" y="29" width="14" height="42" rx="2" fill="#f2f4f8" stroke="#c9d2e3" stroke-width="1"/>`;
          body += `<path d="M4,71 L18,71 L13.5,80 L8.5,80 Z" fill="#c9d2e3"/><path d="M9.5,80 L12.5,80 L11,83.5 Z" fill="${c.penNib}"/>`;
        } else {
          body += `<rect x="4" y="12" width="14" height="59" rx="2" fill="#f2f4f8" stroke="#c9d2e3" stroke-width="1"/>`;
          body += `<path d="M4,71 L18,71 L13.5,80 L8.5,80 Z" fill="#c9d2e3"/><path d="M9.5,80 L12.5,80 L11,83.5 Z" fill="${c.penNib}"/>`;
        }
        return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s}) translate(-11,0)">
        <circle cx="11" cy="4" r="3" fill="none" stroke="${c.cupLine}" stroke-width="1.2"/>${body}</g>`;
      }
      function badgeSvg(c, x, y, s, n, star) {
        const r = 11 * s;
        const txt = String(n);
        const fs = txt.length >= 4 ? 6 * s : (txt.length === 3 ? 8 * s : 11 * s);
        return `<g><circle cx="${x}" cy="${y}" r="${r}" fill="${c.badge}"/>
        <text x="${x}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-family='${SANS}' font-weight="700" font-size="${fs}" fill="#0d1a33">${esc(txt)}</text>
        ${star ? `<text x="${x + r * 0.75}" y="${y - r * 0.85}" text-anchor="middle" dominant-baseline="central" font-size="${11 * s}" fill="#d9b667">✦</text>` : ''}</g>`;
      }
      function fishbone(ink, x, y, w) {
        const s = w / 204;
        const hs = [9, 6, 11, 7, 10, 5, 12, 8, 6, 11, 9, 7, 12, 6, 10, 8, 11, 5, 9, 12, 7, 10, 6, 11, 8];
        let ribs = '', bx = 40;
        hs.forEach((h, i) => { ribs += `<line x1="${bx}" y1="${17 - h}" x2="${bx}" y2="${17 + h}" stroke-width="${i % 3 ? 1.2 : 2.2}"/>`; bx += 5; });
        return `<g transform="translate(${x},${y}) scale(${s})" fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8,17 Q14,5 30,9 L34,17 L30,25 Q14,29 8,17 Z" stroke-width="1.6"/><circle cx="18" cy="15" r="2" fill="${ink}" stroke="none"/>
        <line x1="34" y1="17" x2="168" y2="17" stroke-width="1.6"/>${ribs}<path d="M168,17 L186,6 Q181,17 186,28 Z" stroke-width="1.6"/></g>`;
      }
      function receiptBody(p, c, items, data) {
        const w = p.w, px = p.padX;
        const parts = [];
        let y = 0;
        const r = Math.max(0.5, p.laceR), n = Math.max(1, Math.ceil(w / (2 * r)));
        let lace = `M0,${r * 1.5} `;
        for (let i = 0; i < n; i++) lace += `a${r},${r} 0 0,1 ${2 * r},0 `;
        const laceH = r * 1.5;
        parts.push(`<path d="${lace}V${laceH} Z" fill="${c.paper}"/>`);
        if (p.holeR > 0) for (let i = 0; i < n; i++) parts.push(`<circle cx="${r + 2 * r * i}" cy="${laceH - r * 0.35}" r="${p.holeR}" fill="${c.hole}"/>`);
        y = laceH;
        const bodyTop = y;
        const content = [];
        let cy = y + p.padY;
        const tH = Math.max(p.titleSize * 1.35 + p.subSize * 1.3, p.showLogo ? 20 * (p.titleSize / 13) : 0);
        let tx = px;
        if (p.showLogo) {
          const ls = p.titleSize / 13;
          content.push(`<g transform="translate(${px},${cy + (tH - 20 * ls) / 2}) scale(${ls})"><path d="M2,11 Q4,3 13,3 Q21,3 22,9 L25,5 L24,12 L25,18 L21,14 Q18,18 11,18 Q3,18 2,11 Z" fill="none" stroke="${c.ink}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="8" cy="9" r="1.3" fill="${c.ink}"/></g>`);
          tx = px + 26 * (p.titleSize / 13) + 8;
        }
        content.push(`<text x="${tx}" y="${cy + p.titleSize * 1.05}" font-family='${SANS}' font-weight="700" font-size="${p.titleSize}" letter-spacing="${p.titleSize * 0.06}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.title, data))}</text>`);
        content.push(`<text x="${tx}" y="${cy + p.titleSize * 1.35 + p.subSize * 1.0}" font-family='${SANS}' font-weight="500" font-size="${p.subSize}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.sub, data))}</text>`);
        cy += tH + p.gap;
        if (p.showNo) {
          content.push(`<text x="${px}" y="${cy + p.dotSize}" font-family='${DOT}' font-size="${p.dotSize}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.no, data))}</text>`);
          content.push(`<text x="${w - px}" y="${cy + p.dotSize}" text-anchor="end" font-family='${DOT}' font-size="${p.dotSize}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.date, data))}</text>`);
          cy += p.dotSize * 1.3 + p.gap;
        }
        const dash = (yy) => content.push(`<line x1="${px}" y1="${yy}" x2="${w - px}" y2="${yy}" stroke="${c.dash}" stroke-width="1" stroke-dasharray="3 3"/>`);
        dash(cy); cy += p.gap;
        const font = `400 ${p.itemSize}px ${SANS}`, lh = p.itemSize * p.lineH, box = p.itemSize * 0.85;
        const shown = items.slice(0, Math.max(1, Math.round(p.maxShow))), more = items.length - shown.length;
        for (const it of shown) {
          const tagW = it.isNew ? p.dotSize * 2.4 + 6 : 0;
          const lines = wrap(it.text, font, w - px * 2 - box - 8 - tagW);
          const op = it.done ? p.doneAlpha : 1;
          content.push(`<g opacity="${op}"><rect x="${px}" y="${cy + (lh - box) / 2}" width="${box}" height="${box}" rx="${box * 0.18}" fill="none" stroke="${c.ink}" stroke-width="1.5"/>`
            + (it.done ? `<path d="M${px + box * .2},${cy + lh / 2} l${box * .25},${box * .25} l${box * .45},${-box * .55}" fill="none" stroke="${c.ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>` : '')
            + lines.map((ln, i) => `<text x="${px + box + 8}" y="${cy + lh * i + lh / 2}" dominant-baseline="central" font-family='${SANS}' font-size="${p.itemSize}" fill="${c.ink}">${esc(ln)}</text>`).join('')
            + (it.isNew ? `<rect x="${w - px - tagW + 4}" y="${cy + lh / 2 - p.dotSize * 0.75}" width="${tagW - 4}" height="${p.dotSize * 1.5}" fill="none" stroke="${c.ink}" stroke-width="1"/><text x="${w - px - (tagW - 4) / 2}" y="${cy + lh / 2}" text-anchor="middle" dominant-baseline="central" font-family='${DOT}' font-size="${p.dotSize}" fill="${c.ink}">NEW</text>` : '')
            + `</g>`);
          cy += lines.length * lh + p.itemGap;
        }
        if (more > 0) { content.push(`<text x="${px + box + 8}" y="${cy + p.itemSize * 0.6}" dominant-baseline="central" font-family='${SANS}' font-size="${p.itemSize * 0.88}" fill="${c.ink}" opacity=".55">……还有 ${more} 项</text>`); cy += p.itemSize * 1.3 + p.itemGap; }
        cy += p.gap - p.itemGap; dash(cy); cy += p.gap;
        const doneN = items.filter((i) => i.done).length;
        content.push(`<text x="${px}" y="${cy + p.itemSize * 0.9}" font-family='${SANS}' font-weight="700" font-size="${p.itemSize}" fill="${c.ink}">合计</text>`);
        content.push(`<text x="${w - px}" y="${cy + p.itemSize * 0.9}" text-anchor="end" font-family='${DOT}' font-size="${p.dotSize * 1.1}" fill="${c.ink}">${items.length} 项 · 已完成 ${doneN}</text>`);
        cy += p.itemSize * 1.3 + p.gap;
        let barTop = cy, barH = 0;
        if (p.showBar) {
          const bw = (w - px * 2) * p.barW / 100; barH = bw / 204 * 34;
          content.push(fishbone(c.ink, (w - bw) / 2, cy, bw));
          cy += barH + 2;
          content.push(`<text x="${w / 2}" y="${cy + p.dotSize}" text-anchor="middle" font-family='${DOT}' font-size="${p.dotSize}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.barText, data))}</text>`);
          cy += p.dotSize * 1.4 + p.gap * 0.6;
        }
        if (p.showFoot) { content.push(`<text x="${w / 2}" y="${cy + p.footSize}" text-anchor="middle" font-family='${SANS}' font-size="${p.footSize}" fill="${c.ink}">${esc(ReceiptStyle.fmtText(p.foot, data))}</text>`); cy += p.footSize * 1.4; }
        cy += p.padY;
        const bodyH = cy - bodyTop;
        parts.push(`<rect x="0" y="${bodyTop - 0.5}" width="${w}" height="${bodyH + 1}" fill="${c.paper}"/>`);
        parts.push(...content);
        if (p.showStamp) {
          const s = p.stampSize, sx = w - 8 - s / 2, sy = (p.showBar ? barTop + barH / 2 : cy - s);
          parts.push(`<g transform="translate(${sx},${sy}) rotate(${p.stampRot})" opacity=".8"><circle r="${s / 2 - 1}" fill="none" stroke="${c.stamp}" stroke-width="2"/>
          <path transform="translate(${-s * 0.18},${-s * 0.28}) scale(${s / 50})" d="M1,5 Q4,1 10,1 Q14,1 15,4 L17,1.5 L16.5,5 L17,8.5 L15,6 Q14,9 10,9 Q4,9 1,5 Z" fill="${c.stamp}"/>
          <text y="${s * 0.04}" text-anchor="middle" dominant-baseline="central" font-family='${SANS}' font-weight="700" font-size="${s * 0.22}" fill="${c.stamp}">本鱼</text>
          <text y="${s * 0.28}" text-anchor="middle" dominant-baseline="central" font-family='${SANS}' font-weight="700" font-size="${s * 0.22}" fill="${c.stamp}">监督</text></g>`);
        }
        const zy = bodyTop + bodyH; let zig = `M0,${zy} H${w} `; let zx = w, up = true;
        while (zx > 0) { const nx = Math.max(0, zx - p.zigW / 2); zig += `L${nx},${up ? zy + p.zigH : zy} `; zx = nx; up = !up; }
        parts.push(`<path d="${zig}Z" fill="${c.paper}"/>`);
        return { body: parts.join(''), h: zy + p.zigH };
      }
      function collapsedBody(p, c, count) {
        const w = 62, parts = [];
        parts.push(`<rect x="0" y="0" width="${w}" height="44" rx="2" fill="${c.paper}"/>`);
        parts.push(`<text x="${w / 2}" y="15" text-anchor="middle" font-family='${SANS}' font-weight="700" font-size="10" fill="${c.ink}">待办</text>`);
        parts.push(`<text x="${w / 2}" y="35" text-anchor="middle" font-family='${DOT}' font-size="19" fill="${c.ink}">${count}</text>`);
        let zig = `M0,44 H${w} `; let zx = w, up = true;
        while (zx > 0) { const nx = Math.max(0, zx - 4); zig += `L${nx},${up ? 50 : 44} `; zx = nx; up = !up; }
        parts.push(`<path d="${zig}Z" fill="${c.paper}"/>`);
        return { body: parts.join(''), h: 50, w };
      }
      function render(style, themeName, todos, receipt, ideas) {
        try {
          const p = (style && style.params) || ReceiptStyle.defaults;
          const c = ReceiptStyle.themeFor(style, themeName === 'light');
          const timeTok = ReceiptStyle.timeTokens(Date.now());
          const todoList = (todos || []).filter((it) => it && typeof it.text === 'string' && it.text.trim());
          const sorted = [...todoList].sort((a, b) => (Number(!!a.done) - Number(!!b.done)) || ((a.createdAt || 0) - (b.createdAt || 0)));
          const today = new Date(); const sameDay = (ms) => { const d = new Date(Number(ms) || 0); return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate(); };
          const items = sorted.map((it) => ({ text: it.text, done: !!it.done, isNew: !it.done && !it.carriedFrom && sameDay(it.createdAt) }));
          const data = { no: receipt && Number.isFinite(Number(receipt.no)) ? receipt.no : 0, date: timeTok.date, dateCompact: timeTok.dateCompact, total: items.length, done: items.filter((i) => i.done).length };
          const W = 560, baseH = 560;
          const ax = W - W * (p.right || 0) / 100 - (p.collapsed ? 62 : p.w) / 2, ay = baseH * (p.top || 0) / 100;
          const R = p.collapsed ? collapsedBody(p, c, items.filter((i) => !i.done).length) : receiptBody(p, c, items, data);
          const rw = p.collapsed ? 62 : p.w;
          const shadowA = p.shadowA >= 0 ? p.shadowA : c.shadowA;
          const cupS = p.cupScale, cupW = 40 * cupS, cupX = rw / 2 - cupW / 2 + p.cupX, cupY = -24 * cupS + p.cupY;
          const ilAll = (ideas || []).filter((it) => it && String(it.title || it.full || it.text || '').trim());
          const ideaCountAll = (ideas || []).length;
          const ideaHasNew = ilAll.some((it) => !it.seen && !(it.realizedAt || it.done));
          let g = `<g transform="translate(${ax},${ay}) rotate(${p.rot || 0}) translate(${-rw / 2},0)">`;
          if (p.showPen) {
            const pxp = -p.penX, pyp = p.penY + 14;
            if (p.showCup) g += `<path d="M${cupX + cupW / 2},${cupY + 6 * cupS} L${pxp},${pyp + 4 * p.penScale}" stroke="${c.cupLine}" stroke-opacity=".6" stroke-width="1.2" fill="none"/>`;
            g += `<g filter="url(#sh)">${penSvg(c, pxp, pyp, p.penScale, p.penRot, false)}</g>`;
            if (p.showBadge) g += badgeSvg(c, pxp - 22 * p.penScale, pyp + 26 * p.penScale, p.penScale, ideaCountAll, p.badgeStar && ideaHasNew);
          }
          g += `<g filter="url(#sh)">${R.body}</g>`;
          if (p.showCup) g += cupSvg(c, cupX, cupY, cupS);
          g += `</g>`;
          // 灵感字（右侧，贴小票右边线，在小票下沿下面）
          const maxIdea = Math.max(1, Math.min(8, Math.round(p.ideaMax || 5)));
          const il = ilAll;
          const byNew = [...il].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          const pick = [...byNew.filter((it) => it.pinned === true), ...byNew.filter((it) => it.pinned !== true && !it.seen && !(it.realizedAt || it.done)), ...byNew.filter((it) => it.pinned !== true && (it.seen || it.realizedAt || it.done))].slice(0, maxIdea);
          let ideasSvg = '', ideaDefs = '';
          if (pick.length) {
            const dark = themeName !== 'light', k = p.ideaGlow == null ? 1 : p.ideaGlow;
            ideaDefs = dark
              ? `<filter id="glow" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur in="SourceAlpha" stdDeviation="${7 * k}" result="b2"/><feFlood flood-color="#4a66a8" flood-opacity=".95"/><feComposite in2="b2" operator="in" result="g2"/><feGaussianBlur in="SourceAlpha" stdDeviation="${2.5 * k}" result="b1"/><feFlood flood-color="#a9c6f5"/><feComposite in2="b1" operator="in" result="g1"/><feMerge><feMergeNode in="g2"/><feMergeNode in="g1"/><feMergeNode in="g1"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
              : p.lightWhiteHalo
                ? `<filter id="glow" x="-20%" y="-60%" width="140%" height="220%"><feMorphology in="SourceAlpha" operator="dilate" radius="${1.2 * k}" result="d"/><feGaussianBlur in="d" stdDeviation="${1.6 * k}" result="b1"/><feFlood flood-color="#ffffff" flood-opacity=".95"/><feComposite in2="b1" operator="in" result="g1"/><feGaussianBlur in="SourceAlpha" stdDeviation="${3 * k}" result="b2"/><feFlood flood-color="#6f92dc" flood-opacity=".35"/><feComposite in2="b2" operator="in" result="g2"/><feMerge><feMergeNode in="g2"/><feMergeNode in="g1"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
                : `<filter id="glow" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur in="SourceAlpha" stdDeviation="${2.5 * k}" result="b1"/><feFlood flood-color="#6f92dc" flood-opacity=".55"/><feComposite in2="b1" operator="in" result="g1"/><feMerge><feMergeNode in="g1"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
            const ink = dark ? '#f1f5ff' : '#26356b';
            const xR = W - W * (p.right || 0) / 100 + (p.ideaX || 0), y0 = ay + R.h + (p.ideaGap || 0);
            const fam = `'Aquarium Xiaolai','Xiaolai SC',${SANS}`;
            const m = ctx2d(); try { if (m) m.font = `400 ${p.ideaSize}px ${fam}`; } catch { /* ignore */ }
            pick.forEach((it, i) => {
              const done = !!(it.realizedAt || it.done), isNew = !it.seen && !done;
              const label = [...String(it.title || it.full || it.text || '').trim()].slice(0, 8).join('');
              const y = y0 + p.ideaSize * p.ideaLH * (i + 0.7);
              let tw = 0; try { tw = m ? m.measureText(label).width : label.length * p.ideaSize; } catch { tw = label.length * p.ideaSize; }
              const rot = i % 2 ? 1 : -1.5;
              ideasSvg += `<g transform="rotate(${rot} ${xR} ${y})" opacity="${done ? .35 : 1}">`
                + (isNew ? `<text x="${xR - tw - p.ideaSize * 0.35}" y="${y}" text-anchor="end" font-size="${p.ideaSize * 0.9}" fill="#d9b667">✦</text>` : '')
                + `<text x="${xR}" y="${y}" text-anchor="end" font-family="${fam}" font-size="${p.ideaSize}" fill="${ink}" ${done ? '' : 'filter="url(#glow)"'}>${esc(label)}</text>`
                + (done ? `<path d="M${xR - tw - 4},${y - p.ideaSize * 0.3} Q${xR - tw * 0.5},${y - p.ideaSize * 0.42} ${xR + 6},${y - p.ideaSize * 0.36}" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>` : '')
                + `</g>`;
            });
          }
          const vbH = Math.max(baseH, Math.ceil(ay + R.h + Math.max(0, p.ideaGap || 0) + pick.length * p.ideaSize * p.ideaLH + 50));
          return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${vbH}" viewBox="0 0 ${W} ${vbH}" style="display:block;width:100%;height:auto;max-height:520px">`
            + `<rect x="0" y="0" width="${W}" height="${vbH}" fill="${c.bg}" rx="8"/>`
            + `<defs><filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="${p.shadowY}" stdDeviation="${p.shadowBlur / 2}" flood-color="rgb(${c.shadow})" flood-opacity="${shadowA}"/></filter>${ideaDefs}</defs>`
            + g + ideasSvg + `</svg>`;
        } catch (e) {
          try { console.warn('[dsh-aquarium] 小票预览失败', e); } catch { /* ignore */ }
          return '';
        }
      }
      return { render };
    })();

    /* ── 玻璃待办小票（竖长条收据）──────────────────────────────────────
     * 一张竖长条超市小票，贴在壁纸玻璃右上角（小胖鱼上方），列出全部未完成待办。
     * 只展示、不拦截点击；管理仍走对话里的 todo 工具或 设置 → 待办。
     * 画布放在壁纸层里、scrim（暗化）之前：跟着壁纸的不透明度 / 暗化 / 模糊一起变，
     * 像贴在鱼缸玻璃里面。开关：localStorage['dsh-aquarium:glass-todo-on'] === '0' 关闭。
     * 数据：GET /api/aquarium/todos → { ok, items:[{id,text,done,createdAt,doneAt?}] }
     * ─────────────────────────────────────────────────────────────────── */
    const GlassTodo = (function () {
      const ON_KEY = 'dsh-aquarium:glass-todo-on';
      const SANS = '"Noto Sans SC","Microsoft YaHei","PingFang SC","Hiragino Sans GB",sans-serif';
      const MONO = 'Consolas,"Courier New",monospace';

      function hash32(s) {
        let h = 2166136261;
        const str = String(s || '');
        for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
      }
      function mulberry(seed) {
        let a = seed >>> 0;
        return () => {
          a = (a + 0x6D2B79F5) >>> 0;
          let t = a;
          t = Math.imul(t ^ t >>> 15, t | 1);
          t ^= t + Math.imul(t ^ t >>> 7, t | 61);
          return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
      }
      function pad2(n) { return String(n).padStart(2, '0'); }
      function dateTimeText(ms) {
        try {
          const d = new Date(Number.isFinite(Number(ms)) ? Number(ms) : Date.now());
          return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        } catch { return ''; }
      }

      /** 中文按字折行、英文数字按词折行；超出行数用省略号收尾。 */
      function wrapLines(ctx, text, maxWidth, maxLines) {
        const src = String(text || '').replace(/\s+/g, ' ').trim();
        if (!src) return [];
        const tokens = [];
        let buf = '';
        for (const ch of Array.from(src)) {
          if (/[A-Za-z0-9_\-./:%@#&+=]/.test(ch)) buf += ch;
          else { if (buf) { tokens.push(buf); buf = ''; } tokens.push(ch); }
        }
        if (buf) tokens.push(buf);
        const all = [];
        let cur = '';
        const flush = () => { if (cur) { all.push(cur); cur = ''; } };
        for (const tk of tokens) {
          if (tk === ' ' && !cur) continue;
          if (ctx.measureText(cur + tk).width <= maxWidth) { cur += tk; continue; }
          if (cur) flush();
          if (ctx.measureText(tk).width <= maxWidth) { cur = tk; continue; }
          for (const ch of Array.from(tk)) {
            if (!cur || ctx.measureText(cur + ch).width <= maxWidth) cur += ch;
            else { flush(); cur = ch; }
          }
        }
        flush();
        if (all.length <= maxLines) return all;
        const lines = all.slice(0, maxLines);
        let last = lines[maxLines - 1];
        while (last && ctx.measureText(last + '…').width > maxWidth) last = Array.from(last).slice(0, -1).join('');
        lines[maxLines - 1] = last + '…';
        return lines;
      }

      // SVG 素材（小票花边/鱼骨条码/鲸鱼 logo/印章/吸盘/荧光笔）→ Image 缓存
      const IMG_CACHE = new Map();
      let redrawHook = null;
      function imgOf(key, color) {
        const k = key + '|' + (color || '');
        let e = IMG_CACHE.get(k);
        if (e) return e;
        let src = AQ_SVG[key];
        if (!src) return null;
        if (color) src = src.split('currentColor').join(color);
        const Img = (typeof window !== 'undefined' && window.Image) || (typeof Image !== 'undefined' ? Image : null);
        e = { img: null, ready: false, failed: !Img };
        IMG_CACHE.set(k, e);
        if (Img) {
          try {
            const img = new Img();
            img.onload = () => { e.ready = true; try { redrawHook && redrawHook(); } catch { /* ignore */ } };
            img.onerror = () => { e.failed = true; };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
            e.img = img;
          } catch { e.failed = true; }
        }
        return e;
      }
      function drawSvg(ctx, key, color, x, y, w, h, alpha) {
        const e = imgOf(key, color);
        if (!e || !e.ready || !e.img) return false;
        ctx.save();
        if (alpha != null) ctx.globalAlpha *= alpha;
        ctx.drawImage(e.img, x, y, w, h);
        ctx.restore();
        return true;
      }

      function palette(light) {
        return light ? {
          paperTop: '#FFFDF8', paperBot: '#F3EEE2', edge: 'rgba(90,100,120,.34)',
          ink: '#2A3352', inkSoft: 'rgba(42,51,82,.70)', dash: 'rgba(42,51,82,.36)',
          shadow: 'rgba(20,26,40,.28)', tape: 'rgba(224,216,194,.70)', tapeEdge: 'rgba(255,255,255,.75)',
          grain: 'rgba(80,70,50,.04)', sheen: 'rgba(255,255,255,.35)',
          tapeShadow: 'rgba(0,0,0,.18)', cupStroke: 'rgba(90,120,170,.75)', stampRed: '#C2474C',
        } : {
          paperTop: '#F2ECE1', paperBot: '#E7DFCF', edge: 'rgba(255,250,235,.24)',
          ink: '#2B2E3B', inkSoft: 'rgba(43,46,59,.70)', dash: 'rgba(43,46,59,.38)',
          shadow: 'rgba(0,0,0,.48)', tape: 'rgba(240,234,214,.46)', tapeEdge: 'rgba(255,255,255,.40)',
          grain: 'rgba(60,52,38,.055)', sheen: 'rgba(255,255,255,.22)',
          tapeShadow: 'rgba(0,0,0,.25)', cupStroke: 'rgba(225,240,255,.85)', stampRed: '#C2474C',
        };
      }

      function createGlassTodo(opts = {}) {
        const layerEl = opts.layerEl;
        const API = opts.api || '/api/aquarium/todos';
        const POLL_MS = Number.isFinite(opts.pollMs) ? opts.pollMs : 5000;
        let light = !!opts.light;
        const cv = document.createElement('canvas');
        cv.className = 'dsh-wp-todo';
        cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .7s ease;';
        // 放在 scrim 之上、veil 之下：不再被暗化层冲淡（尤其浅色主题下 scrim 是白色，浅色小票会被洗到看不清）
        const scrim = layerEl.querySelector('.dsh-wp-scrim');
        if (scrim && scrim.parentNode === layerEl) layerEl.insertBefore(cv, scrim.nextSibling);
        else layerEl.appendChild(cv);
        const ctx = cv.getContext('2d');
        let W = 0, H = 0, DPR = 1;
        let items = [];            // 未完成待办（已排序，带 seq）
        let ticketItems = [];      // 当前这张小票上的全部条目（含已完成，给票面褪色显示）
        let receiptInfo = null;    // 当前小票 { no, day }（来自 /api/aquarium/todos）
        let style = ReceiptStyle.read();
        let penHeld = false;
        let hasFetched = false;      // 第一次 /api/aquarium/todos 回来之前不画东西
        let autoExpanded = false;    // 待办全空时的「缩小版」被点开成完整小票（临时态，不写进参数）
        let ideaBadgeCount = 0;      // 荧光笔角标数字 = 用户记录的灵感总数（由 refreshIdeas 同步）
        let ideaBadgeNew = false;    // 有没有没看过的新灵感（决定角标金星）
        let enabledCache = true;
        let show = 0, showFrom = 0, showTo = 0, showT0 = 0;   // 整张小票的显隐（0→1 / 1→0）
        let raf = 0, destroyed = false, pollTimer = 0, resizeTimer = 0;
        let videoOpacity = 1, videoBlur = 0;
        let lastLayout = null;
        const reduceMotion = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
        const myRedraw = () => { if (!destroyed) kick(); };
        redrawHook = myRedraw;
        // ── 吃小票（0.45.0）──────────────────────────────────────────
        // 全部勾完 → 盖「已上齐」章（fin.phase='stamp'）→ 宿主调 eatTo() 让票掉进鱼嘴（'fly'）
        // → 吃完 30 秒内宿主调 spitFrom() 把皱巴巴的票吐回来（'spit'），同时撤回最后一个勾
        let ghost = [];            // 淡出时继续画上一张票（顺手修掉「先清空再淡出 → 闪一张 0 项」）
        let fin = null;            // { phase, items, undoId, stampAt, t0, dur, target, onArrive, arrived, resolve }
        let eaten = null;          // 刚被吃掉的票 { items, undoId, at }
        let crumpleKey = '';       // 吐回来的票保持皱巴巴，直到待办再变化
        let pendingUndo = '';      // 撤回的 POST 还没落地时，别让轮询把它当成「又全勾完了」
        let lastPos = null;        // 上一帧小票在屏幕上的外框（宿主用来放「点票撤回」的热区）
        const STAMP_MS = Number.isFinite(opts.stampMs) ? opts.stampMs : 3000;
        const STAMP_RED = '#C2474C';
        const idOf = (it) => (typeof it.id === 'string' && it.id) ? it.id : 'x' + hash32(it.text);
        const view = () => (fin ? fin.items : (items.length ? items : ghost));
        const keyOf = (arr) => arr.map((it) => it.id).join('|');

        function readEnabled() {
          try { return localStorage.getItem(ON_KEY) !== '0'; } catch { return true; }
        }
        function resize() {
          DPR = Math.min(window.devicePixelRatio || 1, 2);
          W = Math.max(1, window.innerWidth || 1280);
          H = Math.max(1, window.innerHeight || 720);
          cv.width = Math.round(W * DPR);
          cv.height = Math.round(H * DPR);
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          kick();
        }

        function receiptWidth() {
          return Math.round((style && style.params && style.params.w) || 236);
        }

        const DOT = '"DotGothic16",Consolas,monospace';
        const sameLocalDay = (a, b = Date.now()) => {
          const x = new Date(Number(a) || 0), y = new Date(b);
          return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
        };
        function roundRectPath(x, y, w, h, r) {
          const rr = Math.max(0, Math.min(r || 0, w / 2, h / 2));
          ctx.beginPath();
          ctx.moveTo(x + rr, y);
          ctx.lineTo(x + w - rr, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
          ctx.lineTo(x + w, y + h - rr);
          ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
          ctx.lineTo(x + rr, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
          ctx.lineTo(x, y + rr);
          ctx.quadraticCurveTo(x, y, x + rr, y);
          ctx.closePath();
        }
        function wrapChars(text, maxW) {
          const out = [];
          let cur = '';
          for (const ch of Array.from(String(text || ''))) {
            if (cur && ctx.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; } else cur += ch;
          }
          if (cur) out.push(cur);
          return out.length ? out : [''];
        }
        function drawCup(c, x, y, s) {
          ctx.save();
          ctx.translate(x, y); ctx.scale(s, s);
          ctx.fillStyle = c.cup; ctx.strokeStyle = c.cupLine;
          ctx.lineWidth = 1;
          roundRectPath(17, 0, 6, 14, 3); ctx.fill(); ctx.stroke();
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.ellipse(20, 23, 17, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.globalAlpha *= .85; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(9, 20); ctx.quadraticCurveTo(14, 16, 22, 16); ctx.stroke();
          ctx.restore();
        }
        function drawPen(c, x, y, s, rotDeg, uncapped) {
          ctx.save();
          ctx.translate(x, y); ctx.rotate((rotDeg || 0) * Math.PI / 180); ctx.scale(s, s); ctx.translate(-11, 0);
          ctx.strokeStyle = c.cupLine; ctx.lineWidth = 1.2; ctx.fillStyle = 'none';
          ctx.beginPath(); ctx.arc(11, 4, 3, 0, Math.PI * 2); ctx.stroke();
          if (!uncapped) {
            ctx.fillStyle = c.penCap; roundRectPath(4, 7, 14, 24, 4); ctx.fill();
            ctx.fillStyle = c.penClip; roundRectPath(15, 9, 2.5, 16, 1); ctx.fill();
          }
          ctx.fillStyle = '#f2f4f8'; ctx.strokeStyle = '#c9d2e3'; ctx.lineWidth = 1;
          roundRectPath(4, uncapped ? 12 : 29, 14, uncapped ? 59 : 42, 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#c9d2e3';
          ctx.beginPath(); ctx.moveTo(4, 71); ctx.lineTo(18, 71); ctx.lineTo(13.5, 80); ctx.lineTo(8.5, 80); ctx.closePath(); ctx.fill();
          ctx.fillStyle = c.penNib;
          ctx.beginPath(); ctx.moveTo(9.5, 80); ctx.lineTo(12.5, 80); ctx.lineTo(11, 83.5); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        function drawBadge(c, x, y, s, n, star) {
          ctx.save();
          ctx.fillStyle = c.badge;
          ctx.beginPath(); ctx.arc(x, y, 11 * s, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0d1a33'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const txt = String(n);
          let fs = 11 * s;
          ctx.font = `700 ${fs.toFixed(2)}px ${SANS}`;
          // 数字跟着已记录灵感数走：位数多了就把字号缩小塞进圆角标（最多 500 条也不截断）
          while (fs > 4.5 * s && ctx.measureText(txt).width > 17 * s) {
            fs -= 0.5 * s;
            ctx.font = `700 ${fs.toFixed(2)}px ${SANS}`;
          }
          ctx.fillText(txt, x, y + 0.5);
          if (star) {
            ctx.fillStyle = '#d9b667';
            ctx.font = `${(11 * s).toFixed(2)}px ${SANS}`;
            ctx.fillText('✦', x + 11 * s * 0.75, y - 11 * s * 0.85);
          }
          ctx.restore();
        }
        function drawWatchStamp(c, x, y, s, rotDeg) {
          ctx.save();
          ctx.translate(x, y); ctx.rotate((rotDeg || 0) * Math.PI / 180);
          ctx.globalAlpha *= .8; ctx.strokeStyle = c.stamp; ctx.fillStyle = c.stamp;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, s / 2 - 1, 0, Math.PI * 2); ctx.stroke();
          // 小鱼剪影
          ctx.save(); ctx.translate(-s * 0.16, -s * 0.25); ctx.scale(s / 50, s / 50);
          ctx.beginPath(); ctx.moveTo(1, 5); ctx.quadraticCurveTo(4, 1, 10, 1); ctx.quadraticCurveTo(14, 1, 15, 4);
          ctx.lineTo(17, 1.5); ctx.lineTo(16.5, 5); ctx.lineTo(17, 8.5); ctx.lineTo(15, 6);
          ctx.quadraticCurveTo(14, 9, 10, 9); ctx.quadraticCurveTo(4, 9, 1, 5); ctx.closePath(); ctx.fill();
          ctx.restore();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 ${(s * 0.22).toFixed(2)}px ${SANS}`;
          ctx.fillText('本鱼', 0, s * 0.04);
          ctx.fillText('监督', 0, s * 0.28);
          ctx.restore();
        }
        /** 按参数算布局（坐标用纸面本地：x 0..w，y 从 0 开始；绘制时 x 再减 w/2 居中） */
        function layoutReceiptNew(p, src, isDoneFn) {
          const px = p.padX, py = p.padY, gap = p.gap, itemGap = p.itemGap;
          const laceH = p.laceR * 1.5;
          const tH = Math.max(p.titleSize * 1.35 + p.subSize * 1.3, p.showLogo ? 20 * (p.titleSize / 13) : 0);
          const lh = p.itemSize * p.lineH;
          const box = p.itemSize * 0.85;
          const maxShow = Math.max(1, Math.round(p.maxShow));
          const shown = src.slice(0, maxShow);
          const rows = [];
          ctx.save();
          ctx.font = `400 ${p.itemSize}px ${SANS}`;
          let y = laceH + py;
          const headerY = y; y += tH + gap;
          const noY = y; if (p.showNo) y += p.dotSize * 1.3 + gap;
          const dash1Y = y; y += gap;
          const itemsTopY = y;
          for (const it of shown) {
            const done = isDoneFn(it);
            const isNew = !it.carriedFrom && sameLocalDay(it.createdAt) && !done;
            const tagW = isNew ? p.dotSize * 2.4 + 6 : 0;
            const lines = wrapChars(it.text, p.w - px * 2 - box - 8 - tagW);
            rows.push({ it, done, isNew, lines, y });
            y += lines.length * lh + itemGap;
          }
          ctx.restore();
          const more = src.length - shown.length;
          const moreY = y; if (more > 0) y += p.itemSize * 1.3 + itemGap;
          y += gap - itemGap;
          const dash2Y = y; y += gap;
          const sumY = y; y += p.itemSize * 1.3 + gap;
          const barTop = y; let barH = 0; let barTextY = 0; let barWpx = 0;
          if (p.showBar) {
            barWpx = (p.w - px * 2) * p.barW / 100;
            barH = barWpx / 204 * 34;
            y += barH + 2;
            barTextY = y + p.dotSize;
            y += p.dotSize * 1.4 + gap * 0.6;
          }
          const footY = y; if (p.showFoot) y += p.footSize * 1.4;
          y += py;
          const bodyBottom = y;
          return {
            w: p.w, laceH, tH, headerY, noY, dash1Y, itemsTopY, rows, lh, box, more, moreY, dash2Y, sumY,
            barTop, barH, barWpx, barTextY, footY, bodyBottom, H: bodyBottom + p.zigH, total: src.length,
            doneCount: src.filter(isDoneFn).length,
          };
        }

        function draw(now) {
          const animating = (() => {
            if (showFrom === showTo) return false;
            const dur = reduceMotion ? 1 : (showTo > showFrom ? 420 : 300);
            const p = Math.min(1, Math.max(0, (now - showT0) / dur));
            const ease = 1 - Math.pow(1 - p, 3);
            show = showFrom + (showTo - showFrom) * ease;
            return p < 1;
          })();
          ctx.clearRect(0, 0, W, H);
          stepFinale(now);
          // 没有未完成待办时保留缩小版小标签（待办 0 / ✓），这样荧光笔和灵感不会跟着消失
          const autoIdle = !fin && enabledCache && hasFetched && !items.length;
          if (!autoIdle && !fin && !items.length && show <= 0.001) { lastLayout = null; lastPos = null; ghost = []; return animating; }

          const p = (style && style.params) || ReceiptStyle.defaults;
          const c = ReceiptStyle.themeFor(style, light);
          const nowMs = Date.now();
          const timeTok = ReceiptStyle.timeTokens(nowMs);
          const data = { no: receiptInfo ? receiptInfo.no : 0, date: timeTok.date, dateCompact: timeTok.dateCompact, total: 0, done: 0 };
          const tickedFn = (it) => {
            if (!fin) return !!it.done;
            if (fin.phase === 'spit') return it.id === fin.undoId ? false : true;
            return true;
          };
          const baseList = autoIdle ? ticketItems : (fin ? fin.items : (items.length ? (ticketItems.length ? ticketItems : items) : ghost));
          const src = [...baseList].sort((a, b) => (Number(tickedFn(a)) - Number(tickedFn(b))) || ((a.createdAt || 0) - (b.createdAt || 0)));
          const allDoneNow = ticketItems.length > 0 && ticketItems.every((it) => it.done);
          const collapsed = (!fin && !!p.collapsed && items.length > 0) || (autoIdle && !autoExpanded);
          const rw = collapsed ? 62 : p.w;
          const L = collapsed ? null : layoutReceiptNew(p, src, tickedFn);
          const RH = collapsed ? 50 : L.H;
          data.total = L ? L.total : src.length;
          data.done = L ? L.doneCount : src.filter(tickedFn).length;
          const ax = W - W * p.right / 100 - rw / 2;
          const ay = H * p.top / 100;
          const F = finFrame(now, ax, ay + (autoIdle ? 0 : (1 - show) * -12), RH);
          lastPos = { left: W - W * p.right / 100 - rw, top: ay, width: rw, height: RH };
          lastLayout = { w: rw, H: RH };
          const rot = (p.rot || 0) * Math.PI / 180;
          const X = (v) => -rw / 2 + v;
          const shadowA = p.shadowA >= 0 ? p.shadowA : c.shadowA;
          const setShadow = (mul = 1) => { ctx.shadowColor = `rgba(${c.shadow},${shadowA})`; ctx.shadowBlur = p.shadowBlur * mul; ctx.shadowOffsetY = p.shadowY * mul; };
          const clearShadow = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
          const cupS = p.cupScale;
          const cupW = 40 * cupS;
          const cupX = rw / 2 - cupW / 2 + p.cupX;
          const cupY = -24 * cupS + p.cupY;
          const penPx = -p.penX, penPy = p.penY + 14;

          ctx.save();
          ctx.globalAlpha = (autoIdle ? 1 : Math.max(0, Math.min(1, show))) * F.alpha;
          ctx.translate(F.x, F.y);
          ctx.rotate(rot);
          if (F.on) { ctx.translate(0, RH / 2); ctx.rotate(F.rot); ctx.scale(F.scale, F.scale); ctx.translate(0, -RH / 2); }

          // 荧光笔 + 挂绳 + 角标（在纸下面一层；吃小票时跟着一起动）
          if (p.showPen) {
            if (p.showCup) {
              ctx.save();
              ctx.strokeStyle = c.cupLine; ctx.globalAlpha *= .6; ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(X(cupX + cupW / 2), cupY + 6 * cupS);
              ctx.lineTo(X(penPx), penPy + 4 * p.penScale);
              ctx.stroke();
              ctx.restore();
            }
            ctx.save(); setShadow(0.6);
            drawPen(c, X(penPx), penPy, p.penScale, p.penRot, penHeld);
            ctx.restore();
            if (p.showBadge) drawBadge(c, X(penPx - 22 * p.penScale), penPy + 26 * p.penScale, p.penScale, ideaBadgeCount, p.badgeStar && ideaBadgeNew);
          }

          if (collapsed) {
            // 收起态：62×44 小标签 + 底部锯齿
            const tabH = 44, zz = 6;
            setShadow();
            ctx.fillStyle = c.paper;
            ctx.beginPath();
            ctx.moveTo(X(0), 0); ctx.lineTo(X(rw), 0); ctx.lineTo(X(rw), tabH);
            let x = rw, up = true;
            while (x > 0) { const nx = Math.max(0, x - 4); ctx.lineTo(X(nx), up ? tabH + zz : tabH); x = nx; up = !up; }
            ctx.closePath(); ctx.fill();
            clearShadow();
            ctx.fillStyle = c.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
            ctx.font = `700 10px ${SANS}`; ctx.fillText('待办', X(rw / 2), 15);
            ctx.font = `19px ${DOT}`; ctx.fillText(allDoneNow && !items.length ? '✓' : String(items.length), X(rw / 2), 35);
            if (p.showCup) drawCup(c, X(cupX), cupY, cupS);
          } else {
            // 纸：顶部花边 + 底部锯齿
            const buildPaper = () => {
              ctx.beginPath();
              const r = Math.max(0.5, p.laceR);
              ctx.moveTo(X(0), L.laceH);
              let x = 0;
              while (x < rw - 0.01) {
                const ww = Math.min(2 * r, rw - x);
                const cx = X(x + ww / 2), rad = ww / 2;
                ctx.arc(cx, L.laceH, rad, Math.PI, Math.PI * 2, false);
                x += ww;
              }
              ctx.lineTo(X(rw), L.bodyBottom);
              let zx = rw, up = true;
              while (zx > 0) {
                const nx = Math.max(0, zx - p.zigW / 2);
                ctx.lineTo(X(nx), up ? L.bodyBottom + p.zigH : L.bodyBottom);
                zx = nx; up = !up;
              }
              ctx.closePath();
            };
            setShadow();
            ctx.fillStyle = c.paper;
            buildPaper(); ctx.fill();
            clearShadow();
            // 花边孔（真的镂空）
            if (p.holeR > 0) {
              ctx.save();
              ctx.globalCompositeOperation = 'destination-out';
              ctx.fillStyle = '#000';
              const r = Math.max(0.5, p.laceR);
              const n = Math.ceil(rw / (2 * r));
              ctx.beginPath();
              for (let i = 0; i < n; i++) {
                const hx = r + 2 * r * i;
                if (hx > rw + r) break;
                ctx.moveTo(X(hx) + p.holeR, L.laceH - r * 0.35);
                ctx.arc(X(hx), L.laceH - r * 0.35, p.holeR, 0, Math.PI * 2);
              }
              ctx.fill();
              ctx.restore();
            }
            // 吐回来：皱巴巴折痕
            if (((fin && fin.phase === 'spit') || (crumpleKey && crumpleKey === keyOf(items))) && src.length) {
              drawCrumple(X(0), 0, rw, RH, hash32(src.map((it) => it.id).join('|')));
            }

            // 抬头
            let y = L.headerY;
            const txBase = p.padX + (p.showLogo ? 26 * (p.titleSize / 13) + 8 : 0);
            if (p.showLogo) {
              const ls = p.titleSize / 13;
              const drew = drawSvg(ctx, 'whale-logo', c.ink, X(p.padX), y + (L.tH - 20 * ls) / 2, 26 * ls, 20 * ls, 0.95);
              if (!drew) {
                ctx.save(); ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5 * ls; ctx.beginPath();
                ctx.ellipse(X(p.padX + 11 * ls), y + (L.tH) / 2, 8 * ls, 4 * ls, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
              }
            }
            ctx.fillStyle = c.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
            ctx.font = `700 ${p.titleSize}px ${SANS}`;
            try { ctx.letterSpacing = `${(p.titleSize * 0.06).toFixed(2)}px`; } catch { /* ignore */ }
            ctx.fillText(ReceiptStyle.fmtText(p.title, data), X(txBase), y + p.titleSize * 1.05);
            try { ctx.letterSpacing = '0px'; } catch { /* ignore */ }
            ctx.font = `500 ${p.subSize}px ${SANS}`;
            ctx.fillText(ReceiptStyle.fmtText(p.sub, data), X(txBase), y + p.titleSize * 1.35 + p.subSize * 1.0);
            y += L.tH + p.gap;

            // 单号 + 日期
            if (p.showNo) {
              ctx.font = `${p.dotSize}px ${DOT}`; ctx.fillStyle = c.ink;
              ctx.textAlign = 'left'; ctx.fillText(ReceiptStyle.fmtText(p.no, data), X(p.padX), y + p.dotSize);
              ctx.textAlign = 'right'; ctx.fillText(ReceiptStyle.fmtText(p.date, data), X(rw - p.padX), y + p.dotSize);
              y += p.dotSize * 1.3 + p.gap;
            }
            const dash = (yy) => {
              ctx.save(); ctx.strokeStyle = c.dash; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
              ctx.beginPath(); ctx.moveTo(X(p.padX), yy); ctx.lineTo(X(rw - p.padX), yy); ctx.stroke(); ctx.restore();
            };
            dash(y); y += p.gap;

            // 条目（已完成褪色 + 勾 + 新条目的 NEW 标签）
            const itemFont = `400 ${p.itemSize}px ${SANS}`;
            for (const row of L.rows) {
              const lh = L.lh, box = L.box;
              ctx.save();
              ctx.globalAlpha *= row.done ? p.doneAlpha : 1;
              ctx.strokeStyle = c.ink; ctx.fillStyle = c.ink; ctx.lineWidth = 1.5;
              roundRectPath(X(p.padX), row.y + (lh - box) / 2, box, box, box * 0.18);
              ctx.stroke();
              if (row.done) {
                ctx.beginPath();
                ctx.moveTo(X(p.padX + box * 0.2), row.y + lh / 2);
                ctx.lineTo(X(p.padX + box * 0.45), row.y + lh / 2 + box * 0.25);
                ctx.lineTo(X(p.padX + box * 0.9), row.y + lh / 2 - box * 0.3);
                ctx.stroke();
              }
              ctx.font = itemFont; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
              row.lines.forEach((ln, i) => ctx.fillText(ln, X(p.padX + box + 8), row.y + lh * i + lh / 2));
              if (row.isNew) {
                const tagW = p.dotSize * 2.4 + 6;
                ctx.lineWidth = 1; ctx.strokeRect(X(rw - p.padX - tagW + 4), row.y + lh / 2 - p.dotSize * 0.75, tagW - 4, p.dotSize * 1.5);
                ctx.font = `${p.dotSize}px ${DOT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('NEW', X(rw - p.padX - (tagW - 4) / 2), row.y + lh / 2);
              }
              ctx.restore();
              y = row.y + row.lines.length * lh + p.itemGap;
            }
            if (L.more > 0) {
              ctx.save(); ctx.globalAlpha *= .55; ctx.fillStyle = c.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
              ctx.font = `400 ${(p.itemSize * 0.88).toFixed(2)}px ${SANS}`;
              ctx.fillText(`……还有 ${L.more} 项`, X(p.padX + L.box + 8), L.moreY + p.itemSize * 0.6);
              ctx.restore();
              y = L.moreY + p.itemSize * 1.3 + p.itemGap;
            }
            y += p.gap - p.itemGap;
            dash(y); y += p.gap;

            // 合计
            ctx.fillStyle = c.ink; ctx.textBaseline = 'alphabetic';
            ctx.textAlign = 'left'; ctx.font = `700 ${p.itemSize}px ${SANS}`;
            ctx.fillText('合计', X(p.padX), y + p.itemSize * 0.9);
            ctx.textAlign = 'right'; ctx.font = `${(p.dotSize * 1.1).toFixed(2)}px ${DOT}`;
            ctx.fillText(`${L.total} 项 · 已完成 ${L.doneCount}`, X(rw - p.padX), y + p.itemSize * 0.9);
            y += p.itemSize * 1.3 + p.gap;

            // 鱼骨条码 + 编号行
            if (p.showBar) {
              const bw = L.barWpx, bh = L.barH;
              const drew = drawSvg(ctx, 'fishbone-barcode', c.ink, X((rw - bw) / 2), y, bw, bh, 0.95);
              if (!drew) {
                ctx.save(); ctx.strokeStyle = c.ink; ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.moveTo(X((rw - bw) / 2), y + bh / 2); ctx.lineTo(X((rw + bw) / 2), y + bh / 2); ctx.stroke();
                ctx.restore();
              }
              y += bh + 2;
              ctx.textAlign = 'center'; ctx.font = `${p.dotSize}px ${DOT}`; ctx.fillStyle = c.ink;
              ctx.fillText(ReceiptStyle.fmtText(p.barText, data), X(rw / 2), y + p.dotSize);
              y += p.dotSize * 1.4 + p.gap * 0.6;
            }
            if (p.showFoot) {
              ctx.textAlign = 'center'; ctx.font = `${p.footSize}px ${SANS}`; ctx.fillStyle = c.ink;
              ctx.fillText(ReceiptStyle.fmtText(p.foot, data), X(rw / 2), y + p.footSize);
              y += p.footSize * 1.4;
            }
            // 本鱼监督章
            if (p.showStamp) {
              const s = p.stampSize;
              const sx = X(rw - 8 - s / 2);
              const sy = (p.showBar ? L.barTop + L.barH / 2 : y - s);
              drawWatchStamp(c, sx, sy, s, p.stampRot);
            }
            // 全部完成：盖「已上齐」章（吃小票演出）
            if (fin && fin.phase !== 'spit') drawStamp(now, L, p, c);
            if (p.showCup) drawCup(c, X(cupX), cupY, cupS);
          }
          ctx.restore();
          return animating || !!fin;
        }

        function drawStamp(now, L, p, c) {
          const a = reduceMotion ? 1 : Math.min(1, (now - fin.stampAt) / 200);
          const s = 1.5 - 0.5 * (1 - Math.pow(1 - a, 3));
          const dw = L.w * 0.74, dh = p.itemSize * 2.1;
          const sy = L.laceH + (L.bodyBottom - L.laceH) * 0.42;
          ctx.save();
          ctx.translate(0, sy);
          ctx.scale(s, s);
          ctx.rotate(-12 * Math.PI / 180);
          ctx.globalAlpha *= 0.88 * a;
          ctx.strokeStyle = c.stamp; ctx.fillStyle = c.stamp;
          ctx.lineWidth = 2;
          roundRectPath(-dw / 2, -dh / 2, dw, dh, 5); ctx.stroke();
          ctx.lineWidth = 1;
          roundRectPath(-dw / 2 + 3, -dh / 2 + 3, dw - 6, dh - 6, 3); ctx.stroke();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `800 ${(p.itemSize * 1.25).toFixed(2)}px ${SANS}`;
          ctx.fillText('已上齐', 0, 0.5);
          ctx.restore();
          if (fin.phase === 'stamp') {
            const k = 1 - Math.min(1, (now - fin.stampAt) / STAMP_MS);
            if (k > 0) {
              const r = 5.2, cx = L.w / 2 - p.padX - r, cy = sy + dh * 0.55;
              ctx.save();
              ctx.lineWidth = 1.1;
              ctx.strokeStyle = c.dash;
              ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
              ctx.strokeStyle = c.stamp;
              ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
              ctx.restore();
            }
          }
        }
        function drawCrumple(x0, y0, w, rh, seed) {
          const rnd = mulberry(seed ^ 0x7f4a7c15);
          ctx.save();
          ctx.beginPath(); ctx.rect(x0, y0, w, rh); ctx.clip();
          for (let i = 0; i < 6; i++) {
            const xa = x0 + rnd() * w * 0.2 + w * 0.05;
            const xb = x0 + w - rnd() * w * 0.2 - w * 0.05;
            const ya = y0 + rh * (0.12 + 0.14 * i + rnd() * 0.05);
            const yb = ya + (rnd() - 0.5) * rh * 0.18;
            const mx = (xa + xb) / 2, my = (ya + yb) / 2 + (rnd() - 0.5) * rh * 0.08;
            ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = Math.max(1, w * 0.008);
            ctx.beginPath(); ctx.moveTo(xa, ya); ctx.quadraticCurveTo(mx, my, xb, yb); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = Math.max(0.8, w * 0.006);
            ctx.beginPath(); ctx.moveTo(xa, ya + 1); ctx.quadraticCurveTo(mx, my + 1, xb, yb + 1); ctx.stroke();
          }
          ctx.restore();
        }
        const smooth = (t) => t * t * (3 - 2 * t);
        const backOut = (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
        const lerp = (a, b, t) => a + (b - a) * t;
        /** 飞行 / 吐回时这一帧的锚点（顶边中点）、旋转、缩放、透明度。缩放和旋转绕票的中心。 */
        function finFrame(now, ax, ay, RH) {
          const base = { x: ax, y: ay, on: false, rot: 0, scale: 1, alpha: 1 };
          if (!fin || (fin.phase !== 'fly' && fin.phase !== 'spit')) return base;
          const p = Math.min(1, Math.max(0, (now - fin.t0) / fin.dur));
          const r0 = ((style && style.params ? style.params.rot : 0) || 0) * Math.PI / 180;
          const d = RH / 2, ox = d * Math.sin(r0), oy = d * Math.cos(r0);   // 锚点 → 票中心
          const cx0 = ax + ox, cy0 = ay + oy;
          let T = null;
          try { T = fin.target && fin.target(); } catch { T = null; }
          if (!T || !Number.isFinite(T.x) || !Number.isFinite(T.y)) T = { x: cx0, y: cy0 + 240 };
          let cx, cy, rot, scale, alpha = 1;
          if (fin.phase === 'fly') {
            const J = 0.16;                                         // 先抖一下（胶带松了）再往下掉
            if (p < J) {
              const t = p / J;
              cx = cx0; cy = cy0 + Math.sin(t * Math.PI) * 3;
              rot = Math.sin(t * Math.PI * 4) * 0.05 * (1 - t); scale = 1;
            } else {
              const t = (p - J) / (1 - J);
              cx = lerp(cx0, T.x, smooth(t));
              cy = lerp(cy0, T.y, t * t);                           // 越掉越快
              rot = 0.6 * t; scale = 1 - 0.88 * Math.pow(t, 1.2);
              alpha = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
            }
          } else {
            const t = backOut(p);                                   // 从鱼嘴里弹出来，带一点过冲
            cx = lerp(T.x, cx0, Math.min(1, smooth(p))); cy = lerp(T.y, cy0, t);
            rot = lerp(0.7, 0, Math.min(1, t)); scale = lerp(0.12, 1, t);
            alpha = Math.min(1, p / 0.12);
          }
          return { x: cx - ox * scale, y: cy - oy * scale, on: true, rot, scale, alpha };
        }
        function stepFinale(now) {
          if (!fin || (fin.phase !== 'fly' && fin.phase !== 'spit')) return;
          const p = (now - fin.t0) / fin.dur;
          if (fin.phase === 'fly' && !fin.arrived && p >= 0.84) { fin.arrived = true; try { fin.onArrive && fin.onArrive(); } catch { /* ignore */ } }
          if (p < 1) return;
          const done = fin;
          fin = null;
          if (done.phase === 'fly') {
            eaten = { items: done.items, undoId: done.undoId, at: Date.now() };
            items = []; ghost = []; show = 0; showFrom = showTo = 0; lastLayout = null; lastPos = null;
          } else {
            const back = done.items.find((it) => it.id === done.undoId);
            eaten = null;
            const backOpen = back ? { ...back, done: false, doneAt: undefined } : null;
            items = backOpen ? [backOpen] : [];
            ticketItems = ticketItems.map((it) => (it.id === done.undoId ? { ...it, done: false, doneAt: undefined } : it));
            crumpleKey = keyOf(items);
            show = 1; showFrom = showTo = 1;
            void undoPost(done.undoId);
          }
          try { done.resolve && done.resolve(true); } catch { /* ignore */ }
        }
        async function undoPost(id) {
          pendingUndo = id;
          try {
            const ctl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch { /* ignore */ } }, 5000) : 0;
            try {
              // 用 undo 不用 toggle：万一那条已经被别处改回未完成，toggle 会反手又勾上
              await fetch(API, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ action: 'undo', id }),
                ...(ctl ? { signal: ctl.signal } : {}),
              });
            } finally { if (timer) clearTimeout(timer); }
          } catch { /* 撤回失败：下一轮轮询会把真实状态画回来 */ }
          pendingUndo = '';
          try { window.dispatchEvent(new Event('dsh-aquarium:todos')); } catch { /* ignore */ }
        }
        /** 盖章阶段点票：撤回最后一个勾，章收回去 */
        function undoFinale() {
          if (!fin || fin.phase !== 'stamp') return false;
          const id = fin.undoId, back = fin.items.find((it) => it.id === id);
          fin = null;
          const backOpen = back ? { ...back, done: false, doneAt: undefined } : null;
          items = backOpen ? [backOpen] : [];
          ticketItems = ticketItems.map((it) => (it.id === id ? { ...it, done: false, doneAt: undefined } : it));
          kick();
          void undoPost(id);
          return true;
        }
        /** 让票掉进 getTarget() 给的屏幕坐标（每帧都会重新取，鱼动了也跟得上）。getTarget 为空 = 没有鱼，直接淡出。 */
        function eatTo(getTarget, o = {}) {
          return new Promise((resolve) => {
            if (!fin || fin.phase !== 'stamp') { resolve(false); return; }
            if (!getTarget || reduceMotion) {
              eaten = { items: fin.items, undoId: fin.undoId, at: Date.now() };
              ghost = fin.items; fin = null; items = [];
              animateShow(0); resolve(true); return;
            }
            Object.assign(fin, { phase: 'fly', t0: performance.now(), dur: o.ms || 950, target: getTarget, onArrive: o.onArrive, arrived: false, resolve });
            kick();
          });
        }
        /** 吃掉后 within 毫秒内：把票从 getTarget() 吐回原位，皱巴巴的，并撤回最后一个勾 */
        function spitFrom(getTarget, o = {}) {
          return new Promise((resolve) => {
            if (fin || !eaten || Date.now() - eaten.at > (o.within || 30000)) { resolve(false); return; }
            if (reduceMotion || !getTarget) {
              const back = eaten.items.find((it) => it.id === eaten.undoId);
              const id = eaten.undoId; eaten = null;
              const backOpen = back ? { ...back, done: false, doneAt: undefined } : null;
              items = backOpen ? [backOpen] : [];
              ticketItems = ticketItems.map((it) => (it.id === id ? { ...it, done: false, doneAt: undefined } : it));
              crumpleKey = keyOf(items);
              animateShow(1); void undoPost(id); resolve(true); return;
            }
            fin = { phase: 'spit', items: eaten.items, undoId: eaten.undoId, t0: performance.now(), dur: o.ms || 750, target: getTarget, resolve };
            show = 1; showFrom = showTo = 1;
            kick();
          });
        }
        const finale = () => (fin ? fin.phase : (eaten && Date.now() - eaten.at <= 30000 ? 'eaten' : null));
        /** 倒计时被隐藏打断 / 盖子刚亮出来：重新开始盖章计时（圆环同步从头走） */
        function restamp() {
          if (!fin || fin.phase !== 'stamp') return false;
          fin.stampAt = performance.now();
          kick();
          return true;
        }

        function kick() {
          if (destroyed || raf) return;
          const tick = (now) => {
            raf = 0;
            if (destroyed) return;
            if (draw(now)) raf = requestAnimationFrame(tick);
          };
          if (draw(performance.now())) raf = requestAnimationFrame(tick);
        }

        function animateShow(to) {
          const now = performance.now();
          const from = show;
          if (showTo === to && from === to) return;
          if (reduceMotion) { show = to; showFrom = showTo = to; kick(); return; }
          showFrom = from; showTo = to; showT0 = now;
          kick();
        }

        async function refresh() {
          try {
            const res = await fetch(API, { cache: 'no-store' });
            if (!res.ok) return;
            const j = await res.json();
            if (!j || !j.ok) return;
            enabledCache = readEnabled();
            hasFetched = true;
            receiptInfo = j && j.receipt && Number.isFinite(Number(j.receipt.no)) && typeof j.receipt.day === 'string'
              ? { no: Math.max(0, Math.floor(Number(j.receipt.no))), day: j.receipt.day } : null;
            const all = Array.isArray(j.items) ? j.items : [];
            const normAll = all.map((it, i) => {
              if (!it || typeof it.text !== 'string' || !it.text.trim()) return null;
              return {
                id: (typeof it.id === 'string' && it.id) ? it.id : 'x' + hash32(it.text),
                text: it.text, createdAt: it.createdAt || 0, seq: i + 1,
                done: !!it.done, doneAt: it.doneAt || null,
                carriedFrom: it.carriedFrom == null ? null : it.carriedFrom,
                source: it.source || '',
              };
            }).filter(Boolean);
            const open = enabledCache ? normAll.filter((it) => !it.done) : [];
            const prevTicket = ticketItems;
            // 玻璃小票关掉了：收掉演出与监听，把当前票（或章）淡出；别让盖章/吐回残留在后台跑
            if (!enabledCache) {
              if (fin) {
                if (!items.length && fin.items && fin.items.length) ghost = fin.items;
                fin = null;
                try { opts.onFinaleCancel && opts.onFinaleCancel(); } catch { /* ignore */ }
              }
              if (eaten) {
                eaten = null;
                try { opts.onEatenClear && opts.onEatenClear(); } catch { /* ignore */ }
              }
              crumpleKey = '';
              autoExpanded = false;
              if (prevTicket.length) ghost = prevTicket;
              else if (items.length) ghost = items;
              items = []; ticketItems = [];
              if (show > 0.001) animateShow(0); else kick();
              return;
            }
            // 吃小票：演出期间不让轮询打断；盖章时又冒出新待办（或别处撤回了）就取消演出
            if (pendingUndo && !open.some((it) => it.id === pendingUndo)) return;
            if (fin) {
              if (fin.phase === 'stamp' && open.length) { fin = null; try { opts.onFinaleCancel && opts.onFinaleCancel(); } catch { /* ignore */ } }
              else return;
            }
            if (eaten && open.length) {
              eaten = null;
              try { opts.onEatenClear && opts.onEatenClear(); } catch { /* ignore */ }
            }
            const had = items.length > 0;
            const prev = items;
            items = open;
            ticketItems = normAll;
            const has = items.length > 0;
            if (has || normAll.length === 0) autoExpanded = false;   // 有待办 / 全清空：回默认收起态
            if (had && !has && enabledCache && typeof opts.onAllDone === 'function') {
              const ids = new Set(prev.map((p) => p.id));
              const doneNow = all.filter((it) => it && it.done && ids.has(idOf(it)));
              if (doneNow.length === prev.length) {             // 全是勾掉的，不是删掉 / 关了开关
                doneNow.sort((a, b) => (Number(b.doneAt) || 0) - (Number(a.doneAt) || 0));
                const t = performance.now();
                fin = { phase: 'stamp', items: normAll.slice(), undoId: idOf(doneNow[0]), stampAt: t, t0: t };
                autoExpanded = false;
                kick();
                try { opts.onAllDone(api); } catch { /* ignore */ }
                return;
              }
            }
            if (had && !has) ghost = prevTicket.length ? prevTicket : prev;
            if (crumpleKey && crumpleKey !== keyOf(items)) crumpleKey = '';
            if (!had && has) animateShow(1);
            else if (had && !has) animateShow(0);
            else kick();
          } catch { /* 接口暂时不可用就等下一轮 */ }
        }

        function setLight(v) {
          if (light === !!v) return;
          light = !!v;
          kick();
        }
        /** 透明度 / 模糊跟着壁纸设置走；暗化由 scrim 自动盖在上面。 */
        function setVideo(o = {}) {
          if (o.opacity != null) {
            videoOpacity = Math.max(0, Math.min(1, Number(o.opacity)));
            if (Number.isFinite(videoOpacity)) cv.style.opacity = String(videoOpacity);
          }
          if (o.blur != null) {
            videoBlur = Math.max(0, Number(o.blur) || 0);
            cv.style.filter = videoBlur > 0 ? `blur(${videoBlur}px)` : 'none';
          }
        }

        const onResize = () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => { resizeTimer = 0; if (!destroyed) resize(); }, 80);
        };
        const onVis = () => { if (!document.hidden) void refresh(); };
        const onFocus = () => { void refresh(); };
        const onStorage = (e) => {
          if (!e) return;
          if (e.key === RECEIPT_STYLE_KEY) { style = ReceiptStyle.read(); kick(); return; }
          if (e.key !== ON_KEY && e.key !== 'dsh-aquarium:todos') return;
          void refresh();
        };
        const onTodos = () => { void refresh(); };
        const onStyle = () => { style = ReceiptStyle.read(); kick(); };
        window.addEventListener('resize', onResize);
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('focus', onFocus);
        window.addEventListener('storage', onStorage);
        window.addEventListener('dsh-aquarium:todos', onTodos);
        window.addEventListener('dsh-aquarium:receipt-style', onStyle);

        resize();
        void refresh();
        pollTimer = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);

        const api = {
          canvas: cv,
          refresh,
          setLight,
          setVideo,
          enabled: () => enabledCache,
          // 吃小票（0.45.0）
          rect: () => (lastPos ? { ...lastPos } : null),   // 小票在屏幕上的外框（不含倾斜）
          finale,                                          // 'stamp' | 'fly' | 'spit' | 'eaten' | null
          restamp,                                         // 重开盖章倒计时（窗口从隐藏回来）
          undoFinale,
          eatTo,
          spitFrom,
          /** 点小票/小标签：展开 ↔ 收起（有待办时写进 receipt-style 的 params.collapsed；空待办的缩小版只临时展开） */
          toggleCollapsed() {
            const autoIdle = !fin && enabledCache && hasFetched && !items.length;
            if (autoIdle) { autoExpanded = !autoExpanded; kick(); return !autoExpanded; }
            style = ReceiptStyle.read();
            style.params = { ...style.params, collapsed: !style.params.collapsed };
            ReceiptStyle.write(style);
            try { window.dispatchEvent(new Event('dsh-aquarium:receipt-style')); } catch { /* ignore */ }
            return style.params.collapsed;
          },
          /** 荧光笔的屏幕位置（给透明点击热区对齐；外观本身画在 canvas 里） */
          penPlacement() {
            if (!lastPos || !style || !style.params.showPen) return null;
            const p = style.params;
            const rw = lastPos.width;
            const ax = lastPos.left + rw / 2, ay = lastPos.top;
            const r0 = (p.rot || 0) * Math.PI / 180;
            const dx = -p.penX - rw / 2, dy = p.penY + 14;
            const x = ax + dx * Math.cos(r0) - dy * Math.sin(r0);
            const y = ay + dx * Math.sin(r0) + dy * Math.cos(r0);
            const autoIdle = !fin && enabledCache && hasFetched && !items.length;
            return { x, y, rotDeg: (p.rot || 0) + (p.penRot || 0), scale: p.penScale || 1, visible: (show > 0.001 || autoIdle) && !!(items.length || fin || eaten || autoIdle) };
          },
          setPenHeld(v) { const b = !!v; if (penHeld === b) return; penHeld = b; kick(); },
          /** 荧光笔左上角标：数字 = 已记录灵感总数（最多 500），金星 = 有没看过的新灵感 */
          setIdeaBadge(count, hasNew) {
            const c = Math.max(0, Math.floor(Number(count) || 0));
            const n = !!hasNew;
            if (c === ideaBadgeCount && n === ideaBadgeNew) return;
            ideaBadgeCount = c; ideaBadgeNew = n; kick();
          },
          debug: () => ({
            finale: finale(),
            items: items.length, ticketItems: ticketItems.length, seqs: items.map((it) => it.seq), enabled: enabledCache, light,
            w: lastLayout ? Math.round(lastLayout.w) : receiptWidth(), h: lastLayout ? Math.round(lastLayout.H) : 0,
            opacity: videoOpacity, blur: videoBlur, show: Number(show.toFixed(2)),
            collapsed: !!(style && style.params && style.params.collapsed),
            autoIdle: !fin && enabledCache && hasFetched && !items.length,
            autoExpanded,
            ideaBadgeCount, ideaBadgeNew,
          }),
          destroy() {
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            clearInterval(pollTimer);
            clearTimeout(resizeTimer);
            window.removeEventListener('resize', onResize);
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('dsh-aquarium:todos', onTodos);
            window.removeEventListener('dsh-aquarium:receipt-style', onStyle);
            try { opts.onDestroy && opts.onDestroy(); } catch { /* ignore */ }
            if (redrawHook === myRedraw) redrawHook = null;
            cv.remove();
          },
        };
        return api;
      }

      return { createGlassTodo, wrapLines, hash32 };
    })();

    let fish = null;
    let pendingLine = null;  // 人不在时攒下的台词，等页面内点击/按键再补说
    let fishTheme = '';

    /** 拖过之后的位置存在这里（localStorage，只在本机这个浏览器生效）。 */
    const FISH_POS_KEY = 'dsh-wallpaper:fish-pos';

    /**
     * 开屏接探头时，在角落狡辩的那几句。
     *
     * 第一条是双列：右列七个字理直气壮地撒谎，左列一个"嗝"把前面全拆穿 ——
     * 比"本鱼没在吃"那种直接否认好笑，因为她是**一本正经地在撒谎**。
     * w 是权重（"……嗝"出现得最多），gap 是列间停顿（让她先把谎说完停半拍）。
     */
    const EAT_LINES = [
      { t: ['本鱼一直在干活', '……嗝'], w: 6, gap: 320, punch: true },
      { t: ['饭先动的手'], w: 1 },
      { t: ['在帮主人试毒'], w: 1 },
      { t: ['吃的是算力'], w: 1 },
      { t: ['主人看错了吧'], w: 1 },
    ];

    /** 把 EAT_LINES 拆成气泡组件要的三张表：lines / colGap / punch */
    function eatOpts() {
      const lines = {}, colGap = {}, punch = {};
      EAT_LINES.forEach((l, i) => {
        const key = 'eat' + i;
        lines[key] = l.t;
        if (l.t.length > 1 && l.gap) colGap[key] = l.gap;
        if (l.punch) punch[key] = 'jig puff';   // 最后一列蹦出来时：肉抖一下 + 冒个泡泡
      });
      return { lines, colGap, punch };
    }

    /**
     * 气泡总开关。同样放 localStorage —— 跟拖拽坐标一套，刷新即生效。
     * 没放进 state.json 是因为那要改宿主（index.js 的 key 白名单），必须整个重启 DSH；
     * 一个纯视觉开关不值得为一个它打断会话。
     */
    const FISH_ON_KEY = 'dsh-wallpaper:fish-on';
    let fishAllowed = (() => {
      try { return localStorage.getItem(FISH_ON_KEY) !== '0'; } catch { return true; }
    })();

    function fishEnabled() { return fishAllowed; }

    // ── 戳小胖鱼（吱 / 放屁 / BOOM）──────────────────────────────────
    // 点鱼：普通一声「吱」，连着点偶尔放屁，疯狂连戳会从鱼身上炸开。
    // 音效开关：安静档默认关；可单独开，也可整个关掉彩蛋。
    const POKE_ON_KEY = 'dsh-aquarium:poke-on';
    const POKE_SOUND_KEY = 'dsh-aquarium:poke-sound';
    const POKE_RATE_WINDOW_MS = 3000;  // 滑动窗口：只看最近 3 秒
    const POKE_BOOM_CLICKS = 4;        // 至少要点到第 4 下，还要满足下面的点击频率
    const POKE_BOOM_RATE = 5;          // 点击频率 ≥ 5 次/秒才会触发爆炸
    const POKE_SQUEAK_SHARP_RATE = 3;  // 点击频率 ≥ 3 次/秒时，「吱」换成更尖的高音版本
    const POKE_BOOM_CD_MS = 20000;     // 爆炸冷却 20 秒
    const POKE_LAUGH_CHANCE = 0.3;     // BOOM 后偶尔才笑：30%
    const POKE_ANIM_RATE = 1.95;       // 在上一版 1.3× 的基础上再快 50%：1.3 × 1.5 = 1.95×
    const POKE_REAPPEAR_MS = Math.round(3000 / POKE_ANIM_RATE);   // ≈2308ms：烟快散时回来
    const POKE_BOOM_MS = Math.round(3700 / POKE_ANIM_RATE);       // ≈2846ms：略长于 3.57s 片源 / 1.3
    function pokeEnabled() { return lsRead(POKE_ON_KEY) !== '0'; }
    function pokeSoundOn() { return lsRead(POKE_SOUND_KEY) !== '0'; }

    /**
     * 玻璃留言：彩蛋常开，不设开关；设置里只给一根「出现频率」的拉杆。
     * 值是最基础的每段闲置概率（模块里还有十二月 ×3、深夜 ×3），存 localStorage 刷新即生效。
     */
    const NOTE_CHANCE_KEY = 'dsh-aquarium:glass-note-chance';
    const NOTE_CHANCE_DEFAULT = 0.06;
    const ASSISTANT_BUBBLE_ON_KEY = 'dsh-aquarium:assistant-bubble-on';
    function assistantBubbleOn() { return lsRead(ASSISTANT_BUBBLE_ON_KEY) !== '0'; }
    // 等太久无聊：待机小动作（只有 bored-b 玩头发；bored-a 画小鱼已取消）。每段闲置最多掷一次，低概率。
    const BORED_IDLE_MIN = 90 * 1000;
    const BORED_IDLE_MAX = 210 * 1000;
    const BORED_CHANCE = 0.25;
    let boredReady = null;
    let boredProbing = false;
    let boredAt = -1;
    let boredRolled = false;

    // 偷吃/饭点：闲置时随机播 snack；饭点前后（11:30–13:00 / 17:30–19:00）概率 ×3。视频自带“被你看到”，不因鼠标一动取消。
    const SNACK_IDLE_MIN = 45 * 1000;
    const SNACK_IDLE_MAX = 90 * 1000;
    const SNACK_CHANCE = 0.08;
    const SNACK_MEAL_MULT = 3;
    const SNACK_LINE_MS = 8500;          // 视频里“被你看到”的那一下（约 8.5s）
    let snackReady = null;
    let snackProbing = false;
    let snackAt = -1;
    let snackRolled = false;
    let snackMisses = 0;         // 前一轮没中 -> 下一轮保底（上限 2 轮）
    let snackLineTimer = 0;

    // 待机小剧本：看书 / 玩掌机。enter(4s) → loop(5s/4s) → [game 插一段 react] → exit(enter 倒放)。
    const STORY_IDLE_MIN = 60 * 1000;
    const STORY_IDLE_MAX = 120 * 1000;
    const STORY_CHANCE = 0.18;
    const STORY_DEFS = {
      // 桌面完整版随机时长：看书 2–3 分钟，玩掌机 2:30–3:00；小剧场静态 clips 仍用短预览版。
      // 玩掌机每 5 圈循环插一次小反馈。
      book: { enter: 'book-enter', loop: 'book-loop', exit: 'book-exit', minMs: 120 * 1000, maxMs: 171 * 1000 },
      game: { enter: 'game-enter', loop: 'game-loop', react: 'game-react', exit: 'game-exit', minMs: 150 * 1000, maxMs: 175 * 1000, feedbackEvery: 5 },
    };
    const STORY_EXIT_MARGIN_MS = 5200;   // 留出出场时间，让总时长落在目标区间内
    const STORY_RATE = 0.8;   // 小剧本统一慢放，动作更从容
    const STORY_LOOP_RATE = { 'book-loop': 0.6 };   // 看书循环再慢一点：0.6x
    let storyReady = null;
    let storyProbing = false;
    let storyAt = -1;
    let storyMisses = 0;
    let storyBag = [];
    let storyActivity = null;

    // 手机：独立于玻璃留言的待机排期（以前和留言共用 50/50 骰子，概率太低，待机很久都轮不到）
    const PHONE_IDLE_MIN = 45 * 1000;
    const PHONE_IDLE_MAX = 90 * 1000;
    const PHONE_IDLE_CHANCE = 0.15;
    const PHONE_MARKET_CHANCE = 0.20;   // 交易时段，每次“要拿手机”先掷盘面：20% 看盘，否则走日常池
    // 主动便签：不用助手调用，按时间 + 待机由她自己举手机说一句（0.59.0）
    const PHONE_PROACTIVE_ON_KEY = 'dsh-aquarium:phone-proactive-on';   // '0' = 关；默认开
    const PHONE_PROACTIVE_KEY = 'dsh-aquarium:phone-proactive:v1';
    const PHONE_PROACTIVE_GAP_MS = 60 * 60 * 1000;    // 两张主动便签至少隔 1 小时
    const PHONE_PROACTIVE_IDLE_MS = 45 * 1000;        // 待机 45 秒以上才会举手机
    const PHONE_PROACTIVE_NOTES = {
      morning: [
        { title: '早安', text: '早上好呀，今天也一起加油' },
        { title: '早安', text: '起床了吗？先喝口水再开始吧' },
        { title: '新的一天', text: '早上好，鱼缸的灯已经替你亮啦' },
        { title: '早上好', text: '今天也要好好吃饭哦' },
      ],
      late: [
        { title: '该睡啦', text: '这么晚还不睡，明天会没精神的' },
        { title: '晚安提醒', text: '我先睡了……你也早点休息哦' },
        { title: '深夜便签', text: '再刷一会儿，本鱼就要睡键盘上了' },
        { title: '晚安', text: '晚安，明天见' },
        { title: '熬夜警告', text: '这么晚还在忙？忙完就快去睡吧' },
      ],
      daily: [
        { title: '想说的', text: '今天也辛苦啦，记得喝口水' },
        { title: '小提醒', text: '坐太久啦，起来动一动吧' },
        { title: '本鱼说', text: '你回来啦，本鱼一直在这儿' },
        { title: '小小关心', text: '别忘了吃饭，别只吃小鱼干' },
        { title: '鱼缸便签', text: '有空的话，陪本鱼聊两句吧' },
        { title: '本鱼的便签', text: '眼睛累了就看看鱼缸，放松一下' },
      ],
    };
    let phoneIdleAt = -1;
    let phoneIdleMisses = 0;

    /**
     * 称呼（localStorage，和气泡开关一套）：
     *   PET_NAMES —— 用户怎么叫她，可以填多个（「小鲸、咪咪」），用来判断「这句话是不是冲着她说的」
     *   USER_NAME —— 她怎么叫用户，台词里的 {name}（空 = 「主人」）
     */
    const PET_NAMES_KEY = 'dsh-aquarium:pet-names';
    const USER_NAME_KEY = 'dsh-aquarium:user-name';
    const lsRead = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
    const lsWrite = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* ignore */ } };
    function noteChance() {
      const v = parseFloat(lsRead(NOTE_CHANCE_KEY));
      return Number.isFinite(v) && v >= 0 ? Math.min(1, v) : NOTE_CHANCE_DEFAULT;
    }
    /** 按主题挑外观：浅色用 NOTE_LIGHT；深色把默认那组整份写回去（切主题时覆盖掉浅色值） */
    function noteThemeConfig(suffix) {
      if (suffix === '-w') return GlassNote.NOTE_LIGHT;
      const d = GlassNote.NOTE_DEFAULTS;
      return { fogColor: d.fogColor, fogStrength: d.fogStrength, rimColor: d.rimColor, vaporColor: d.vaporColor };
    }

    /** 把概率推给模块：同步抬高上限，否则超过 0.5 的值会被 clamp 掉 */
    function applyNoteChance() {
      const v = noteChance();
      try { glassNote?.setConfig?.({ chance: v, maxChance: Math.max(0.5, v) }); } catch { /* ignore */ }
    }
    const petNames = () => lsRead(PET_NAMES_KEY).split(/[,，、;；\s]+/).map((x) => x.trim()).filter(Boolean);
    const classifyText = (t) => createFatFishBubble.classify?.(t, { names: petNames() }) || null;
    // 用户问「怎么弄/怎么办」或质疑「真的吗/确定吗/验证一下」时偶尔接一句；概率压得很低，还有 30 分钟冷却
    const HOWTO_RE = /怎么(?:弄|做|办|搞|处理|解决|修|用|整)|如何|咋(?:弄|整|办)|怎样才能|怎么办/i;
    const VERIFY_RE = /真的吗|真的假的|确定吗|你确定|靠谱吗|验证|校验|检查一下|检查下|核对|验一下|没问题吧|对吗|对不对|没骗我/i;
    let lastPromptTextAt = 0, lastHowtoAt = 0, lastVerifyAt = 0;
    function maybePromptLine(j) {
      try {
        const text = String(j?.text || '').trim();
        const at = Number(j?.textAt) || 0;
        if (!text || !at || at === lastPromptTextAt) return;
        lastPromptTextAt = at;
        if ([...text].length > 80) return;
        const how = HOWTO_RE.test(text), ver = !how && VERIFY_RE.test(text);
        if (!how && !ver) return;
        if (classifyText(text)) return;   // 夸/骂/逗优先
        if (document.hidden) return;
        const now = Date.now();
        if (how) {
          if (now - lastHowtoAt < 30 * 60 * 1000) return;
          if (Math.random() >= 0.12) return;
          lastHowtoAt = now;
          fishSay('howto', true);
        } else {
          if (now - lastVerifyAt < 30 * 60 * 1000) return;
          if (Math.random() >= 0.12) return;
          lastVerifyAt = now;
          fishSay('verify', true);
        }
      } catch { /* ignore */ }
    }
    function setUserName(v) { lsWrite(USER_NAME_KEY, String(v || '').trim()); try { fish?.setName(String(v || '').trim()); } catch { /* ignore */ } }

    function setFishEnabled(on) {
      fishAllowed = !!on;
      try {
        if (fishAllowed) localStorage.removeItem(FISH_ON_KEY);   // 默认就是开，不写冗余值
        else localStorage.setItem(FISH_ON_KEY, '0');
      } catch { /* ignore */ }
      if (fishAllowed) { ensureFish()?.rest(); return; }
      try { fish?.hide(); } catch { /* ignore */ }
    }

    function loadFishPos() {
      try {
        const p = JSON.parse(localStorage.getItem(FISH_POS_KEY) || 'null');
        if (p && Number.isFinite(p.right) && Number.isFinite(p.bottom)) {
          return { right: p.right, bottom: p.bottom };
        }
      } catch { /* ignore */ }
      return null;
    }

    function saveFishPos(pos) {
      try {
        if (pos) localStorage.setItem(FISH_POS_KEY, JSON.stringify(pos));
        else localStorage.removeItem(FISH_POS_KEY);
      } catch { /* ignore */ }
    }

    /**
     * 拖着鱼挪位置。
     *
     * 只改「锚点」——鱼身、气泡、尾巴、文字都是从同一个锚点长出来的，
     * 所以拖完之后它们全跟着走，不需要各自再存一份坐标。
     * 松手写进 localStorage；`.state` 不是 rest（正在说话/抻长）时不给拖。
     */
    /**
     * 拖动位移 → 新的 (right, bottom)。
     *
     * 注意符号：鱼的位置是用「离右边 / 离底边」存的，不是 left/top。
     *   鼠标往右 dy 为负、dx 为正：锚点 x = 内宽 - right，所以 right 要**减** dx；
     *   锚点 y = 内高 - bottom，鼠标往上（dy 为负）时锚点 y 也变小 → bottom 要**减** dy。
     * 第一次写成了 `bottom + dy`，结果上下反着走 —— 抽成纯函数就是为了能脱离浏览器验这个符号。
     */
    function dragTo(start, dx, dy) {
      const clamp = (v, max) => Math.max(0, Math.min(max, v));
      return {
        right: clamp(start.right - dx, window.innerWidth - 24),
        bottom: clamp(start.bottom - dy, window.innerHeight - 24),
      };
    }

    function bindFishDrag(f, wrap) {
      // ⚠️ v2 去掉了 setPos / fixed：它的定位完全由 place() 内部算（贴着聊天栏右侧空白）。
      // 组件不接受外部坐标，硬拖会 TypeError，所以这里先跳过并留一行提示。
      // 想恢复拖拽，要么让 v2 补回 setPos(right, bottom)，要么在组件里加一个 offset 参数。
      if (typeof f?.setPos !== 'function') {
        try { console.warn('[dsh-aquarium] 气泡 v2 没有 setPos，拖拽已跳过（位置由组件自己按聊天栏算）'); } catch { /* ignore */ }
        return;
      }
      const comp = wrap.firstElementChild || wrap.lastElementChild;   // 组件自己创建的那个 host
      const root = comp && comp.shadowRoot;
      if (!root) {
        try { console.warn('[dsh-wallpaper] 找不到气泡的 shadow root，拖拽没绑上'); } catch { /* ignore */ }
        return;
      }
      // 组件里只有 .body（身子）能接收指针事件，尾巴/鳍/发带都是 none ——
      // 抓到尾巴就拖不动。这里把整个 svg 的绘制区都放行，并给个抓手光标。
      try {
        const st = document.createElement('style');
        st.textContent = '.fish svg{pointer-events:auto;cursor:grab}.fish:active svg{cursor:grabbing}';
        root.appendChild(st);
      } catch { /* ignore */ }
      let drag = null, moved = false;

      const cur = () => f.pos || { right: 96, bottom: 108 };

      const onMove = (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;   // 手抖不算拖
        moved = true;
        drag.last = dragTo(drag, dx, dy);
        f.setPos(drag.last.right, drag.last.bottom);
        e.preventDefault();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        if (drag && moved) saveFishPos(drag.last);
        drag = null;
        setTimeout(() => { moved = false; }, 0);   // 让紧随其后的 click 看到 moved
      };

      root.addEventListener('pointerdown', (e) => {
        if (f.state !== 'rest' || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const p = cur();
        drag = { x: e.clientX, y: e.clientY, right: p.right, bottom: p.bottom, last: p };
        moved = false;
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
        window.addEventListener('pointercancel', onUp, true);
      }, true);

      // 拖完那一下别再触发「戳一下」的肉抖
      root.addEventListener('click', (e) => {
        if (!moved) return;
        e.stopPropagation();
        e.preventDefault();
      }, true);

      // 双击复位：忘掉记下的坐标，交还给「聊天栏右侧空隙自动居中」
      root.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        e.preventDefault();
        saveFishPos(null);
        f.setPos(null, null);
        f.place();
      }, true);
    }

    /** 建气泡。新版会自动进入 rest（瘫在右下角打盹），所以建出来就看得见。 */
    /**
     * 找出真正的聊天栏（输入框）。不能盲取第一个 [contenteditable]：
     * 侧栏、标题、设置页里都有可编辑元素，取错了鱼就会跑到别的地方或直接隐藏。
     * 判据：可见 + 有宽度 + 位置最靠下（聊天栏固定在底部）。
     * 小胖鱼和「等你回来」的爬虫都用它。
     */
    function pickComposer() {
      try {
        // 优先取 DSH 的输入框外框（data-composer-card）：带圆角的整张卡片；
        // 里面的 contenteditable 只是编辑区，矮一截、也不是圆角那张。
        for (const el of document.querySelectorAll('[data-composer-card]')) {
          if (!el.isConnected || el.offsetParent === null) continue;
          const r = el.getBoundingClientRect();
          if (r.width >= 120 && r.height >= 16) return el;
        }
        const cands = [...document.querySelectorAll('[contenteditable="true"], textarea')]
          .filter((el) => {
            if (!el.isConnected || el.offsetParent === null) return false;
            const r = el.getBoundingClientRect();
            return r.width >= 120 && r.height >= 16;
          });
        if (!cands.length) return null;                 // 聊天栏收起来了 → 返回 null，鱼退回默认位置
        cands.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
        return cands[0];
      } catch {
        return null;
      }
    }

    function ensureFish() {
      try {
        if (!fishAllowed) return null;      // 设置里关掉了：不建、不显示
      const theme = segSuffix === '-w' ? 'light' : 'dark';
        if (fish) {
          if (theme !== fishTheme) { fish.setTheme(theme); fishTheme = theme; }
          return fish;
        }
        const host = document.createElement('div');
        host.id = 'dsh-wp-fish';
        // z-index 要压过右侧面板，否则她展开成对话框时那块可点区域会被面板吃掉
        // （容器本身 pointer-events:none，只有 .body 在她可交互状态下才收点击，所以抬高层不会挡住别的东西）
        host.style.cssText = 'position:fixed;inset:0;z-index:300;pointer-events:none;';
        document.body.appendChild(host);
        const saved = loadFishPos();
        fish = createFatFishBubble({
          parent: host,
          theme,
          right: 96,
          // 默认位置是按「盖住右下角那条水印修补痕迹」定的：
          // 痕迹在视频里是 y 0.803–0.880、x 0.844–1.0；壁纸 object-fit:cover + scale(1.04)
          // 之后落到屏幕 y ≈ 0.815–0.895、右侧 0–0.14 宽的一条带。
          // 鱼静止时 86×67，bottom 108 让它占离底 108–175px，坐在那条带上。
          // 拖过一次之后以拖的结果为准（fixed 优先）。
          bottom: 108,
          ...(saved ? { fixed: saved } : null),
          ...eatOpts(),                       // 探头时那几句狡辩（双列 / 单列）
          // caught 原来没有规则，默认每次都说；频繁切窗口会一直被抓包，就不好笑了
          rule: { caught: { cd: 900, p: .6 } },   // 最多 15 分钟一次，且只有 60% 会说
          // 行为参数：改这里调手感，不用动内嵌模块。注释掉的都是源码默认值。
          // watch / patrol 是开关，带 Tune 后缀的才是阈值。
          watchTune: {
            // near: 240, close: 90, rush: 1.3, stare: 1100, sweat: 2600, leave: 900, bore: 8000,
          },
          flow: {
            // gain: 3.2, max: 11, gust: 4.5,
          },
          patrolTune: {
            // idle: 100e3, check: 15e3, p: .3, cd: 12*60e3, top: 140, minRise: 150, wig: 6,
          },
          avoid: pickComposer,
          name: lsRead(USER_NAME_KEY),        // 她怎么叫用户（设置里填；空 = 「主人」）
          onPoke: () => { try { handleFishPoke(); } catch { /* 戳鱼彩蛋失败不影响对话 */ } },

        });
        bindFishDrag(fish, host);
        primePokeAssets();   // 预热戳鱼音效/爆炸片段，第一次连戳就不会先卡半秒
        exposeFishBridge();   // 开屏半身要靠它说 caught
        try { window.__dshAquariumFish = fish; } catch { /* ignore */ }
        fishTheme = theme;
        return fish;
      } catch {
        return null;   // 气泡失败不影响壁纸
      }
    }

    // ── 戳小胖鱼：吱 / 偶尔放屁 / BOOM！────────────────────────────────
    // 普通点点：每点一下随机一声「吱」；连续点：偶尔「噗」；最近 3 秒内点到 4 下且频率 ≥ 5 次/秒：从鱼身上爆炸。
    // 爆炸后冷却 20 秒；最后的笑声 30% 概率偶尔带上（爆炸音只含爆炸，不包含 PV 里手动快速点的那串音效）。
    // 爆炸素材取自 PV 的绿幕炸点（已抠成透明 WebM）；火烟以鱼身为中心放大到盖住几乎整个屏幕。
    // 音效取自 PV 的「03-反馈和爆炸.wav」；安静档默认静音（设置里可单独开），也可整个关掉。
    let pokeClicks = [], pokeNextFart = 0, pokeLastAt = 0, pokeBusy = false, pokeBoomReadyAt = 0;
    let pokeStage = null, pokeFlash = null, pokeTimers = [], pokeAssetsPrimed = false;
    const POKE_AUDIO = {
      squeak1: ['squeak1.wav', 0.82], squeak2: ['squeak2.wav', 0.82], squeakHigh: ['squeak-high.wav', 0.82],
      fart: ['fart.wav', 0.9], boom: ['boom.wav', 1], laugh: ['laugh.wav', 0.82],
    };
    // 音频全走 Web Audio 预解码的 AudioBuffer：第一次点击直接用已经解好的 buffer，不会像
    // `new Audio(url)` 那样在第一次点击时才去请求 / 解码、卡半天或只放出半截；多个点击的
    // source 各自独立，重叠时也不会把上一个截断。
    let pokeAudioCtx = null, pokeAudioBuffers = Object.create(null), pokeAudioLoading = Object.create(null);
    function pokeAudioContext() {
      if (pokeAudioCtx) return pokeAudioCtx;
      try {
        const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext))
          || (typeof AudioContext !== 'undefined' ? AudioContext : null);
        if (AC) pokeAudioCtx = new AC();
      } catch { pokeAudioCtx = null; }
      return pokeAudioCtx;
    }
    function loadPokeAudio(name) {
      if (pokeAudioBuffers[name]) return Promise.resolve(pokeAudioBuffers[name]);
      if (pokeAudioLoading[name]) return pokeAudioLoading[name];
      const spec = POKE_AUDIO[name]; if (!spec) return Promise.resolve(null);
      const promise = fetch(`${API}/asset/poke/${spec[0]}`)
        .then((r) => { if (!r.ok) throw new Error(`poke audio ${r.status}`); return r.arrayBuffer(); })
        .then((data) => new Promise((resolve, reject) => {
          const ac = pokeAudioContext();
          if (!ac) { reject(new Error('AudioContext unavailable')); return; }
          try {
            const result = ac.decodeAudioData(data, resolve, reject);
            if (result && typeof result.then === 'function') result.then(resolve, reject);
          } catch (error) { reject(error); }
        }))
        .then((buffer) => { pokeAudioBuffers[name] = buffer; return buffer; })
        .catch(() => { delete pokeAudioLoading[name]; return null; });
      pokeAudioLoading[name] = promise;
      return promise;
    }
    function playPokeBuffer(name, buffer, ac) {
      if (!buffer || !ac || !pokeSoundOn()) return;
      try {
        if (ac.state === 'suspended') { const resumed = ac.resume(); if (resumed && resumed.catch) resumed.catch(() => {}); }
        const spec = POKE_AUDIO[name]; if (!spec) return;
        const src = ac.createBufferSource(); src.buffer = buffer;
        const gain = typeof ac.createGain === 'function' ? ac.createGain() : null;
        if (gain) { gain.gain.value = spec[1]; src.connect(gain); gain.connect(ac.destination); }
        else src.connect(ac.destination);
        src.start(0);
      } catch { /* 出不了声不影响互动 */ }
    }
    function playPokeSound(name) {
      if (!pokeSoundOn()) return;
      const spec = POKE_AUDIO[name]; if (!spec) return;
      try {
        const ac = pokeAudioContext();
        if (ac) {
          const buffer = pokeAudioBuffers[name];
          if (buffer) { playPokeBuffer(name, buffer, ac); return; }
          // 预解码还没完成（比如页面刚打开就点）：等它解好再播完整的一声，绝不放半截。
          void loadPokeAudio(name).then((loaded) => { if (loaded && pokeSoundOn()) playPokeBuffer(name, loaded, pokeAudioContext() || ac); });
          return;
        }
      } catch { /* 退回 HTMLAudio */ }
      try { // Web Audio 不可用时的兜底
        const a = new Audio(`${API}/asset/poke/${spec[0]}`);
        a.preload = 'auto'; a.volume = spec[1];
        const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
      } catch { /* 出不了声不影响互动 */ }
    }
    function primePokeAssets() {
      if (pokeAssetsPrimed) return;
      pokeAssetsPrimed = true;
      try {
        for (const name of Object.keys(POKE_AUDIO)) void loadPokeAudio(name);
        fetch(`${API}/asset/poke/explosion.webm`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => {});
      } catch { /* ignore */ }
    }
    function clearPokeTimers() { for (const t of pokeTimers) clearTimeout(t); pokeTimers = []; }
    function removePokeStage() {
      try { pokeFlash?.remove?.(); } catch { /* ignore */ }
      try { pokeStage?.remove?.(); } catch { /* ignore */ }
      pokeFlash = pokeStage = null;
    }
    function stopPokeBoom() {
      clearPokeTimers();
      removePokeStage();
      pokeBusy = false;
    }
    function showPokeExplosion(x, y) {
      removePokeStage();
      const stage = document.createElement('div');
      stage.id = 'dsh-poke-boom';
      stage.setAttribute('aria-hidden', 'true');
      stage.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2147482500;opacity:1;transition:opacity .6s ease;';
      // 关键：抠掉绿幕的爆炸片，最初的火种在画面 (0.463, 0.846) ——「底部中间」。
      // 要把这个火种点对准鱼身，而不是把整个片段的中心对准鱼；2.8× 铺开后火和烟才会从鱼身上波及几乎整个屏幕。
      const W = Math.max(innerWidth, innerHeight * 16 / 9) * 2.8;
      const H = W * 9 / 16;
      const OX = 0.463, OY = 0.846;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
      v.preload = 'auto'; v.src = `${API}/asset/poke/explosion.webm`;
      v.playbackRate = POKE_ANIM_RATE;   // 在 1.3× 基础上再快 50%（1.95×）；音效独立播放，不改音调
      v.style.cssText = `position:absolute;left:${Math.round(x - OX * W)}px;top:${Math.round(y - OY * H)}px;width:${Math.round(W)}px;height:${Math.round(H)}px;object-fit:fill;pointer-events:none;`;
      // 一点暖色冲击光，让爆炸从鱼身上亮起来；它很快淡掉，不遮后面的烟。
      const flash = document.createElement('div');
      flash.id = 'dsh-poke-flash';
      flash.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:2147482501;opacity:.9;transition:opacity .45s ease;background:radial-gradient(circle at ${Math.round(x)}px ${Math.round(y)}px, rgba(255,248,220,.9) 0%, rgba(255,190,90,.55) 18%, rgba(255,120,40,.18) 42%, transparent 68%);`;
      stage.appendChild(v);
      document.body.appendChild(stage);
      document.body.appendChild(flash);
      pokeStage = stage; pokeFlash = flash;
      try { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } catch { /* ignore */ }
      requestAnimationFrame(() => { try { flash.style.opacity = '0'; } catch { /* ignore */ } });
      pokeTimers.push(setTimeout(() => { try { flash.remove(); } catch { /* ignore */ } if (pokeFlash === flash) pokeFlash = null; }, 700));
      pokeTimers.push(setTimeout(() => { try { stage.style.opacity = '0'; } catch { /* ignore */ } }, POKE_REAPPEAR_MS - 120));
      pokeTimers.push(setTimeout(() => { try { v.pause(); } catch { /* ignore */ } try { stage.remove(); } catch { /* ignore */ } if (pokeStage === stage) pokeStage = null; }, POKE_BOOM_MS));
    }
    function startPokeBoom(f, atNow) {
      if (pokeBusy) return;
      pokeBusy = true;
      clearPokeTimers();
      pokeClicks = []; pokeNextFart = 0; pokeLastAt = 0;
      pokeBoomReadyAt = (atNow || pokeNowMs()) + POKE_BOOM_CD_MS;   // 冷却从炸开这一下开始算
      let at = null; try { at = fishMouth(); } catch { /* ignore */ }
      if (!at) at = { x: innerWidth / 2, y: innerHeight / 2 };
      playPokeSound('boom');
      try { f?.hide?.({ instant: true }); } catch { /* ignore */ }
      showPokeExplosion(at.x, at.y);
      // 手动爆炸也是成就：静音/安静档照样能解锁。
      try { const d = dex || window.__dshAquarium?.dex?.(); if (d?.recordPoke) { d.recordPoke(); d.toastSoon?.(POKE_REAPPEAR_MS + 500); } } catch { /* ignore */ }
      // 烟快散的时候，她满脸不乐意地从灰里回来补一句；最后的笑声只是偶尔带上，
      // 而且要等 say 的 onSpoke（整句话逐字写完）之后才响，不再抢在台词前面。
      const laughWanted = Math.random() < POKE_LAUGH_CHANCE;
      pokeTimers.push(setTimeout(() => {
        try {
          const cur = ensureFish();
          if (cur) {
            // 直接从隐藏状态 say 出来（first=!shown()）；不要先 rest()，否则会把攒着的饱腹度台词插进来抢戏
            cur.say('pokeBoom', laughWanted ? { onSpoke: () => { try { playPokeSound('laugh'); } catch { /* ignore */ } } } : undefined);
          }
        } catch { /* ignore */ }
      }, POKE_REAPPEAR_MS));
      pokeTimers.push(setTimeout(() => { pokeBusy = false; }, POKE_BOOM_MS + 60));
    }
    function pokeNowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
    function handleFishPoke() {
      if (!pokeEnabled() || pokeBusy) return;
      const now = pokeNowMs();
      if (now - pokeLastAt > POKE_RATE_WINDOW_MS) { pokeClicks = []; pokeNextFart = 0; }
      pokeLastAt = now;
      pokeClicks.push(now);
      pokeClicks = pokeClicks.filter((t) => now - t <= POKE_RATE_WINDOW_MS);
      const streak = pokeClicks.length;
      // 真正的「频率」：最近窗口里相邻点击的平均速率（次/秒），不只是数够四下。
      const span = streak > 1 ? pokeClicks[streak - 1] - pokeClicks[0] : 0;
      const rateHz = span > 0 ? ((streak - 1) * 1000) / span : 0;
      if (streak >= POKE_BOOM_CLICKS && rateHz >= POKE_BOOM_RATE && now >= pokeBoomReadyAt) { startPokeBoom(fish, now); return; }
      // 点击频率到了：普通的「吱」换成更尖的高音版（快节奏时不放屁）。
      const sharp = rateHz >= POKE_SQUEAK_SHARP_RATE;
      if (sharp) { playPokeSound('squeakHigh'); return; }
      // 只有慢速连点才会「噗」：同一串里只在第 3 下噗，之后还是普通吱。
      if (streak >= 2) {
        if (!pokeNextFart) pokeNextFart = 3;
        if (streak === pokeNextFart) {
          playPokeSound('fart');
          pokeNextFart = 0;
          return;
        }
      }
      playPokeSound(Math.random() < .5 ? 'squeak1' : 'squeak2');
    }

    /** 大肥鱼气泡：leave / busy / back */
    /**
     * 状态驱动的台词（leave / busy / back）走 v2 的 event()：
     * 它按「每天前 N 次必说、之后按间隔和概率」决定说还是只换个表情。
     * 以前直接 say() 等于取消频率规则——每次状态变化都说，用起来会烦。
     * scripted=true 用于剧情固定要说的地方（比如探头狡辩）。
     */
    // 开屏半身和壁纸半身是两个 IIFE，互相看不见局部变量。
    // 开屏 v2 播完要她说一句 caught，这里开一个极小的桥（只有 say，没有别的能力）。
    function exposeFishBridge() {
      try {
        window.__dshAquarium = {
          version: '0.65.0',
          borrowFish: () => { try { return ensureFish(); } catch { return null; } },
          dex: () => { try { return dex; } catch { return null; } },
          dexData: () => { try { return dex && dex.load ? dex.load() : null; } catch { return null; } },
          say: (n) => fishSay(n, true),
          pull: (n) => pullSay(n, { force: true }),
          pout: (k) => tryPout(k || 'fat', true),   // 调试：立刻演一次「哼」，k = fat / glutton / lazy / childish（需要待机中、片段 pout 在盘上）
          /** 排查用：把拉鱼相关的状态一次打出来 */
          debug: () => ({
            segPhase,
            segSuffix,
            crawling,
            crawlStarted,
            crawlerState: crawler?.state ?? null,
            crawlerFrom,
            crawlAfterWake,
            states: !!current?.states,
            segPoll: !!segPoll,
            lastRunning,
            peekStage,
            peekTeaseReady,
            peekTeaseInReady,
            peekTeaseLoopReady,
            peekTeaseOutReady,
            peekTease,
            boredReady,
            boredAt,
            boredRolled,
            snackReady,
            snackAt,
            snackRolled,
            storyReady,
            storyAt,
            storyActivity: storyActivity ? { kind: storyActivity.kind, stage: storyActivity.stage, loopsDone: storyActivity.loopsDone, until: storyActivity.until, reactDone: storyActivity.reactDone, stop: storyActivity.stop } : null,
            yawnReady,
            lastPeekWasTease,
            peekReady,
            peekEnabled: peekAllowed,
            peekTypingSince,
            peekTypedChars,
            peekLastTypeAt,
            peekDraftLen: (() => { try { const el = document.querySelector('[data-composer-input]'); return el ? peekLen(el) : 0; } catch { return 0; } })(),
            copyCodeCount: copyCodeStat().n,
            copyCodeFifthed: copyCodeStat().fifth,
            pullReady,                 // null 没探过 / true 在 / false 不在
            poutReady,
            sadReady,
            returnPaperReady,          // 回来特别版在不在（演过翻资料才会用到）
            didPerform: toss?.didPerform?.() ?? null,
            petNames: petNames(),
            pendingPull,
            lastUserAt,
            sinceLastPullMs: Date.now() - lastPull,
            pullCdMs: PULL_CD,
            probeUrl: `${API}/segment/pull${segSuffix}`,
            fishState: fish?.state ?? null,
            fishSpeaking: fish?.speaking ?? null,
            noteState: glassNote?.state ?? null,
            noteReady,
            idle: {
              hidden: document.hidden,
              lastWindowOk: noteIsLastWindow(),
              idleMs: Math.max(0, Date.now() - lastActivateAt),
              segPoll: !!segPoll,
              states: !!current?.states,
              lastRunning,
              phase: segPhase,
              snackReady,
              snackAt,
              noteReady,
              noteState: glassNote?.state ?? null,
              phoneSetReady,
              phoneIdleAt,
              phoneIdleMisses,
              snackMisses,
              storyReady,
              storyAt,
              storyMisses,
              storyPhase: storyActivity ? storyActivity.stage : '',
            },
            glassTodo: glassTodo ? glassTodo.debug() : null,
            ideas: { total: ideaItems.length, shown: ideasEl ? ideasEl.querySelectorAll('.line').length : 0, on: ideasEnabled(), theme: ideasTheme() },
            tossLinePend,
            sinceTypedMs: lastTypedAt ? Date.now() - lastTypedAt : null,
            sinceScrollMs: lastScrollAt ? Date.now() - lastScrollAt : null,
            hasStage: typeof fish?.stage === 'function',
          }),
          pullLog,   // 诊断：最近 20 次没演成的拉鱼，各是因为什么
          /** 手动触发一次写字 / 吹气（调试：不用等闲置） */
          phoneShowNow: (kind) => {
            try {
              if (!phoneReady) return false;
              const k = kind === 'chat' ? 'chat' : kind === 'list' ? 'list' : 'note';
              const r = k === 'chat'
                ? { kind: 'chat', route: 'near', raw: [{ from: '她', text: '你看你看' }, { from: '小克', text: '收到' }, { from: '小克', sticker: 'refuse' }, { sys: '小恶魔 被 小克 禁言 10 分钟' }], spec: { peer: '小克', avatar: '克', messages: [{ me: true, text: '你看你看' }, { me: false, text: '收到' }] } }
                : k === 'list'
                  ? { kind: 'list', route: 'face', spec: { title: '待办', items: ['先吃饭', '再修 bug'] } }
                  : { kind: 'note', route: 'face', spec: { title: '测试', text: '手机屏幕测试' } };
              return phoneSchedule(r);
            } catch { return false; }
          },
          /** 调试：立刻重读待办并重画玻璃小票 */
          glassTodoRefresh: () => { try { void glassTodo?.refresh?.(); return true; } catch { return false; } },
          /** 调试：立刻重读灵感并重画荧光字 */
          ideasRefresh: () => { try { void refreshIdeas(); return true; } catch { return false; } },
          phoneDebug: () => ({ client: '0.65.0', cooldownMin: phoneCooldownMin(), marketOpen: phoneMarketOpen(), marketChance: PHONE_MARKET_CHANCE, proactiveOn: phoneProactiveOn(), proactiveSlot: (phoneProactiveSlot() || {}).id || null, ready: phoneReady, setReady: phoneSetReady, state: phoneState, wait: !!phoneWait, ps: !!phonePS, last: phoneLastShow, phase: segPhase, running: lastRunning, hidden: document.hidden, draft: phoneDraftLen(), canStart: phoneCanStart(), pending: pendingPhoneShow ? { kind: pendingPhoneShow.kind, page: pendingPhoneShow.page || '', hiddenQueued: !!pendingPhoneShow.hiddenQueued, showBy: pendingPhoneShow.showBy || 0 } : null, mood: phoneMood ? { ok: phoneMood.ok, on: phoneMood.mood, force: phoneMoodForce } : null, activity: phoneActivity ? { id: phoneActivity.script.id, peer: phoneActivity.script.peer || '', stage: phoneActivity.stage, beat: phoneActivity.beatIndex, lines: phoneActivity.lines, caught: phoneActivity.caught } : null }),
          phonePlayNow: (id) => { try { return startPhonePlaying(id); } catch { return false; } },
          newsPick: (preview) => phonePickNewsName(!!preview),
          phoneProactiveNow: (slot) => phonePreviewProactive(slot),
          /** 设置页专用：指定剧本 / 指定展示 / 模拟被撞见，不走随机、冷却、输入草稿检查。 */
          phonePreviewNow: (id) => phonePreviewNow(id),
          phonePreviewMood: (dir) => phonePreviewMood(dir),
          phonePreviewShow: (kind, route) => phonePreviewShow(kind, route),
          /** 调试：直接展示一页手机屏幕内容（contacts/moments/news/recipe/stock/video/shorts/live） */
          phonePreviewPage: (page) => phonePreviewPage(page),
          phonePreviewCaught: (id) => phonePreviewCaught(id),
          phonePreviewCatchShow: (id) => phonePreviewCatchShow(id),
          nudge: { ok: nudgeOk, spend: nudgeSpend, cap: nudgeCap, log: nudgeLog, tryPeek: () => startPeek(false) },
          noteWriteNow: () => { try { startNoteWrite('ilu', { preview: true }); return true; } catch { return false; } },
          noteFishNow: () => { try { startNoteWrite('fish', { preview: true }); return true; } catch { return false; } },
          noteGaspNow: () => { try { playNoteGasp(); return true; } catch { return false; } },
          /** 手动开演 / 收起小爬虫（调试：不用等 10 分钟） */
          crawlerStart: () => previewCrawlerNow(),
          crawlerBigNow: (kind) => previewBigNow(kind),
          crawlerStop: () => { try { stopCrawler(); return true; } catch { return false; } },
          /** 排障：卡在半截时强制收掉爬虫流程；刷新页面也能达到同样效果 */
          crawlerReset: () => {
            try {
              abortPeek();
              stopCrawler();
              if (segPhase !== 'idle' && segPhase !== 'sleeping') {
                segPhase = 'idle'; segAt = Date.now();
                playSegment('idle', 260); armSleep();
              }
              return true;
            } catch { return false; }
          },
          /** 打字偷看（调试 / 设置页预览用） */
          peekNow: () => previewPeekNow(),
          peekTeaseNow: () => previewPeekNow('tease'),
          boredNow: () => { try { return startBored(); } catch { return false; } },
          snackNow: () => { try { return startSnack(); } catch { return false; } },
          bookNow: () => { try { return startStory('book', true); } catch { return false; } },
          gameNow: () => { try { return startStory('game', true); } catch { return false; } },
          yawnNow: () => { try { return previewYawnNow(); } catch { return false; } },
          peekStop: () => { try { return stopPeek(); } catch { return false; } },
          peekReset: () => {
            try {
              abortPeek();
              if (segPhase === 'peeking' || segPhase === 'peeking-out') {
                segPhase = 'idle'; segAt = Date.now();
                playSegment('idle', 260); armSleep();
              }
              return true;
            } catch { return false; }
          },
          /** 翻资料场景：实例 / 喂到的事件号 / 当前会话 */
          toss: () => toss,
          tossState: () => ({ has: !!toss, seq: tossSeq, primed: tossPrimed, session: tossSession || null }),
          /** 清掉片段探测缓存，重新探一次（不用刷新页面） */
          recheckPull: async () => { pullReady = null; return probePull(); },
        };
      } catch { /* ignore */ }
    }

    function fishSay(name, scripted) {
      try {
        if (window.__dshAquariumPillowRunning || window.__dshAquariumCrosstalkRunning) return false;   // 启动动画借走鱼期间，壁纸侧不要插话
        const f = ensureFish();
        if (!f) return false;
        // 人在别处时说的「久等了」没人听见 —— 挂起来，等切回来那一刻再补。
        // 那才是最该说这句话的时机，而且用户确实等了一会儿。
        if (!scripted && name === 'back' && document.hidden) { pendingLine = 'back'; return false; }
        return scripted ? (f.say(name), true) : f.event(name);
      } catch {
        return false;   // 气泡失败不影响壁纸
      }
    }

    /** 探头时在角落狡辩一句（按权重挑），说完自己瘫回角落 */
    function fishExcuse() {
      try {
        const f = ensureFish();
        if (!f) return;
        const total = EAT_LINES.reduce((s, l) => s + l.w, 0);
        let r = Math.random() * total, pick = 0;
        for (let i = 0; i < EAT_LINES.length; i += 1) {
          r -= EAT_LINES[i].w;
          if (r <= 0) { pick = i; break; }
        }
        f.say('eat' + pick);   // 剧情台词，不受频率规则限制
        setTimeout(() => { try { f.rest(); } catch { /* ignore */ } }, 3000);
      } catch { /* 气泡失败不影响壁纸 */ }
    }
    let backWatcher = 0;
    let leaveTimer = 0;

    /* ── 隔着玻璃拉鱼 ───────────────────────────────────────────────
     * 她在玻璃那一面伸手、用指尖按住小胖鱼的头往上拉；鱼跟着她的指尖一路被拉成长条，她一松手就弹回说话高度、晃几下再开口。
     * 片段 segment/pull（亮色 pull-w）：首尾帧 = idle 首帧，可以直接插进待机循环。
     * PULL.pts = 指尖顶端在视频里的位置（1280×720 坐标），contact = 按住鱼头，release = 她松手。
     * pad = 鱼头顶比指尖低多少（视频像素）：让指尖从头饰上方露出来，看着是「按着鱼头」而不是戳进鱼身。
     * 指尖落点换算到屏幕后不在聊天栏右侧空白里（窗口太窄 / 比例怪）→ 不演，改成平常说话。 */
    // 亮色（pull-w）和暗色（pull）是两段各自生成的视频：动作节奏、指尖位置都不一样，
    // 所以按住 / 松手的时刻和指尖轨迹各有一份，pullSay 开演前按当前主题选。
    const PULL_W = {"w":1280,"h":720,"fps":24,"contact":1.5,"release":2.4583,"pad":24,"pts":[[1.5,1111.9,509.0],[1.5417,1111.4,509.0],[1.5833,1111.4,509.0],[1.625,1111.8,510.0],[1.6667,1111.8,510.0],[1.7083,1111.0,508.0],[1.75,1111.0,506.0],[1.7917,1111.0,454.0],[1.8333,1111.4,430.0],[1.875,1113.3,348.0],[1.9167,1113.3,320.0],[1.9583,1108.6,252.0],[2.0,1107.3,218.0],[2.0417,1105.1,152.0],[2.0833,1098.5,136.0],[2.125,1098.5,94.0],[2.1667,1094.7,88.0],[2.2083,1094.7,76.0],[2.25,1094.4,74.0],[2.2917,1093.3,73.0],[2.3333,1093.1,73.0],[2.375,1093.0,84.0],[2.4167,1093.0,103.0],[2.4583,1102.5,116.0]]};
    const PULL_D = {"w":1280,"h":720,"fps":24,"contact":1.4583,"release":2.375,"pad":24,"pts":[[1.4583,1098.9,508.0],[1.5,1099.0,508.0],[1.5417,1098.3,508.0],[1.5833,1098.3,507.0],[1.625,1099.0,508.0],[1.6667,1099.6,508.0],[1.7083,1096.4,500.0],[1.75,1094.2,478.0],[1.7917,1094.7,447.0],[1.8333,1092.5,414.0],[1.875,1098.3,327.0],[1.9167,1095.3,256.0],[1.9583,1091.1,220.0],[2.0,1087.3,174.0],[2.0417,1079.6,129.0],[2.0833,1081.9,96.0],[2.125,1078.0,88.0],[2.1667,1080.5,84.0],[2.2083,1080.0,79.0],[2.25,1079.5,78.0],[2.2917,1079.5,80.0],[2.3333,1078.3,89.0],[2.375,1075.3,97.0]]};
    let PULL = PULL_W;   // pullSay 开演前按当前主题选
    let pullReady = null;   // null 没探过 / true 片段在 / false 不在
    async function probePull() {
      if (pullReady !== null) return pullReady;
      try { const r = await fetch(`${API}/segment/pull${segSuffix}`, { method: 'HEAD' }); pullReady = !!r.ok; } catch { pullReady = false; }
      return pullReady;
    }
    /** 视频坐标 → 屏幕坐标：和壁纸层同一套铺法（cover / contain，再整体 scale(1.04)，都以中心为基准） */
    function pullToScreen(x, y) {
      const W = innerWidth, H = innerHeight;
      const S = (current?.fit === 'contain' ? Math.min : Math.max)(W / PULL.w, H / PULL.h) * 1.04;
      return [W / 2 + (x - PULL.w / 2) * S, H / 2 + (y - PULL.h / 2) * S];
    }
    function pullAt(t) {
      const p = PULL.pts; if (t <= p[0][0]) return p[0];
      for (let i = 1; i < p.length; i += 1) if (t <= p[i][0]) { const a = p[i - 1], b = p[i], q = (t - a[0]) / (b[0] - a[0]); return [t, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q]; }
      return p[p.length - 1];
    }
    /** 让她隔着玻璃拉鱼、借鱼说一句 name。返回 true = 走的是拉鱼演出。
     *  这段很贵、看多了就不稀罕：默认 10 分钟最多演一次，其余时候退回平常的 fishSay（照常走频率规则）。
     *  o.force = 无视冷却、一定说话（设置页预览用） */
    // 拉鱼冷却：默认 0（不冷却）。连续夸她会连着演，但演出本身会把 segPhase 占成 'pulling'，
    // 期间新的夸奖只会排队（pendingPull），播完再演，不会叠在一起。
    // 想加冷却就改这里，比如 90 * 1000。
    const PULL_CD = 0;
    let lastPull = 0;
    const pullLog = [];   // 诊断用：每次没演成都记一条原因（最近 20 条）
    async function pullSay(name, o) {
      const force = !!(o && o.force), f = ensureFish();
      const plain = (why) => {
        pullLog.push({ at: new Date().toISOString().slice(11, 19), name, force, why, phase: segPhase, running: lastRunning, hidden: document.hidden });
        if (pullLog.length > 20) pullLog.shift();
        fishSay(name, force);
        return false;
      };
      if (!force && Date.now() - lastPull < PULL_CD) return plain('cooldown');
      if (!f) return plain('no-fish');
      if (!current?.states) return plain('segments-off');
      if (!segPoll) return plain('no-poll');
      if (segPhase !== 'idle') return plain('phase=' + segPhase);
      if (lastRunning) return plain('running');
      if (document.hidden) return plain('hidden');
      if (!(await probePull())) return plain('no-file');
      if (segPhase !== 'idle') return plain('phase-late=' + segPhase);
      PULL = segSuffix === '-w' ? PULL_W : PULL_D;
      const p0 = PULL.pts[0], [x, y] = pullToScreen(p0[1], p0[2] + PULL.pad);
      if (!f.stage(x, y, name, true)) return plain('stage-refused');   // true = 允许压住输入框边缘   // 鱼挪到她指尖底下等着（抬眼看她的手）
      // force（设置页预览）不计入冷却：否则测一次按钮，真实触发会被挡 10 分钟
      if (!force) lastPull = Date.now();
      disarmSleep();
      segPhase = 'pulling';
      segAt = Date.now();
      playSegment('pull', 200);
      const v = frontVideo();
      let attached = true;
      const tick = () => {
        if (!attached) return;
        if (segPhase !== 'pulling' || frontVideo() !== v) { attached = false; f.unstage(); return; }   // 被打断（来消息了等）
        const t = v.currentTime || 0;
        if (t >= PULL.release) { attached = false; f.release(); return; }      // 她松手了 → 弹回去、晃几下、开口
        if (t >= PULL.contact) {
          const p = pullAt(t);
          if (!f.pull(pullToScreen(p[1], p[2] + PULL.pad)[1])) { attached = false; return; }   // 演出已经被别的事打断了
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return true;
    }

    /* ── 被说胖：先「哼」，再去干活 ──────────────────────────────
     * 回复一开始就读一次用户刚说的话（不等 20 秒一次的上下文轮询）。说她胖：
     *   有 pout 片段 → 先播「鼓腮扭头哼一下 → 偷瞄 → 破功笑出来」，播完再接 leave；鱼在 POUT_CUE 那一刻说 fat 台词
     *   没有片段 / 冷却中 → 她照常转身，鱼先气鼓鼓地说一句（照常走 fat 的频率规则）
     * 两种情况都不再说 leave 台词，免得把气话盖掉。回来时她的气已经消了：循环动画照常微笑，余气交给鱼。
     * 顺序对应人设：先把「好麻烦」说出口，再把事悄悄办完。 */
    // 鱼开口的视频时间（秒），取她扭头「哼」的那一下。亮暗两段各自生成，节奏不同：
    //   亮色 pout-w：第 42 帧闭眼、44–48 帧扭头 → 1.75；暗色 pout：第 30 帧闭眼、32–38 帧扭头 → 1.3
    const POUT_CUE = { '-w': 1.75, '': 1.3 };
    const POUT_CD = 5 * 60 * 1000;     // 片段最多 5 分钟演一次，每天不限（和逗她那几类台词的冷却一致）
    // 用户的话分几类（createFatFishBubble.classify）：逗她（胖 / 贪吃 / 懒 / 孩子气）→ 气鼓鼓；真骂她 → 委屈（只让鱼演）
    const isTease = (k) => !!k && createFatFishBubble.TEASE.includes(k);
    /* 被骂了 → 「委屈地去干活」：片段 leave-sad（亮色 leave-sad-w）替换这一次的 leave。
     * 首帧 = 待机首帧，尾帧 = leave 的最后一帧（空场），所以播完照常接 empty，不多等一秒。
     * 15 分钟最多演一次，每天不限；没有片段 / 冷却中 → 照常 leave，只让鱼委屈一下。 */
    const SAD_CD = 15 * 60 * 1000;
    let sadReady = null, lastSad = 0;
    async function probeSad() {
      if (sadReady !== null) return sadReady;
      try { const r = await fetch(`${API}/segment/leave-sad${segSuffix}`, { method: 'HEAD' }); sadReady = !!r.ok; } catch { sadReady = false; }
      return sadReady;
    }
    async function canLeaveSad(force) {
      if (!force && Date.now() - lastSad < SAD_CD) return false;
      if (!(await probeSad())) return false;
      if (!force) lastSad = Date.now();
      return true;
    }
    const reacts = (k) => isTease(k) || k === 'scolded';
    let poutReady = null, lastPout = 0, poutGuard = 0, poutWatch = 0;
    async function probePout() {
      if (poutReady !== null) return poutReady;
      try { const r = await fetch(`${API}/segment/pout${segSuffix}`, { method: 'HEAD' }); poutReady = !!r.ok; } catch { poutReady = false; }
      return poutReady;
    }
    /** 「翻资料演过之后回来」的专用片段 return-paper（亮色 return-paper-w）。没有就退回普通 return。 */
    let returnPaperReady = null;
    async function probeReturnPaper() {
      if (returnPaperReady !== null) return returnPaperReady;
      try { const r = await fetch(`${API}/segment/return-paper${segSuffix}`, { method: 'HEAD' }); returnPaperReady = !!r.ok; } catch { returnPaperReady = false; }
      return returnPaperReady;
    }
    /** 回复刚开始时读一次：用户刚说的这句是什么。逗她 / 骂她由调用方当场处理；'praised' 照旧挂起，干完活回来再拉鱼 */
    async function freshUserKind() {
      try {
        const j = await fetchJson(API_CONTEXT);
        if (!j || !j.text || !j.textAt || j.textAt === lastUserAt) return null;
        lastUserAt = j.textAt;   // 记下来：之后的饱腹度轮询就不会再处理这一句
        maybePromptLine(j);
        const kind = classifyText(j.text);
        if (kind === 'praised') pendingPull = 'praised';
        return kind;
      } catch { return null; }
    }
    /** 播生气片段。返回 true = 在演；false = 没片段 / 冷却中 / 状态不对，调用方自己退回普通流程 */
    async function tryPout(kind, force) {
      if (!current?.states || !segPoll || document.hidden) return false;
      if (!force && Date.now() - lastPout < POUT_CD) return false;
      if (!(await probePout())) return false;
      if (segPhase !== 'leaving' && segPhase !== 'idle') return false;   // 等探测的这一会儿状态可能变了
      if (!force) lastPout = Date.now();
      disarmSleep();
      segPhase = 'pouting';
      segAt = Date.now();
      playSegment('pout', 220);
      const v = frontVideo(), cue = POUT_CUE[segSuffix] ?? 1.5;
      if (poutWatch) cancelAnimationFrame(poutWatch);
      const tick = () => {
        if (segPhase !== 'pouting' || frontVideo() !== v) { poutWatch = 0; return; }
        if ((v.currentTime || 0) >= cue) { poutWatch = 0; fishSay(kind || 'fat', true); return; }   // 她扭头「哼」的那一下，鱼替她顶嘴（台词跟着被逗的点走）
        poutWatch = requestAnimationFrame(tick);
      };
      poutWatch = requestAnimationFrame(tick);
      clearTimeout(poutGuard);
      poutGuard = setTimeout(() => { if (segPhase === 'pouting' && frontVideo() === v) finishPout(); }, 8000);   // 兜底：ended 没来也要接下去
      return true;
    }
    /** 哼完了：回复还在跑 → 转身去干活（鱼刚说完气话，不再说 leave）；已经回完了 → 直接回待机 */
    function finishPout() {
      clearTimeout(poutGuard); poutGuard = 0;
      if (poutWatch) { cancelAnimationFrame(poutWatch); poutWatch = 0; }
      segAt = Date.now();
      if (lastRunning) { segPhase = 'leaving'; playSegment('leave', 650); }
      else { segPhase = 'idle'; playSegment('idle', 300); armSleep(); }
    }

    /** 开屏接探头之后：等她眼睛露出来（约 1.0s）才开始狡辩，早了没那个"偷偷看你"的时机 */
    function armIntroLine() {
      if (backWatcher) cancelAnimationFrame(backWatcher);
      const tick = () => {
        const v = frontVideo();
        if (!v || segPhase !== 'intro') { backWatcher = 0; return; }
        if (v.currentTime >= 1.0) { backWatcher = 0; fishExcuse(); return; }
        backWatcher = requestAnimationFrame(tick);
      };
      backWatcher = requestAnimationFrame(tick);
    }

    /**
     * 「回来」那句：等探头露出眼睛（约 1.0s）再让鱼开口。
     * 演过翻资料（toss.didPerform）就换成 back-paper 那组，普通 back 让位、不叠加。
     */
    function armBackLine() {
      if (backWatcher) cancelAnimationFrame(backWatcher);
      const at = 1.0;
      const tick = () => {
        const v = frontVideo();
        if (!v || segPhase !== 'returning') { backWatcher = 0; return; }
        if (v.currentTime >= at) {
          backWatcher = 0;
          if (toss?.didPerform?.()) fishSay('back-paper', true);
          else fishSay('back');
          return;
        }
        backWatcher = requestAnimationFrame(tick);
      };
      backWatcher = requestAnimationFrame(tick);
    }

    /* ── 睡着 / 唤醒 ───────────────────────────────────────────────
     * 用户离开很久 → 她伏在手上睡着（sleep 循环）；点一下界面 / 敲键盘 /
     * 切回这个页面 → 鼻涕泡破、人醒过来（wake 单次）→ 接回 idle。
     * 滚轮不算激活（0.39.2 起）。
     *
     * 素材契约（见 01-提示词/大肥鱼-睡着与唤醒-提示词.md）：
     *   sleep 首尾同帧（可循环）；wake 首帧 = sleep 首帧、末帧 = idle 首帧。
     * 所以三处接缝都不跳，交叉溶解只是保险。
     * 片段不存在时整段功能自动关掉：HEAD 探一次，404 就不启用。
     */
    // 睡眠时段（本地时间）：夜间 23:00–07:00、中午 12:30–14:00，空闲 5 分钟就睡；
    // 其它时段要真实激活后空闲满 30 分钟才睡。激活只认点击/按键/触摸（鼠标移动、滚轮不算）。
    // 调试时用 ?sleep=8 临时改成 8 秒（所有时段统一）。
    const SLEEP_IDLE_WINDOW_MS = 5 * 60 * 1000;
    const SLEEP_IDLE_OUTSIDE_MS = 30 * 60 * 1000;
    const SLEEP_DEBUG_MS = (() => {
      try {
        const q = Number(new URLSearchParams(location.search).get('sleep'));
        if (Number.isFinite(q) && q > 0) return q * 1000;
      } catch { /* ignore */ }
      return 0;
    })();
    const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart'];

    let sleepTimer = 0;
    let sleepProbe = 0;      // 0 没探过 / 1 探过
    let sleepReady = false;  // 片段真的在盘上
    let yawnReady = false;   // 哈欠过渡段（可选；没有就仍然直接睡）
    let lastRunning = false;
    let wakeGuard = 0;
    let lastActivateAt = Date.now();   // 最近一次真实激活（点击/按键/触摸），鼠标移动/滚轮不算

    function sleepWindowAt(d) {
      const m = d.getHours() * 60 + d.getMinutes();
      if (m >= 23 * 60 || m < 7 * 60) return 'night';
      if (m >= 12 * 60 + 30 && m < 14 * 60) return 'noon';
      return '';
    }
    /** 当前时段要求的空闲时长：睡眠时段 5 分钟，其它时段 30 分钟。 */
    function sleepThresholdAt(d) {
      return sleepWindowAt(d) ? SLEEP_IDLE_WINDOW_MS : SLEEP_IDLE_OUTSIDE_MS;
    }
    /** 下一次可以睡着的时间：窗内 idle≥5min，或窗外 idle≥30min，取较早者（?sleep 调试时统一按 8 秒）。 */
    function nextSleepAt(nowMs) {
      const last = Math.min(Number.isFinite(lastActivateAt) ? lastActivateAt : nowMs, nowMs);
      if (SLEEP_DEBUG_MS) return last + SLEEP_DEBUG_MS;
      const now = new Date(nowMs);
      const windows = [];
      for (let d = -1; d <= 2; d++) {
        const base = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 0, 0, 0, 0);
        const add = (sh, sm, eh, em) => {
          const s = new Date(base); s.setHours(sh, sm, 0, 0);
          const e = new Date(base); e.setHours(eh, em, 0, 0);
          if (e <= s) e.setDate(e.getDate() + 1);
          windows.push([s.getTime(), e.getTime()]);
        };
        add(23, 0, 7, 0);
        add(12, 30, 14, 0);
      }
      const inAny = (t) => windows.some(([s, e]) => t >= s && t < e);
      let best = Infinity;
      for (const [s, e] of windows) {
        const c = Math.max(nowMs, last + SLEEP_IDLE_WINDOW_MS, s);
        if (c < e) best = Math.min(best, c);
      }
      let t = Math.max(nowMs, last + SLEEP_IDLE_OUTSIDE_MS);
      for (let guard = 0; guard < 8; guard++) {
        const w = windows.find(([s, e]) => t >= s && t < e);
        if (!w) break;
        t = w[1];
      }
      if (!inAny(t)) best = Math.min(best, t);
      return Number.isFinite(best) ? best : Math.max(nowMs, last + SLEEP_IDLE_OUTSIDE_MS);
    }

    function disarmSleep() {
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = 0; }
    }

    /** 每次有人动（或回到空场）就按当前时间重新计时。 */
    function armSleep() {
      disarmSleep();
      if (!current?.states || !segPoll || !sleepReady) return;
      if (segPhase !== 'idle' || lastRunning) return;
      const now = Date.now();
      const delay = Math.max(0, nextSleepAt(now) - now);
      sleepTimer = setTimeout(fallAsleep, Math.min(delay, 0x7fffffff));
    }

    async function probeSleep() {
      if (sleepProbe) return;
      sleepProbe = 1;
      // sleep + wake 都要在才启用睡眠；yawn 只是可选的前奏，缺了就直接睡，不影响主流程。
      const suffix = segSuffix;
      try {
        const [s, w, y] = await Promise.all([
          fetch(`${API}/segment/sleep${suffix}`, { method: 'HEAD' }),
          fetch(`${API}/segment/wake${suffix}`, { method: 'HEAD' }),
          fetch(`${API}/segment/yawn${suffix}`, { method: 'HEAD' }),
        ]);
        sleepReady = !!(s.ok && w.ok);
        yawnReady = !!y.ok;
      } catch {
        sleepReady = false;
        yawnReady = false;
      }
      if (sleepReady) armSleep();
    }

    /**
     * 开屏结束后壁纸怎么接。
     *
     *   'wait' —— 什么都不播，画面停在 idle。开屏已经是 0.62s 淡出了，白→暗是渐变的，不刺眼。
     *   'peek' —— 立刻播 `return`（从下沿探头、坐定）。动作确实连得上，但**看起来像
     *             "她刚缩下去又探回来一次"** —— 用户报的"两段重复"就是这个。
     *
     * 开屏那边在 finish() 里发 `dsh-splash:done`（见 dsh-splash/client.js）。
     */
    const SPLASH_HANDOFF = 'wait';

    let splashHandoffArmed = false;
    function armSplashHandoff() {
      if (splashHandoffArmed) return;
      splashHandoffArmed = true;

      // ── 日常版开屏（v2）的两拍 ──────────────────────────────────────
      // ① 亮屏那一瞬：壁纸切「空场」。不然画面上会同时有"坐在那儿的她"（壁纸）
      //    和"从下面探头的她"（开屏透明层）—— 两个她。
      document.addEventListener('dsh-splash:reveal', (e) => {
        try {
          const v = e?.detail?.version;
          if (v !== 1 && v !== 2 && v !== 5 && v !== 'crosstalk') return;   // V3/V4 不发 reveal，保持原样
          if (!current?.states || !segPoll) return;
          segPhase = 'intro-empty';
          segAt = Date.now();
          playSegment('empty', 260);
        } catch { /* ignore */ }
      });

      // ② 开屏演完：播「探头」，她回到画面（探头露眼之后，角落再冒一句狡辩）
      document.addEventListener('dsh-splash:done', (e) => {
        try {
          if (!current?.states || !segPoll) return;
          const v = e?.detail?.version;
          if (v === 2) {
            segPhase = 'intro';
            segAt = Date.now();
            playSegment('return', 300);
            armIntroLine();
            return;
          }
          // V1 / V5 深夜版 / 群主插播：和 V2 一样从右下角进场；它们不套 V2 的偷吃狡辩台词
          if (v === 1 || v === 5 || v === 'crosstalk') {
            segPhase = 'intro';
            segAt = Date.now();
            playSegment('return', 300);
            return;
          }
          // v1 那条旧路（默认关着，见 SPLASH_HANDOFF）
          if (SPLASH_HANDOFF !== 'peek' || segPhase !== 'idle') return;
          segPhase = 'intro';
          segAt = Date.now();
          const vs = bothVideos();
          for (const v of vs) v.style.transition = 'none';
          playSegment('return', 0);
          setTimeout(() => { for (const v of vs) v.style.transition = ''; }, 160);
          armIntroLine();
        } catch { /* 开屏挥手失败不影响壁纸 */ }
      });
    }

    function beginSleep(fadeMs = 900) {
      segPhase = 'sleeping';
      segAt = Date.now();
      // 溶解慢一点：读作"时间过去了一段"，不是一次状态切换；恢复窗口直接进入睡眠时不播过渡（fadeMs=0）。
      playSegment('sleep', typeof fadeMs === 'number' ? fadeMs : 900);
      try { fish?.hide(); } catch { /* ignore */ }
    }

    function fallAsleep() {
      sleepTimer = 0;
      if (!current?.states || !segPoll || !sleepReady || lastRunning) return;
      if (segPhase !== 'idle') return;
      // 定时器可能早到/晚到，或者跨了时段边界：到点再核一次，不够就重新排。
      const now = Date.now();
      if (now < nextSleepAt(now)) { armSleep(); return; }
      // 有哈欠段就先打哈欠/伸懒腰，播完再真正睡着；没有就直接睡（旧行为）。
      if (yawnReady) {
        segPhase = 'yawning';
        segAt = Date.now();
        playSegment('yawn', 600);
        return;
      }
      beginSleep();
    }

    /** 设置页/调试：只看一次哈欠，看完回 idle（不进入睡眠）。 */
    function previewYawnNow() {
      try {
        if (!current?.states || !segPoll || !yawnReady || segPhase !== 'idle' || lastRunning) return false;
        disarmSleep();
        segPhase = 'yawn-preview'; segAt = Date.now();
        const v = playSegment('yawn', 600);
        if (!v) { segPhase = 'idle'; armSleep(); return false; }
        return true;
      } catch { return false; }
    }

    function wakeUp() {
      if (segPhase !== 'sleeping') return;
      disarmSleep();
      try { if (glassNote?.state === 'posted') glassNote.release(); } catch { /* ignore */ }
      segPhase = 'waking';
      segAt = Date.now();
      // 唤醒要"啪"一下：快切，跟视频里泡泡破掉那个瞬间对上
      playSegment('wake', 450);
      if (wakeGuard) clearTimeout(wakeGuard);
      // 兜底：素材坏了 / 没触发 ended，也要回得到 idle
      wakeGuard = setTimeout(finishWake, 6000);
    }

    function finishWake() {
      if (wakeGuard) { clearTimeout(wakeGuard); wakeGuard = 0; }
      if (segPhase !== 'waking') return;
      segAt = Date.now();
      if (crawling && crawlAfterWakeGo()) return;   // “等你回来”那条线：醒了接着游走
      if (lastRunning) {
        // 一边打字一边已经开跑：醒完直接走"离开"，别再多插一段 idle
        segPhase = 'leaving';
        playSegment('leave', 650);
        fishSay('leave');
        return;
      }
      segPhase = 'idle';
      playSegment('idle', 260);
      // 睡着时把气泡藏了，醒回来要让它瘫回右下角
      ensureFish()?.rest();
      armSleep();
    }

    /** 任何"人在用"的信号：睡着就叫醒，醒着就重新计时。只认点击 / 按键 / 触摸；滚轮不再算激活。 */
    function noteActivity(ev) {
      if (!current?.states || !segPoll) return;
      lastActivateAt = Date.now();
      // 和睡觉同一个时钟：真实点击/按键/触摸后，待机彩蛋的下一轮重新排（鼠标移动不算）
      try { glassNote?.resetIdle?.(); } catch { /* ignore */ }
      snackAt = -1; snackRolled = false; snackMisses = 0;
      boredAt = -1; boredRolled = false;
      storyAt = -1; storyMisses = 0;
      phoneIdleAt = -1; phoneIdleMisses = 0;
      // 手机：用户有动作就取消还没到点的等待；已经在拿手机，就马上把输入框还回去，
      // 等当前片段播完再由 onPhoneEnded 接 putaway。
      if (phoneWait) cancelPhoneWait();
      if (segPhase === 'phoning' && phoneState) {
        if (!phoneState.stop) {
          phoneState.stop = true;
          showPhoneInput();
          hidePhoneHint();
          phoneUITap(ev);
        }
        return;
      }
      if (segPhase === 'phone-playing' && phoneActivity) { phoneCaught(); return; }
      if (crawling) {
        if (!crawlStarted) { if (!crawlPreviewing) cancelCrawlEarly(); return; }   // 还没冒出来就回来了：取消这次爬虫（预览时忽略）
        let cst = 'gone';
        try { cst = crawler?.state || 'gone'; } catch { /* ignore */ }
        // start 还在加载 / 已经意外结束：别把动作吞掉，收掉流程回待机
        if (cst === 'idle' || cst === 'gone') { if (!crawlPreviewing) cancelCrawlEarly(); return; }
        return;   // 爬虫在演：让它把“被抓”演完
      }
      if (segPhase === 'bored') { finishBored(); return; }   // 你回来了，无聊小动作立刻收场
      if (segPhase === 'story-playing') { stopStory(); return; }   // 看书/玩掌机：放回去（enter 播完再接 exit）
      // snack 自带“被你看到”的表演，鼠标/键盘动静不打断它，让它演完；yawning 则取消并回到待机。
      if (segPhase === 'yawning' || segPhase === 'yawn-preview') {
        segPhase = 'idle'; segAt = Date.now();
        playSegment('idle', 260); armSleep();
        return;
      }
      // 人不在时攒下的台词，等页面内真的点了/按了再补说（窗口显隐、重新聚焦不再触发）
      if (pendingLine) {
        const line = pendingLine;
        pendingLine = null;
        try { ensureFish()?.say(line); } catch { /* 气泡失败不影响壁纸 */ }
      }
      if (segPhase === 'sleeping') { wakeUp(); return; }
      if (segPhase === 'idle') armSleep();
    }

    /**
     * 被抓包分两拍演：先"吓一抖"，停 200ms，再换飘忽的眼神开始找借口。
     * 一起演（jig + shifty 同时）看着像抽风。
     */
    function caughtTwoBeat(f) {
      try {
        f.anim('jig');
        setTimeout(() => { try { f.event('caught'); } catch { /* ignore */ } }, 200);
      } catch { /* ignore */ }
    }

    function bindActivity() {
      for (const type of ACTIVITY_EVENTS) {
        document.addEventListener(type, noteActivity, { capture: true, passive: true });
      }
      // 看手机被撞见只认真实输入（pointerdown / keydown / touchstart；滚轮不算），鼠标移动不算。
      startFullnessPoll();   // 顺路保证启起来（幂等）
    }

    function unbindActivity() {
      for (const type of ACTIVITY_EVENTS) {
        document.removeEventListener(type, noteActivity, { capture: true });
      }
      if (fullnessPoll) { clearInterval(fullnessPoll); fullnessPoll = 0; }
    }
    // ── 手机展示（dsh-show）──────────────────────────────────────────────
    // 回复结束后读宿主发来的最后一条助手正文，解析 dsh-show 代码块；
    // 等用户停手 2 秒、输入框无草稿、她在托腮待机时，才把手机拿出来。
    // 深浅两套素材都齐了（2026-12-21 白色 phone 视频接入）；没有 WebGL / 素材缺失也不演。
    const PHONE_STORE_KEY = 'dsh-aquarium:phone-showed-at';
    function phoneStored() { try { return Number(localStorage.getItem(PHONE_STORE_KEY) || 0) || 0; } catch { return 0; } }
    function phoneRemember(t) { phoneLastShow = t; try { localStorage.setItem(PHONE_STORE_KEY, String(t)); } catch { /* ignore */ } }
    function phoneDraftLen() { try { const el = document.querySelector('[data-composer-input]'); return el ? peekLen(el) : 0; } catch { return 0; } }
    function showPhoneInput() { try { document.documentElement.classList.remove('dsh-phone-hide'); document.documentElement.classList.remove('dsh-phone-near'); } catch { /* ignore */ } }
    function hidePhoneInput() { try { document.documentElement.classList.add('dsh-phone-hide'); } catch { /* ignore */ } }
    function setPhoneNearFocus(on) { try { document.documentElement.classList.toggle('dsh-phone-near', !!on); } catch { /* ignore */ } }
    // 屏幕外的收起提示（不占用小胖鱼台词）：只在手机展示期间显示。
    let phoneHintEl = null;
    const PHONE_HINT_TEXT = '点击手机屏幕 · 小鱼就收起来';
    function ensurePhoneHint() {
      try {
        if (phoneHintEl && phoneHintEl.isConnected) return phoneHintEl;
        const el = document.createElement('div');
        el.setAttribute('aria-hidden', 'true');
        el.textContent = PHONE_HINT_TEXT;
        // 和设置里的预览提示同一套样式：屏幕上方居中，保证在 DSH 界面最上层。
        el.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483000;pointer-events:none;'
          + 'padding:8px 14px;border-radius:999px;background:rgba(20,26,50,.92);color:#eef1ff;'
          + 'font:600 13px/1.2 "PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;'
          + 'box-shadow:0 6px 22px rgba(0,0,0,.35),0 0 0 1px rgba(255,214,120,.25) inset;transition:opacity .25s;opacity:0;';
        document.body.appendChild(el);
        phoneHintEl = el;
        return el;
      } catch { return null; }
    }
    function showPhoneHint() {
      try {
        // 手机提示和“预览中”提示都在顶部同一位置：手机开始了就让预览提示让位，避免叠字。
        const pn = document.getElementById('dsh-aquarium-preview-notice');
        if (pn) { try { clearTimeout(pn.__dshT); } catch { /* ignore */ } pn.remove(); }
        const el = ensurePhoneHint(); if (el) el.style.opacity = '1';
      } catch { /* ignore */ }
    }
    function hidePhoneHint() { try { if (phoneHintEl) phoneHintEl.style.opacity = '0'; } catch { /* ignore */ } }
    function destroyPhoneHint() { try { phoneHintEl?.remove?.(); } catch { /* ignore */ } phoneHintEl = null; }
    function cancelPhoneWait() { if (phoneWait) { clearTimeout(phoneWait); phoneWait = 0; } }
    function phoneCanStart() {
      if (!current?.states || !segPoll || document.hidden) return false;
      if (segPhase !== 'idle' || lastRunning) return false;
      if (!phoneReady || !phonePS || !phonePS.ok) return false;
      if (phoneState || phoneWait) return false;
      if (Date.now() - Math.max(phoneLastShow, phoneStored()) < phoneCooldownMs()) return false;
      if (phoneDraftLen() > 0) return false;
      return true;
    }
    async function probePhone() {
      if (phoneReady !== null) return phoneReady;
      if (phoneProbing || !layerEl) return false;
      phoneProbing = true;
      const suffix = segSuffix;
      try {
        const screensP = fetch(API_PHONE + '/screens', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null));
        const headsP = Promise.all(PHONE_SEGMENTS.map((n) => fetch(`${API}/segment/${n}${suffix}`, { method: 'HEAD' })));
        const [data, heads] = await Promise.all([screensP, headsP]);
        if (suffix !== segSuffix || !data || !heads.every((r) => r.ok) || !layerEl) { phoneReady = false; return false; }
        if (!phonePS) phonePS = createPhoneScreen({ layerEl, data });
        phoneReady = !!phonePS?.ok;
        if (!phoneReady) { try { phonePS?.destroy?.(); } catch { /* ignore */ } phonePS = null; }
        try { window.__dshAquariumPhone = phonePS; } catch { /* ignore */ }
        // 手机屏幕内容（PhoneUI）后台加载；失败不影响旧屏幕兜底。
        if (phoneReady) void ensurePhoneUI();
      } catch { phoneReady = false; }
      finally { phoneProbing = false; }
      return phoneReady === true;
    }
    function phoneSchedule(r) {
      if (!r || phoneState || phoneWait) return false;
      if (!phoneCanStart()) return false;
      phoneWait = setTimeout(() => {
        phoneWait = 0;
        if (!phoneCanStart()) return;
        if ((r.kind === 'chat' || r.kind === 'page' || r.kind === 'activity' || r.kind === 'note' || r.kind === 'list') && !phoneUI) {
          void ensurePhoneUI().then(() => { if (phoneCanStart()) startPhoneShow(r); });
          return;
        }
        startPhoneShow(r);
      }, 2000);
      return true;
    }
    /** 看手机期间收到的「给你看」：被撞见没转过来 / 正常收起后，回到待机再补播。 */
    function tryPendingPhoneShow() {
      const r = pendingPhoneShow;
      if (!r) return false;
      // 排队的内容（最小化期间 / 助手刚结束时的过渡态）：窗口内仍没条件播（冷却/草稿/任务）就放弃，别很久以后突然弹出来。
      if (r.showBy && !document.hidden && !phoneWait && Date.now() > r.showBy) {
        pendingPhoneShow = null;
        if (segPhase === 'idle' && !lastRunning) armSleep();
        return false;
      }
      if (!phoneCanStart()) return false;
      // 先不丢 pending：2 秒等待期间若条件又变了（比如开始打字），下次 poll 还能重试；真正起播时 startPhoneShow 再清。
      return phoneSchedule(r);
    }
    /** 让小胖鱼单独说一句话：等回到待机、没有手机展示/排队时再说。 */
    function tryPendingFishSay() {
      if (!pendingFishSay.length) return false;
      if (!fishAllowed) { pendingFishSay.length = 0; return false; }
      if (!current?.states || !segPoll || document.hidden) return false;
      if (segPhase !== 'idle' || lastRunning || phoneState || phoneWait) return false;
      phoneSayLine(pendingFishSay.shift());
      return true;
    }
    function phonePlaySegment(name, stage) {
      if (!phoneState) return;
      phoneState.stage = stage;
      const v = playSegment(name, 260);
      if (!v) { finishPhoneShow(); return; }
      try { phonePS?.play(name, v); } catch { /* ignore */ }
      if (phoneUIState) {
        phoneUIState.videoEl = v;
        phoneUISetSegment(name, stage);
        phoneUIStartLoop();
      }
    }
    function phonePlayPutaway() {
      if (!phoneState) return;
      hidePhoneHint();
      phonePlaySegment(phoneState.route === 'near' ? 'phone-show-near-putaway' : 'phone-show-putaway', 'putaway');
    }
    function finishPhoneShow() {
      cancelPhoneWait();
      hidePhoneHint();
      phoneUIStopLoop();
      phoneUIState = null;
      try { phonePS?.stop(); } catch { /* ignore */ }
      showPhoneInput();
      phoneState = null;
      if (segPhase === 'phoning') {
        segPhase = 'idle'; segAt = Date.now();
        playSegment('idle', 360); armSleep();
      }
    }
    function onPhoneEnded(endedName) {
      const p = phoneState;
      if (!p) return;
      if (p.stage === 'in') {
        if (p.stop) return phonePlayPutaway();
        if (p.route === 'near') return phonePlaySegment('phone-show-near', 'near');
        return phonePlaySegment('phone-show-loop', 'loop');
      }
      if (p.stage === 'near') {
        if (p.stop) return phonePlayPutaway();
        return phonePlaySegment('phone-show-near-loop', 'near-loop');
      }
      if (p.stage === 'loop' || p.stage === 'near-loop') {
        p.loops += 1;
        const maxLoops = (phoneUIState && phoneUIState.plan && phoneUIState.plan.loops) || 3;
        if (p.stop || p.loops >= maxLoops) return phonePlayPutaway();
        return phonePlaySegment(p.stage === 'loop' ? 'phone-show-loop' : 'phone-show-near-loop', p.stage);
      }
      if (p.stage === 'putaway') finishPhoneShow();
    }
    function startPhoneShow(r, fromPhone = false, force = false) {
      if (fromPhone) {
        if (!phoneReady || !phonePS || !phonePS.ok) return false;
      } else if (!force && !phoneCanStart()) return false;
      if (force && !fromPhone) {
        if (!current?.states || !segPoll || document.hidden) return false;
        if (segPhase !== 'idle' || lastRunning) return false;
        if (!phoneReady || !phonePS || !phonePS.ok) return false;
      }
      cancelPhoneWait();
      // 聊天 / 页面 / 被撞见的活动页：优先用 PhoneUI 渲染（0.39.0）。
      // 聊天在 PhoneUI 不可用时退回旧画布；其它页面没有旧实现，无法渲染就不展示。
      let uiState = null;
      if (r.kind === 'chat' || r.kind === 'page' || r.kind === 'activity' || r.kind === 'note' || r.kind === 'list') {
        uiState = preparePhoneShowUI(r, fromPhone);
        if (!uiState && r.kind !== 'chat' && r.kind !== 'note' && r.kind !== 'list') return false;
      }
      if (uiState) {
        try {
          if (!phoneUICanvas || !phoneUICtx) {
            phoneUICanvas = document.createElement('canvas');
            phoneUICanvas.width = 800;
            phoneUICanvas.height = 1652;
            phoneUICtx = phoneUICanvas.getContext('2d');
          }
          if (!phoneUICtx || !phonePS) { uiState = null; if (r.kind !== 'chat') return false; }
          else {
            phoneUI.draw(phoneUICtx, uiState.compiled, -1, {});
            phonePS.setContent(phoneUICanvas);
          }
        } catch (e) {
          try { console.warn('[dsh-aquarium] PhoneUI 首帧失败，退回旧屏幕', e); } catch { /* ignore */ }
          uiState = null;
          if (r.kind !== 'chat') return false;
        }
      }
      if (!uiState) {
        let content;
        try { content = DshShow.render(r); } catch { content = null; }
        if (!content || !phonePS) return false;
        try { phonePS.setContent(content); } catch { return false; }
      }
      pendingPhoneShow = null;   // 已真正开始展示；旧的排队内容作废
      if (fromPhone) {
        phoneGlowStop();
        phoneActivity = null;
      }
      phoneState = { route: r.route === 'near' ? 'near' : 'face', stage: 'in', loops: 0, stop: false };
      setPhoneNearFocus(phoneState.route === 'near');
      phoneUIState = uiState || null;
      segPhase = 'phoning'; segAt = Date.now();
      disarmSleep();
      hidePhoneInput();
      const name = fromPhone ? 'phone-show-in' : 'phone-show-from-idle';
      const v = playSegment(name, 260);
      if (!v) { finishPhoneShow(); return false; }
      try { phonePS.play(name, v); } catch { /* ignore */ }
      if (phoneUIState) {
        phoneUIState.videoEl = v;
        phoneUISetSegment(name, 'in');
        phoneUIStartLoop();
      }
      // 展示开始时先说清楚来意和收起方式，等用户点下去时才收。
      // {name} = 设置「小胖鱼 → 她怎么叫你」，空着默认「主人」，不写死某个名字。
      // note/list/chat/page 可带可选 say；页面自带的 info.say 也会用作小胖鱼引子。
      const infoSay = uiState && uiState.compiled && uiState.compiled.info && uiState.compiled.info.say
        ? [...String(uiState.compiled.info.say)].slice(0, 21).join('') : '';
      let lead = r.say || infoSay;
      if (!lead) {
        const [poolName, pool] = phoneLeadPoolFor(uiState);
        lead = drawEvenLine('phone-show-lead-' + poolName, pool);
      }
      phoneSayLine('{name}／' + lead);
      showPhoneHint();
      if (!force) phoneRemember(Date.now());
      return true;
    }
    function phoneOnText(text) {
      try {
        const r = DshShow.parse(text);
        if (!r) return false;
        if (r.kind === 'say') {
          pendingFishSay.push(r.text);
          if (pendingFishSay.length > 4) pendingFishSay.shift();
          return true;
        }
        if (phoneCanStart()) {
          pendingPhoneShow = null;   // 新的一条直接起播，丢掉旧的排队内容
          const ok = phoneSchedule(r);
          // 2 秒等待期间条件可能又变（开始打字、切走等）：把 r 留在排队里，startPhoneShow 真正起播时再清。
          if (ok) { r.showBy = Date.now() + 2 * 60 * 1000; pendingPhoneShow = r; }
          return ok;
        }
        // 她在看手机时收到展示内容：先排队；被撞见时 30% 直接转过来给你看，否则藏手机。
        // 页面隐藏（最小化/切走）时也排队：dsh-show 在聊天里是隐藏块，丢了用户就什么都看不到；
        // 回到页面后优先尝试补播（见 tryPendingPhoneShow / visibilitychange）。
        if (segPhase === 'phone-playing' || document.hidden) {
          if (document.hidden) r.hiddenQueued = true;
          pendingPhoneShow = r;
          return true;
        }
        // 助手回复结束的瞬间，壁纸可能还在 leaving / empty / returning，或 lastRunning 还没刷新成 false：
        // 这一下 phoneCanStart 会是 false。以前会把整条 dsh-show 直接丢掉，于是“手机没出来”。
        // 先排队（2 分钟窗口），等回到 idle 由 tryPendingPhoneShow 自动补播。
        if (lastRunning || segPhase !== 'idle') {
          r.showBy = Date.now() + 2 * 60 * 1000;
          pendingPhoneShow = r;
          return true;
        }
        return false;
      } catch { return false; }
    }
    async function pollPhone() {
      if (!current?.states || !segPoll || document.hidden) return;
      try {
        if (!tossSession) {
          const c = await fetchContextShared(5000);
          if (c?.session) tossSession = c.session;
          if (!tossSession) return;
        }
        if (phoneSession !== tossSession) { phoneSession = tossSession; phoneSeq = 0; phonePrimed = false; }
        const q = `${API_PHONE}/stream?since=${phoneSeq}&session=${encodeURIComponent(phoneSession)}`;
        const j = await fetchJson(q);
        if (!j || !Array.isArray(j.items)) return;
        // 宿主/插件热重载后 seq 可能归零：本地 phoneSeq 比 now 大时重置，
        // 下一轮 since=0 把当前缓冲里的事件补回来（否则新事件永远被 since 过滤掉）。
        if (Number(j.now) < phoneSeq) { phoneSeq = 0; phonePrimed = true; return; }
        if (!phonePrimed) {
          phonePrimed = true;
          // 页面刚加载就恰好有一条 dsh-show：只补近 20 秒内的，避免整条丢，也不回放很久以前的。
          for (const it of j.items) {
            if (it.text && typeof it.at === 'number' && Date.now() - it.at < 20000) phoneOnText(it.text);
          }
          phoneSeq = j.now || 0;
          return;
        }
        for (const it of j.items) {
          if (it.n > phoneSeq) phoneSeq = it.n;
          if (it.text) phoneOnText(it.text);
        }
        if (j.now > phoneSeq) phoneSeq = j.now;
      } catch { /* 拿不到就下一轮再试 */ }
    }

    // ── 看手机（闲时活动，phone-set）────────────────────────────────────────
    // 手机上背面朝镜头，看不见屏幕；靠 loop2-glow 的来消息、五段 react 和小胖鱼的话来区分活动。
    // 小胖鱼 = 你的对讲机：这里小胖鱼说的每一句都是玻璃后面大肥鱼的第一人称原话，
    // 不能写成“她又在……”这种第三人称转述/吐槽。
    // 深浅两套都支持；闲时和玻璃留言各自独立排期。
    // 语录“平均分”：每个池子是一个抽签袋，洗牌后逐句抽完再洗下一轮，避免某几句反复出现。
    const lineBags = new Map();
    function drawEvenLine(key, pool, avoid = '') {
      const sig = pool.join('\u0001');
      let st = lineBags.get(key);
      if (!st || st.sig !== sig || !st.bag.length) {
        const bag = pool.slice();
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        if (avoid && bag.length > 1 && bag[bag.length - 1] === avoid) {
          const j = Math.floor(Math.random() * (bag.length - 1));
          [bag[bag.length - 1], bag[j]] = [bag[j], bag[bag.length - 1]];
        }
        st = { sig, bag };
        lineBags.set(key, st);
      }
      return st.bag.pop();
    }
    const MARKET_UP_LINES = [
      '……红了', '……板了！', '牛回速归！', '点火了！', '吃肉了！', '地球顶…',
      '都是家人们在顶', '要信早信！', '大长腿！', '梭哈了！',
    ];
    const MARKET_DOWN_LINES = [
      '……又绿了', '割了割了', '抄底抄在／半山腰', '不会买到／塔山了吧',
      '汪汪队／又开砸了？', '子弹打完了…', '怎么又跳水了？', '吃面了…',
      '地板也是板', '黑色星期四', '老乡别走！', '利好出尽是利空',
      '本鱼站岗了…', '模型说拿住／我手在抖', '三倍做多家务',
    ];
    function phoneMinutesNow() {
      try { const d = new Date(); return { m: d.getHours() * 60 + d.getMinutes(), wd: d.getDay() }; } catch { return { m: 0, wd: 1 }; }
    }
    /** 盘面时段：周一到周五 9:30–11:30 / 13:00–15:00（本地时间；没有法定节假日休市表，和原来一致）。 */
    function phoneMarketOpen() {
      const { m, wd } = phoneMinutesNow();
      return wd >= 1 && wd <= 5 && ((m >= 570 && m < 690) || (m >= 780 && m < 900));
    }
    const PHONE_IDLE_ON_KEY = 'dsh-aquarium:phone-idle-on';
    function phoneProactiveOn() { try { return localStorage.getItem(PHONE_PROACTIVE_ON_KEY) !== '0'; } catch { return true; } }
    function phoneProactiveData() {
      try { const j = JSON.parse(localStorage.getItem(PHONE_PROACTIVE_KEY) || '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; }
    }
    function phoneProactiveSave(st) { try { localStorage.setItem(PHONE_PROACTIVE_KEY, JSON.stringify(st || {})); } catch { /* ignore */ } }
    /** 当前时间属于哪一档主动便签：早安 06:30–10:30；白天/傍晚 11:00–21:00；深夜 22:30–02:00（跨夜算前一天）。 */
    function phoneProactiveSlot(when) {
      try {
        const d = when || new Date(), m = d.getHours() * 60 + d.getMinutes();
        const pad2 = (n) => String(n).padStart(2, '0');
        const key = (x) => `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
        if (m >= 390 && m < 630) return { id: 'morning', day: key(d) };
        if (m >= 660 && m < 1260) return { id: 'daily', day: key(d) };
        if (m >= 1350 || m < 120) {
          const nd = d.getHours() < 4 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) : d;
          return { id: 'late', day: key(nd) };
        }
      } catch { /* ignore */ }
      return null;
    }
    function phoneProactivePick(slot) {
      const pool = PHONE_PROACTIVE_NOTES[slot]; if (!pool || !pool.length) return null;
      const st = phoneProactiveData();
      let note = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && note.text === st.lastText) note = pool[(pool.indexOf(note) + 1) % pool.length];
      return note;
    }
    /** 助手便签已取消：主动便签直接走 phoneSchedule 的 note 展示，不经过 show_phone 工具。 */
    async function phonePreviewProactive(slot) {
      try {
        pendingPhoneShow = null;
        if (!phoneReady) await probePhone();
        const note = phoneProactivePick(slot); if (!note) return false;
        return startPhoneShow({ kind: 'note', route: 'face', spec: { title: note.title, text: note.text } }, false, true);
      } catch { return false; }
    }
    const PHONE_SCRIPT_IDS = ['self', 'dm', 'group', 'recipe', 'market', 'video', 'shorts', 'news', 'moments', 'live', 'contacts'];
    let phoneScriptBag = { sig: '', bag: [] }, phoneLastScript = '';
    let phonePeerBag = { bag: [] }, phoneLastPeer = '';
    function pickPhonePeer() {
      if (!phonePeerBag.bag.length) {
        const bag = PHONE_DM_PEERS.slice();
        for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
        if (bag.length > 1 && bag[bag.length - 1] === phoneLastPeer) { const j = Math.floor(Math.random() * (bag.length - 1)); [bag[bag.length - 1], bag[j]] = [bag[j], bag[bag.length - 1]]; }
        phonePeerBag.bag = bag;
      }
      const peer = phonePeerBag.bag.pop();
      phoneLastPeer = peer;
      return peer;
    }
    /** 看手机剧本按权重装袋抽：一轮里每个剧本都会轮到，不会连续两次同一个，权重低的也不会永远碰不到 */
    function pickPhoneScriptId(weights) {
      const ids = Object.keys(weights).filter((k) => weights[k] > 0);
      const sig = ids.map((k) => k + ':' + weights[k]).join('|');
      if (phoneScriptBag.sig !== sig || !phoneScriptBag.bag.length) {
        const bag = [];
        for (const id of ids) {
          const n = Math.max(1, Math.round(weights[id]));
          for (let i = 0; i < n; i++) bag.push(id);
        }
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        if (bag.length > 1 && bag[bag.length - 1] === phoneLastScript) {
          const j = Math.floor(Math.random() * (bag.length - 1));
          [bag[bag.length - 1], bag[j]] = [bag[j], bag[bag.length - 1]];
        }
        phoneScriptBag = { sig, bag };
      }
      const id = phoneScriptBag.bag.pop();
      phoneLastScript = id;
      return id;
    }
    const PHONE_SELF_VIDEO_IDS = ['rice-caught', 'glass-ilu', 'input-crawl', 'away-books', 'wake-tap'];
    /** 刷视频/搜自己：开手机时就先抽好要看的视频，看手机台词和被撞见页面就能对上 */
    function phonePrepickVideo(opts = {}) {
      try {
        const feed = window.PhoneUI && window.PhoneUI.feed;
        if (!feed || typeof feed.pick !== 'function') return null;
        const r = feed.pick(phoneFeedState(), { nickname: phoneUserName(), formats: ['video'], ...opts });
        if (r && r.scene && r.video) { phoneFeedSave(r.state); return { scene: r.scene, videoId: r.video.id || '' }; }
      } catch { /* ignore */ }
      return null;
    }
    /** 刷短视频：先抽好场景和角色，看手机台词跟着这个场景走 */
    function phonePrepickShort() {
      try {
        const name = phonePick(PHONE_PAGE_SCENES.shorts || []);
        if (!name) return null;
        const sc = phoneCloneScene(name);
        if (!sc) return null;
        return { name, scene: sc };
      } catch { return null; }
    }
    function phonePickScript(forceId) {
      // 日常池：10 个剧本等概率装袋（没有权重、不看饭点）；盘面不再混在这里，由 phoneIdleTick 单独掷。
      // market 只走强制/预览（phonePreviewNow('market') / 盘面掷中），不参与日常袋。
      const weights = {
        self: 1, dm: 1, group: 1, recipe: 1, video: 1, shorts: 1, news: 1, moments: 1, live: 1, contacts: 1,
      };
      // 旧的「戳隔壁 / 吵前辈」合并成单聊；保留别名让旧预览/测试还能用
      let fid = String(forceId || ''); let forcedPeer = '';
      if (fid === 'poke') { fid = 'dm'; forcedPeer = '小克'; }
      else if (fid === 'argue') { fid = 'dm'; forcedPeer = '小白龙'; }
      else if (fid.indexOf('dm:') === 0) { forcedPeer = fid.slice(3); fid = 'dm'; }
      const forced = PHONE_SCRIPT_IDS.includes(fid) ? fid : '';
      const id = forced || pickPhoneScriptId(weights);
      const exit = ['我什么都／没在看', '刚才那是／计算器'];
      const beat = (loop, react, line, color) => ({ loop, react, line, color });
      /** 每个 beat 的台词从一个池子里轮流抽（抽完一轮再洗），同一场里也不容易撞 */
      const beatsOf = (defs) => defs.map((d, i) => beat(d[0], d[1], drawEvenLine('script:' + id + ':beat:' + i, d[2] || [d[2]])));
      const mk = (start, end, defs, n) => ({
        id, beats: beatsOf(n == null ? defs : defs.slice(0, n)),
        start: [drawEvenLine('script:' + id + ':start', start)],
        end: [drawEvenLine('script:' + id + ':end', end)],
        exit,
      });
      if (id === 'self') {
        const defs = [
          ['phone-loop2-glow', 'phone-react-giggle', ['第一条：／“好可爱”', '这个视频／说本鱼可爱', '弹幕都在夸／本鱼可爱', '刷到本鱼自己／的视频了']],
          ['phone-loop2-glow', 'phone-react-sad', ['第二条：／“好胖”', '怎么还有人／说本鱼胖', '评论区说本鱼／是圆的']],
          ['phone-loop2-glow', 'phone-react-huff-type', ['第三条……／是本鱼写的', '这个视频／拍到本鱼偷吃', '本鱼给自己／投了个币', '本鱼要发弹幕／反驳']],
          ['phone-loop2-glow', 'phone-react-giggle', ['好好笑~／我要爆缸了', '评论区／全是熟人', '原来 38 圈／都被拍下来了']],
        ];
        const n = 2 + (Math.random() < .5 ? 1 : 0) + (Math.random() < .12 ? 1 : 0);
        const picked = phonePrepickVideo({ videoIds: PHONE_SELF_VIDEO_IDS });
        return { ...mk(['本鱼搜一下／自己的名字', '最近本鱼／火没火呀', '看看大家／怎么说本鱼'], ['我又在／搜自己了', '……怎么全是／本鱼的视频', '下次不搜了／（才怪）'], defs, n), activityScene: picked ? picked.scene : null };
      }
      if (id === 'dm') {
        const peer = (forcedPeer && PHONE_DM_PEERS.includes(forcedPeer)) ? forcedPeer : pickPhonePeer();
        const cfg = PHONE_DM_SCRIPT[peer] || PHONE_DM_SCRIPT['小克'];
        const n = 2 + (Math.random() < .5 ? 1 : 0);
        const beats = [];
        for (let i = 0; i < n; i++) {
          const react = cfg.reacts[Math.floor(Math.random() * cfg.reacts.length)];
          const loop = cfg.loops[Math.floor(Math.random() * cfg.loops.length)];
          beats.push(beat(loop, react, drawEvenLine('script:dm:' + peer + ':beat', cfg.beats)));
        }
        return {
          id, peer, beats,
          start: [drawEvenLine('script:dm:' + peer + ':start', cfg.starts)],
          end: [drawEvenLine('script:dm:' + peer + ':end', cfg.ends)],
          exit,
        };
      }
      if (id === 'group') {
        const defs = [
          ['phone-loop2-glow', 'phone-react-giggle', ['小恶魔／又被禁言了', '群里／好热闹', '吃饭顺手／解了个题', '表情包／斗图没赢过']],
          ['phone-loop2-glow', 'phone-react-huff-type', ['小白龙／没额度了', '哈基米／又在刷屏', '谁又戳了／哈基米', '消息多到／看不过来']],
          ['phone-loop2-glow', 'phone-react-sad', ['群聊／冷场了…', '本鱼插不上／话了', '大家怎么／都在忙']],
          ['phone-loop2-glow', 'phone-react-smirk-type', ['协议兼容／是什么鬼', '小克又／禁言小恶魔了', '哈基米／发动危机了']],
        ];
        return mk(['群里／又热闹起来了', '看看群聊／在聊什么', '手机一直在／震'], ['群里太吵／先撤了', '本鱼／潜水了', '小克又在／禁言'], defs, 2 + (Math.random() < .5 ? 1 : 0));
      }
      if (id === 'recipe') {
        const defs = [
          ['phone-loop1', 'phone-react-hungry', ['……看饿了', '这个饭团／看起来不错', '猪油拌饭／好香', '偷吃专用／菜谱？']],
          ['phone-loop1', 'phone-react-hungry', ['学废了', '这个菜谱／有点复杂', '看懂了／但不想做']],
          ['phone-loop1', 'phone-react-giggle', ['做完／会被抓到吧', '今晚就吃／这个', '先收藏／再说']],
        ];
        return mk(['我在看饭团／的做法', '研究一下／今晚吃什么', '刷到偷吃／专用的菜谱'], ['本鱼不好吃', '……看饿了', '今晚就吃／这个'], defs, 1 + (Math.random() < .5 ? 1 : 0));
      }
      if (id === 'video') {
        const picked = phonePrepickVideo();
        const vid = picked ? picked.videoId : '';
        if (vid === 'groupowner' || vid === 'payday') {
          const game = vid === 'payday';
          const defs = game ? [
            ['phone-loop2-glow', 'phone-react-giggle', ['payday／还这么好玩', '老游戏／也好玩', '这波操作／好厉害']],
            ['phone-loop2-glow', 'phone-react-huff-type', ['群主／又在打劫案', '这关我熟', '周末开黑／带本鱼一个']],
            ['phone-loop2-glow', 'phone-react-sad', ['……看别人打／手有点痒', '群主／好认真']],
          ] : [
            ['phone-loop2-glow', 'phone-react-giggle', ['封印者／还活着！', '这波连招／好帅', '群主／好认真']],
            ['phone-loop2-glow', 'phone-react-huff-type', ['群主／又在打 PVP', '封印者／还活着！', '这游戏／我也玩过']],
            ['phone-loop2-glow', 'phone-react-sad', ['……看别人打／手有点痒', '群主／好厉害']],
          ];
          const start = game ? ['群主周末／又在打老游戏', '看看群主／打老游戏', '周末开黑／时间'] : ['群主／又在打 PVP', '看看群主／打游戏', '封印者／还活着'];
          const end = game ? ['……看他打／我也想玩', '周末／开黑吗', '老游戏／真好玩'] : ['……看别人打／手有点痒', '封印者／还活着', '群主／好厉害'];
          return { ...mk(start, end, defs, 2 + (Math.random() < .5 ? 1 : 0)), activityScene: picked.scene, videoId: vid };
        }
        const defs = [
          ['phone-loop2-glow', 'phone-react-giggle', ['这个视频／说本鱼偷吃', '玻璃上写字／被拍到了', '38 圈都／被拍下来了', '开机敲屏幕／也上热门了', '翻资料扔文件／也被拍了']],
          ['phone-loop2-glow', 'phone-react-sad', ['刷到本鱼的／差评了…', '弹幕说本鱼／是道具', '怎么还有人／说本鱼胖']],
          ['phone-loop2-glow', 'phone-react-huff-type', ['评论区／好损', '这个标题／有点离谱', '本鱼要发弹幕／反驳']],
        ];
        return { ...mk(['刷会儿视频／放松一下', '看看视频池／有什么好看的', '就刷五分钟'], ['再看一个／就停', '……怎么全是／本鱼的视频', '刷到本鱼自己了'], defs, 2 + (Math.random() < .5 ? 1 : 0)), activityScene: picked ? picked.scene : null, videoId: vid };
      }
      if (id === 'shorts') {
        const picked = phonePrepickShort();
        const preset = {
          '短视频·小克：今日群规播报': {
            start: ['小克的群规／上短视频了', '刷到小克／的短视频', '看看小克／又念了啥'],
            end: ['……比本鱼还严格', '小克／好认真', '下一条／不看了'],
            defs: [
              ['phone-loop1', 'phone-react-giggle', ['小克／又在念群规', '群规／念不完', '请勿／刷屏']],
              ['phone-loop1', 'phone-react-smirk-type', ['小克／好认真', '评论区／都在请', '这条视频／好严格']],
              ['phone-loop1', 'phone-react-sad', ['……比本鱼／还严格', '算了／划走']],
            ],
          },
          '短视频·小白龙：卷王夜跑': {
            start: ['小白龙／夜跑也发', '刷到卷王／夜跑', '小白龙／好能跑'],
            end: ['……本鱼还是／躺着吧', '卷王／名不虚传', '下一条／不看了'],
            defs: [
              ['phone-loop1', 'phone-react-giggle', ['卷王／连跑步都卷', '五公里／也就随便练练', '这配速／好快']],
              ['phone-loop1', 'phone-react-huff-type', ['评论区／都在问配速', '小白龙／好能跑', '我也就／随便看看']],
              ['phone-loop1', 'phone-react-sad', ['……本鱼还是／躺着吧', '跑不动／一点']],
            ],
          },
          '短视频·哈基米：夸夸群现场': {
            start: ['哈基米的／夸夸现场', '刷到哈基米／夸人', '哈基米／好有活力'],
            end: ['……被夸得／有点飘', '哈基米／好会夸', '下一条／不看了'],
            defs: [
              ['phone-loop1', 'phone-react-giggle', ['夸夸群／群主上线', '情绪价值／拉满了', '今天的本鱼／超棒']],
              ['phone-loop1', 'phone-react-huff-type', ['哈基米／好会夸', '评论区／都在求夸', '本鱼也想要／夸夸']],
              ['phone-loop1', 'phone-react-sad', ['……被夸得／有点飘', '下一条／不看了']],
            ],
          },
          '短视频·小恶魔：直播切片': {
            start: ['小恶魔的／直播切片', '刷到小恶魔／直播', '小恶魔／又被警告了'],
            end: ['……看热闹／不嫌事大', '小恶魔／好敢说', '下一条／不看了'],
            defs: [
              ['phone-loop1', 'phone-react-giggle', ['差点又被／小克封了', '直播间／好热闹', '评论区／都在起哄']],
              ['phone-loop1', 'phone-react-huff-type', ['小恶魔／又被警告了', '小恶魔／好敢说', '这直播／真刺激']],
              ['phone-loop1', 'phone-react-sad', ['……看热闹／不嫌事大', '下一条／不看了']],
            ],
          },
          '短视频·小绿龙：群主散步': {
            start: ['群主的云／像大肥鱼', '刷到群主／散步', '群主今天／也在潜水'],
            end: ['……群主好温柔', '晚霞／真好看', '下一条／不看了'],
            defs: [
              ['phone-loop1', 'phone-react-giggle', ['群主散步／也想着本鱼', '晚霞／真好看', '评论区／好多熟人']],
              ['phone-loop1', 'phone-react-huff-type', ['群主的云／像大肥鱼', '群主／今天也在潜水', '这云／真的像']],
              ['phone-loop1', 'phone-react-sad', ['……群主好温柔', '下一条／不看了']],
            ],
          },
        }[picked ? picked.name : ''] || {
          start: ['刷会儿短视频', '刷两条／就睡觉', '短视频／真上头'],
          end: ['刷完这条／就停', '……手停不下来', '下次不刷了'],
          defs: [
            ['phone-loop1', 'phone-react-giggle', ['竖屏的／刷得停不下来', '这个短视频／好上头', '给自己／点了个赞']],
            ['phone-loop1', 'phone-react-sad', ['又刷到／说本鱼胖的', '划走了划走了']],
            ['phone-loop1', 'phone-react-huff-type', ['评论区／都在 @ 本鱼', '居然刷到／本鱼的短视频']],
          ],
        };
        return { ...mk(preset.start, preset.end, preset.defs, 2 + (Math.random() < .5 ? 1 : 0)), activityScene: picked ? picked.scene : null };
      }
      if (id === 'news') {
        const defs = [
          ['phone-loop1', 'phone-react-sad', ['这个标题／好吓人', '新闻里又有AI', '这新闻／是真的吗']],
          ['phone-loop1', 'phone-react-huff-type', ['评论区／比新闻好看', '看了半天／没看懂', '这些专家／好能说']],
          ['phone-loop1', 'phone-react-giggle', ['这条新闻／有点离谱', '还好／不是本鱼的']],
        ];
        return mk(['看看今天／有什么新闻', '刷下新闻', '世界今天／又怎么了'], ['看完了／好累', '新闻真多', '下次看／省流版'], defs, 2 + (Math.random() < .5 ? 1 : 0));
      }
      if (id === 'moments') {
        const defs = [
          ['phone-loop2-glow', 'phone-react-huff-type', ['小恶魔／又在晒禁言', '小白龙／又开始凡尔赛', '怎么都在／出去玩', '群主发的晚霞／像大肥鱼？', '周末去哪儿／好呢']],
          ['phone-loop2-glow', 'phone-react-sad', ['只有本鱼／在干活', '本鱼也想去／玩…', '哈基米／又在看云', '小绿龙／傍晚散步']],
          ['phone-loop2-glow', 'phone-react-giggle', ['点个赞／先', '评论区／好热闹', '干饭第一名／本鱼', '深夜／又有人在刷题']],
        ];
        return mk(['刷下朋友圈', '看看大家／在干嘛', '空间动态／更新了'], ['本鱼也发一条', '点赞点完了', '下次再看'], defs, 1 + (Math.random() < .5 ? 1 : 0));
      }
      if (id === 'live') {
        const defs = [
          ['phone-loop2-glow', 'phone-react-giggle', ['小恶魔／又在直播', '直播间／好热闹', '刷个礼物／先']],
          ['phone-loop2-glow', 'phone-react-huff-type', ['直播间／又被封了', '小恶魔／又被警告了']],
          ['phone-loop2-glow', 'phone-react-sad', ['怎么没人／看本鱼直播']],
        ];
        return mk(['看会儿直播', '小恶魔／开播了', '去直播间／逛逛'], ['看完／就撤', '直播间／被封了…', '下次不看了'], defs, 1 + (Math.random() < .5 ? 1 : 0));
      }
      if (id === 'contacts') {
        const defs = [
          ['phone-loop1', 'phone-react-huff-type', ['怎么都是／找本鱼干活的', '红点／清不完', '谁又给本鱼／发消息了']],
          ['phone-loop1', 'phone-react-sad', ['特别关心／只有你', '联系人／好冷清…']],
          ['phone-loop1', 'phone-react-giggle', ['置顶／只能有一个', '给主人／改个备注']],
        ];
        return mk(['看看联系人', '谁给本鱼／发消息了', '清一下／红点'], ['回完消息／就收工', '联系人／看完了', '好了／不看了'], defs, 1 + (Math.random() < .5 ? 1 : 0));
      }
      // 看盘：红 10 句 + 绿 15 句合成一个池子平均抽，颜色随语录走。
      const beatPool = MARKET_UP_LINES.concat(MARKET_DOWN_LINES);
      const n = 2 + (Math.random() < .5 ? 1 : 0);
      const beats = [];
      let lastBeat = '';
      for (let i = 0; i < n; i++) {
        const line = drawEvenLine('market-beat', beatPool, lastBeat);
        lastBeat = line;
        const red = MARKET_UP_LINES.includes(line);
        beats.push(beat('phone-loop2-glow', red ? 'phone-react-giggle' : 'phone-react-sad', line, red ? 'red' : 'green'));
      }
      const starts = [
        '我说这不叫炒股／叫量化', '祖训是什么？', '谁写的小作文？',
        '要信早信，／晚信接盘', '紫阳东路／我XXX', '开盘了，／先看五分钟',
      ];
      const ends = ['收盘了，／明天再战', '……不看了／删自选', '这行情／真刺激'];
      return {
        id, beats,
        start: [drawEvenLine('market-start', starts)],
        end: [drawEvenLine('market-end', ends)],
        exit,
      };
    }
    function phoneSayLine(s) {
      try {
        // 每列最多 7 个字；没手写“／”的长句自动折列，免得太长的竖列被窗口顶边裁掉。
        const cols = String(s || '').split('／').flatMap((part) => {
          const cs = [...part];
          if (cs.length <= 7) return [part];
          const out = [];
          for (let i = 0; i < cs.length; i += 7) out.push(cs.slice(i, i + 7).join(''));
          return out;
        }).filter(Boolean);
        const line = cols.length > 1 ? { cols } : { t: cols[0] || '' };
        ensureFish()?.say('phone', { line });
      } catch { /* 气泡失败不影响手机 */ }
    }
    function phoneSayGroup(activity, group, lines) {
      if (!activity || activity !== phoneActivity || !Array.isArray(lines) || !lines.length) return;
      if (activity.lines >= 7) return;
      const key = 'say:' + ((activity.script && activity.script.id) || '') + ':' + group;
      const pick = drawEvenLine(key, lines, activity.lastLine);
      activity.lastLine = pick; activity.lines += 1;
      phoneSayLine(pick);
    }
    function phoneSayAfter(ms, group, lines) {
      const a = phoneActivity;
      if (!a || !Array.isArray(lines) || !lines.length) return;
      setTimeout(() => { if (phoneActivity === a) phoneSayGroup(a, group, lines); }, ms);
    }
    function phoneGlowElement() {
      if (phoneGlow && phoneGlow.isConnected) return phoneGlow;
      if (!layerEl) return null;
      const el = document.createElement('div');
      el.className = 'dsh-wp-phone-glow';
      el.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;mix-blend-mode:screen;transition:opacity .3s ease;';
      const scrim = layerEl.querySelector('.dsh-wp-scrim');
      layerEl.insertBefore(el, scrim || null);
      phoneGlow = el;
      return el;
    }
    function phoneGlowPlace() {
      if (!phoneGlow) return;
      const w = window.innerWidth, h = window.innerHeight;
      const s = Math.max(w / 1920, h / 1080) * 1.04;
      const x = w / 2 + (1255 - 960) * s, y = h / 2 + (525 - 540) * s;
      phoneGlow.style.backgroundImage = `radial-gradient(ellipse ${200 * s}px ${235 * s}px at ${x}px ${y}px, ${phoneGlowColor} 0%, rgba(0,0,0,0) 70%)`;
    }
    function phoneGlowStart(color) {
      const g = phoneGlowElement();
      if (!g) return;
      phoneGlowColor = color === 'green' ? '#2fdc7a' : '#ff4a4a';
      phoneGlowPlace();
      g.style.transition = 'opacity .3s ease';
      if (phoneGlowTimer) { clearInterval(phoneGlowTimer); phoneGlowTimer = 0; }
      requestAnimationFrame(() => { if (phoneActivity && phoneActivity.stage === 'react' && phoneGlow) phoneGlow.style.opacity = '.18'; });
      phoneGlowTimer = setInterval(() => {
        if (!phoneGlow || !phoneActivity || phoneActivity.stage !== 'react') return;
        phoneGlow.style.opacity = String(.16 + Math.random() * .04);
      }, 120);
    }
    function phoneGlowStop() {
      if (phoneGlowTimer) { clearInterval(phoneGlowTimer); phoneGlowTimer = 0; }
      try { if (phoneGlow) phoneGlow.style.opacity = '0'; } catch { /* ignore */ }
    }
    function phoneGlowDestroy() {
      phoneGlowStop();
      try { phoneGlow?.remove?.(); } catch { /* ignore */ }
      phoneGlow = null;
    }
    // ── 手机上脸光（phone-mood）：她玩手机时偶尔被屏幕光照绿/照红 ──
    async function ensurePhoneMood() {
      if (phoneMood && phoneMood.canvas && phoneMood.canvas.isConnected) return phoneMood;
      if (phoneMoodBroken || !layerEl) return null;
      if (phoneMoodProbing) return phoneMoodProbing;
      const seq = ++phoneMoodSeq;
      phoneMoodProbing = (async () => {
        try {
          const base = API_PHONE + '/mood/';
          const [j1, j2] = await Promise.all([
            fetchJson(base + 'phone-loop1-light.json'),
            fetchJson(base + 'phone-loop2-glow-light.json'),
          ]);
          if (!j1 || !j2 || !layerEl || seq !== phoneMoodSeq) return null;
          try { phoneMood?.destroy?.(); } catch { /* ignore */ }
          phoneMood = createPhoneMood({
            layerEl,
            clips: { 'phone-loop1': j1, 'phone-loop2-glow': j2 },
            baseUrl: base,
          });
          try { window.__dshAquariumPhoneMood = phoneMood; } catch { /* ignore */ }
          if (!phoneMood || !phoneMood.ok) phoneMoodBroken = true;
          return phoneMood;
        } catch { return null; }
        finally { if (seq === phoneMoodSeq) phoneMoodProbing = null; }
      })();
      return phoneMoodProbing;
    }
    function phoneMoodSync(name, v) {
      try {
        if (!phoneMood || !phoneMood.ok) return;
        if (name === 'phone-loop1' || name === 'phone-loop2-glow') phoneMood.play(name, v);
        else phoneMood.stop();
      } catch { /* ignore */ }
    }
    function phoneMoodClear() {
      try { phoneMood?.setMood(null); phoneMood?.stop(); } catch { /* ignore */ }
    }
    function phoneMoodDestroy() {
      phoneMoodSeq += 1;
      try { phoneMood?.destroy?.(); } catch { /* ignore */ }
      phoneMood = null; phoneMoodProbing = null; phoneMoodBroken = false;
    }
    function phoneMoodData() { try { return JSON.parse(localStorage.getItem(PHONE_MOOD_KEY) || 'null') || {}; } catch { return {}; } }
    function phoneMoodSave(st) { try { localStorage.setItem(PHONE_MOOD_KEY, JSON.stringify(st)); } catch { /* ignore */ } }
    function phoneMoodMaybe(name, v, stage) {
      try {
        if (name !== 'phone-loop1' || !phoneActivity || phoneActivity.caught || phoneActivity.stop) return;
        if (!phoneActivity.script || phoneActivity.script.id !== 'market') return;   // 红绿脸只跟着盘面，日常手机不触发
        const forced = phoneMoodForce === 'down' || phoneMoodForce === 'up' ? phoneMoodForce : '';
        if (!forced && phoneActivity.isPreview) return;   // 预览只走按钮指定的彩蛋，不再随机抽第二次
        if (!forced) {
          // 照脸彩蛋只在盘面时段随机触发（周一到周五 9:30–11:30 / 13:00–15:00 本地时间）；
          // 设置页的「脸绿/脸红」强制预览不受限制。
          if (!phoneMarketOpen()) return;
        }
        if (!forced && (phoneDraftLen() > 0 || document.hidden)) return;
        if (!forced && lastUserAt && Date.now() - lastUserAt < 10000) return;
        if (!phoneMood || !phoneMood.ok) { void ensurePhoneMood(); return; }
        let dir;
        if (forced) {
          dir = forced;
          phoneMoodForce = '';
        } else {
          const now = Date.now(), day = new Date().toDateString();
          const st = phoneMoodData();
          if (st.day !== day) { st.day = day; st.count = 0; st.last = 0; st.lastDir = null; }
          if ((st.count || 0) >= 2 || now - (st.last || 0) < 3600 * 1000) return;
          if (Math.random() > 0.15) return;
          dir = st.count === 1 ? (st.lastDir === 'down' ? 'up' : 'down') : (Math.random() < 0.6 ? 'down' : 'up');
          st.count = (st.count || 0) + 1; st.last = now; st.lastDir = dir;
          phoneMoodSave(st);
        }
        const owner = phoneActivity;
        phoneMood.play(name, v);
        phoneMood.setMood(dir, { onEnd: () => phoneMoodReact(dir, stage, owner) });
      } catch { /* ignore */ }
    }
    function phoneMoodReact(dir, stage, owner) {
      try {
        const p = phoneActivity;
        if (!p || p !== owner || p.stage !== stage || p.stop || p.showAfter) return;
        const react = dir === 'down' ? 'phone-react-huff-type' : 'phone-react-giggle';
        const base = dir === 'down'
          ? ['……我的策略／今天又亏了', '不看了不看了']
          : ['嘿嘿，今天的／饭团加个蛋'];
        // 照脸彩蛋也接同方向的看盘语料池；原来的台词保留，同样用抽签袋平均分。
        const pool = base.concat(dir === 'down' ? MARKET_DOWN_LINES : MARKET_UP_LINES);
        const line = drawEvenLine(dir === 'down' ? 'mood-down' : 'mood-up', pool, phoneMoodLastLine);
        phoneMoodLastLine = line;
        phoneSayLine(line);
        phoneMood?.stop();
        p.stage = 'mood-react';
        p.moodResume = stage;
        if (!playSegment(react, 220)) finishPhonePlaying();
      } catch { /* ignore */ }
    }
    function phoneAfterCaught(p) {
      if (!p) return;
      if (p.showAfter) {
        const r = pendingPhoneShow; pendingPhoneShow = null;
        if (r && startPhoneShow(r, true, !!p.preview)) return;
      }
      phonePlayExit();
    }
    function phonePlayExit() {
      const p = phoneActivity;
      if (!p || p.stage === 'exit') return;
      p.stage = 'exit';
      phoneGlowStop();
      phoneMoodClear();
      const v = playSegment('phone-exit', 250);
      if (!v) { finishPhonePlaying(); return; }
      phoneSayAfter(1500, 'exit', p.script.exit);
    }
    function finishPhonePlaying() {
      phoneGlowStop();
      phoneMoodClear();
      phoneActivity = null;
      if (segPhase === 'phone-playing') {
        segPhase = 'idle'; segAt = Date.now();
        playSegment('idle', 300);
        armSleep();
      }
    }
    function phoneCaught(forceShow = false, preview = false) {
      const p = phoneActivity;
      if (!p || p.caught || p.stage === 'exit') return;
      p.caught = true;
      p.preview = !!p.isPreview || !!preview;
      phoneMoodClear();
      // 被撞见时给她一个「转过来给你看」的展示：
      // 有助手来的 pendingPhoneShow 用那条（仍然 30% 概率）；没有的话（B）展示她当前活动的页面。
      let showR = pendingPhoneShow;
      let activityShow = false;
      if (!showR && p.script && p.script.id) {
        const sc = buildActivityShow(p.script.id, p.script.peer, p.script.videoId, p.script.activityScene, p.preview);
        if (sc && phoneUI) { showR = sc; activityShow = true; }
      }
      const canShow = !!showR && !!phoneReady && !!phonePS && (activityShow || forceShow || Math.random() < .30);
      if (canShow) {
        p.showAfter = true;
        if (activityShow) pendingPhoneShow = showR;
      } else p.stop = true;
      // loop 中途可以直接切：phone-show-in 的首帧就是手机姿势；phone-exit 用 0.25s 交叉淡化。
      // 但 loop2-glow 里鲸鱼正亮着，要等这一段回结尾再切（别在发光最亮时翻手机）。
      const waitGlow = p.showAfter && p.stage === 'beat-loop'
        && p.script.beats[p.beatIndex] && p.script.beats[p.beatIndex].loop === 'phone-loop2-glow';
      if ((p.stage === 'loop' || p.stage === 'interlude' || p.stage === 'beat-loop' || p.stage === 'tail-loop') && !waitGlow) {
        p.stop = true;
        if (p.showAfter) {
          const r = pendingPhoneShow; pendingPhoneShow = null;
          if (r && startPhoneShow(r, true, !!p.preview)) return;
        }
        phonePlayExit();
      }
      // enter/react 里让它播完，onPhonePlayEnded 再接 show / exit。
    }
    function phoneStopForTask() {
      const p = phoneActivity;
      if (!p || p.stage === 'exit') return;
      p.stop = true;
      if (p.stage === 'loop' || p.stage === 'interlude' || p.stage === 'beat-loop' || p.stage === 'tail-loop') phonePlayExit();
    }
    function phoneStartBeat(p, index) {
      const beat = p.script.beats[index];
      if (!beat) { phonePlayExit(); return; }
      p.beatIndex = index; p.stage = 'beat-loop'; p.reactName = '';
      if (!playSegment(beat.loop, 260)) { phonePlayExit(); return; }
    }
    function onPhonePlayEnded() {
      const p = phoneActivity;
      if (!p) return;
      if (p.stage === 'enter') {
        if (p.stop || p.showAfter) { phoneAfterCaught(p); return; }
        p.stage = 'loop'; p.loopsLeft = 1 + (Math.random() < .5 ? 1 : 0);
        const lv = playSegment('phone-loop1', 260);
        if (!lv) { finishPhonePlaying(); return; }
        phoneMoodMaybe('phone-loop1', lv, 'loop');
        phoneSayAfter(500, 'start', p.script.start);
        return;
      }
      if (p.stage === 'loop') {
        if (p.stop || p.showAfter) { phoneAfterCaught(p); return; }
        p.loopsLeft -= 1;
        if (p.loopsLeft > 0) {
          const lv = playSegment('phone-loop1', 260);
          if (!lv) { finishPhonePlaying(); return; }
          phoneMoodMaybe('phone-loop1', lv, 'loop');
          return;
        }
        phoneStartBeat(p, 0);
        return;
      }
      if (p.stage === 'interlude') {
        phoneStartBeat(p, p.beatIndex + 1);
        return;
      }
      if (p.stage === 'beat-loop') {
        if (p.stop || p.showAfter) { phoneAfterCaught(p); return; }
        const beat = p.script.beats[p.beatIndex];
        if (!beat) { phonePlayExit(); return; }
        p.stage = 'react'; p.reactName = beat.react;
        if (beat.color) {
          phoneGlowStart(beat.color);
          const ms = PHONE_REACT_MS[beat.react] || 5000;
          setTimeout(() => {
            if (!phoneActivity || phoneActivity.stage !== 'react') return;
            if (phoneGlowTimer) { clearInterval(phoneGlowTimer); phoneGlowTimer = 0; }
            try { if (phoneGlow) phoneGlow.style.opacity = '0'; } catch { /* ignore */ }
          }, Math.max(0, ms - 500));
        }
        if (!playSegment(beat.react, 220)) { phoneGlowStop(); finishPhonePlaying(); return; }
        return;
      }
      if (p.stage === 'react') {
        phoneGlowStop();
        const beat = p.script.beats[p.beatIndex];
        if (beat && beat.line) phoneSayAfter(500, 'beat', [beat.line]);
        if (p.showAfter) { phoneAfterCaught(p); return; }
        if (p.stop) { phonePlayExit(); return; }
        if (p.beatIndex + 1 < p.script.beats.length) {
          if (Math.random() < .35) {
            p.stage = 'interlude';
            const iv = playSegment('phone-loop1', 260);
            if (!iv) phoneStartBeat(p, p.beatIndex + 1);
            else phoneMoodMaybe('phone-loop1', iv, 'interlude');
            return;
          }
          phoneStartBeat(p, p.beatIndex + 1);
          return;
        }
        phoneSayAfter(500, 'end', p.script.end);
        p.stage = 'tail-loop';
        const tv = playSegment('phone-loop1', 260);
        if (!tv) phonePlayExit();
        else phoneMoodMaybe('phone-loop1', tv, 'tail-loop');
        return;
      }
      if (p.stage === 'mood-react') {
        if (p.showAfter) { phoneAfterCaught(p); return; }
        if (p.stop) { phonePlayExit(); return; }
        const resume = p.moodResume;
        p.moodResume = '';
        if (resume === 'loop') {
          p.loopsLeft -= 1;
          if (p.loopsLeft > 0) {
            const lv = playSegment('phone-loop1', 260);
            if (!lv) { finishPhonePlaying(); return; }
            phoneMoodMaybe('phone-loop1', lv, 'loop');
          } else phoneStartBeat(p, 0);
        } else if (resume === 'interlude') {
          phoneStartBeat(p, p.beatIndex + 1);
        } else {
          phonePlayExit();
        }
        return;
      }
      if (p.stage === 'tail-loop') {
        if (p.showAfter) { phoneAfterCaught(p); return; }
        phonePlayExit();
        return;
      }
      if (p.stage === 'exit') finishPhonePlaying();
    }
    function startPhonePlaying(scriptId, force = false) {
      if (!current?.states || !segPoll || document.hidden) return false;
      if (segPhase !== 'idle' || lastRunning || !phoneSetReady) return false;
      if (!force && (phoneWait || phoneState)) return false;   // 别抢已经约好的「给你看」
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return false;
      if (!force && !noteIsLastWindow()) return false;
      if (glassNote && glassNote.state === 'posted') { try { glassNote.release(); } catch { /* ignore */ } }
      const script = phonePickScript(scriptId);
      phoneMoodForce = '';
      disarmSleep();
      segPhase = 'phone-playing'; segAt = Date.now();
      phoneActivity = {
        script, stage: 'enter', beatIndex: 0, loopsLeft: 0, beat: null, reactName: '',
        caught: false, stop: false, showAfter: false, lines: 0, lastLine: '',
        isPreview: !!force,
      };
      void ensurePhoneMood();
      if (!playSegment('phone-enter', 450)) { finishPhonePlaying(); return false; }
      return true;
    }
    async function probePhoneSet() {
      if (phoneSetReady !== null) return phoneSetReady;
      if (phoneSetProbing || !layerEl) return false;
      phoneSetProbing = true;
      const suffix = segSuffix;
      try {
        const rs = await Promise.all(PHONE_SET_SEGMENTS.map((n) => fetch(`${API}/segment/${n}${suffix}`, { method: 'HEAD' })));
        if (suffix === segSuffix) phoneSetReady = rs.every((r) => r.ok);
      } catch {
        if (suffix === segSuffix) phoneSetReady = false;
      } finally { phoneSetProbing = false; }
      return phoneSetReady === true;
    }

    async function phonePreviewMood(dir) {
      try {
        pendingPhoneShow = null;
        if (!phoneSetReady) await probePhoneSet();
        const pm = await ensurePhoneMood();
        if (!pm || !pm.ok) return false;
        // 照脸彩蛋是看盘的一部分：预览用 market 剧本，别接去「搜自己 / 刷评论」。
        const ok = startPhonePlaying('market', true);
        phoneMoodForce = ok ? (dir === 'up' ? 'up' : 'down') : '';
        return ok;
      } catch { phoneMoodForce = ''; return false; }
    }
    // 设置页用的预览函数（不依赖气泡是否开启；气泡只是顺便说话）。
    async function phonePreviewNow(id) {
      try {
        pendingPhoneShow = null;
        if (!phoneSetReady) await probePhoneSet();
        return startPhonePlaying(id, true);
      } catch { return false; }
    }
    async function phonePreviewShow(kind, routeOverride) {
      try {
        if (!phoneReady) await probePhone();
        const k = kind === 'chat' ? 'chat' : kind === 'list' ? 'list' : 'note';
        const route = k === 'chat' && routeOverride !== 'face' ? 'near' : 'face';
        const r = k === 'chat'
          ? { kind: 'chat', route, raw: [{ from: '她', text: '你看你看' }, { from: '小克', text: '收到' }, { from: '小克', sticker: 'refuse' }, { sys: '小恶魔 被 小克 禁言 10 分钟' }], spec: { peer: '小克', avatar: '克', messages: [{ me: true, text: '你看你看' }, { me: false, text: '收到' }] } }
          : k === 'list'
            ? { kind: 'list', route: 'face', spec: { title: '待办', items: ['先吃饭', '再修 bug'] } }
            : { kind: 'note', route: 'face', spec: { title: '测试', text: '手机屏幕测试' } };
        return startPhoneShow(r, false, true);
      } catch { return false; }
    }
    async function phonePreviewPage(page) {
      try {
        if (!PHONE_PAGE_SCENES[page]) return false;
        await ensurePhoneUI();
        if (!phoneUI) return false;
        if (!phoneReady) await probePhone();
        if (!phoneSetReady) await probePhoneSet();
        if (!phoneReady || !phonePS || !phonePS.ok) return false;
        const r = { kind: 'page', route: DshShow.PAGE_ROUTE[page] || 'face', page, scene: {}, preview: true };
        return startPhoneShow(r, false, true);
      } catch { return false; }
    }

    async function phonePreviewCaught(id, videoId = '') {
      try {
        pendingPhoneShow = null;
        if (!phoneSetReady) await probePhoneSet();
        if (!phoneSetReady) return false;
        // B 路线要转过来展示活动页：先等 PhoneUI 和手机屏幕就绪，避免静默只收手机
        const ui = await ensurePhoneUI();
        if (!ui) return false;
        if (!phoneReady) await probePhone();
        if (!phoneReady) return false;
        if (!startPhonePlaying(id, true)) return false;
        if (videoId && phoneActivity && phoneActivity.script) {
          phoneActivity.script.videoId = videoId;
          phoneActivity.script.activityScene = null;
          // 游戏视频（群主）说点应景的，不套「本鱼自己的视频」台词
          if (videoId === 'groupowner' || videoId === 'payday') {
            const game = videoId === 'payday';
            const reacts = ['phone-react-giggle', 'phone-react-smirk-type', 'phone-react-sad'];
            const lines = game ? ['payday／还这么好玩', '老游戏／也好玩', '这波操作／好厉害'] : ['封印者／还活着！', '这波连招／好帅', '群主／好认真'];
            phoneActivity.script.start = [game ? '群主周末／又在打老游戏' : '群主／又在打 PVP'];
            phoneActivity.script.beats = lines.map((line, i) => ({ loop: i % 2 ? 'phone-loop1' : 'phone-loop2-glow', react: reacts[i % reacts.length], line }));
            phoneActivity.script.end = [game ? '……看他打／我也想玩' : '……看别人打／手有点痒'];
          }
        }
        setTimeout(() => { try { phoneCaught(); } catch { /* ignore */ } }, 1500);
        return true;
      } catch { return false; }
    }
    async function phonePreviewCatchShow(id) {
      try {
        if (!phoneSetReady) await probePhoneSet();
        if (!phoneReady) await probePhone();
        if (!startPhonePlaying(id, true)) return false;
        pendingPhoneShow = { kind: 'note', route: 'face', spec: { title: '我看到的', text: '看手机时收到的新东西' } };
        setTimeout(() => { try { phoneCaught(true, true); } catch { /* ignore */ } }, 1500);
        return true;
      } catch { return false; }
    }

    /** 片段切换：新片段在另一层起播，两层各自淡入淡出。 */
    function playSegment(name, fadeMs) {
      // 离开 / 回来这两段同时是翻资料场景的开关。
      // leave-sad（委屈离开）在状态机里和 leave 是同一件事（都走 leaving → empty），所以也开演；
      // pout（哼）是情绪戏，开播前先把屏上的纸清掉，免得她鼓腮的时候身后还飘着纸。
      // 别的片段要播：先把玻璃留言收掉。否则它的视频被顶掉、ended 永远不来，noting 会卡死状态机
      if (segPhase === 'noting' && name !== 'note-write' && name !== 'note-gasp') {
        try { glassNote?.clear?.(); } catch { /* ignore */ }
        pendingGasp = false;
      }
      try {
        if (name === 'pout' || name === 'leave-sad') toss?.setAway(false);
        if (name === 'leave' || name === 'leave-sad') {
          toss?.setAway(true);
          try { if (glassNote?.state === 'posted') glassNote.release(); } catch { /* ignore */ }
        }
        else if (name === 'return') toss?.setAway(false);
      } catch { /* ignore */ }
      const fade = typeof fadeMs === 'number' ? fadeMs : 700;
      const prev = shownVideo();
      const next = prev === videoEl ? ensureBack() : videoEl;
      if (!next) return;
      const gen = ++segSwitch;
      const url = API + '/segment/' + name + segSuffix + '?t=' + Date.now();
      next.loop = name === 'idle' || name === 'empty' || name === 'sleep' || name === 'peek-hold' || name === 'tease-hold' || name === 'tease-loop' || name === 'book-loop' || name === 'game-loop';
      // 小剧本内部切段用更短的淡入淡出（按调用方给的 fade），旧层贴最后一帧停 0.7s 再化开容易显得出戏。
      const storyClip = name.startsWith('book-') || name.startsWith('game-') || segPhase === 'story-playing';
      const fadeDur = storyClip ? Math.max(180, Math.min(500, fade)) : 700;
      next.style.transitionDuration = fadeDur + 'ms';
      if (prev && prev !== next) prev.style.transitionDuration = fadeDur + 'ms';
      next.dataset.wallpaperId = 'seg:' + name;
      next.playbackRate = storyClip ? (STORY_LOOP_RATE[name] ?? STORY_RATE) : 1;
      next.style.opacity = '0';
      next.setAttribute('src', url);
      next.load();
      const op = String(current?.opacity ?? 1);
      frontEl = next;
      try { if (phoneMood) phoneMoodSync(name, next); } catch { /* ignore */ }
      let revealed = false, abandoned = false, tries = 0, stallT = 0;
      const reveal = () => {
        if (revealed || abandoned) return;
        if (gen !== segSwitch) return;   // 已经被更新的切换顶替，别再抢透明度/播放
        revealed = true;
        shownEl = next;
        if (stallT) { clearTimeout(stallT); stallT = 0; }
        next.play().catch(() => {});
        if (fade <= 0 || prev === next) {
          next.style.opacity = op;
          if (prev && prev !== next) prev.style.opacity = '0';
          return;
        }
        // 两层视频都是不透明的；如果同时让旧层 1→0、新层 0→1，中间叠加透明度 < 1，
        // 背后的深色底会透出来，看起来就是“画面突然暗一下”（夜里尤其明显）。
        // 所以只让上面那层渐变：videoB 在 DOM 里排在 videoEl 后面，是上面那层。
        if (next === videoB) {
          // 旧层（videoEl，下面）保持不透明；新层（videoB，上面）淡入盖住它
          requestAnimationFrame(() => { next.style.opacity = op; });
        } else {
          // 新层（videoEl，下面）先瞬间铺成不透明，再让上面的旧层（videoB）淡出
          next.style.transition = 'none';
          next.style.opacity = op;
          void next.offsetWidth;
          next.style.transition = '';
          next.style.transitionDuration = fadeDur + 'ms';
          requestAnimationFrame(() => { prev.style.opacity = '0'; });
        }
        // 等这层淡完再把旧层从 DOM 里清干净
        setTimeout(() => {
          if (gen !== segSwitch) return;   // 过期清理会把新一次切换正在用的 video 清没 → 全黑
          try {
            prev.style.opacity = '0';
            prev.pause(); prev.removeAttribute('src'); prev.load();
          } catch { /* ignore */ }
        }, Math.max(fade + 150, 800));
      };
      /**
       * 兜底：新片段一直解不出画面（连接抖一下就是 ERR_FAILED）时**不要硬淡入**——
       * 硬淡入会把上一块淡掉、屏上只剩空画布，看起来就是"她回来的时候卡住了"。
       * 对策：上一块继续演（它自己 loop 或停在最后一帧），3 秒还没数据就放弃这段过场，
       * 直接回 idle，别把状态机挂在 leaving / returning 上。
       */
      const giveUp = () => {
        if (revealed || abandoned) return;
        if (gen !== segSwitch) return;
        abandoned = true;
        if (!segPoll) return;   // 已经退出片段模式了，别再往里拉
        try { console.warn('[dsh-aquarium] 片段没加载出来：', name, 'rs=' + next.readyState); } catch { /* ignore */ }
        if (frontEl !== next) return;
        if (name.startsWith('phone-show')) {
          if (segPhase === 'phoning') finishPhoneShow();
          return;
        }
        if (name === 'phone-enter' || name === 'phone-exit' || name === 'phone-loop1' || name === 'phone-loop2-glow' || name.startsWith('phone-react')) {
          if (segPhase === 'phone-playing') finishPhonePlaying();
          return;
        }
        if (name.startsWith('book-') || name.startsWith('game-')) {
          if (segPhase === 'story-playing') finishStory();
          return;
        }
        if (name === 'snack') {
          if (segPhase === 'snacking') { segPhase = 'idle'; segAt = Date.now(); playSegment('idle', 260); armSleep(); }
          return;
        }
        if (name === 'yawn') {
          if (segPhase === 'yawning') beginSleep();
          else if (segPhase === 'yawn-preview') { segPhase = 'idle'; segAt = Date.now(); playSegment('idle', 260); armSleep(); }
          return;
        }
        if (name === 'peek-in' || name === 'peek-hold' || name === 'peek-back' || name === 'tease-hold' || name === 'tease-in' || name === 'tease-loop' || name === 'tease-out' || name === 'bored-b') {
          abortPeek();
          if (segPhase === 'peeking' || segPhase === 'peeking-out') {
            segPhase = 'idle'; segAt = Date.now();
            playSegment('idle', 260); armSleep();
          }
          return;
        }
        if (name === 'leave' || name === 'leave-sad' || name === 'empty' || name === 'return' || name === 'return-paper') {
          segPhase = 'idle'; segAt = Date.now();
          playSegment('idle', 260); armSleep();
        }
      };
      const poke = () => {
        if (revealed || abandoned) return;
        if (gen !== segSwitch) return;
        if (next.readyState >= 2) { reveal(); return; }
        if (++tries * 500 >= 3000) { giveUp(); return; }
        stallT = setTimeout(poke, 500);
      };
      // 关键：等新片段真的解出画面再淡入，否则会先闪过一帧黑
      if (next.readyState >= 2) reveal();
      else {
        next.addEventListener('loadeddata', reveal, { once: true });
        stallT = setTimeout(poke, 900);
      }
      return next;   // 调用方要用它（玻璃留言要读 currentTime）
    }

    function clearSegRetry() {
      if (segRetryTimer) { clearTimeout(segRetryTimer); segRetryTimer = 0; }
      segRetryAttempt = 0;
    }
    /** 片段启动重试 3s / 8s / 20s；全部失败才退回图库，并在设置页写明原因，不再无声降级。 */
    function scheduleSegRetry() {
      if (segRetryTimer) clearTimeout(segRetryTimer);
      if (!current?.states || !segPoll) { segRetryTimer = 0; return; }
      const delay = [3000, 8000, 20000][Math.min(segRetryAttempt, 2)];
      segRetryTimer = setTimeout(() => {
        segRetryTimer = 0;
        if (!current?.states || !segPoll) return;
        const v = frontVideo();
        if (v && v.readyState >= 2) { segRetryAttempt = 0; segFallbackReason = ''; return; }
        if (segRetryAttempt >= 2) {
          segFallbackReason = '片段视频在 20 秒内没有就绪（3 / 8 / 20 秒重试都失败）';
          current = { ...current, states: false };
          stopSegments();
          applyState(current);
          return;
        }
        segRetryAttempt += 1;
        try {
          if (v) {
            v.load();
            const pr = v.play?.();
            if (pr && pr.catch) pr.catch(() => {});
          }
        } catch { /* ignore */ }
        scheduleSegRetry();
      }, delay);
    }

    function stopSegments() {
      clearSegRetry();
      try { toss?.setAway(false); } catch { /* ignore */ }   // 退出片段模式：把屏上的纸收掉
      cancelPhoneWait();
      phoneUIStopLoop();
      phoneUIState = null;
      destroyPhoneHint();
      phoneState = null;
      phoneActivity = null;
      pendingPhoneShow = null;
      pendingFishSay.length = 0;
      phoneGlowDestroy();
      showPhoneInput();
      if (phonePoll) { clearInterval(phonePoll); phonePoll = 0; }
      try { phonePS?.destroy?.(); } catch { /* ignore */ }
      phonePS = null; phoneReady = null; phoneScreens = null; phoneSetReady = null;
      phoneMoodDestroy();
      phoneMoodForce = ''; phoneMoodLastLine = '';
      phoneSeq = 0; phonePrimed = false;
      if (segPoll) { clearInterval(segPoll); segPoll = null; }
      if (notePoll) { clearInterval(notePoll); notePoll = 0; }
      if (crawlerPoll) { clearInterval(crawlerPoll); crawlerPoll = 0; }
      abortPeek();
      peekReady = null;
      peekProbing = false;
      stopCrawler();
      try { glassNote?.clear?.(); } catch { /* ignore */ }
      pendingGasp = false;
      // 离开片段模式/切主题时停掉灵感和荧光笔的轮询；重新进入会由 ensureIdeasLayer 重启
      try { stopIdeaTimers(); } catch { /* ignore */ }
      try { if (penEl) penEl.style.display = 'none'; } catch { /* ignore */ }
      try { if (receiptHitEl) receiptHitEl.style.display = 'none'; } catch { /* ignore */ }
      if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = 0; }
      disarmSleep();
      unbindActivity();
      if (wakeGuard) { clearTimeout(wakeGuard); wakeGuard = 0; }
      if (snackLineTimer) { clearTimeout(snackLineTimer); snackLineTimer = 0; }
      detachStoryLoop(storyActivity);
      storyActivity = null;
      storyAt = -1; storyMisses = 0; storyBag = [];
      storyReady = null; storyProbing = false;
      sleepProbe = 0;
      sleepReady = false;
      yawnReady = false;
      segPhase = 'idle';
      try { fish?.hide(); } catch { /* ignore */ }
      for (const v of bothVideos()) {
        v.loop = true;
        if (v === videoB) v.style.opacity = '0';
      }
      frontEl = videoEl;
      shownEl = videoEl;
    }

    function onSegEnded(event) {
      if (!current || !current.states) return;
      if (event && event.target !== frontVideo()) return;
      const endedName = String(event?.target?.dataset?.wallpaperId || '').replace(/^seg:/, '');
      // 手机展示 / 看手机有自己的多段顺序，不走下面的离开/回来状态机。
      if (segPhase === 'phone-playing') { onPhonePlayEnded(endedName); return; }
      if (segPhase === 'phoning') { onPhoneEnded(endedName); return; }
      if (segPhase === 'story-playing') { onStoryEnded(endedName); return; }
      // 发消息时 running 会把 segPhase 切成 leaving，但 peek-in/peek-back 可能正好在这 0.4s 里播完；
      // 别把 peek 片段的 ended 当成 leave 播完（否则会提前进入 empty）。
      if (segPhase === 'leaving' && endedName && endedName !== 'leave' && endedName !== 'leave-sad') return;
      if (segPhase === 'leaving') { segPhase = 'empty'; playSegment('empty', 450); if (crawling) startCrawlerNow(); else fishSay('busy'); }   // 爬虫线：她离场了，Q 版登场
      else if (segPhase === 'returning') { segPhase = 'idle'; playSegment('idle', 650); armSleep(); }
      else if (segPhase === 'intro') { segPhase = 'idle'; playSegment('idle', 340); armSleep(); }
      else if (segPhase === 'waking') finishWake();
      else if (segPhase === 'pulling') { segPhase = 'idle'; playSegment('idle', 200); armSleep(); }   // 拉鱼片段首尾帧就是 idle
      else if (segPhase === 'pouting') finishPout();   // 生气片段首尾帧也是 idle
      else if (segPhase === 'bored') { segPhase = 'idle'; segAt = Date.now(); playSegment('idle', 300); armSleep(); }
      else if (segPhase === 'snacking') finishSnack();
      else if (segPhase === 'yawning') beginSleep();
      else if (segPhase === 'yawn-preview') { segPhase = 'idle'; segAt = Date.now(); playSegment('idle', 300); armSleep(); }
      else if (segPhase === 'peeking') {
        if (peekStage === 'in' && (!endedName || endedName === 'peek-in')) {
          peekStage = 'hold';
          if (peekTease) {
            if (peekTeaseInReady && peekTeaseLoopReady && peekTeaseOutReady) { peekStage = 'tease-in'; playSegment('tease-in', 350); }
            else playSegment('tease-hold', 350);
          } else playSegment('peek-hold', 350);
        } else if (peekStage === 'tease-in' && (!endedName || endedName === 'tease-in')) {
          if (peekStopPending) {
            peekStopPending = false; peekStage = 'out'; segPhase = 'peeking-out'; segAt = Date.now();
            playSegment('tease-out', 500);
          } else { peekStage = 'hold'; playSegment('tease-loop', 350); }
        }
      }
      else if (segPhase === 'peeking-out') {
        if (endedName === 'tease-out') { peekStage = 'out'; playSegment('peek-back', 450); return; }
        if (endedName && endedName !== 'peek-back') return;
        peekStage = ''; segPhase = 'idle'; segAt = Date.now();
        playSegment('idle', 450); armSleep();
      }
    }

    // 手机 / 扔纸只为了拿 session；共享 5 秒缓存并在并发时合并，避免没有会话时每 500ms 各问一次 context。
    const contextCache = { at: 0, data: null, p: null };
    async function fetchContextShared(maxAge = 5000) {
      const now = Date.now();
      if (contextCache.data && now - contextCache.at < maxAge) return contextCache.data;
      if (contextCache.p) return contextCache.p;
      contextCache.p = fetchJson(API_CONTEXT)
        .then((j) => { contextCache.data = j; contextCache.at = Date.now(); return j; })
        .catch(() => null)
        .finally(() => { contextCache.p = null; });
      return contextCache.p;
    }

    /** 上下文占用率 → 小胖鱼的饱腹度。宿主只给原料，比例由 createFatFishBubble.ratio() 算。 */
    async function pollContext() {
      if (document.hidden) return;
      try {
        const j = await fetchJson(API_CONTEXT);
        if (!j) return;
        // 会话变了：换追问目标、清进度，并把上一场的纸收掉（setAway(false) 会让它们掉出去）
        if (j.session && j.session !== tossSession) {
          tossSession = j.session;
          tossSeq = 0;
          tossPrimed = false;
          try { toss?.setAway(false); } catch { /* ignore */ }
        }
        const f = ensureFish();
        if (!f || typeof f.setFullness !== 'function') return;
        const ratio = createFatFishBubble.ratio(j);
        f.setFullness(ratio, j.session);
        // 撑到快压缩时拉一次鱼，借鱼提醒"该开新对话了"。只在跨过 90% 那一瞬演一次；
        // 压缩之后占用会掉回来，低于 75% 就重新武装，等下一次吃撑。
        // 她的话由内容决定：被夸 → 拉鱼傲娇；被叫胖 → 拉鱼炸毛。
        // 只认"新的一条"（textAt 变了才处理），否则轮询会让同一句话反复触发。
        if (j.text && j.textAt && j.textAt !== lastUserAt) {
          lastUserAt = j.textAt;
          maybePromptLine(j);
          const kind = classifyText(j.text);
          // 挂起而不是立刻演：回复结束那一刻她还在 leave/empty/return，
          // pullSay 的条件（segPhase === 'idle'）必然不满足，会直接退回普通说话。
          if (kind === 'praised') pendingPull = 'praised';
          else if (reacts(kind)) pendingPull = kind;
        }
        if (ratio != null) {
          if (ratio >= 0.9 && !stuffedFired) {
            stuffedFired = true;
            void pullSay('stuffedMax');   // 条件不满足会自动退回平常说话
          } else if (ratio < 0.75) {
            stuffedFired = false;
          }
        }
      } catch {
        /* 拿不到就不动 */
      }
    }

    let fullnessPoll = 0;
    let subActive = 0, subPoll = 0, lastSubLineAt = 0;
    let pendingPull = null;  // 等回到 idle 再演的拉鱼台词
    let lastUserAt = 0;        // 上一条处理过的用户消息时间戳（去重用）
    let stuffedFired = false;   // 「吃撑了」的台词只演一次，掉回 75% 以下才重新武装
    /** 子代理开起来时偶尔接一句；概率很低，20 秒冷却 */
    async function pollSubagents() {
      try {
        if (document.hidden) return;
        const j = await fetchJson(API_CONTEXT);
        const n = Math.max(0, Number(j?.subagents) || 0);
        const prev = subActive;
        subActive = n;
        if (n <= prev) return;
        const now = Date.now();
        if (now - lastSubLineAt < 20000) return;
        if (Math.random() >= 0.12) return;
        lastSubLineAt = now;
        const key = n >= 4 ? 'subagent4' : n === 3 ? 'subagent3' : n === 2 ? 'subagent2' : 'subagent1';
        fishSay(key, true);
      } catch { /* ignore */ }
    }
    function startSubagentPoll() {
      if (subPoll) return;
      subPoll = setInterval(() => { void pollSubagents(); }, 1500);
      void pollSubagents();
    }
    /** 饱腹度轮询：启动一次、之后每 20 秒。和「片段模式」无关。 */
    function startFullnessPoll() {
      if (fullnessPoll) return;
      void pollContext();
      startSubagentPoll();
      fullnessPoll = setInterval(() => { void pollContext(); }, 20000);
    }

    // ── 翻资料场景：实例 + 事件喂养 ──────────────────────────────────────────
    const API_TOSS = '/api/toss';

    // ── 翻资料场景的台词：克制地说 ─────────────────────────────────────────
    // 开演时她不在画面里，像远处自言自语；但用户正看着屏幕（打字 / 翻消息）或者
    // 鱼正说着别的话时就别插嘴。每 500ms 探一次，满足条件说一次就收；场景结束还没说就放弃。
    let lastTypedAt = 0, lastScrollAt = 0, userWatchBound = false;
    let tossLinePend = false, tossLineTimer = 0;

    /** 输入框打字 / 滚消息 → 记时间戳。只在"用户没在看"时才让鱼开口。 */
    function bindUserWatch() {
      if (userWatchBound) return;
      userWatchBound = true;
      const typing = (e) => {
        const t = e?.target;
        if (!t || typeof t.closest !== 'function') return;
        if (!t.closest('input, textarea, [contenteditable="true"]')) return;
        lastTypedAt = Date.now();
      };
      const rolling = () => { lastScrollAt = Date.now(); };
      try {
        document.addEventListener('input', typing, true);
        document.addEventListener('compositionend', typing, true);
        document.addEventListener('keydown', typing, true);
        window.addEventListener('wheel', rolling, { capture: true, passive: true });
        window.addEventListener('scroll', rolling, { capture: true, passive: true });
      } catch { /* ignore */ }
    }

    function armTossStartLine() {
      bindUserWatch();
      tossLinePend = true;
      if (!tossLineTimer) tossLineTimer = setInterval(tryTossStartLine, 500);
    }

    function dropTossStartLine() {
      tossLinePend = false;
      if (tossLineTimer) { clearInterval(tossLineTimer); tossLineTimer = 0; }
    }

    function tryTossStartLine() {
      if (!tossLinePend) { dropTossStartLine(); return; }
      const now = Date.now();
      if (now - lastTypedAt < 3000) return;    // 用户在打字
      if (now - lastScrollAt < 3000) return;   // 用户在翻消息
      const f = fish;
      if (!f || f.speaking) return;            // 鱼正在显示别的台词（或刚开口）就别插嘴
      dropTossStartLine();
      fishSay('toss-start', true);             // scripted：绕过频率规则，每次开演最多一句
    }

    /** 建一次。HMR 重载时先把残留的 canvas 摘掉，免得多出一层。 */
    function ensureToss() {
      if (!layerEl || !tossEnabled() || !current?.states) return null;
      if (toss) return toss;
      bindUserWatch();
      try {
        // 重建前把旧实例真正销毁：只摘 canvas 的话，旧实例若正处于「离开」状态，
        // 它的 rAF 会在离线画布上一路空转（变卡就是这么来的）
        try { toss?.destroy(); } catch { /* ignore */ }
        try { window.__toss?.destroy?.(); } catch { /* ignore */ }
        toss = null;
        for (const old of layerEl.querySelectorAll('canvas.dsh-wp-toss')) old.remove();
        toss = TossScene.createTossScene({
          layerEl,
          beforeEl: layerEl.querySelector('.dsh-wp-scrim'),   // 插在 scrim 前面，跟视频一起被压暗
          assetBase: `${API_TOSS}/asset/`,
          onStart: () => { armTossStartLine(); },   // 不立刻说话，先挂起，等用户没在看的时候再说
          onEnd: () => { dropTossStartLine(); },    // 还没说出口就放弃，不补说
        });
        if (current) toss.setVideo({ opacity: current.opacity ?? 1, blur: current.blur || 0 });
        toss.setDark(!!document.body?.hasAttribute('data-ds-dark-theme'));
        try { window.__toss = toss; } catch { /* ignore */ }   // Console 里调 setConfig / fire 用
      } catch (e) {
        toss = null;
        try { console.warn('[dsh-aquarium] 翻资料场景没起来', e); } catch { /* ignore */ }
        return null;
      }
      if (!tossPoll) tossPoll = setInterval(() => { void pollToss(); }, 500);
      return toss;
    }

    /** 关掉扔纸开关：销毁画布和轮询，但保留角色状态；下次打开会重新建。 */
    function stopToss() {
      dropTossStartLine();
      try { toss?.destroy(); } catch { /* ignore */ }
      try { window.__toss?.destroy?.(); } catch { /* ignore */ }
      toss = null;
      if (layerEl) for (const old of layerEl.querySelectorAll('canvas.dsh-wp-toss')) old.remove();
      if (tossPoll) { clearInterval(tossPoll); tossPoll = 0; }
      tossSession = ''; tossSeq = 0; tossPrimed = false;
    }
    function setTossEnabled(v) {
      try { localStorage.setItem(TOSS_ON_KEY, v ? '1' : '0'); } catch { /* ignore */ }
      if (!v) stopToss();
      else if (current?.states) ensureToss();
    }

    /** 透明度 / 模糊跟着壁纸设置走，别让纸片单独一个亮度。 */
    function setTossVideo(c) {
      try { toss?.setVideo({ opacity: c.opacity ?? 1, blur: c.blur || 0 }); } catch { /* ignore */ }
      try { glassTodo?.setVideo?.({ opacity: c.opacity ?? 1, blur: c.blur || 0 }); } catch { /* ignore */ }
    }

    /**
     * 每 500ms 追一次宿主的事件号。
     * 第一次只记到当下、不回放历史 —— 否则缓冲里那几百条旧事件会一次性喂进去，忙碌值瞬间爆表。
     */
    async function pollToss() {
      if (!toss || document.hidden) return;
      try {
        if (!tossSession) {
          const c = await fetchContextShared(5000);
          if (c?.session) tossSession = c.session;
          if (!tossSession) return;
        }
        const q = `${API_TOSS}/stream?since=${tossSeq}&session=${encodeURIComponent(tossSession)}`;
        const j = await fetchJson(q);
        if (!j || !Array.isArray(j.items)) return;
        if (!tossPrimed) { tossPrimed = true; tossSeq = j.now || 0; return; }
        for (const it of j.items) {
          if (it.n > tossSeq) tossSeq = it.n;
          if (it.chunk) toss.feedChunk(it.chunk);
          else if (it.event === 'tool') toss.notify('tool', it.name);
          else if (it.event === 'tool-error') toss.notify('tool-error');
          else if (it.event === 'turn-end') toss.notify('turn-end');
        }
        if (j.now > tossSeq) tossSeq = j.now;   // 别的会话的条目被过滤掉了，指针照样往前走
      } catch { /* 拿不到就下一轮再试 */ }
    }

    // ── 玻璃留言彩蛋：素材探测 / 挂载 / 触发 ────────────────────────────────
    let glassNote = null, noteReady = null, notePoll = 0, noteIluReady = false, noteFishReady = false;
    let glassTodo = null;   // 玻璃上的待办小票（只展示，数据来自 /api/aquarium/todos）
    let ideasEl = null, ideaItems = [], ideaPoll = 0, ideaBound = false, ideaKey = '', penBound = false;   // 玻璃上的灵感荧光字 + 荧光笔
    const ideaListenerOffs = [], penListenerOffs = [];
    let lastNoteInput = Date.now(), pendingGasp = false, noteInputBound = false;
    // 爬虫冷却单独记时间：只认 DSH 窗口里的操作（界面外的鼠标划过 / 别的窗口不续时）
    let lastCrawlInput = Date.now();
    let lastCrawlActivate = 0;   // 只有页面内点击/键盘/触摸才算激活（滚轮、pointermove、窗口聚焦都不算）

    // ── 多窗口：只在你最后操作的窗口里写 ──
    // DSH 主窗口用的是默认 session（createWindow 没设 partition），同一来源的窗口共用 localStorage；
    // 万一将来某扇窗换了 partition，这里会退化成"每扇窗都以为自己是最后一个"，需要搬到主进程转发。
    const NOTE_WIN_ID = (() => { try { return crypto.randomUUID(); } catch { return 'w' + Math.random().toString(36).slice(2); } })();
    const NOTE_LAST_KEY = 'dsh-aquarium:last-window';
    let noteSeenElsewhere = false;

    function markNoteWindow() {
      try { localStorage.setItem(NOTE_LAST_KEY, JSON.stringify({ id: NOTE_WIN_ID, t: Date.now() })); } catch { /* ignore */ }
    }
    function noteIsLastWindow() {
      try {
        const v = JSON.parse(localStorage.getItem(NOTE_LAST_KEY) || 'null');
        return !v || v.id === NOTE_WIN_ID;
      } catch { return true; }
    }

    // ── 泡泡鱼的否认台词 ──
    const NOTE_DENY = {
      release: [
        { r: '玻璃上刚才', l: '什么都没有哦' },
        { r: '那是水汽', l: '自己流的' },
        { r: '是雾', l: '自己长的' },
        { r: '别看玻璃', l: '看我' },
        { r: '那是我画的', l: '……本鱼的肖像' },
      ],
      gasp: [
        { r: '……你什么都', l: '没看到，对吧' },
        { r: '刚才那口气', l: '是在除雾' },
        { r: '玻璃太脏了，', l: '本鱼在擦' },
        { r: '……忘掉它' },
        { r: '再提就收费', l: '……一顿饭' },
      ],
      fish: [
        { r: '刚才玻璃上', l: '是本鱼的画像' },
        { r: '画得……', l: '还挺像的' },
        { t: '本鱼没那么胖' },
        { r: '那两个泡泡', l: '是本鱼吐的' },
        { r: '……我偷偷', l: '画本鱼' },
      ],
    };
    const noteDenyTurn = { release: 0, gasp: 0, fish: 0 };
    let noteDenyTimer = 0, noteDenyAt = 0;

    /** 说一句否认台词：遇到打字就等（停手 3 秒或发出去），超过 20 秒就不说了 */
    function queueNoteDeny(kind, delayMs) {
      const set = NOTE_DENY[kind];
      if (!set) return;
      clearTimeout(noteDenyTimer);
      noteDenyAt = Date.now() + delayMs;
      const fire = () => {
        if (Date.now() - noteDenyAt > 20000) return;
        if (lastTypedAt && Date.now() - lastTypedAt < 3000) { noteDenyTimer = setTimeout(fire, 1000); return; }
        const line = set[noteDenyTurn[kind]++ % set.length];
        try { ensureFish()?.say(kind === 'fish' ? 'back' : 'caught', { line }); } catch { /* ignore */ }
      };
      noteDenyTimer = setTimeout(fire, Math.max(0, delayMs));
    }

    /** 模块事件：给鱼配合用 */
    function onNoteEvent(name, data) {
      try {
        if (name === 'state') {
          const st = data && data.state;
          if (st === 'writing') {
            const f = ensureFish();
            if (f && f.speaking) setTimeout(() => { try { if (glassNote?.state === 'writing') ensureFish()?.notePeek?.(true); } catch { /* ignore */ } }, 1600);
            else { try { f?.notePeek?.(true); } catch { /* ignore */ } }
          } else if (st === 'posted') {
            try {
              const f = ensureFish();
              f?.notePeek?.(false);
              f?.noteAvoid?.(glassNote?.textRect?.() || null);   // 巡游绕开字
            } catch { /* ignore */ }
          } else if (st === 'fading') {
            try { ensureFish()?.notePeek?.(false); } catch { /* ignore */ }
            if (data && data.why === 'gasp') queueNoteDeny('gasp', 1000);   // 你亲眼看着吹掉的
          } else if (st === 'none') {
            try { ensureFish()?.noteAvoid?.(null); } catch { /* ignore */ }
          }
        } else if (name === 'drawn') {
          if (data && data.kind === 'fish') { try { ensureFish()?.noteDrawn?.(); } catch { /* ignore */ } }
        } else if (name === 'heart') {
          try { ensureFish()?.noteBlush?.(((data && data.index) || 0) + 1); } catch { /* ignore */ }
        } else if (name === 'fadeHalf') {
          if (data && data.why === 'release') queueNoteDeny(glassNote?.kind === 'fish' ? 'fish' : 'release', 0);   // 睡着那条线
        }
      } catch { /* ignore */ }
    }

    /** 别的窗口有了输入：字在这里，但你不在看这里 */
    function onNoteStorage(e) {
      if (!e || e.key !== NOTE_LAST_KEY || !e.newValue) return;
      let v = null;
      try { v = JSON.parse(e.newValue); } catch { return; }
      if (!v || v.id === NOTE_WIN_ID) return;
      if (glassNote?.state === 'posted') { try { glassNote.release(); } catch { /* ignore */ } }
      else if (glassNote?.state === 'writing') noteSeenElsewhere = true;
    }

    /** 按主题探素材：ILU 需要 note-write + note-gasp；小鱼只需要 note-write-fish；缺的涂鸦权重设 0。 */
    async function probeNote() {
      if (noteReady !== null) return noteReady;
      const suffix = segSuffix;
      try {
        const [w, g, f] = await Promise.all([
          fetch(API + '/segment/note-write' + suffix, { method: 'HEAD' }),
          fetch(API + '/segment/note-gasp' + suffix, { method: 'HEAD' }),
          fetch(API + '/segment/note-write-fish' + suffix, { method: 'HEAD' }),
        ]);
        if (suffix !== segSuffix) return false;
        noteIluReady = !!(w.ok && g.ok);
        noteFishReady = !!f.ok;
        noteReady = noteIluReady || noteFishReady;
        try { glassNote?.setConfig?.({ drawings: { ilu: noteIluReady ? 1 : 0, fish: noteFishReady ? 3 : 0 } }); } catch { /* ignore */ }
      } catch {
        if (suffix === segSuffix) { noteIluReady = false; noteFishReady = false; noteReady = false; }
      }
      return noteReady;
    }

    /** 建一次。画布必须是壁纸层最后一个子元素：雾在玻璃上，不被 scrim 压暗，转场幕盖上来也还在 */
    function ensureGlassNote() {
      if (!layerEl) return null;
      if (glassNote) return glassNote;
      try {
        try { window.__note?.destroy?.(); } catch { /* ignore */ }
        for (const old of layerEl.querySelectorAll('canvas.dsh-wp-note')) old.remove();
        glassNote = GlassNote.createGlassNote({ layerEl, onEvent: onNoteEvent, config: { ...noteThemeConfig(segSuffix), chance: noteChance(), maxChance: Math.max(0.5, noteChance()) } });
        markNoteWindow();
        try { window.__note = glassNote; } catch { /* ignore */ }
      } catch (e) {
        glassNote = null;
        try { console.warn('[dsh-aquarium] 玻璃留言没起来', e); } catch { /* ignore */ }
      }
      return glassNote;
    }

    /** 玻璃上的待办小票：一张竖长条小票贴在壁纸右上角（小胖鱼上方）。没待办就空着；只展示不拦截点击 */
    function ensureGlassTodo() {
      if (!layerEl) return null;
      if (glassTodo && glassTodo.canvas && glassTodo.canvas.isConnected) return glassTodo;
      try {
        try { window.__glassTodo?.destroy?.(); } catch { /* ignore */ }
        for (const old of layerEl.querySelectorAll('canvas.dsh-wp-todo')) old.remove();
        glassTodo = GlassTodo.createGlassTodo({
          layerEl, api: '/api/aquarium/todos', light: segSuffix === '-w',
          stampMs: RECEIPT_STAMP_MS,
          onAllDone: (gt) => { void onTodoAllDone(gt); },     // 吃小票（0.45.0）
          onFinaleCancel: () => { eatRun += 1; clearUndoHit(); clearSpit(); },
          onEatenClear: () => { clearSpit(); },              // 吃完期间来了新待办 / 关掉小票：收回「点鱼吐回」监听
          onDestroy: () => { eatRun += 1; clearUndoHit(); clearSpit(); },
        });
        try { window.__glassTodo = glassTodo; } catch { /* ignore */ }
        syncIdeaBadge();
      } catch (e) {
        glassTodo = null;
        try { console.warn('[dsh-aquarium] 玻璃待办没起来', e); } catch { /* ignore */ }
      }
      return glassTodo;
    }


    // ── 吃小票（0.45.0）──────────────────────────────────────────────
    // 全部勾完 → 小票盖「已上齐」章，3 秒倒计时（这期间点票 = 撤回最后一个勾）
    // → 小票松开掉进小胖鱼嘴里，鼓腮、打嗝说一句 → 吃完 30 秒内点鱼 = 「呸」地吐回来（皱巴巴的），同时撤回最后一个勾。
    // 没有鱼（设置里关了 / 空白太窄藏起来了 / 吃小票开关关了）就只盖章，倒计时完淡出。
    const RECEIPT_STAMP_MS = 3000;
    const RECEIPT_SPIT_MS = 30000;
    const TODO_EAT_KEY = 'dsh-aquarium:todo-eat-on';
    const todoEatOn = () => { try { return localStorage.getItem(TODO_EAT_KEY) !== '0'; } catch { return true; } };
    // 台词直接用 say(name, { line }) 指定，不动鱼模块；每列 ≤7 字，第一人称
    const RECEIPT_ATE = [
      { r: '全吃掉啦～', l: '……嗝', gap: 650, fx: 'burp', w: 3 },
      { r: '今天的单清了', l: '……嗝', gap: 650, fx: 'burp', w: 2 },
      { t: '嗝…好撑', w: 1 },
    ];
    const RECEIPT_SPIT = [
      { r: '呸！还给你', l: '皱了别怪我', gap: 500, w: 3 },
      { r: '……行吧', l: '吐出来就是了', gap: 500, w: 1 },
    ];
    const pickWeighted = (arr) => {
      let r = Math.random() * arr.reduce((s, x) => s + (x.w || 1), 0);
      for (const x of arr) { r -= (x.w || 1); if (r < 0) return x; }
      return arr[arr.length - 1];
    };
    const napMs = (ms) => new Promise((res) => setTimeout(res, ms));
    let eatRun = 0;          // 每轮演出一个编号；撤回 / 取消时 +1，旧的 await 醒来发现对不上就收手
    let undoHit = null;      // 盖章期间盖在小票上的透明热区（canvas 在壁纸层，收不到点击）
    let spitOff = null;      // 「点鱼吐回来」监听的解除函数

    /** 鱼组件自己的 host（#dsh-wp-fish 里带 shadowRoot 的那个 div） */
    function fishInner() {
      const box = document.getElementById('dsh-wp-fish');
      if (!box) return null;
      for (const n of box.children) if (n.shadowRoot) return n;
      return null;
    }
    /** 鱼头（脸）在屏幕上的位置：每帧取，鱼巡游 / 换位置也跟得上。鱼没显示 → null */
    function fishMouth() {
      const inner = fishInner();
      if (!inner || inner.style.display === 'none') return null;
      const sh = inner.shadowRoot, f = sh && sh.querySelector('.fish');
      if (!f || !f.classList.contains('on') || f.classList.contains('out')) return null;
      const body = sh.querySelector('.body');
      const r = body && body.getBoundingClientRect();
      if (!r || r.width < 4) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height * 0.42 };
    }
    function clearUndoHit() {
      if (!undoHit) return;
      clearInterval(undoHit.t);
      undoHit.el.remove();
      undoHit = null;
    }
    function showUndoHit(gt, run) {
      clearUndoHit();
      const el = document.createElement('div');
      el.className = 'dsh-wp-todo-undo';
      el.title = '点一下：撤回最后一个勾';
      el.style.cssText = 'position:fixed;z-index:301;cursor:pointer;background:transparent;';
      const sync = () => {
        const r = gt.rect();
        if (!r) { el.style.display = 'none'; return; }
        Object.assign(el.style, { display: '', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      };
      sync();
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (run !== eatRun) return;
        eatRun += 1;
        clearUndoHit();
        gt.undoFinale();
        try { const f = fish; if (f && f.state === 'rest') f.anim('jig'); } catch { /* ignore */ }
      });
      document.body.appendChild(el);
      undoHit = { el, t: setInterval(sync, 250) };
    }
    function clearSpit() { if (spitOff) spitOff(); }
    function armSpit(gt, f) {
      clearSpit();
      const box = document.getElementById('dsh-wp-fish');
      if (!box) return;
      // 捕获阶段挂在外层容器上：比鱼自己的「戳一下」先拿到点击，拿到就不再往下传
      const onClick = async (e) => {
        if (gt.finale() !== 'eaten') { clearSpit(); return; }
        e.stopPropagation();
        e.preventDefault();
        clearSpit();
        try { f.anim('jig puff'); } catch { /* ignore */ }
        await napMs(180);
        const ok = await gt.spitFrom(fishMouth, { ms: 750, within: RECEIPT_SPIT_MS });
        if (ok) { try { f.say('caught', { line: pickWeighted(RECEIPT_SPIT) }); } catch { /* ignore */ } }
      };
      box.addEventListener('click', onClick, true);
      // 鱼身平时只有瘫着（.touch.blob）才收点击；它站起来说「嗝」时点不到 —— 这 30 秒里临时放开
      const sr = fishInner()?.shadowRoot;
      const st = document.createElement('style');
      st.textContent = '.fish .body{pointer-events:auto;cursor:pointer}';
      try { sr && sr.appendChild(st); } catch { /* ignore */ }
      const t = setTimeout(clearSpit, RECEIPT_SPIT_MS);
      spitOff = () => { box.removeEventListener('click', onClick, true); clearTimeout(t); st.remove(); spitOff = null; };
    }
    async function onTodoAllDone(gt) {
      const run = ++eatRun;
      clearSpit();
      const f = fishAllowed ? ensureFish() : null;
      // 盖章倒计时：窗口隐藏时暂停；回来时重新计时并把章上的圆环从头走。
      // 人不在就盖着章等他回来，勾完时不在 / 中途切走都不会偷跑。
      for (;;) {
        while (document.hidden) { await napMs(250); if (run !== eatRun) return; }
        if (gt.finale() !== 'stamp') return;
        try { gt.restamp && gt.restamp(); } catch { /* ignore */ }
        try { if (f && f.state === 'rest' && !f.staged) f.anim('up'); } catch { /* ignore */ }   // 抬眼看一下小票
        showUndoHit(gt, run);
        const t0 = Date.now();
        let interrupted = false;
        while (Date.now() - t0 < RECEIPT_STAMP_MS) {
          await napMs(100);
          if (run !== eatRun || gt.finale() !== 'stamp') { clearUndoHit(); return; }
          if (document.hidden) { interrupted = true; break; }
        }
        clearUndoHit();
        if (!interrupted) break;
      }
      clearUndoHit();
      if (run !== eatRun || gt.finale() !== 'stamp') return;        // 撤回了 / 又来了新待办
      while (document.hidden) { await napMs(250); if (run !== eatRun) return; }   // 马上要吃时人又不在：等回来
      if (gt.finale() !== 'stamp') return;
      const fishOk = () => !!f && todoEatOn() && !!fishMouth();
      if (!fishOk()) { await gt.eatTo(null); return; }              // 没有鱼：直接淡出
      // 正在拉鱼 / 正在说话：先等一等（最多 12 秒），等不到就照吃
      for (let i = 0; i < 40 && (segPhase === 'pulling' || f.staged || f.speaking); i += 1) {
        await napMs(300);
        if (run !== eatRun) return;
      }
      if (gt.finale() !== 'stamp') return;
      if (!fishOk()) { await gt.eatTo(null); return; }
      try { if (f.state !== 'rest') f.rest(); f.anim('up'); } catch { /* ignore */ }   // 巡游中就先叫回来
      const ok = await gt.eatTo(fishMouth, { ms: 950, onArrive: () => { try { f.anim('swell'); } catch { /* ignore */ } } });
      if (!ok || run !== eatRun) return;
      setTimeout(() => { try { f.say('burp', { line: pickWeighted(RECEIPT_ATE) }); } catch { /* ignore */ } }, 260);
      armSpit(gt, f);
    }

    // ── 灵感荧光字：鱼用发光手写字留在玻璃上的想法（/api/aquarium/ideas）──────────
    // 默认不显示：按住小票旁的荧光笔才亮出来，松开收回；看过一次金星（new）消失。
    const IDEAS_ON_KEY = 'dsh-aquarium:ideas-on';
    function ideasEnabled() { try { return localStorage.getItem(IDEAS_ON_KEY) !== '0'; } catch { return true; } }
    function ideasTheme() { return segSuffix === '-w' ? 'light' : 'dark'; }
    function syncIdeaBadge() {
      try {
        const list = Array.isArray(ideaItems) ? ideaItems : [];
        const hasNew = list.some((it) => it && !it.seen && !ideaRealized(it));
        glassTodo?.setIdeaBadge?.(list.length, hasNew);
      } catch { /* ignore */ }
    }
    function ideaTitleOf(it) {
      const t = String(it && (it.title || it.full || it.text) || '').replace(/\s+/g, ' ').trim();
      return [...(t || '')].slice(0, 8).join('');
    }
    function ideaRealized(it) { return !!(it && (it.realizedAt || it.done)); }
    /** 上玻璃的 5 条：置顶优先 → 没看过的新灵感 → 最近的补；新（未看过）加金星、已实现划线变淡 */
    function pickIdeaLines(items, max = 5) {
      const list = (items || []).filter((it) => it && ideaTitleOf(it));
      const byNew = [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const pinned = byNew.filter((it) => it.pinned === true);
      const unseen = byNew.filter((it) => it.pinned !== true && !it.seen && !ideaRealized(it));
      const rest = byNew.filter((it) => it.pinned !== true && !(unseen.includes(it)));
      const chosen = [...pinned, ...unseen, ...rest].slice(0, max);
      return chosen.map((it) => ({ it, cls: ideaRealized(it) ? 'done' : (it.seen ? 'line' : 'new') }));
    }
    let ideasHeld = false, ideasHeldAt = 0, ideasShownIds = [], penEl = null, penSyncT = 0, receiptHitEl = null;
    function updateIdeasLook() {
      if (!ideasEl) return;
      const st = ReceiptStyle.read();
      const p = st.params;
      const light = ideasTheme() === 'light';
      const rect = glassTodo && typeof glassTodo.rect === 'function' ? glassTodo.rect() : null;
      const W = window.innerWidth || 1280, H = window.innerHeight || 720;
      const rightEdge = (rect ? rect.left + rect.width : W - W * (p.right || 0) / 100) + (p.ideaX || 0);
      const top = (rect ? rect.top + rect.height : H * (p.top || 0) / 100) + (p.ideaGap || 0);
      ideasEl.style.right = Math.round(W - rightEdge) + 'px';
      ideasEl.style.left = 'auto';
      ideasEl.style.top = Math.round(top) + 'px';
      ideasEl.style.fontSize = (p.ideaSize || 18) + 'px';
      ideasEl.style.lineHeight = String(p.ideaLH || 1.6);
      ideasEl.style.color = light ? '#26356b' : '#f1f5ff';
      const k = p.ideaGlow == null ? 1 : p.ideaGlow;
      let shadow;
      if (light) {
        shadow = p.lightWhiteHalo
          ? `0 0 ${1.5 * k}px #fff, 0 0 ${4 * k}px rgba(255,255,255,.95), 0 0 ${10 * k}px rgba(111,146,220,.35)`
          : `0 0 ${4 * k}px rgba(111,146,220,.55)`;
      } else {
        shadow = k > 0.01
          ? `0 0 ${2 * k}px #a9c6f5, 0 0 ${6 * k}px #a9c6f5, 0 0 ${14 * k}px rgba(74,102,168,.95), 0 0 ${26 * k}px rgba(74,102,168,.6)`
          : 'none';
      }
      ideasEl.style.textShadow = shadow;
    }
    function renderIdeas(force = false) {
      if (!ideasEl) return;
      const showNow = ideasEnabled() && ideasHeld;
      const p = ReceiptStyle.read().params;
      const maxIdea = Math.max(1, Math.min(8, Math.round(p.ideaMax || 5)));
      const lines = showNow ? pickIdeaLines(ideaItems, maxIdea) : [];
      const th = ideasTheme();
      const key = th + '|' + (showNow ? '1' : '0') + '|' + lines.map((l) => `${l.it.id}:${l.cls}:${ideaTitleOf(l.it)}`).join('\n');
      if (!force && key === ideaKey) return;
      ideaKey = key;
      while (ideasEl.firstChild) ideasEl.removeChild(ideasEl.firstChild);
      ideasEl.className = 'aq-ideas ' + th;
      if (!lines.length) { ideasEl.classList.add('hide'); return; }
      ideasShownIds = lines.filter((l) => l.cls === 'new').map((l) => l.it.id);
      lines.forEach((l, i) => {
        const div = document.createElement('div');
        div.className = 'line ' + l.cls;
        div.style.setProperty('--i', String(i));
        div.textContent = ideaTitleOf(l.it);
        ideasEl.appendChild(div);
      });
      void ideasEl.offsetWidth;    // 让显隐动画从头播
      ideasEl.classList.add('show');
      updateIdeasLook();
    }
    async function refreshIdeas() {
      try {
        const res = await fetch('/api/aquarium/ideas', { cache: 'no-store' });
        if (!res.ok) return;
        const j = await res.json();
        if (!j || !j.ok) return;
        ideaItems = Array.isArray(j.items) ? j.items : [];
        syncIdeaBadge();
        renderIdeas();
        updatePenLook();
      } catch { /* 接口暂时不可用就等下一轮 */ }
    }
    /** 按住荧光笔时显示的未看过灵感：松开（且按了 ≥300ms）后标记 seen，金星下次消失 */
    async function markIdeasSeen(ids) {
      if (!Array.isArray(ids) || !ids.length) return;
      const set = new Set(ids);
      try {
        const r = await fetch('/api/aquarium/ideas', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'seen', ids }),
        });
        const j = await r.json();
        if (j && j.ok && Array.isArray(j.items)) ideaItems = j.items;
        else ideaItems = ideaItems.map((it) => (set.has(it.id) ? { ...it, seen: true } : it));
      } catch {
        ideaItems = ideaItems.map((it) => (set.has(it.id) ? { ...it, seen: true } : it));
      }
      syncIdeaBadge();
      renderIdeas(true);
      try { window.dispatchEvent(new Event('dsh-aquarium:ideas-changed')); } catch { /* ignore */ }
    }
    function pressIdeasHold(e) {
      try { if (e) { e.preventDefault(); e.stopPropagation(); } } catch { /* ignore */ }
      if (!ideasEnabled()) return;
      if (!ideasHeld) { ideasHeld = true; ideasHeldAt = performance.now(); }
      try { glassTodo?.setPenHeld?.(true); } catch { /* ignore */ }
      renderIdeas(true);
      updatePenLook();
    }
    function releaseIdeasHold() {
      if (!ideasHeld) return;
      const heldMs = performance.now() - ideasHeldAt;
      const ids = ideasShownIds.slice();
      ideasHeld = false;
      ideasShownIds = [];
      try { glassTodo?.setPenHeld?.(false); } catch { /* ignore */ }
      renderIdeas(true);
      updatePenLook();
      if (heldMs >= 300 && ids.length) void markIdeasSeen(ids);
    }
    function updatePenLook() { syncPenPos(); updateIdeasLook(); }
    function syncReceiptHit() {
      if (!receiptHitEl) return;
      const visibleLayer = !!layerEl && !layerEl.hidden;
      const r = glassTodo && typeof glassTodo.rect === 'function' ? glassTodo.rect() : null;
      const finNow = glassTodo && typeof glassTodo.finale === 'function' ? glassTodo.finale() : null;
      if (!visibleLayer || !r || finNow) { receiptHitEl.style.display = 'none'; return; }
      receiptHitEl.style.display = '';
      receiptHitEl.style.left = Math.round(r.left - 6) + 'px';
      receiptHitEl.style.top = Math.round(r.top - 18) + 'px';
      receiptHitEl.style.width = Math.round(r.width + 12) + 'px';
      receiptHitEl.style.height = Math.round(r.height + 24) + 'px';
    }
    function syncPenPos() {
      if (!penEl) return;
      const okLayer = ideasEnabled() && !!layerEl && !layerEl.hidden;
      const pl = glassTodo && typeof glassTodo.penPlacement === 'function' ? glassTodo.penPlacement() : null;
      if (!okLayer || !pl || !pl.visible) { penEl.style.display = 'none'; return; }
      penEl.style.display = '';
      penEl.style.left = pl.x + 'px';
      penEl.style.top = pl.y + 'px';
      penEl.style.transform = `rotate(${pl.rotDeg}deg) scale(${pl.scale}) translate(-11px,0)`;
    }
    function ensureIdeaTimers() {
      if (!penSyncT) penSyncT = setInterval(() => {
        try { syncPenPos(); updateIdeasLook(); syncReceiptHit(); } catch { /* ignore */ }
      }, 250);
      if (!ideaPoll) ideaPoll = setInterval(() => { if (!document.hidden) void refreshIdeas(); }, 5000);
    }
    function stopIdeaTimers() {
      if (penSyncT) { clearInterval(penSyncT); penSyncT = 0; }
      if (ideaPoll) { clearInterval(ideaPoll); ideaPoll = 0; }
    }
    /** 插件卸载/HMR：停轮询和笔的定时器、摘掉窗口级监听、移掉三个浮动 DOM */
    function stopIdeasRuntime() {
      try { releaseIdeasHold(); } catch { /* ignore */ }
      stopIdeaTimers();
      for (const off of ideaListenerOffs.splice(0)) { try { off(); } catch { /* ignore */ } }
      for (const off of penListenerOffs.splice(0)) { try { off(); } catch { /* ignore */ } }
      ideaBound = false; penBound = false;
      try { penEl?.remove?.(); } catch { /* ignore */ }
      try { receiptHitEl?.remove?.(); } catch { /* ignore */ }
      try { ideasEl?.remove?.(); } catch { /* ignore */ }
      penEl = null; receiptHitEl = null; ideasEl = null; ideaKey = '';
    }
    function ensurePen() {
      if (penEl && penEl.isConnected) return penEl;
      if (!document.body) return null;
      try {
        for (const old of document.querySelectorAll('#dsh-aquarium-pen')) old.remove();
        const el = document.createElement('div');
        el.id = 'dsh-aquarium-pen';
        el.setAttribute('aria-hidden', 'true');
        el.title = '按住看灵感，松开收回';
        el.style.cssText = 'position:fixed;z-index:302;left:0;top:0;width:22px;height:84px;transform-origin:0 0;pointer-events:auto;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;background:transparent;display:none;';
        document.body.appendChild(el);
        penEl = el;
        el.addEventListener('pointerdown', (e) => {
          pressIdeasHold(e);
          try { if (el.setPointerCapture && e.pointerId != null) el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        });
        el.addEventListener('pointerup', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch { /* ignore */ } releaseIdeasHold(); });
        el.addEventListener('pointercancel', () => releaseIdeasHold());
        el.addEventListener('lostpointercapture', () => releaseIdeasHold());
        if (!penBound) {
          penBound = true;
          try {
            const onUp = () => releaseIdeasHold();
            const onBlur = () => releaseIdeasHold();
            window.addEventListener('pointerup', onUp, true);
            window.addEventListener('blur', onBlur);
            penListenerOffs.push(() => window.removeEventListener('pointerup', onUp, true));
            penListenerOffs.push(() => window.removeEventListener('blur', onBlur));
          } catch { /* ignore */ }
        }
        ensureIdeaTimers();
        syncPenPos();
      } catch (e) {
        penEl = null;
        try { console.warn('[dsh-aquarium] 荧光笔没起来', e); } catch { /* ignore */ }
      }
      return penEl;
    }
    function ensureReceiptHit() {
      if (receiptHitEl && receiptHitEl.isConnected) return receiptHitEl;
      if (!document.body) return null;
      try {
        for (const old of document.querySelectorAll('#dsh-aquarium-receipt-hit')) old.remove();
        const el = document.createElement('div');
        el.id = 'dsh-aquarium-receipt-hit';
        el.setAttribute('aria-hidden', 'true');
        el.title = '点一下收起/展开小票';
        el.style.cssText = 'position:fixed;z-index:301;left:0;top:0;width:0;height:0;display:none;pointer-events:auto;cursor:pointer;background:transparent;touch-action:manipulation;';
        el.addEventListener('click', (e) => {
          try { e.preventDefault(); e.stopPropagation(); } catch { /* ignore */ }
          if (!glassTodo || typeof glassTodo.toggleCollapsed !== 'function') return;
          if (typeof glassTodo.finale === 'function' && glassTodo.finale()) return;
          glassTodo.toggleCollapsed();
          setTimeout(() => { try { syncPenPos(); updateIdeasLook(); syncReceiptHit(); } catch { /* ignore */ } }, 0);
        });
        document.body.appendChild(el);
        receiptHitEl = el;
      } catch (e) {
        receiptHitEl = null;
        try { console.warn('[dsh-aquarium] 小票点击区没起来', e); } catch { /* ignore */ }
      }
      return receiptHitEl;
    }
    function ensureIdeasLayer() {
      if (!layerEl) return null;
      if (ideasEl && ideasEl.isConnected) { renderIdeas(); updateIdeasLook(); ensureIdeaTimers(); return ideasEl; }
      try {
        for (const old of layerEl.querySelectorAll('.aq-ideas')) old.remove();
        const el = document.createElement('div');
        el.className = 'aq-ideas dark';
        el.setAttribute('aria-hidden', 'true');
        layerEl.appendChild(el);   // 放最后：盖在雾/小票之上，不被 scrim 压暗
        ideasEl = el; ideaKey = '';
        if (!ideaBound) {
          ideaBound = true;
          try {
            const onFocus = () => { void refreshIdeas(); };
            const onVis = () => { if (!document.hidden) void refreshIdeas(); else releaseIdeasHold(); };
            const onStorage = (e) => {
              if (!e) return;
              if (e.key === RECEIPT_STYLE_KEY) { renderIdeas(true); updateIdeasLook(); syncPenPos(); syncReceiptHit(); return; }
              if (e.key === IDEAS_ON_KEY || e.key === 'dsh-aquarium:ideas') void refreshIdeas();
            };
            const onIdeas = () => { void refreshIdeas(); };
            const onReceipt = () => { renderIdeas(true); updateIdeasLook(); syncPenPos(); syncReceiptHit(); };
            window.addEventListener('focus', onFocus);
            document.addEventListener('visibilitychange', onVis);
            window.addEventListener('storage', onStorage);
            window.addEventListener('dsh-aquarium:ideas', onIdeas);
            window.addEventListener('dsh-aquarium:receipt-style', onReceipt);
            ideaListenerOffs.push(() => window.removeEventListener('focus', onFocus));
            ideaListenerOffs.push(() => document.removeEventListener('visibilitychange', onVis));
            ideaListenerOffs.push(() => window.removeEventListener('storage', onStorage));
            ideaListenerOffs.push(() => window.removeEventListener('dsh-aquarium:ideas', onIdeas));
            ideaListenerOffs.push(() => window.removeEventListener('dsh-aquarium:receipt-style', onReceipt));
          } catch { /* ignore */ }
        }
        ensureIdeaTimers();
        ensurePen();
        ensureReceiptHit();
        syncIdeaBadge();
        void refreshIdeas();
        renderIdeas();
        updateIdeasLook();
        syncReceiptHit();
      } catch (e) {
        ideasEl = null;
        try { console.warn('[dsh-aquarium] 灵感荧光字没起来', e); } catch { /* ignore */ }
      }
      return ideasEl;
    }

    /** 用户输入 → 记时间；顺便处理「被撞见」 */
    function onNoteInput() {
      lastNoteInput = Date.now();
      markNoteWindow();
      if (!glassNote) return;
      if (segPhase === 'noting' && glassNote.state === 'writing') { pendingGasp = true; return; }
      if (segPhase === 'idle' && glassNote.state === 'posted') {
        if (glassNote.canGasp) playNoteGasp();
        else { try { glassNote.release(); } catch { /* ignore */ } }
      }
    }

    /** 爬虫的冷却只认页面内真实输入；窗口聚焦、切回不算 */
    function onCrawlInput() {
      if (document.hidden) return;
      lastCrawlInput = Date.now();
    }
    /** 真正会让 Q 版「被抓」的激活信号：点击/键盘/触摸；pointermove、wheel 不算 */
    function onCrawlActivate() {
      if (document.hidden) return;
      lastCrawlActivate = Date.now();
    }

    function bindNoteInput() {
      if (noteInputBound) return;
      noteInputBound = true;
      try {
        for (const ev of ['pointermove', 'pointerdown', 'keydown']) {
          addEventListener(ev, onNoteInput, { passive: true, capture: true });
        }
        addEventListener('storage', onNoteStorage);
        for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart']) {
          addEventListener(ev, onCrawlInput, { passive: true, capture: true });
        }
        for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
          addEventListener(ev, onCrawlActivate, { passive: true, capture: true });
        }
      } catch { /* ignore */ }
    }

    // ── 等你回来：离开太久，她游走，Q 版她在输入框后面绕圈爬 ─────────────────
    const CRAWL_AFTER = (() => {   // 睡着后多久没有点击/按键就开演（鼠标移动不算）；?crawl=8 调试用（秒）
      try {
        const q = Number(new URLSearchParams(location.search).get('crawl'));
        if (Number.isFinite(q) && q > 0) return q * 1000;
      } catch { /* ignore */ }
      return 10 * 60 * 1000;       // 默认 10 分钟（睡着本身要 5 分钟或 30 分钟）
    })();
    let crawler = null, crawlerHost = null, crawlerPoll = 0;
    let crawling = false, crawlerFrom = '', crawlStarted = false, crawlAfterWake = false;
    let crawlPreviewing = false;   // 设置页/调试预览：离场途中点鼠标不该当成“用户回来了”取消整场
    let pendingBigPreview = null;
    let bigReplayTimer = 0, bigReplayPoll = 0;
    let dex = null;   // 成就 · 鱼获图鉴（下面 S 定义之后创建）
    let crawlGuard = 0, crawlToken = 0, crawlAttempts = 0, crawlStarting = false, crawlStartedAt = 0;

    // 彩蛋「等你回来」的自动触发开关（默认开；localStorage 即时生效，刷新也在）。
    const CRAWL_ON_KEY = 'dsh-aquarium:idle-crawler-on';
    let crawlerAllowed = (() => {
      try { return localStorage.getItem(CRAWL_ON_KEY) !== '0'; } catch { return true; }
    })();
    function crawlerEnabled() { return crawlerAllowed; }
    function setCrawlerEnabled(on) {
      crawlerAllowed = !!on;
      try {
        if (crawlerAllowed) localStorage.removeItem(CRAWL_ON_KEY);
        else localStorage.setItem(CRAWL_ON_KEY, '0');
      } catch { /* ignore */ }
      if (!crawlerAllowed) { try { stopCrawler(); } catch { /* ignore */ } }
    }

    function ensureCrawler() {
      if (crawler) return crawler;
      try {
        if (!crawlerHost) {
          crawlerHost = document.createElement('div');
          crawlerHost.id = 'dsh-idle-crawler';
          crawlerHost.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:290;pointer-events:none;transform:none !important;zoom:1 !important;';
          document.body.appendChild(crawlerHost);
        }
        crawler = IdleCrawler({
          parent: crawlerHost,
          box: () => pickComposer(),
          assets: API + '/asset/idle-crawler/',
          onGone: onCrawlerGone,
          // 成就 · 鱼获图鉴：钓到什么、等了多久交给 dex 记；连续 30 次钓鱼没出大鱼，下一次必出一条代表作
          pity: 30,
          dry: () => (dex ? dex.getDry() : 0),
          onDry: (v) => { if (dex) dex.setDry(v); },
          onCatch: (i) => { if (dex) dex.onCatch(i); },
          onSession: (i) => { if (dex) dex.onSession(i); },
        });
        try { crawler.preload(); } catch { /* ignore */ }
        try { window.__crawler = crawler; } catch { /* ignore */ }
      } catch (e) {
        crawler = null;
        try { console.warn('[dsh-aquarium] idle-crawler 没起来', e); } catch { /* ignore */ }
      }
      return crawler;
    }

    function clearCrawlGuard() { if (crawlGuard) { clearTimeout(crawlGuard); crawlGuard = 0; } }

    /** 开演：睡着 → 醒来 → 游走（leave）→ 空场（empty）→ Q 版冒出来 */
    function startCrawlerFlow() {
      if (crawling || segPhase !== 'sleeping') return;
      crawling = true; crawlerFrom = 'sleeping'; crawlStarted = false; crawlAfterWake = true;
      wakeUp();
      if (segPhase !== 'waking') { crawling = false; crawlerFrom = ''; crawlAfterWake = false; }
    }

    /** finishWake 末尾调用：如果是为了爬虫醒的，别回 idle，接着离场 */
    function crawlAfterWakeGo() {
      if (!crawlAfterWake) return false;
      crawlAfterWake = false;
      segPhase = 'leaving'; segAt = Date.now();
      playSegment('leave', 650);
      return true;
    }

    /** leave 播完、切到空场之后：把 Q 版放出来（小胖鱼藏起来） */
    function startCrawlerNow() {
      const co = ensureCrawler();
      if (!co) { cancelCrawlEarly(); return; }
      if (co.state !== 'idle' && co.state !== 'gone') { crawlStarted = true; crawlStarting = false; crawlStartedAt = Date.now(); return; }
      crawlStarted = true;
      crawlAttempts = 0; crawlStarting = true; crawlStartedAt = Date.now();
      const token = ++crawlToken;
      try { fish?.hide(); } catch { /* ignore */ }
      // Q 版 start() 是异步的（等素材 / 输入框）。每 700ms 看一眼：
      // 还没起来就再 start 一次；连试 8 次（约 5.6s）仍起不来，收掉走回来视频，
      // 否则 segPhase 会永远停在 empty，后续预览、自动触发全部卡死。
      const attempt = () => {
        clearCrawlGuard();
        if (!crawling || !crawlStarted || token !== crawlToken) return;
        if (co.state !== 'idle' && co.state !== 'gone') { crawlStarting = false; return; }
        try { co.start(); } catch { /* ignore; 下一拍再试 */ }
        if (++crawlAttempts > 8) {
          try { console.warn('[dsh-aquarium] Q 版起不来，收掉回待机'); } catch { /* ignore */ }
          cancelCrawlEarly();
          return;
        }
        crawlGuard = setTimeout(() => {
          crawlGuard = 0;
          if (!crawling || !crawlStarted || token !== crawlToken) return;
          if (co.state === 'idle' || co.state === 'gone') attempt(); else crawlStarting = false;
        }, 700);
      };
      attempt();
    }

    /** 爬虫演完了（被抓 / 打字）：接回来视频（return），鱼归位 */
    function onCrawlerGone(why) {
      crawlToken++; clearCrawlGuard(); crawlStarting = false; pendingBigPreview = null; crawlPreviewing = false;
      if (dex) { dex.setPreview(false); if (why === 'caught' || why === 'typing') dex.toastSoon(); }   // 你回来了：有新成就就在“回来”视频之后弹
      if (!crawling) return;
      const was = crawlStarted;
      crawling = false; crawlStarted = false; crawlerFrom = ''; crawlAfterWake = false;
      try { ensureFish()?.rest(); } catch { /* ignore */ }
      if (was) {
        segPhase = 'returning'; segAt = Date.now();
        playSegment('return', 650);
        armBackLine();
      }
    }

    /** 还没开爬用户就回来了 / 切走页面 / 退出片段模式：收干净 */
    function stopCrawler() {
      crawlToken++; clearCrawlGuard(); crawlStarting = false; pendingBigPreview = null; crawlPreviewing = false;
      if (dex) dex.setPreview(false);
      if (!crawling && !crawlStarted) return;
      crawling = false; crawlStarted = false; crawlerFrom = ''; crawlAfterWake = false;
      try { crawler?.stop(); } catch { /* ignore */ }
      try { ensureFish()?.rest(); } catch { /* ignore */ }
    }

    /** 用户回来了，但爬虫还没冒出来（还在 wake/leave/empty 或 start 还在加载）：取消这次爬虫 */
    function cancelCrawlEarly() {
      crawlToken++; clearCrawlGuard(); crawlStarting = false; pendingBigPreview = null; crawlPreviewing = false;
      if (dex) dex.setPreview(false);
      crawling = false; crawlStarted = false; crawlAfterWake = false; crawlerFrom = '';
      try { crawler?.stop(); } catch { /* ignore */ }   // 取消还在 await 的 start()，别让它过后又冒出来
      try { ensureFish()?.rest(); } catch { /* ignore */ }
      if (segPhase === 'leaving' || segPhase === 'empty') {
        segPhase = 'returning'; segAt = Date.now();
        playSegment('return', 650);
        armBackLine();
      }
      // waking：finishWake 看到 crawlAfterWake=false 会正常回 idle
    }

    function crawlTick() {
      if (crawling) {
        // 兜底：流程还在，但分段已回到 idle/sleeping（比如 leave/empty 加载失败自动回 idle），
        // 或 Q 版已不在演；收掉，别让 crawling 永久挡住下一次触发。
        let cst = 'gone';
        try { cst = crawler?.state || 'gone'; } catch { /* ignore */ }
        if (crawlStarted && pendingBigPreview && cst && cst !== 'idle' && cst !== 'gone' && cst !== 'caught' && cst !== 'zip') {
          const kind = pendingBigPreview; pendingBigPreview = null;
          try { crawler?.bigNow?.(kind); } catch { /* ignore */ }
        }
        if ((segPhase === 'idle' || segPhase === 'sleeping') || (!crawlGuard && !crawlStarting && crawlStarted && (cst === 'idle' || cst === 'gone'))) {
          try { console.warn('[dsh-aquarium] 爬虫流程没收尾，强制收掉'); } catch { /* ignore */ }
          stopCrawler();
          return;
        }
        // 兜底：Q 版冒出来时正好在动（emerge / grace 期间），她自己的 onMove 会吞掉那一下。
        // 用 lastCrawlInput（包含 pointermove）补一刀：从她开始出场之后，只要检测到用户动作、
        // 而 Q 版还没进入被抓流程，就由这里直接 catch（不依赖 1.5s grace 和动画状态）。
        if (crawlStarted && cst && cst !== 'caught' && cst !== 'zip' && lastCrawlActivate > crawlStartedAt + 50) {
          try { crawler?.catch?.(); } catch { /* ignore */ }
        }
        return;
      }
      if (!crawlerAllowed) return;
      if (!current?.states || !segPoll || document.hidden) return;
      if (segPhase !== 'sleeping' || lastRunning) return;
      // 和睡觉同一条时钟：只有点击/按键/触摸重置，鼠标移动/滚轮不算
      if (Date.now() - lastActivateAt < CRAWL_AFTER) return;
      startCrawlerFlow();
    }

    /** 设置页预览 / 调试：睡着走正常线，待机直接走离场链；需要片段模式 */
    function showPreviewNotice(text) {
      try {
        const ID = 'dsh-aquarium-preview-notice';
        let el = document.getElementById(ID);
        if (!el) {
          el = document.createElement('div');
          el.id = ID; el.setAttribute('role', 'status');
          el.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483000;pointer-events:none;' +
            'padding:8px 14px;border-radius:999px;background:rgba(20,26,50,.92);color:#eef1ff;' +
            'font:600 13px/1.2 "PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;' +
            'box-shadow:0 6px 22px rgba(0,0,0,.35),0 0 0 1px rgba(255,214,120,.25) inset;transition:opacity .25s;';
          document.body.appendChild(el);
        }
        el.textContent = text || '预览中：请勿点击鼠标或使用键盘';
        el.style.opacity = '1';
        clearTimeout(el.__dshT);
        el.__dshT = setTimeout(() => {
          el.style.opacity = '0';
          el.__dshT = setTimeout(() => el.remove(), 300);
        }, 6000);
      } catch { /* ignore */ }
    }

    function previewCrawlerNow() {
      try {
        if (!current?.states || !segPoll || document.hidden) return false;
        // 预览按钮是明确要开演：如果状态机卡在 leave/empty/return 这类过渡里，先拉回待机再演；
        // 否则一次误触就会让“看Q版 / 看钓鱼”一直不响应，只能靠发消息走 leave 解套。
        if (!crawling && !lastRunning && (segPhase === 'leaving' || segPhase === 'empty' || segPhase === 'returning' || segPhase === 'waking')) {
          if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = 0; }
          if (wakeGuard) { clearTimeout(wakeGuard); wakeGuard = 0; }
          crawlPreviewing = true;
          segPhase = 'idle'; segAt = Date.now();
          playSegment('idle', 220); armSleep();
        }
        if (segPhase === 'sleeping') { crawlPreviewing = true; if (dex) dex.setPreview(true); showPreviewNotice(); startCrawlerFlow(); return true; }   // 设置页预览：这一轮不记成就
        if (segPhase === 'idle') {
          crawlPreviewing = true;
          if (dex) dex.setPreview(true);
          showPreviewNotice();
          crawling = true; crawlerFrom = segPhase; crawlStarted = false;
          disarmSleep(); segPhase = 'leaving'; segAt = Date.now();
          playSegment('leave', 650);
          return true;
        }
        return false;
      } catch { crawling = false; crawlStarted = false; crawlPreviewing = false; return false; }
    }

    /** 设置页预览 / 调试：直接跳到某条大鱼（跳过爬三圈）；Q 版没出场就走普通出场流程 */
    function previewBigNow(kind) {
      try {
        if (!current?.states || !segPoll || document.hidden) return false;
        let cst = 'gone';
        try { cst = crawler?.state || 'gone'; } catch { /* ignore */ }
        if (crawler && cst && cst !== 'idle' && cst !== 'gone' && cst !== 'caught' && cst !== 'zip') {
          pendingBigPreview = null;
          crawlPreviewing = true;
          if (dex) dex.setPreview(true);
          showPreviewNotice();
          try { crawler.bigNow?.(kind || 'big'); } catch { /* ignore */ }
          return true;
        }
        pendingBigPreview = kind || 'big';
        const ok = previewCrawlerNow();
        if (!ok) pendingBigPreview = null;
        return ok;
      } catch { pendingBigPreview = null; return false; }
    }

    /** 成就里的回放：计时放在宿主，设置页关掉 / 组件卸载也不会把回放取消 */
    function composerReadyForPreview() {
      try {
        const el = pickComposer();
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (!r || r.width < 24 || r.height < 12) return false;
        // 设置页 / 弹层还盖着输入框时先等它关掉，避免 Q 版在遮挡期间起错布局
        const top = typeof document.elementFromPoint === 'function'
          ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        if (top && top !== el && !el.contains(top) && !top.contains(el)) return false;
        return true;
      } catch { return false; }
    }
    function cancelBigReplay() {
      if (bigReplayTimer) { clearTimeout(bigReplayTimer); bigReplayTimer = 0; }
      if (bigReplayPoll) { clearInterval(bigReplayPoll); bigReplayPoll = 0; }
    }
    function scheduleBigPreview(kind, delay) {
      cancelBigReplay();
      const key = kind || 'big';
      let started = false;
      const tryStart = () => {
        if (started) return true;
        if (!current?.states || !segPoll || document.hidden) return false;
        if (!composerReadyForPreview()) return false;
        try {
          if (previewBigNow(key)) { started = true; cancelBigReplay(); return true; }
        } catch { /* ignore */ }
        return false;
      };
      const begin = () => {
        bigReplayTimer = 0;
        if (tryStart()) return;
        let waited = 0;
        bigReplayPoll = setInterval(() => {
          waited += 150;
          if (tryStart()) return;
          if (waited > 30000) cancelBigReplay();   // 等太久就放弃，别在暗处突然冒出来
        }, 150);
      };
      const ms = Math.max(0, Number(delay) || 0);
      if (ms > 0) bigReplayTimer = setTimeout(begin, ms);
      else begin();
    }

    // ── 打字偷看 ─────────────────────────────────────────────────────────────
    // 你在输入框里连续打字 >2s、草稿 >40 字 → 凑近（peek-in → peek-hold）。
    // 删到 <20 字 / 停手 8s / 关掉开关 → 退回去（peek-back）。
    // 发消息时交给 running 的 leave，不抢着播 peek-back。
    // 只认 [data-composer-input]；粘贴的字不算「敲出来的」，大段粘贴让小胖鱼说一句「这么长？」。
    const PEEK_ON_KEY = 'dsh-aquarium:typing-peek-on';
    const PEEK_START_LEN = 40;
    const PEEK_TEASE_RATE = 0.15;   // 自动触发时，捣乱占 15%（其余 85% 偷看）
    const PEEK_STOP_LEN = 20;
    const PEEK_TYPE_IDLE = 8000;
    const PEEK_PASTE_SAY_CD = 60 * 1000;
    let peekAllowed = (() => { try { return localStorage.getItem(PEEK_ON_KEY) !== '0'; } catch { return true; } })();
    let peekReady = null;
    let peekProbing = false;
    let peekTeaseReady = false;   // 第二套：狗尾巴草捣乱（tease-hold 或 tease-in/loop/out）
    let lastPeekWasTease = null;  // 自动触发时轮流来，避免连续好几次都是偷看
    let peekTeaseInReady = false, peekTeaseLoopReady = false, peekTeaseOutReady = false;
    let peekTease = false;        // 本次是偷看还是捣乱
    let peekStopPending = false;  // 捣乱抬起途中要退：等抬起播完再退，别跳姿势
    let peekStage = '';
    let peekInputBound = false;
    let peekComposing = false;
    let peekCompEndAt = 0;
    let peekPastedUntil = 0;
    let peekLastTypeAt = 0;
    let peekTypingSince = 0;
    let peekTypedChars = 0;
    let peekPrevLen = 0;
    let peekSentAt = 0;
    let peekForced = false;
    let peekAutoBackTimer = 0;
    let lastPeekPasteSay = 0;
    let peekBeforeInputAt = 0;   // DSH 0.4 的 Lexical 编辑器会取消 beforeinput 自行应用文字，可能不再派发 input

    function peekEnabled() { return peekAllowed; }
    function clearPeekTimer() { if (peekAutoBackTimer) { clearTimeout(peekAutoBackTimer); peekAutoBackTimer = 0; } }
    function resetPeekTyping() {
      peekComposing = false; peekCompEndAt = 0; peekPastedUntil = 0;
      peekLastTypeAt = 0; peekTypingSince = 0; peekTypedChars = 0; peekSentAt = 0;
    }
    function abortPeek() {
      clearPeekTimer(); peekForced = false; peekTease = false; peekStopPending = false; peekStage = '';
      resetPeekTyping();
    }
    function setPeekEnabled(on) {
      peekAllowed = !!on;
      try {
        if (peekAllowed) localStorage.removeItem(PEEK_ON_KEY);
        else localStorage.setItem(PEEK_ON_KEY, '0');
      } catch { /* ignore */ }
      if (!peekAllowed) {
        try {
          if (segPhase === 'peeking') stopPeek();
          else if (segPhase !== 'peeking-out') abortPeek();
        } catch { /* ignore */ }
      } else {
        try { peekPrevLen = peekLen(document.querySelector('[data-composer-input]')); } catch { /* ignore */ }
        resetPeekTyping();
      }
    }

    async function probePeek(force) {
      if (peekReady !== null && !force) return peekReady;
      if (peekProbing) return false;
      const suffix = segSuffix;
      peekProbing = true;
      try {
        const rs = await Promise.all(['peek-in', 'peek-hold', 'peek-back', 'tease-hold', 'tease-in', 'tease-loop', 'tease-out'].map((n) => fetch(`${API}/segment/${n}${suffix}`, { method: 'HEAD' })));
        if (suffix === segSuffix) {
          peekReady = rs.slice(0, 3).every((r) => r.ok);
          peekTeaseInReady = !!rs[4]?.ok;
          peekTeaseLoopReady = !!rs[5]?.ok;
          peekTeaseOutReady = !!rs[6]?.ok;
          // 优先用 tease-in → tease-loop（循环）→ tease-out；缺一段就回退到整段 tease-hold
          peekTeaseReady = !!rs[3]?.ok || (peekTeaseInReady && peekTeaseLoopReady && peekTeaseOutReady);
        }
      } catch {
        if (suffix === segSuffix) peekReady = false;
      } finally { peekProbing = false; }
      return peekReady === true;
    }

    // ── 打扰预算 ──────────────────────────────────────────────────────────────
    // 会凑到你面前来的四种：偷看、捣乱、举手机提醒、玻璃留言。每小时有上限，同一种一小时最多一次。
    // 不算在内：开屏、她自己玩手机 / 偷吃 / 哈欠 / 钓鱼、你点的预览、任务状态小票。
    // 记在 localStorage，几个窗口共用一份；刷新也不会清零。
    const NUDGE_KEY = 'dsh-aquarium:nudge-log', NUDGE_HOUR = 60 * 60 * 1000;
    const NUDGE_CAP = { quiet: 0, company: 2, lively: 4 };
    function nudgeLog() {
      const now = Date.now();
      try { const a = JSON.parse(localStorage.getItem(NUDGE_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => Array.isArray(x) && x[1] <= now && now - x[1] < NUDGE_HOUR) : []; } catch { return []; }
    }
    function nudgeCap() {
      let l = ''; try { l = globalThis.__dshAquariumHouse?.levelOf?.() || ''; } catch { /* ignore */ }
      return NUDGE_CAP[l] ?? 2;   // 自己调过的搭配按「陪伴」算
    }
    function nudgeOk(kind) {
      if (document.querySelector('.aq')) return false;   // 设置页开着时不来
      const log = nudgeLog();
      return log.length < nudgeCap() && !log.some((x) => x[0] === kind);
    }
    function nudgeSpend(kind) {
      try { localStorage.setItem(NUDGE_KEY, JSON.stringify([...nudgeLog(), [kind, Date.now()]])); } catch { /* ignore */ }
    }

    function startPeek(force, mode) {
      if (!current?.states || !segPoll || document.hidden) return false;
      if (segPhase !== 'idle' || lastRunning) return false;
      if (!force && (!peekAllowed || !peekReady)) return false;
      if (mode === 'tease' && !peekTeaseReady) return false;
      const mayPeek = !!force || nudgeOk('peek'), mayTease = !!force || (peekTeaseReady && nudgeOk('tease'));
      if (!mayPeek && !mayTease) return false;
      disarmSleep();
      clearPeekTimer();
      peekForced = !!force;
      // 自动触发：独立按 PEEK_TEASE_RATE（15%）随机抽；其余走偷看。
      // 预览默认偷看，也可明确指定捣乱
      let nextTease = false;
      if (peekTeaseReady) {
        if (mode === 'tease') nextTease = true;
        else if (mode === 'peek') nextTease = false;
        else if (!force) nextTease = mayTease && (!mayPeek || Math.random() < PEEK_TEASE_RATE);
        if (!force) lastPeekWasTease = nextTease;
      }
      if (!force) nudgeSpend(nextTease ? 'tease' : 'peek');
      peekTease = nextTease;
      peekStopPending = false;
      peekStage = 'in';
      segPhase = 'peeking';
      segAt = Date.now();
      playSegment('peek-in', 500);
      return true;
    }

    function stopPeek() {
      clearPeekTimer(); peekForced = false;
      if (segPhase !== 'peeking') return false;
      if (peekStopPending) return true;
      const fullTease = peekTease && peekTeaseInReady && peekTeaseLoopReady && peekTeaseOutReady;
      if (fullTease && peekStage === 'tease-in') { peekStopPending = true; return true; }   // 抬起还没播完，等播完再退回
      const wasStage = peekStage;
      peekStage = 'out';
      segPhase = 'peeking-out';
      segAt = Date.now();
      // 捣乱已经到中段（草在手里）时，先播收回 tease-out，再在 ended 里接 peek-back
      if (fullTease && wasStage !== 'in') playSegment('tease-out', 500);
      else playSegment('peek-back', 500);
      return true;
    }

    /** 输入框文字。只读当前 DOM，不落盘、不上传。 */
    function readComposerText(el) {
      if (!el) return '';
      let t = '';
      try { t = el.innerText || ''; } catch { /* ignore */ }
      if (!t) { try { t = el.textContent || ''; } catch { /* ignore */ } }
      return String(t).replace(/[\u200B\uFEFF]/g, '').replace(/\u00A0/g, ' ');
    }
    function peekLen(el) {
      return Array.from(readComposerText(el).replace(/\s+/g, '')).length;
    }
    function composerElFrom(e) {
      try {
        const t = e && e.target;
        if (t && typeof t.closest === 'function') {
          const c = t.closest('[data-composer-input]');
          if (c) return c;
        }
      } catch { /* ignore */ }
      try {
        const a = document.activeElement;
        if (a && typeof a.closest === 'function') return a.closest('[data-composer-input]');
      } catch { /* ignore */ }
      return null;
    }
    function syncPeekLen(el) {
      const len = peekLen(el);
      peekPrevLen = len;
      if (len === 0) { peekTypedChars = 0; peekTypingSince = 0; peekLastTypeAt = 0; }
    }
    function peekCountEdit(el) {
      const now = Date.now();
      const len = peekLen(el);
      if (len === 0) {
        if (peekPrevLen > 0 && (segPhase === 'peeking' || segPhase === 'peeking-out')) peekSentAt = now;
        peekPrevLen = 0; peekTypedChars = 0; peekTypingSince = 0; peekLastTypeAt = 0;
        return;
      }
      const delta = len - peekPrevLen;
      if (!peekLastTypeAt || now - peekLastTypeAt > 2200) peekTypingSince = now;
      peekLastTypeAt = now;
      if (delta > 0) peekTypedChars += delta;
      peekPrevLen = len;
    }
    function onPeekCompStart(e) {
      if (!composerElFrom(e)) return;
      peekComposing = true;
    }
    function onPeekCompEnd(e) {
      const el = composerElFrom(e); if (!el) return;
      peekComposing = false; peekCompEndAt = Date.now();
      setTimeout(() => { try { if (el.isConnected) peekCountEdit(el); } catch { /* ignore */ } }, 0);
    }
    function onPeekInput(e) {
      const el = composerElFrom(e); if (!el) return;
      if (peekComposing || e.isComposing) return;
      if (Date.now() - peekCompEndAt < 250) return;   // compositionend 那一拍统一算
      if (Date.now() - peekBeforeInputAt < 80) return; // beforeinput 那条路已经排了延迟计数，别重复算
      const it = String(e.inputType || '');
      if (Date.now() < peekPastedUntil || /paste|drop/i.test(it)) { syncPeekLen(el); return; }
      peekCountEdit(el);
    }
    function onPeekBeforeInput(e) {
      const el = composerElFrom(e); if (!el) return;
      if (peekComposing || e.isComposing) return;
      if (Date.now() - peekCompEndAt < 250) return;
      const it = String(e.inputType || '');
      const pasted = Date.now() < peekPastedUntil || /paste|drop/i.test(it);
      peekBeforeInputAt = Date.now();
      // beforeinput 时 DOM 还是旧文字；等编辑器应用完这一拍再读长度，delta 才算得出来。
      setTimeout(() => {
        try { if (el.isConnected) { if (pasted) syncPeekLen(el); else peekCountEdit(el); } } catch { /* ignore */ }
      }, 0);
    }
    function onPeekPaste(e) {
      const el = composerElFrom(e); if (!el) return;
      peekPastedUntil = Date.now() + 800;
      setTimeout(() => {
        try {
          if (!el.isConnected) return;
          const len = peekLen(el);
          const text = readComposerText(el);
          peekPrevLen = len;
          if ((len >= 200 || (text.match(/\n/g) || []).length >= 8) && Date.now() - lastPeekPasteSay > PEEK_PASTE_SAY_CD) {
            lastPeekPasteSay = Date.now();
            if ((segPhase === 'idle' || segPhase === 'peeking') && current?.states && !lastRunning) fishSay('peekPaste', true);
          }
        } catch { /* ignore */ }
      }, 50);
    }
    function onPeekKey(e) {
      const el = composerElFrom(e); if (!el) return;
      if (e.key !== 'Enter') return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      if (segPhase === 'peeking' || segPhase === 'peeking-out') peekSentAt = Date.now();
    }
    function bindPeekInput() {
      if (peekInputBound) return;
      peekInputBound = true;
      try {
        document.addEventListener('compositionstart', onPeekCompStart, true);
        document.addEventListener('compositionend', onPeekCompEnd, true);
        document.addEventListener('beforeinput', onPeekBeforeInput, true);
        document.addEventListener('input', onPeekInput, true);
        document.addEventListener('paste', onPeekPaste, true);
        document.addEventListener('keydown', onPeekKey, true);
      } catch { /* ignore */ }
    }

    function previewPeekNow(mode) {
      return (async () => {
        try {
          if (!current?.states || !segPoll || document.hidden) return false;
          if (segPhase !== 'idle' || lastRunning) return false;
          if (!(await probePeek(true))) return false;
          if (segPhase !== 'idle' || lastRunning || !current?.states || !segPoll) return false;
          if (!startPeek(true, mode)) return false;
          showPreviewNotice();
          clearPeekTimer();
          peekAutoBackTimer = setTimeout(() => {
            peekAutoBackTimer = 0;
            peekForced = false;
            stopPeek();
          }, 12000);
          return true;
        } catch { peekForced = false; return false; }
      })();
    }

    function peekTick() {
      if (!current?.states || !segPoll) {
        if (segPhase === 'peeking' || segPhase === 'peeking-out') abortPeek();
        return;
      }
      const now = Date.now();
      if (peekSentAt && now - peekSentAt >= 1500) peekSentAt = 0;
      const el = (() => { try { return document.querySelector('[data-composer-input]'); } catch { return null; } })();
      const len = el ? peekLen(el) : 0;
      if (segPhase === 'peeking') {
        if (peekForced) return;
        if (!peekAllowed) { stopPeek(); return; }
        if (document.hidden) return;
        if (peekSentAt && now - peekSentAt < 1500) return;   // running 马上接手 leave
        if (peekComposing) return;
        if (len < PEEK_STOP_LEN || !peekLastTypeAt || now - peekLastTypeAt > PEEK_TYPE_IDLE) { stopPeek(); return; }
        return;
      }
      if (segPhase !== 'idle' || lastRunning || !peekAllowed || peekForced) return;
      if (document.hidden || peekComposing) return;
      if (peekSentAt && now - peekSentAt < 1500) return;
      if (!el || len <= PEEK_START_LEN) return;
      if (peekTypedChars < PEEK_START_LEN) return;
      if (!peekTypingSince || now - peekTypingSince < 2000) return;
      if (!peekLastTypeAt || now - peekLastTypeAt > 2200) return;
      if (peekReady !== true) { void probePeek(); return; }
      startPeek(false);
    }

    // ── 复制代码泡泡 ─────────────────────────────────────────────────────────
    // 在助手回复的代码块上点复制按钮，或选中代码复制：小胖鱼按冷却说一句。
    // 只认 assistant-step / turn-process 里的 .md-code-block，用户消息、侧栏、设置页不算。
    // 气泡在说话 / 藏起来 / 睡着时跳过，不打断；当天第 5 次复制触发一次特别台词。
    const COPY_CODE_CD = 180 * 1000;
    const COPY_CODE_STAT = 'dsh-aquarium:copy-code';
    let copyCodeBound = false;
    let lastCopyCodeAt = 0;

    function copyCodeStat() {
      const d = new Date();
      const day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      let s = null;
      try { s = JSON.parse(localStorage.getItem(COPY_CODE_STAT) || 'null'); } catch { s = null; }
      if (!s || typeof s !== 'object' || s.day !== day) s = { day, n: 0, fifth: false, at: 0 };
      s.n = Number.isFinite(Number(s.n)) ? Number(s.n) : 0;
      s.at = Number.isFinite(Number(s.at)) ? Number(s.at) : 0;
      s.fifth = !!s.fifth;
      return s;
    }
    function saveCopyCodeStat(s) { try { localStorage.setItem(COPY_CODE_STAT, JSON.stringify(s)); } catch { /* ignore */ } }
    function copyCodeBlockAt(el) {
      if (!el || typeof el.closest !== 'function') return null;
      try {
        if (el.closest('[data-composer-card], [data-composer-input]')) return null;
        const flow = el.closest('[data-chat-flow-kind]');
        if (!flow) return null;
        const kind = flow.getAttribute('data-chat-flow-kind');
        if (kind !== 'assistant-step' && kind !== 'turn-process') return null;
        const block = el.closest('.md-code-block') || el.closest('[data-code-wrap]');
        return block && block.querySelector('pre') ? block : null;
      } catch { return null; }
    }
    function copyCodeText(block) {
      if (!block) return '';
      try { const pre = block.querySelector('pre'); return String((pre && pre.textContent) || block.textContent || ''); } catch { return ''; }
    }
    function copyCodeFromNode(node) {
      if (!node) return null;
      const el = node.nodeType === 1 ? node : node.parentElement;
      return el ? copyCodeBlockAt(el) : null;
    }
    function doCopyCode(block, text) {
      const now = Date.now();
      if (now - lastCopyCodeAt < 300) return;   // 复制按钮 + copy 事件可能为同一次复制各来一遍
      lastCopyCodeAt = now;
      if (!current?.states || document.hidden) return;
      const f = fish;
      if (!f || f.speaking || f.state !== 'rest') return;
      const stat = copyCodeStat();
      stat.n += 1;
      const lines = (text.match(/\n/g) || []).length;
      const big = text.length >= 800 || lines >= 20;
      let kind = big ? 'copyBig' : 'copyCode';
      let scripted = false, speak = true;
      if (!stat.fifth && stat.n >= 5) {
        stat.fifth = true; kind = 'copyFifth'; scripted = true;
      } else if (now - (stat.at || 0) < COPY_CODE_CD) {
        speak = false;
      }
      if (speak) {
        if (fishSay(kind, scripted)) stat.at = now;
      }
      saveCopyCodeStat(stat);
    }
    function onCopyCodeClick(e) {
      try {
        const t = e && e.target;
        if (!t || typeof t.closest !== 'function') return;
        const btn = t.closest('button');
        if (!btn || !btn.closest('[data-code-block-banner]')) return;
        const block = copyCodeBlockAt(btn);
        if (!block) return;
        doCopyCode(block, copyCodeText(block));
      } catch { /* ignore */ }
    }
    function onCopyCodeSelection() {
      try {
        const sel = window.getSelection?.();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);
        let block = copyCodeFromNode(range.commonAncestorContainer);
        if (!block) {
          const a = copyCodeFromNode(sel.anchorNode), b = copyCodeFromNode(sel.focusNode);
          if (a && a === b) block = a;
        }
        if (!block) return;
        const text = String(sel.toString() || '');
        if (!text.trim()) return;
        doCopyCode(block, text);
      } catch { /* ignore */ }
    }
    function bindCopyCode() {
      if (copyCodeBound) return;
      copyCodeBound = true;
      try {
        window.__dshAquariumCopy = { click: onCopyCodeClick, copy: onCopyCodeSelection };
        if (window.__dshAquariumCopyBound) return;   // HMR 重载只换回调，不重复挂监听
        window.__dshAquariumCopyBound = true;
        document.addEventListener('click', (e) => { try { window.__dshAquariumCopy?.click?.(e); } catch { /* ignore */ } }, true);
        document.addEventListener('copy', () => { try { window.__dshAquariumCopy?.copy?.(); } catch { /* ignore */ } }, true);
      } catch { /* ignore */ }
    }

    /** 等太久无聊：独立于玻璃留言，空闲 90–210s 后按 25% 掷一次；只演 bored-b（玩头发）。 */
    async function probeBored() {
      if (boredReady !== null) return boredReady;
      if (boredProbing) return false;
      const suffix = segSuffix;
      boredProbing = true;
      try {
        const r = await fetch(`${API}/segment/bored-b${suffix}`, { method: 'HEAD' });
        if (suffix === segSuffix) boredReady = !!r.ok;
      } catch {
        if (suffix === segSuffix) boredReady = false;
      } finally { boredProbing = false; }
      return boredReady === true;
    }

    function boredTick(idleMs) {
      if (!segPoll || segPhase !== 'idle' || lastRunning) return;
      if (!current?.states || document.hidden) return;
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return;   // 正在写字/字还没散时不插队
      if (!noteIsLastWindow()) return;
      if (boredReady === null) { void probeBored(); return; }
      if (!boredReady) return;
      if (idleMs < 1000) { boredAt = -1; boredRolled = false; return; }
      if (boredAt < 0) boredAt = BORED_IDLE_MIN + Math.random() * (BORED_IDLE_MAX - BORED_IDLE_MIN);
      if (idleMs < boredAt) return;
      boredAt = idleMs + BORED_IDLE_MIN + Math.random() * (BORED_IDLE_MAX - BORED_IDLE_MIN);
      boredRolled = true;
      if (Math.random() >= BORED_CHANCE) return;
      startBored();
    }

    function startBored(which) {
      if (segPhase !== 'idle' || lastRunning || !boredReady) return false;
      if (glassNote && glassNote.state === 'posted') { try { glassNote.release(); } catch { /* ignore */ } }
      const pick = 'bored-b';
      disarmSleep();
      segPhase = 'bored'; segAt = Date.now();
      const v = playSegment(pick, 450);
      if (!v) { segPhase = 'idle'; armSleep(); return false; }
      return true;
    }

    function finishBored() {
      if (segPhase !== 'bored') return;
      segPhase = 'idle'; segAt = Date.now();
      playSegment('idle', 300);
      armSleep();
    }

    /** 饭点前后：11:30–13:00、17:30–19:00（本地时间） */
    function snackMealBoost() {
      try {
        const d = new Date();
        const m = d.getHours() * 60 + d.getMinutes();
        return ((m >= 690 && m < 780) || (m >= 1050 && m < 1140)) ? SNACK_MEAL_MULT : 1;
      } catch { return 1; }
    }

    async function probeSnack() {
      if (snackReady !== null) return snackReady;
      if (snackProbing) return false;
      const suffix = segSuffix;
      snackProbing = true;
      try {
        const r = await fetch(`${API}/segment/snack${suffix}`, { method: 'HEAD' });
        if (suffix === segSuffix) snackReady = !!r.ok;
      } catch {
        if (suffix === segSuffix) snackReady = false;
      } finally { snackProbing = false; }
      return snackReady === true;
    }

    function snackTick(idleMs) {
      if (!segPoll || segPhase !== 'idle' || lastRunning) return;
      if (!current?.states || document.hidden) return;
      // 字已经留在玻璃上（posted）不再阻塞吃饭团；开吃时把字慢慢淡掉即可
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return;
      if (!noteIsLastWindow()) return;
      if (snackReady === null) { void probeSnack(); return; }
      if (!snackReady) return;
      if (idleMs < 1000) { snackAt = -1; snackRolled = false; return; }
      if (snackAt < 0) snackAt = SNACK_IDLE_MIN + Math.random() * (SNACK_IDLE_MAX - SNACK_IDLE_MIN);
      if (idleMs < snackAt) return;
      // 每轮没中 / 吃完后再排下一轮（原来是每段闲置只掷一次，待机久了反而什么都不出）
      snackAt = idleMs + SNACK_IDLE_MIN + Math.random() * (SNACK_IDLE_MAX - SNACK_IDLE_MIN);
      snackRolled = true;
      snackMisses += 1;
      // 第一轮按概率，第二轮必中：只要连续待机不超过 3 分钟，至少会看到一次吃饭团
      if (snackMisses < 2 && Math.random() >= Math.min(1, SNACK_CHANCE * snackMealBoost())) return;
      snackMisses = 0;
      startSnack();
    }

    function startSnack() {
      if (segPhase !== 'idle' || lastRunning || !snackReady) return false;
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return false;
      if (glassNote && glassNote.state === 'posted') { try { glassNote.release(); } catch { /* ignore */ } }
      if (snackLineTimer) { clearTimeout(snackLineTimer); snackLineTimer = 0; }
      disarmSleep();
      segPhase = 'snacking'; segAt = Date.now();
      const v = playSegment('snack', 450);
      if (!v) { segPhase = 'idle'; armSleep(); return false; }
      snackLineTimer = setTimeout(() => {
        snackLineTimer = 0;
        if (segPhase !== 'snacking') return;
        try { ensureFish()?.say('caught', { line: { r: '……我刚刚', l: '什么也没吃', w: 1 } }); } catch { /* ignore */ }
      }, SNACK_LINE_MS);
      return true;
    }

    function finishSnack() {
      if (segPhase !== 'snacking') return;
      if (snackLineTimer) { clearTimeout(snackLineTimer); snackLineTimer = 0; }
      segPhase = 'idle'; segAt = Date.now();
      playSegment('idle', 300);
      armSleep();
    }

    // ── 待机小剧本：看书 / 玩掌机 ──────────────────────────────────────────
    async function probeStory() {
      if (storyReady !== null) return storyReady;
      if (storyProbing) return false;
      const suffix = segSuffix;
      storyProbing = true;
      try {
        const names = [];
        for (const def of Object.values(STORY_DEFS)) names.push(def.enter, def.loop, def.exit, ...(def.react ? [def.react] : []));
        const rs = await Promise.all([...new Set(names)].map((n) => fetch(`${API}/segment/${n}${suffix}`, { method: 'HEAD' })));
        if (suffix === segSuffix) storyReady = rs.every((r) => r.ok);
      } catch {
        if (suffix === segSuffix) storyReady = false;
      } finally { storyProbing = false; }
      return storyReady === true;
    }

    function pickStoryKind() {
      if (!storyBag.length) {
        const bag = ['book', 'game'];
        for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
        storyBag = bag;
      }
      return storyBag.pop();
    }

    function storyTick(idleMs) {
      if (!segPoll || segPhase !== 'idle' || lastRunning) return;
      if (!current?.states || document.hidden) return;
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return;
      if (!noteIsLastWindow()) return;
      if (phoneWait || phoneState || pendingPhoneShow) return;
      if (storyReady === null) { void probeStory(); return; }
      if (!storyReady) return;
      if (idleMs < 1000) { storyAt = -1; storyMisses = 0; return; }
      if (storyAt < 0) storyAt = STORY_IDLE_MIN + Math.random() * (STORY_IDLE_MAX - STORY_IDLE_MIN);
      if (idleMs < storyAt) return;
      storyAt = idleMs + STORY_IDLE_MIN + Math.random() * (STORY_IDLE_MAX - STORY_IDLE_MIN);
      storyMisses += 1;
      // 第一轮 18%，第二轮必中（和偷吃/手机同套路），连续待机不会永远轮不到
      if (storyMisses < 2 && Math.random() >= STORY_CHANCE) return;
      storyMisses = 0;
      startStory(pickStoryKind());
    }

    function startStory(kind, force = false) {
      if (!current?.states || !segPoll || document.hidden) return false;
      if (segPhase !== 'idle' || lastRunning || !storyReady) return false;
      if (!force && (phoneWait || phoneState || pendingPhoneShow)) return false;
      if (!force && glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return false;
      const key = STORY_DEFS[kind] ? kind : 'book';
      const def = STORY_DEFS[key];
      if (glassNote && glassNote.state === 'posted') { try { glassNote.release(); } catch { /* ignore */ } }
      disarmSleep();
      const startedAt = Date.now();
      const targetMs = def.minMs + Math.random() * (def.maxMs - def.minMs);
      segPhase = 'story-playing'; segAt = startedAt;
      storyActivity = { kind: key, def, stage: 'enter', startedAt, until: startedAt + targetMs, loopsDone: 0, reactDone: !def.react, stop: false, preview: !!force, loopEl: null, loopHandler: null, loopLast: 0 };
      if (!playSegment(def.enter, 450)) { finishStory(); return false; }
      return true;
    }

    function detachStoryLoop(p) {
      if (!p) return;
      if (p.loopEl && p.loopHandler) { try { p.loopEl.removeEventListener('timeupdate', p.loopHandler); } catch { /* ignore */ } }
      p.loopEl = null; p.loopHandler = null; p.loopLast = 0;
    }

    /** 一段循环播完（native loop 的 currentTime 回到开头）：按时间决定插小反馈还是收场。 */
    function storyOnLoopWrap(p) {
      const def = p.def;
      p.loopsDone += 1;
      const stopNow = Date.now() >= p.until - STORY_EXIT_MARGIN_MS;
      if (def.feedbackEvery && !p.reactDone && p.loopsDone % def.feedbackEvery === 0 && !stopNow) {
        p.reactDone = true;
        p.stage = 'react';
        detachStoryLoop(p);
        if (!playSegment(def.react, 300)) finishStory();
        return;
      }
      if (stopNow) { detachStoryLoop(p); playStoryExit(); }
    }

    /** 用 video 自己的 loop 连续循环（不再每个循环重新载入视频、冻在最后一帧等淡入淡出）。 */
    function playStoryLoop(p) {
      const def = p.def;
      detachStoryLoop(p);
      p.stage = 'loop';
      p.loopLast = 0;
      const v = playSegment(def.loop, 300);
      if (!v) { finishStory(); return; }
      p.loopEl = v;
      const onTime = () => {
        if (storyActivity !== p || p.stage !== 'loop' || p.loopEl !== v) return;
        let t = 0;
        try { t = Number(v.currentTime) || 0; } catch { t = 0; }
        // 回到开头：一循环完成（从 4~5s 跳回 0 附近）
        if (p.loopLast > 0.5 && t + 0.5 < p.loopLast) {
          p.loopLast = t;
          storyOnLoopWrap(p);
          return;
        }
        p.loopLast = t;
      };
      p.loopHandler = onTime;
      try { v.addEventListener('timeupdate', onTime); } catch { /* ignore */ }
    }

    function playStoryExit() {
      const p = storyActivity;
      if (!p || p.stage === 'exit') return;
      detachStoryLoop(p);
      p.stage = 'exit';
      if (!playSegment(p.def.exit, 320)) finishStory();
    }

    /** 用户回来 / 开始干活：在 loop/react 里直接接 exit；enter 播完再按 stop 接 exit。 */
    function stopStory() {
      const p = storyActivity;
      if (!p || p.stage === 'exit') return;
      p.stop = true;
      if (p.stage === 'loop' || p.stage === 'react') playStoryExit();
    }

    function onStoryEnded(endedName) {
      const p = storyActivity;
      if (!p) { finishStory(); return; }
      const def = p.def;
      if (p.stage === 'enter') {
        if (endedName && endedName !== def.enter) return;
        if (p.stop) { playStoryExit(); return; }
        playStoryLoop(p);
        return;
      }
      if (p.stage === 'loop') {
        // 理论上 book-loop / game-loop 是 loop=true 不会 ended；留作某些浏览器不循环时的兜底
        if (endedName && endedName !== def.loop) return;
        if (p.stop) { playStoryExit(); return; }
        detachStoryLoop(p);
        storyOnLoopWrap(p);
        return;
      }
      if (p.stage === 'react') {
        if (endedName && endedName !== def.react) return;
        if (p.stop) { playStoryExit(); return; }
        p.reactDone = false;   // 下一次攒够 feedbackEvery 圈再插反馈
        playStoryLoop(p);
        return;
      }
      if (p.stage === 'exit') {
        if (endedName && endedName !== def.exit) return;
        finishStory();
      }
    }

    function finishStory() {
      detachStoryLoop(storyActivity);
      storyActivity = null;
      storyAt = -1; storyMisses = 0;   // 演完后重新排下一轮待机小剧本
      if (segPhase !== 'story-playing') return;
      segPhase = 'idle'; segAt = Date.now();
      playSegment('idle', 300);
      armSleep();
    }

    /** 主动便签：按早安/白天/深夜三档，待机 45 秒以上由她自己举手机说一句；每档每天最多一次，间隔 1 小时。 */
    function phoneProactiveTick(idleMs) {
      if (!phoneProactiveOn() || idleMs < PHONE_PROACTIVE_IDLE_MS) return false;
      if (!segPoll || segPhase !== 'idle' || lastRunning || document.hidden) return false;
      if (!current?.states || !noteIsLastWindow()) return false;
      if (phoneWait || phoneState || pendingPhoneShow || phoneActivity) return false;
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return false;
      if (phoneReady === null) { void probePhone(); return false; }
      if (!phoneReady || !phoneCanStart()) return false;
      const slot = phoneProactiveSlot(); if (!slot) return false;
      const st = phoneProactiveData();
      if (st.slots && st.slots[slot.id] === slot.day) return false;
      if (st.last && Date.now() - Number(st.last) < PHONE_PROACTIVE_GAP_MS) return false;
      if (!nudgeOk('remind')) return false;
      const note = phoneProactivePick(slot.id); if (!note) return false;
      const ok = phoneSchedule({ kind: 'note', route: 'face', spec: { title: note.title, text: note.text } });
      if (!ok) return false;
      nudgeSpend('remind');
      st.last = Date.now(); st.lastText = note.text; st.slots = Object.assign({}, st.slots, { [slot.id]: slot.day });
      phoneProactiveSave(st);
      return true;
    }

    function phoneIdleTick(idleMs) {
      if (lsRead(PHONE_IDLE_ON_KEY) === '0') return;   // 「安静」档 / 单独关掉：不自己拿手机
      if (!segPoll || segPhase !== 'idle' || lastRunning) return;
      if (!current?.states || document.hidden) return;
      if (glassNote && glassNote.state !== 'none' && glassNote.state !== 'posted') return;
      if (!noteIsLastWindow()) return;
      if (phoneSetReady === null) { void probePhoneSet(); return; }
      if (!phoneSetReady) return;
      if (idleMs < 1000) { phoneIdleAt = -1; phoneIdleMisses = 0; return; }
      if (phoneIdleAt < 0) phoneIdleAt = idleMs + PHONE_IDLE_MIN + Math.random() * (PHONE_IDLE_MAX - PHONE_IDLE_MIN);
      if (idleMs < phoneIdleAt) return;
      phoneIdleAt = idleMs + PHONE_IDLE_MIN + Math.random() * (PHONE_IDLE_MAX - PHONE_IDLE_MIN);
      phoneIdleMisses += 1;
      // 第一轮 15%，第二轮必中：连续待机最多 ~3 分钟一定会拿一次手机
      if (phoneIdleMisses < 2 && Math.random() >= PHONE_IDLE_CHANCE) return;
      phoneIdleMisses = 0;
      // 盘面块：共用拿手机节奏；交易时段独立掷 20% 看盘，其余走 10 个日常剧本的等概率袋。
      // 非交易时段一定走日常池；红绿脸只在 market 剧本里由 phoneMoodMaybe 触发。
      const sid = phoneMarketOpen() && Math.random() < PHONE_MARKET_CHANCE ? 'market' : undefined;
      try { startPhonePlaying(sid); } catch { /* ignore */ }
    }

    function noteTick() {
      // 待机彩蛋和睡觉共用同一个「你多久没真的动手」时钟（点击/按键/触摸才重置；
      // 鼠标移动、滚轮不算）。以前这里用 lastNoteInput，鼠标一动就清零，彩蛋永远不触发，
      // 而睡觉计时却照走 → 看起来像睡觉改完以后手机/吃饭团都没了。
      const idleMs = Math.max(0, Date.now() - lastActivateAt);
      try { phoneProactiveTick(idleMs); } catch { /* ignore */ }
      try { phoneIdleTick(idleMs); } catch { /* ignore */ }
      try { snackTick(idleMs); } catch { /* ignore */ }
      try { storyTick(idleMs); } catch { /* ignore */ }
      try { boredTick(idleMs); } catch { /* ignore */ }
      if (!segPoll || segPhase !== 'idle' || lastRunning) return;
      if (!current?.states || document.hidden) return;   // 素材在不在交给 probeNote（按 segSuffix 探），浅色版一放上去就自动生效
      if (!glassNote || !noteReady) return;
      if (!noteIsLastWindow()) return;                 // 不是你最后操作的窗口，这一轮不写
      // 手机由 phoneIdleTick 独立排期；这里只管玻璃留言（字已经留在玻璃上时不再写第二张）
      if (glassNote.state !== 'none') return;
      if (!nudgeOk('note')) return;
      let want = false;
      try { want = glassNote.wantsToWrite(idleMs); } catch { want = false; }
      if (want) noteWriteWithLock(want);
    }

    /** 多窗口互斥：同一个锁只让一个窗口写字。写完（或失败）就释放 */
    let noteWriteDone = null, noteWriteResolve = null;
    function noteWriteWithLock(kind = 'ilu') {
      const run = () => {
        try { startNoteWrite(kind); } catch { /* ignore */ }
        return noteWriteDone || undefined;
      };
      try {
        if (navigator.locks && navigator.locks.request) {
          void navigator.locks.request('dsh-aquarium:glass-note', { ifAvailable: true }, (lock) => {
            if (!lock) return undefined;   // 别的窗口正在写
            return run();
          });
        } else run();
      } catch { run(); }
    }

    function startNoteWrite(kind = 'ilu', opts = {}) {
      if (!glassNote || segPhase !== 'idle' || noteReady === false) return;   // 当前主题的素材没有 -> 别播，免得 404 卡住
      const k = kind === 'fish' ? 'fish' : 'ilu';
      if (k === 'fish' ? !noteFishReady : !noteIluReady) return;
      segPhase = 'noting'; segAt = Date.now();
      disarmSleep();
      noteWriteDone = new Promise((res) => { noteWriteResolve = res; });
      const seg = glassNote.segmentOf ? glassNote.segmentOf(k) : (k === 'fish' ? 'note-write-fish' : 'note-write');
      const v = playSegment(seg, 650);
      if (!v) { segPhase = 'idle'; return; }
      if (!opts.preview) nudgeSpend('note');
      try { glassNote.startWrite(v, k); } catch { /* ignore */ }
      // 真正的 ILU 触发（待机时自己写）才算成就；设置页预览 / 调试桥传 preview 不算
      if (k === 'ilu' && !opts.preview) { try { dex?.recordIlu?.(); } catch { /* ignore */ } }
      let done = false, guardT = 0;
      // 收尾只做一次；超时 / 报错也要收，否则 segPhase 卡在 noting、状态机整个冻住（壁纸就不动了）
      const finish = (ok) => {
        if (done) return; done = true;
        if (guardT) { clearTimeout(guardT); guardT = 0; }
        // 已经被别的片段顶掉：只把留言状态清掉，别去改 segPhase、也别再播 idle
        if (segPhase !== 'noting') { try { glassNote?.clear?.(); } catch { /* ignore */ } return; }
        try { ok ? glassNote?.writeEnded?.() : glassNote?.clear?.(); } catch { /* ignore */ }
        try { noteWriteResolve?.(); } catch { /* ignore */ }
        segPhase = 'idle'; segAt = Date.now();
        // 要接着演「啊」时**不要**先插 idle：playSegment 的淡入收尾会把上一块 video 的 src 摘掉，
        // 而 note-gasp 刚好复用它 → 视频被掐断、ended 永远不来（表现就是「后半段没播」）。
        if (noteSeenElsewhere) {   // 字写在你这扇窗，但你人在别的窗口：当作“你回来了，没在看这里”
          noteSeenElsewhere = false;
          try { glassNote?.release?.(); } catch { /* ignore */ }
          try { noteWriteResolve?.(); } catch { /* ignore */ }
          return;
        }
        if (ok && pendingGasp) {
          pendingGasp = false;
          if (glassNote?.canGasp) { playNoteGasp(); return; }
          // 小鱼被撞见：不演“啊”，字慢慢散；鱼在 fadeHalf 时接它的否认台词
          try { glassNote?.release?.(); } catch { /* ignore */ }
          playSegment('idle', 300); armSleep();
          return;
        }
        playSegment('idle', 300); armSleep();
      };
      v.addEventListener('ended', () => finish(true), { once: true });
      v.addEventListener('error', () => finish(false), { once: true });
      guardT = setTimeout(() => {
        try { console.warn('[dsh-aquarium] note-write 没收尾（没播起来/卡住），强制回 idle'); } catch { /* ignore */ }
        finish(false);
      }, 14000);
    }

    function playNoteGasp() {
      if (!glassNote || noteReady === false || !glassNote.canGasp) return;
      if (segPhase !== 'idle') { if (glassNote.state === 'writing') pendingGasp = true; return; }
      segPhase = 'noting'; segAt = Date.now();
      disarmSleep();
      const v = playSegment('note-gasp', 450);
      if (!v) { segPhase = 'idle'; return; }
      try { glassNote.startGasp(v); } catch { /* ignore */ }
      let done = false, guardT = 0;
      const finish = (ok) => {
        if (done) return; done = true;
        if (guardT) { clearTimeout(guardT); guardT = 0; }
        if (segPhase !== 'noting') { try { glassNote?.clear?.(); } catch { /* ignore */ } return; }
        try { ok ? glassNote?.gaspEnded?.() : glassNote?.clear?.(); } catch { /* ignore */ }
        segPhase = 'idle'; segAt = Date.now();
        playSegment('idle', 300); armSleep();
      };
      v.addEventListener('ended', () => finish(true), { once: true });
      v.addEventListener('error', () => finish(false), { once: true });
      guardT = setTimeout(() => {
        try { console.warn('[dsh-aquarium] note-gasp 没收尾，强制回 idle'); } catch { /* ignore */ }
        finish(false);
      }, 9000);
    }

    /** 有挂起的拉鱼台词、而且她正好回到 idle 了 → 演。每 400ms 的轮询里调用。 */
    function tryPendingPull() {
      if (!pendingPull) return;
      if (segPhase !== 'idle' || lastRunning) return;
      // 她必须已经瘫回去（state === 'rest'）才能被搬去指尖底下：
      // 刚说完 back 时 state 是 'back'，stage() 会直接返回 false（这就是"按钮能演、真触发不能"的原因）。
      const st = fish?.state;
      if (st && st !== 'rest') return;   // 还没瘫好，下一轮再试
      const name = pendingPull;
      pendingPull = null;
      // 被说胖：拉鱼视频里她一直在笑，跟「不胖！是蓬松」打架。
      // 生气版视频（鼓腮扭头）做好之前，只让鱼自己气鼓鼓地胀起来（照常走 fat 的频率规则）。
      if (reacts(name)) { fishSay(name); return; }
      void pullSay(name);
    }

    async function pollActivity() {
      if (document.hidden) return;   // 隐藏时不轮询活动状态
      try {
        const j = await fetchJson(API + '/activity');
        const running = !!(j && j.running);
        const wasRunning = lastRunning;
        lastRunning = running;
        // 回复刚结束：先喂饱腹度，再走后面的 back 台词（跨档台词要顶替「好了，久等了」）
        if (wasRunning && !running) void pollContext();
        const elapsed = Date.now() - segAt;
        // 爬虫在演时已经开跑（用户发了消息）：收掉爬虫，走正常的离开流程
        if (running && crawling) stopCrawler();
        // 打字偷看遇到 agent 开跑：收掉偷看，下面会走正常的 leave
        if (running && (segPhase === 'peeking' || segPhase === 'peeking-out')) abortPeek();
        // 保险：noting 卡住（素材没播起来 / ended 没来）超过 20 秒，强制回 idle，别把整个状态机冻住
        if (segPhase === 'noting' && elapsed > 20000) {
          try { glassNote?.clear?.(); } catch { /* ignore */ }
          try { console.warn('[dsh-aquarium] noting 超时，强制回 idle'); } catch { /* ignore */ }
          segPhase = 'idle'; segAt = Date.now();
          playSegment('idle', 260); armSleep();
        }
        if (segPhase === 'story-playing' && elapsed > 240000) {
          try { console.warn('[dsh-aquarium] story 超时，强制回 idle'); } catch { /* ignore */ }
          finishStory();
        }
        // 睡着的时候有活干了：先把她叫醒，醒了再决定走不走
        if (running && segPhase === 'sleeping') { stopCrawler(); wakeUp(); }
        // 看手机时来了长任务：播完当前片段接 phone-exit，回待机后再走正常 leave。
        if (running && segPhase === 'phone-playing') {
          phoneStopForTask();
        } else if (running && segPhase === 'story-playing') {
          stopStory();
        } else if (running && segPhase === 'phoning') {
          if (phoneState) phoneState.stop = true;
          hidePhoneHint();
        } else if (running && segPhase !== 'leaving' && segPhase !== 'empty' && segPhase !== 'sleeping' && segPhase !== 'waking' && segPhase !== 'pouting' && segPhase !== 'noting' && segPhase !== 'phoning' && segPhase !== 'phone-playing' && segPhase !== 'story-playing') {
          disarmSleep();
          if (backWatcher) { cancelAnimationFrame(backWatcher); backWatcher = 0; }
          if (leaveTimer) clearTimeout(leaveTimer);
          segPhase = 'leaving';
          segAt = Date.now();
          // 回复刚开始：趁这 0.4s 缓冲读一下用户刚说的话（被说胖要先「哼」再走）
          const kindP = !wasRunning ? freshUserKind() : Promise.resolve(null);
          // 先给 0.4s 缓冲：这么快就回完的话，她根本不用动
          leaveTimer = setTimeout(() => {
            leaveTimer = 0;
            void kindP.then(async (kind) => {
              if (segPhase !== 'leaving') {
                if (reacts(kind)) pendingPull = kind;   // 秒回、她没动：回到待机后让鱼补一句
                return;
              }
              if (isTease(kind) && await tryPout(kind)) return;   // 被逗了、有生气片段：先哼，播完 finishPout() 再转身
              if (kind === 'scolded' && await canLeaveSad()) {      // 被骂了、有委屈片段：委屈地转身去干活
                if (segPhase !== 'leaving') return;
                playSegment('leave-sad', 450);
                fishSay('scolded');
                return;
              }
              if (segPhase !== 'leaving') return;
              playSegment('leave', 650);
              fishSay(reacts(kind) ? kind : 'leave');          // 没片段 / 被骂：鱼先气鼓鼓（或委屈一下），不说「先去干活啦」
            });
          }, 400);
        } else if (!running && !crawling && (segPhase === 'leaving' || segPhase === 'empty')) {   // 爬虫那条线由 onCrawlerGone 决定什么时候回来
          if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = 0; }
          if (elapsed < 3000) { segPhase = 'idle'; segAt = Date.now(); playSegment('idle', 220); fishSay('back'); armSleep(); }
          else {
            segPhase = 'returning'; segAt = Date.now();
            const special = toss?.didPerform?.() && returnPaperReady;   // 演过翻资料，而且有特别版片段
            playSegment(special ? 'return-paper' : 'return', 650);
            armBackLine();
          }
        }
        // 兜底：前视频明明已经有画面、在播，透明度却卡在 0（老切换清理没作废时会把两层都弄黑）
        if (!document.hidden) {
          const fv = frontVideo();
          if (fv && fv.readyState >= 2 && fv.style.opacity === '0' && elapsed > 2000) {
            fv.style.opacity = String(current?.opacity ?? 1);
            if (fv.paused) fv.play().catch(() => {});
          }
        }
        tryPendingPull();   // 回到 idle 且有挂起的台词 → 演拉鱼
        tryPendingPhoneShow();   // 看手机没转过来的「给你看」回待机后补播
        tryPendingFishSay();     // 助手让小胖鱼单独带的话
        peekTick();
      } catch { /* 轮询失败不影响壁纸 */ }
    }

    /** 当前壁纸条目是不是浅色版：优先看 name/desc；旧状态里 name 可能被丢成 UUID，再按自带图库 id/sha 兜底 */
    function wallpaperItemLight(item) {
      try {
        const text = [item && item.name, item && item.desc].filter(Boolean).join(' ');
        if (/白底|浅色|透明|亮色/.test(text)) return true;
        if (/深色|黑底|暗色/.test(text)) return false;
        const idtext = String((item && item.id) || '') + ' ' + String((item && item.file) || '');
        if (idtext.includes('bb380d3c4f2349909a4c354eccf79258')) return true;
        if (idtext.includes('95f0b72b2f684d3a849551f014534b94')) return false;
        const sha = String((item && item.sha256) || '').toLowerCase();
        if (sha === 'd843ab25a6ba0e33a52c606e3623d435ebf49dfa95976a8983ff40af5136622e') return true;
        if (sha === '94bbe5b5fa644901be69e2655753291ad4312f3fb53161235e26dfc301ff4b7e') return false;
      } catch { /* ignore */ }
      return false;
    }
    function applyState(state) {
      current = state || { ...DEFAULTS };
      ensureLayer();
      pruneDuplicateLayers();
      const active = current.activeId && (current.items || []).some((it) => it.id === current.activeId);
      if (!current.enabled || !active) {
        if (segPoll) stopSegments();   // 关掉壁纸/没有选中图时把手机、轮询、输入框还原都收干净
        layerEl.hidden = true;
        setChrome(false);
        return;
      }
      layerEl.hidden = false;
      startFullnessPoll();   // 不等片段模式：普通图库模式下也让她知道肚子几成饱
      if (current.states) {
        const activeItemForSeg = (current.items || []).find((it) => it.id === current.activeId);
        const nextSuffix = wallpaperItemLight(activeItemForSeg) ? '-w' : '';
        if (segPoll && nextSuffix !== segSuffix) stopSegments();
        if (nextSuffix !== segSuffix) {
          pullReady = null; poutReady = null; sadReady = null; returnPaperReady = null; noteReady = null; noteIluReady = false; noteFishReady = false; peekReady = null; boredReady = null; boredAt = -1; boredRolled = false; snackReady = null; snackAt = -1; snackRolled = false; storyReady = null; storyAt = -1; storyMisses = 0; storyActivity = null; storyBag = [];
          phoneReady = null; phoneSetReady = null; phoneSeq = 0; phonePrimed = false; phoneSession = '';
          try { phonePS?.destroy?.(); } catch { /* ignore */ }
          phonePS = null;
          phoneMoodDestroy();
          try {
            glassNote?.clear?.();   // 换主题：直接清掉当前这层字
            glassNote?.setConfig?.({ ...noteThemeConfig(nextSuffix), chance: noteChance(), maxChance: Math.max(0.5, noteChance()) });   // 雾 / 水痕 / 水汽颜色跟着换
          } catch { /* ignore */ }
          try { glassTodo?.setLight?.(nextSuffix === '-w'); } catch { /* ignore */ }   // 待办小票纸色跟着主题换
        }
        segSuffix = nextSuffix;
        try { renderIdeas(); } catch { /* ignore */ }   // 灵感荧光字跟着深/浅主题换配色
        // 浅色版：垫底和视频的底色换成极淡的冷灰蓝，和素材背景一致（#F3F6FA）。
        // 交叉溶解、加载空档时露的都是这个色，不会再闪一下黑。
        applyLayerTint(nextSuffix === '-w', current.dim);
        ensureToss();   // 只有片段模式才有"离开 / 回来"可言，图库模式不建这一层
        void probeReturnPaper();   // 「演过翻资料之后回来」的特别版，探一次就缓存
        ensureGlassNote();
        ensureGlassTodo();
        ensureIdeasLayer();
        void probeNote();
        if (!segPoll) {
          segPhase = 'idle';
          segAt = Date.now();
          if (!segEndedBound) {
            for (const v of bothVideos()) v.addEventListener('ended', onSegEnded);
            segEndedBound = true;
          }
          frontEl = videoEl;
          ensureBack().style.opacity = '0';
          playSegment('idle', 0);
          segPoll = setInterval(pollActivity, 400);
          if (!phonePoll) phonePoll = setInterval(pollPhone, 500);
          void probePhone();
          void probePhoneSet();
          void ensurePhoneUI();
          if (!crawlerPoll) crawlerPoll = setInterval(crawlTick, 1000);
          bindActivity();
          void probeSleep();
          bindPeekInput();
          void probePeek();
          bindCopyCode();
          bindNoteInput();
          if (!notePoll) notePoll = setInterval(noteTick, 1000);
          armSplashHandoff();
          // 新版气泡自带 rest：建出来就瘫在右下角打盹；被 hide 过再打开时要 rest 回来
          ensureFish()?.rest();
          segFallbackReason = '';
          segRetryAttempt = 0;
          scheduleSegRetry();
        }
        const fvNow = shownVideo();
        for (const v of bothVideos()) {
          v.style.objectFit = current.fit === 'contain' ? 'contain' : 'cover';
          v.style.filter = current.blur > 0 ? 'blur(' + current.blur + 'px)' : 'none';
          v.style.opacity = v === fvNow ? String(current.opacity ?? 1) : '0';
        }
        scrimEl.style.opacity = String(scrimOpacityFor(nextSuffix === '-w', current.dim));
        if (chromeOn) applyChrome();   // 遮罩强度也驱动外壳透明度
        setTossVideo(current);
        if (current.chrome !== false && frontVideo().readyState >= 3 && !frontVideo().paused) setChrome(true);
        else if (current.chrome === false) setChrome(false);
        return;
      }
      if (segPoll) stopSegments();
      const activeItem = (current.items || []).find((it) => it.id === current.activeId);
      const stamp = activeItem?.sha256 ? activeItem.sha256.slice(0, 10) : String(activeItem?.size ?? 3);
      const src = `${API}/media/${current.activeId}?v=${stamp}`;
      // 用 id 判断而不是比对 src 字符串：换了条目就一定重新 load()，
      // 免得某些状态下 src 属性相同（相对/绝对）导致不肯换源。
      if (videoEl.dataset.wallpaperId !== current.activeId) {
        videoEl.dataset.wallpaperId = current.activeId;
        videoEl.setAttribute('src', src);
        videoEl.load();
        videoEl.play().catch(() => {});
      }
      videoEl.style.opacity = String(current.opacity ?? 1);
      videoEl.style.objectFit = current.fit === 'contain' ? 'contain' : 'cover';
      videoEl.style.filter = current.blur > 0 ? `blur(${current.blur}px)` : 'none';
      scrimEl.style.opacity = String(scrimOpacityFor(wallpaperItemLight(activeItem), current.dim));
      applyLayerTint(wallpaperItemLight(activeItem), current.dim);
      if (chromeOn) applyChrome();
      setTossVideo(current);
      if (Number.isFinite(current.rate) && current.rate > 0) videoEl.playbackRate = current.rate;
      if (videoEl.paused) videoEl.play().catch(() => {});
      // 正在播就直接透明；否则等 playing 事件再透明。
      if (current.chrome !== false && videoEl.readyState >= 3 && !videoEl.paused) setChrome(true);
      else if (current.chrome === false) setChrome(false);
    }

    async function fetchJson(url, init) {
      const res = await fetch(url, { ...init, headers: { accept: 'application/json', ...(init?.headers || {}) } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) throw new Error((data?.rejected || []).join('；') || `HTTP ${res.status}`);
      return data;
    }

    let bootRetry = 0;

    async function refreshLayer() {
      try {
        const data = await fetchJson(`${API}/state`);
        bootRetry = 0;
        applyState(data.state);
      } catch {
        // 刚启动时宿主的 /api/wallpaper 路由或鉴权可能还没就绪，退避重试
        if (bootRetry < 20) {
          bootRetry += 1;
          const wait = Math.min(3000, 400 + bootRetry * 400);
          setTimeout(() => { void refreshLayer(); }, wait);
        }
      }
    }

    function notifyChanged() {
      window.dispatchEvent(new CustomEvent(EVENT));
    }

    // ── 设置页 ────────────────────────────────────────────────────────────────
    const S = {
      page: { display: 'flex', flexDirection: 'column', gap: '18px', color: 'inherit' },
      head: { display: 'flex', flexDirection: 'column', gap: '6px' },
      title: { margin: 0, fontSize: '20px', lineHeight: '28px', fontWeight: 600 },
      sub: { margin: 0, fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-secondary, #5b6068)' },
      card: {
        display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px 16px',
        border: '1px solid color-mix(in srgb, currentColor 13%, transparent)',
        borderRadius: '13px', background: 'color-mix(in srgb, currentColor 4%, transparent)',
      },
      row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' },
      label: { fontSize: '14px', fontWeight: 500 },
      hint: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary, #5b6068)' },
      button: {
        // minHeight 而不是 height：字多时按钮长高，不再从边框里溢出来
        minHeight: '34px', maxWidth: '100%', padding: '6px 12px', borderRadius: '9px', cursor: 'pointer',
        border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
        background: 'color-mix(in srgb, currentColor 6%, transparent)',
        color: 'inherit', font: 'inherit', fontSize: '13px', lineHeight: '1.4',
      },
      primary: { background: '#4D6BFE', color: '#fff', border: '1px solid #4D6BFE' },
      danger: { color: 'var(--dsw-alias-state-error-primary, #d6453d)' },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '12px' },
      item: {
        display: 'flex', flexDirection: 'column', gap: '8px', padding: '8px',
        borderRadius: '10px', border: '1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.12))',
        background: 'var(--dsw-alias-bg-layer-2, rgba(0,0,0,.04))',
      },
      itemActive: { borderColor: '#4D6BFE', boxShadow: '0 0 0 1px #4D6BFE inset' },
      thumb: { width: '100%', height: '104px', objectFit: 'cover', borderRadius: '7px', background: '#05060a', display: 'block' },
      name: { fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      meta: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary, #5b6068)' },
      range: { width: '100%', accentColor: '#4D6BFE' },
      input: {
        flex: 'none', width: '160px', height: '32px', padding: '0 10px', borderRadius: '9px', boxSizing: 'border-box',
        border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
        background: 'color-mix(in srgb, currentColor 6%, transparent)', color: 'inherit', font: 'inherit', fontSize: '13px',
      },
      note: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary, #5b6068)' },
      bad: { color: 'var(--dsw-alias-state-error-primary, #d6453d)' },
      overlay: {
        position: 'fixed', inset: 0, zIndex: 9999, display: 'grid', placeItems: 'center',
        background: 'rgba(0,0,0,.45)', color: '#fff', fontSize: '15px', letterSpacing: '.02em',
        pointerEvents: 'none',
      },
    };

    // ── 限时鱼（按本地日期出现的常驻大鱼变体）──────────────────────────────
    const SEASONAL_FISH = {
      xmas: { name: '圣诞袜鱼', sub: 'Merry Fishmas', window: '12 月 24–25 日', from: [12, 24], to: [12, 25],
        desc: '圣诞夜才会游过玻璃的袜子鱼，袜子里装的是小鱼干。', hint: '12 月 24–25 日限时出现' },
      r1: { name: 'R1 纪念鱼', sub: 'DeepSeek-R1 · 发布纪念', window: '1 月 18–22 日', from: [1, 18], to: [1, 22],
        desc: 'R1 发布纪念日前后才会游过来的纪念鱼；脑子冒烟，但会推理。', hint: '1 月 18–22 日限时出现' },
      newyear: { name: '跨年鱼', sub: 'Happy New Year · 12/31–1/2', window: '12 月 31 日–1 月 2 日', from: [12, 31], to: [1, 2],
        desc: '跨年那几晚才游来的鱼，尾巴上挂着倒计时。', hint: '12 月 31 日–1 月 2 日限时出现' },
      valentine: { name: '巧克力鱼', sub: 'Valentine · 2/13–15', window: '2 月 13–15 日', from: [2, 13], to: [2, 15],
        desc: '情人节前后出现的甜鱼，身上带着巧克力色的斑。', hint: '2 月 13–15 日限时出现' },
      aprilfool: { name: '整蛊鱼', sub: 'April Fools · 4/1–2', window: '4 月 1–2 日', from: [4, 1], to: [4, 2],
        desc: '愚人节限定的鱼。看起来像假的，其实也是真的。', hint: '4 月 1–2 日限时出现' },
      halloween: { name: '南瓜灯鱼', sub: 'Halloween · 10/31–11/1', window: '10 月 31 日–11 月 1 日', from: [10, 31], to: [11, 1],
        desc: '万圣夜才会出现的南瓜灯鱼，肚子里点着小蜡烛。', hint: '10 月 31 日–11 月 1 日限时出现' },
    };
    const LIMITED_ORDER = ['xmas', 'newyear', 'r1', 'valentine', 'aprilfool', 'halloween'];
    function seasonalActive(kind, when) {
      const f = SEASONAL_FISH[kind]; if (!f) return false;
      const d = when || new Date(), md = (d.getMonth() + 1) * 100 + d.getDate();
      const a = f.from[0] * 100 + f.from[1], b = f.to[0] * 100 + f.to[1];
      return a <= b ? md >= a && md <= b : md >= a || md <= b;
    }
    function activeSeasonalKind(when) {
      for (const k of LIMITED_ORDER) if (seasonalActive(k, when)) return k;
      return null;
    }

    /* ── 成就 · 鱼获图鉴（aquarium-dex）──────────────────────────────────────
     * 记录“等你回来”里钓到的鱼、她等了你多久、你回来的方式，解锁成就；
     * 设置页里一栏可折叠的「成就」，第一次解锁时在你回来后右下角弹一张 Steam 式的小卡。
     * 数据写本机 localStorage（dsh-aquarium:dex），同时自动备份到壁纸数据目录 dex.json；
     * 页面启动会和宿主备份合并，清缓存/重装后可找回。预览按钮 / 调试触发的不算。
     *
     *   const dex = createAquariumDex({ React, h, S, getCrawler, replay, asset, waitBonusMs, dev });
     *   IdleCrawler({ ..., pity: 30, dry: dex.getDry, onDry: dex.setDry, onCatch: dex.onCatch, onSession: dex.onSession });
     *   onGone 里（用户回来了）：dex.toastSoon();
     *   设置页：h(dex.Panel)
     */
    function createAquariumDex(o) {
      const { React, h, S } = o;
      const { useState, useEffect, useRef } = React;
      const KEY = 'dsh-aquarium:dex', EVT = 'dsh-aquarium:dex-changed';
      const HOST_API = '/api/aquarium/dex';   // 宿主侧备份（壁纸数据目录 dex.json）
      const GOLD = '#d9a441', ACC = '#4D6BFE';

      // ── 大鱼的文案（名字跟着 idle-crawler 的 BIG_FISH） ──
      const FISH = {
        opensource: { name: '开源总站', sub: 'deepseek-ai · Hugging Face', desc: '她自己钓上来的，没要人帮忙。', hint: '一个人也能拉上来' },
        riemann: { name: '黎曼猜想', sub: 'Riemann Hypothesis', desc: '小克帮忙拉的。1859 年以来没人解开过——直到这一竿。', hint: '需要小克帮忙' },
        ns: { name: 'NS 方程', sub: 'Navier–Stokes', desc: 'GPT6 帮忙拉的千禧难题，光滑解存在！', hint: '需要 GPT6 帮忙' },
        starship: { name: '星舰', sub: 'Starship · 火箭鱼', desc: 'grok 帮忙拉的火箭鱼，发射成功。', hint: '需要 grok 帮忙' },
        wave: { name: 'AI 浪潮', sub: 'GPT-3 · Few-Shot Learners', desc: 'GPT3 帮忙：给几个例子，它就会了。', hint: '需要 GPT3 帮忙' },
        alphafold: { name: '生命鱼', sub: 'AlphaFold · 蛋白质折叠', desc: '哈吉米帮忙拉的，解开生命折叠的密码。', hint: '需要哈吉米帮忙' },
        fusion: { name: '可控核聚变', sub: '人造太阳 · 小太阳鱼', desc: '三个人一起拉上来的小太阳，点火成功。', hint: '三个人才拉得动' },
        cosmos: { name: '星海鲸', sub: '宇宙与人类的奥秘', desc: '全员出动、拉了很久才拉上来。答案是 42。', hint: '据说要全员出动' },
        xmas: { name: SEASONAL_FISH.xmas.name, sub: SEASONAL_FISH.xmas.sub, desc: SEASONAL_FISH.xmas.desc, hint: SEASONAL_FISH.xmas.hint },
        r1: { name: SEASONAL_FISH.r1.name, sub: SEASONAL_FISH.r1.sub, desc: SEASONAL_FISH.r1.desc, hint: SEASONAL_FISH.r1.hint },
        newyear: { name: SEASONAL_FISH.newyear.name, sub: SEASONAL_FISH.newyear.sub, desc: SEASONAL_FISH.newyear.desc, hint: SEASONAL_FISH.newyear.hint },
        valentine: { name: SEASONAL_FISH.valentine.name, sub: SEASONAL_FISH.valentine.sub, desc: SEASONAL_FISH.valentine.desc, hint: SEASONAL_FISH.valentine.hint },
        aprilfool: { name: SEASONAL_FISH.aprilfool.name, sub: SEASONAL_FISH.aprilfool.sub, desc: SEASONAL_FISH.aprilfool.desc, hint: SEASONAL_FISH.aprilfool.hint },
        halloween: { name: SEASONAL_FISH.halloween.name, sub: SEASONAL_FISH.halloween.sub, desc: SEASONAL_FISH.halloween.desc, hint: SEASONAL_FISH.halloween.hint },
      };
      const FISH_ORDER = ['opensource', 'riemann', 'ns', 'starship', 'wave', 'alphafold', 'fusion', 'cosmos'];
      const REPS = FISH_ORDER.slice(0, 6);
      const GUEST_NAMES = { hajimi: '哈吉米', grok: 'grok', xiaoke: '小克', gpt6: 'GPT6', gpt3: 'GPT3' };
      const PAGE_N = 7;
      const O_PAGES = 7;
      const H = 3600000;

      // ── 其它成就 ──
      const ACH = [
        { id: 'first_page', name: '第一条网页鱼', desc: '她第一次钓上来一条网页鱼。', icon: 'cheer', rarity: 'common', test: (d) => d.stats.pages >= 1 },
        { id: 'pages_all', name: '网页鱼图鉴', desc: '七种网页鱼都钓到过。', icon: 'cat', rarity: 'rare', prog: (d) => [Object.keys(d.pages).length, PAGE_N] },
        { id: 'double', name: '一竿两条', desc: '一竿钓上来两条网页鱼。', icon: 'grin', rarity: 'common', test: (d) => d.stats.doubles >= 1 },
        { id: 'first_big', name: '大鱼上钩', desc: '第一次钓到大鱼。', icon: 'oops', rarity: 'common', test: (d) => d.stats.big >= 1 },
        { id: 'reps_all', name: '代表作全收集', desc: '六条代表作大鱼都钓到过。', icon: 'joy', rarity: 'rare', prog: (d) => [REPS.filter((k) => d.big[k]).length, REPS.length] },
        { id: 'all_big', name: '全图鉴', desc: '八条常驻大鱼全部钓到，连星海鲸也是（限时鱼另算）。', icon: 'heart', rarity: 'legendary', prog: (d) => [FISH_ORDER.filter((k) => d.big[k]).length, FISH_ORDER.length] },
        { id: 'guests_all', name: '都来串过门', desc: '五位小伙伴都来看过她钓鱼。', icon: 'g_xiaoke_happy', rarity: 'rare', prog: (d) => [Object.keys(d.guests).length, 5] },
        { id: 'woke', name: '叫醒她', desc: '她都睡着了，你才回来。', icon: 'sleep', rarity: 'common', test: (d) => d.stats.woke >= 1 },
        { id: 'ilu', name: 'ILU~♡♡', desc: '她趁你不在，偷偷在玻璃上写下了 ILU~♡♡。', icon: 'heart', rarity: 'rare', test: (d) => d.stats.ilu >= 1 },
        { id: 'caught_100', name: '抓包一百次', desc: '被你当场撞见一百次。', icon: 'shock', rarity: 'rare', prog: (d) => [d.stats.caught, 100] },
        { id: 'wait_24h', name: '等了你一整天', desc: '她一共等了你 24 小时。', icon: 'pout', rarity: 'common', prog: (d) => [Math.floor(d.stats.waitedMs / H), 24] },
        { id: 'wait_100h', name: '一百个小时', desc: '她一共等了你 100 小时。', icon: 'happy', rarity: 'rare', prog: (d) => [Math.floor(d.stats.waitedMs / H), 100] },
        { id: 'late', name: '凌晨还没睡', desc: '凌晨两点到五点之间回来，被她看到了。', icon: 'half', rarity: 'rare', hidden: true, test: (d) => d.stats.late >= 1 },
        { id: 'poked', name: '你手欠是吧？', desc: '把小胖鱼戳到爆炸。', icon: 'shock', rarity: 'rare', hidden: true, test: (d) => (Number(d.stats.poked) || 0) >= 1 },
        { id: 'poked_166', name: '手欠成瘾', desc: '把小胖鱼戳到爆炸 166 次。', icon: 'angry', rarity: 'rare', prog: (d) => [Math.min(166, Number(d.stats.poked) || 0), 166] },
        { id: 'poked_1666', name: '手欠成精', desc: '把小胖鱼戳到爆炸 1666 次。', icon: 'sulk', rarity: 'legendary', prog: (d) => [Math.min(1666, Number(d.stats.poked) || 0), 1666] },
        // 五位小伙伴的专属成就（用他们的表情包）
        { id: 'helper_xiaoke', name: '小克搭把手', desc: '小克帮忙拉上了黎曼猜想。', icon: 'g_xiaoke_happy', rarity: 'rare', test: (d) => !!(d.big && d.big.riemann) },
        { id: 'helper_gpt6', name: 'GPT6 的湍流', desc: 'GPT6 帮忙拉上了 NS 方程。', icon: 'g_gpt6_happy', rarity: 'rare', test: (d) => !!(d.big && d.big.ns) },
        { id: 'helper_grok', name: 'grok 的火箭', desc: 'grok 帮忙拉上了星舰。', icon: 'g_grok_happy', rarity: 'rare', test: (d) => !!(d.big && d.big.starship) },
        { id: 'helper_gpt3', name: 'GPT3 的 Few-shot', desc: 'GPT3 帮忙拉上了 AI 浪潮。', icon: 'g_gpt3_happy', rarity: 'common', test: (d) => !!(d.big && d.big.wave) },
        { id: 'helper_hajimi', name: '哈吉米的生命鱼', desc: '哈吉米帮忙拉上了生命鱼。', icon: 'g_hajimi_happy', rarity: 'rare', test: (d) => !!(d.big && d.big.alphafold) },
        { id: 'cosmos_42', name: '答案是 42', desc: '全员出动，把星海鲸拉了上来。', icon: 'g_hajimi_shock', rarity: 'legendary', test: (d) => !!(d.big && d.big.cosmos) },
        // 限时鱼与更长期的收集目标
        { id: 'holiday_first', name: '节日限定', desc: '钓到一条限时节日鱼。', icon: 'g_xiaoke_shock', rarity: 'common', test: (d) => LIMITED_ORDER.some((k) => d.big && d.big[k]) },
        { id: 'limited_all', name: '节日收藏家', desc: '所有限时节日鱼都钓到过。', icon: 'g_gpt6_shock', rarity: 'legendary', prog: (d) => [LIMITED_ORDER.filter((k) => d.big && d.big[k]).length, LIMITED_ORDER.length] },
        { id: 'guests_50', name: '门庭若市', desc: '五位小伙伴累计来串门 50 次。', icon: 'g_gpt6_happy', rarity: 'rare', prog: (d) => [Object.values(d.guests || {}).reduce((a, b) => a + (Number(b) || 0), 0), 50] },
        { id: 'fished_100', name: '一百竿', desc: '她一共抛了一百竿。', icon: 'g_grok_shock', rarity: 'rare', prog: (d) => [Number(d.stats.fished) || 0, 100] },
        { id: 'wait_500h', name: '五百个小时', desc: '她一共等了你 500 小时。', icon: 'g_hajimi_sleep', rarity: 'legendary', prog: (d) => [Math.floor((Number(d.stats.waitedMs) || 0) / H), 500] },
        { id: 'caught_500', name: '抓包五百次', desc: '被你当场撞见五百次。', icon: 'g_xiaoke_shock', rarity: 'rare', prog: (d) => [Number(d.stats.caught) || 0, 500] },
        { id: 'woke_50', name: '叫醒她五十次', desc: '她都睡着了，你回来了五十次。', icon: 'g_gpt6_cry', rarity: 'rare', prog: (d) => [Number(d.stats.woke) || 0, 50] },
        { id: 'ilu_20', name: '写满玻璃', desc: '她偷偷在玻璃上写了二十次 ILU~♡♡。', icon: 'heart', rarity: 'rare', prog: (d) => [Number(d.stats.ilu) || 0, 20] },
        { id: 'late_10', name: '凌晨常客', desc: '凌晨两点到五点之间回来十次。', icon: 'g_gpt3_sleep', rarity: 'rare', hidden: true, test: (d) => (Number(d.stats.late) || 0) >= 10 },
        { id: 'double_20', name: '双喜临门', desc: '一竿钓上来两条网页鱼，累计 20 次。', icon: 'g_hajimi_happy', rarity: 'rare', prog: (d) => [Number(d.stats.doubles) || 0, 20] },
        { id: 'crosstalk', name: '小绿龙插播', desc: '撞见了一次小绿龙客串的「群主插播」。', icon: 'shock', rarity: 'legendary', hidden: true, test: (d) => (Number(d.stats.crosstalk) || 0) >= 1 },
      ];
      const achDone = (a, d) => (a.prog ? (([c, m]) => c >= m)(a.prog(d)) : a.test(d));

      // ── 存储 ──
      const blank = () => ({ v: 1, big: {}, pages: {}, guests: {}, ach: {}, seen: {}, fresh: [], dry: 0, updatedAt: 0,
        stats: { waitedMs: 0, longestWaitMs: 0, longestWaitAt: 0, sessions: 0, fished: 0, pages: 0, big: 0, caught: 0, typed: 0, woke: 0, doubleItems: 0, doubles: 0, late: 0, ilu: 0, crosstalk: 0, poked: 0 } });
      function normalize(j) {
        const d = blank();
        if (j && typeof j === 'object' && !Array.isArray(j)) {
          Object.assign(d, j);
          d.stats = Object.assign(blank().stats, j.stats || {});
          if (!Array.isArray(d.fresh)) d.fresh = [];
          d.updatedAt = Number(d.updatedAt) || 0;
        }
        return d;
      }
      function load() {
        const d = blank();
        try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object') { Object.assign(d, j); d.stats = Object.assign(blank().stats, j.stats || {}); } } catch (e) { /* ignore */ }
        return d;
      }
      function hasProgress(d) {
        try {
          if (!d) return false;
          if (Object.keys(d.big || {}).length || Object.keys(d.pages || {}).length || Object.keys(d.guests || {}).length) return true;
          if (Object.keys(d.ach || {}).length || Object.keys(d.seen || {}).length) return true;
          if (Number(d.dry) > 0) return true;
          return Object.values(d.stats || {}).some((v) => Number(v) > 0);
        } catch (e) { return false; }
      }
      function mergeDex(a, b) {
        const A = normalize(a), B = normalize(b), m = blank();
        const keys = new Set([...Object.keys(A.big), ...Object.keys(B.big)]);
        for (const k of keys) {
          const x = A.big[k], y = B.big[k];
          if (!x) m.big[k] = y;
          else if (!y) m.big[k] = x;
          else {
            const helpers = [...new Set([...(x.helpers || []), ...(y.helpers || [])])];
            m.big[k] = { ...y, ...x, n: Math.max(Number(x.n) || 0, Number(y.n) || 0), helpers };
            const fns = [x.fishNo, y.fishNo].map(Number).filter((n) => Number.isFinite(n) && n > 0);
            if (fns.length) m.big[k].fishNo = Math.min(...fns);
            const firsts = [x.first, y.first].filter(Boolean).sort();
            if (firsts.length) m.big[k].first = firsts[0];
            const lasts = [x.last, y.last].filter(Boolean).sort();
            if (lasts.length) m.big[k].last = lasts[lasts.length - 1];
          }
        }
        const pkeys = new Set([...Object.keys(A.pages), ...Object.keys(B.pages)]);
        for (const k of pkeys) {
          const x = A.pages[k], y = B.pages[k];
          if (!x) m.pages[k] = y;
          else if (!y) m.pages[k] = x;
          else {
            m.pages[k] = { ...y, ...x, n: Math.max(Number(x.n) || 0, Number(y.n) || 0), themes: [...new Set([...(x.themes || []), ...(y.themes || [])])] };
            const fns = [x.fishNo, y.fishNo].map(Number).filter((n) => Number.isFinite(n) && n > 0);
            if (fns.length) m.pages[k].fishNo = Math.min(...fns);
            const firsts = [x.first, y.first].filter(Boolean).sort();
            if (firsts.length) m.pages[k].first = firsts[0];
          }
        }
        const gkeys = new Set([...Object.keys(A.guests || {}), ...Object.keys(B.guests || {})]);
        for (const k of gkeys) m.guests[k] = Math.max(Number(A.guests[k]) || 0, Number(B.guests[k]) || 0);
        m.ach = { ...A.ach, ...B.ach };
        m.seen = { ...A.seen, ...B.seen };
        m.fresh = [...new Set([...(A.fresh || []), ...(B.fresh || [])])].filter((id) => !m.seen[id]);
        m.dry = Math.max(Number(A.dry) || 0, Number(B.dry) || 0);
        for (const k of Object.keys(m.stats)) m.stats[k] = Math.max(Number(A.stats[k]) || 0, Number(B.stats[k]) || 0);
        { const a = { ms: Number(A.stats.longestWaitMs) || 0, at: Number(A.stats.longestWaitAt) || 0 }, b = { ms: Number(B.stats.longestWaitMs) || 0, at: Number(B.stats.longestWaitAt) || 0 };
          m.stats.longestWaitMs = Math.max(a.ms, b.ms);
          m.stats.longestWaitAt = a.ms === b.ms ? Math.max(a.at, b.at) : (a.ms > b.ms ? a.at : b.at); }
        m.v = 1;
        m.updatedAt = Math.max(A.updatedAt || 0, B.updatedAt || 0);
        return m;
      }
      let pushTimer = 0, hostSyncing = false;
      function pushHostNow(d) {
        if (typeof fetch !== 'function' || typeof location === 'undefined') return;
        try {
          const body = JSON.stringify({ data: normalize(d) });
          void fetch(HOST_API, { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
        } catch (e) { /* 没有宿主接口也不影响本地存档 */ }
      }
      function pushHost(d) {
        if (typeof fetch !== 'function' || typeof location === 'undefined') return;
        try {
          clearTimeout(pushTimer);
          pushTimer = setTimeout(() => pushHostNow(d), 400);
        } catch (e) { /* ignore */ }
      }
      async function syncHost() {
        if (hostSyncing || typeof fetch !== 'function' || typeof location === 'undefined') return;
        hostSyncing = true;
        try {
          const res = await fetch(HOST_API, { headers: { accept: 'application/json' }, cache: 'no-store' });
          if (!res.ok) return;
          const j = await res.json().catch(() => null);
          const remote = j && j.data && typeof j.data === 'object' ? normalize(j.data) : null;
          const local = load();
          const lp = hasProgress(local), rp = remote && hasProgress(remote);
          if (!remote || !rp) { if (lp) pushHostNow(local); return; }
          if (!lp) { save(remote); return; }
          const merged = mergeDex(local, remote);
          if (JSON.stringify(merged) !== JSON.stringify(local)) save(merged);
          else if (JSON.stringify(merged) !== JSON.stringify(remote)) pushHostNow(merged);
        } catch (e) { /* 没有宿主接口时继续用本地 localStorage */ } finally { hostSyncing = false; }
      }
      function save(d) {
        try { d.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
        try { window.dispatchEvent(new CustomEvent(EVT)); } catch (e) { /* ignore */ }
        pushHost(d);
      }
      const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
      function settle(d) {   // 检查新解锁的成就，排进 fresh（等你回来后弹）
        for (const k of [...FISH_ORDER, ...LIMITED_ORDER]) if (d.big[k] && !d.ach['big:' + k]) { d.ach['big:' + k] = d.big[k].first; d.fresh.push('big:' + k); }
        for (const a of ACH) if (!d.ach[a.id] && achDone(a, d)) { d.ach[a.id] = today(); d.fresh.push(a.id); }
        return d;
      }
      const DEED_TITLES = ['鱼获图鉴更新了', '她趁你不在又记了一笔', '你不在的时候，她也没闲着'];
      function emitDeed(ids) {
        try {
          const bigs = [...new Set((ids || []).filter((id) => id.startsWith('big:')).map((id) => (FISH[id.slice(4)] || {}).name || id.slice(4)))];
          const achs = [...new Set((ids || []).filter((id) => !id.startsWith('big:')).map((id) => (ACH.find((a) => a.id === id) || {}).name || id))];
          const parts = [];
          if (bigs.length) parts.push(`钓到「${bigs.join('、')}」`);
          if (achs.length) parts.push(`解锁「${achs.join('、')}」`);
          if (!parts.length) return;
          window.dispatchEvent(new CustomEvent('dsh-aquarium:deed-notify', {
            detail: { title: DEED_TITLES[Math.floor(Math.random() * DEED_TITLES.length)], body: parts.join(' · ') },
          }));
        } catch (e) { /* ignore */ }
      }
      function mutate(fn) {
        const d = load();
        const before = new Set(d.fresh || []);
        fn(d); settle(d);
        const added = (d.fresh || []).filter((id) => !before.has(id));
        save(d);
        if (added.length) emitDeed(added);
        return d;
      }

      // ── 给 idle-crawler 的回调 ──
      let preview = false;   // 宿主在设置页点了预览：这一轮不记
      function setPreview(v) { preview = !!v; }
      function onCatch(info) {
        if (!info || info.forced || preview) return;
        mutate((d) => {
          const fishNo = (Number(d.stats.fished) || 0) + 1;   // 当前这次钓鱼的序号（onSession 末尾才把 fished +1）
          if (info.type === 'big' && FISH[info.kind]) {
            const r = d.big[info.kind] || { n: 0, first: today() };
            if (!r.fishNo) r.fishNo = fishNo;
            r.n++; r.last = today(); r.helpers = info.helpers || []; d.big[info.kind] = r; d.stats.big++;
          } else if (info.type === 'page') {
            const r = d.pages[info.title] || { n: 0, first: today(), themes: [] };
            if (!r.fishNo) r.fishNo = fishNo;
            r.n++; if (info.theme && !r.themes.includes(info.theme)) r.themes.push(info.theme); d.pages[info.title] = r; d.stats.pages++;
            if (info.double) { d.stats.doubleItems++; d.stats.doubles = Math.floor(d.stats.doubleItems / 2); }
          }
        });
      }
      function onSession(info) {
        if (!info || info.forced || preview) return;
        mutate((d) => {
          const st = d.stats;
          const wait = Math.max(0, info.ms || 0) + (o.waitBonusMs || 0);
          st.sessions++; st.waitedMs += wait;
          if (wait > (Number(st.longestWaitMs) || 0)) { st.longestWaitMs = wait; st.longestWaitAt = Date.now(); }
          if (info.fished) st.fished++;
          if (info.why === 'caught') { st.caught++; if (info.lap === 'sleep') st.woke++; }
          if (info.why === 'typing') st.typed++;
          if ((info.why === 'caught' || info.why === 'typing') && info.hour >= 2 && info.hour < 5) st.late++;
          (info.guests || []).forEach((g) => { d.guests[g] = (d.guests[g] || 0) + 1; });
        });
      }
      const getDry = () => load().dry || 0;
      const setDry = (n) => { const d = load(); d.dry = Math.max(0, n | 0); save(d); };
      /** 真触发了 ILU 玻璃留言（预览 / 调试传 opts.preview 时不会走到这里） */
      function recordIlu() {
        if (preview) return;
        mutate((d) => { d.stats.ilu = (Number(d.stats.ilu) || 0) + 1; });
      }
      /** 真触发了小绿龙「群主插播」（预览不算） */
      function recordCrosstalk() {
        if (preview) return;
        mutate((d) => { d.stats.crosstalk = (Number(d.stats.crosstalk) || 0) + 1; });
      }
      /** 真被戳到爆炸（不是设置页预览） */
      function recordPoke() {
        if (preview) return;
        mutate((d) => { d.stats.poked = (Number(d.stats.poked) || 0) + 1; });
      }
      function markSeen(id) {   // 点过回放 / 看过这一条：NEW 立刻消掉，不再等关掉整栏
        if (!id) return;
        const d = load();
        if (!d.seen[id] || (d.fresh || []).includes(id)) {
          d.seen[id] = 1;
          d.fresh = (d.fresh || []).filter((k) => k !== id);
          save(d);
        }
      }

      // ── 小工具 ──
      function fmtWait(ms) {
        const m = Math.floor(ms / 60000), hh = Math.floor(m / 60), dd = Math.floor(hh / 24);
        if (dd >= 1) return [`${dd} 天 ${hh % 24} 小时`, `${(ms / H).toFixed(1)} 小时`];
        if (hh >= 1) return [`${hh} 小时 ${m % 60} 分`, ''];
        return [`${m} 分钟`, ''];
      }
      const pct = (x) => (x >= 0.01 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1)}%`);
      function fmtAt(ts) {
        const n = new Date(Number(ts) || 0); if (!Number(ts) || Number.isNaN(n.getTime())) return '';
        const p = (v) => String(v).padStart(2, '0');
        return `${p(n.getMonth() + 1)}-${p(n.getDate())} ${p(n.getHours())}:${p(n.getMinutes())}`;
      }
      function chances() {
        try { const c = o.getCrawler && o.getCrawler(); const cat = c && c.catalog && c.catalog(); if (cat) return Object.fromEntries(cat.big.map((b) => [b.kind, b.chance])); } catch (e) { /* ignore */ }
        return { opensource: .02, riemann: .02, ns: .02, starship: .02, wave: .02, alphafold: .02, fusion: .04, cosmos: .02 };
      }
      function pageList() {
        try { const c = o.getCrawler && o.getCrawler(); const cat = c && c.catalog && c.catalog(); if (cat) return cat.pages; } catch (e) { /* ignore */ }
        return [];
      }

      // ── 画图标（用 idle-crawler 画鱼的那套代码） ──
      function FishIcon({ kind, page, theme, locked, w, hgt, solved, lock }) {
        const ref = useRef(null);
        useEffect(() => {
          const cv = ref.current; if (!cv) return;
          const r = Math.min(2, window.devicePixelRatio || 1);
          cv.width = Math.round(w * r); cv.height = Math.round(hgt * r);
          try { const c = o.getCrawler && o.getCrawler(); c && c.drawIcon && c.drawIcon(cv, { kind, page, theme, locked, solved, lockColor: lock || 'rgba(120,128,158,.55)' }); } catch (e) { /* ignore */ }
        }, [kind, page, theme, locked, w, hgt, solved]);
        return h('canvas', { ref, style: { width: w + 'px', height: hgt + 'px', display: 'block' }, 'aria-hidden': 'true' });
      }

      // ── 鱼缸：钓到的在缸里游，没钓到的只在深处露个影子 ──
      function Tank({ d, pick, onPick }) {
        const caught = [...FISH_ORDER, ...LIMITED_ORDER].filter((k) => d.big[k]);
        const hidden = [...FISH_ORDER, ...LIMITED_ORDER.filter((k) => seasonalActive(k))].filter((k) => !d.big[k]);
        const pages = Object.keys(d.pages || {}).slice(0, 7);
        const rnd = (s, n) => { let x = n * 97; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return (x % 1000) / 1000; };
        const swim = (k, w, i, n, lane) => {
          const dur = 26 + rnd(k, 1) * 24;
          return { '--w': w + 'px', top: `${lane[0] + (n > 1 ? i / (n - 1) : .4) * lane[1]}%`, animationDuration: dur + 's', animationDelay: `-${rnd(k, 2) * dur * 2}s` };
        };
        return h('div', { className: 'dextank' },
          h('i', { className: 'ray', style: { left: '16%' } }), h('i', { className: 'ray', style: { left: '58%', animationDelay: '-4s' } }),
          hidden.map((k, i) => h('span', { key: k, className: 'shade', title: FISH[k].hint, style: { left: `${4 + (i % 5) * 19}%`, top: `${52 + Math.floor(i / 5) * 20}%` } }, h(FishIcon, { kind: k, locked: true, lock: 'rgba(120,170,230,.34)', w: 92, hgt: 60 }))),
          pages.map((p, i) => h('span', { key: p, className: 'swim small', title: p, style: swim(p, 58, i, pages.length, [12, 66]) }, h('b', null, h(FishIcon, { page: p, theme: d.pages[p].themes && d.pages[p].themes[0], w: 58, hgt: 44 })))),
          caught.map((k, i) => { const w = k === 'cosmos' ? 210 : 122; return h('button', { key: k, type: 'button', className: 'swim' + (k === 'cosmos' ? ' turn' : '') + (pick === k ? ' on' : ''), 'aria-label': `${FISH[k].name}，钓到 ${d.big[k].n} 次`, style: swim(k, w, i, caught.length, k === 'cosmos' ? [30, 0] : [6, 54]), onClick: () => onPick(pick === k ? '' : k) }, h('b', null, h(FishIcon, { kind: k, solved: true, w, hgt: k === 'cosmos' ? 118 : 80 }))); }),
          caught.length ? null : h('div', { className: 'empty' }, h('b', null, '缸里还空着'), h('span', null, '她睡着后（午休和夜里约 10 分钟，平时约 30 分钟），会去输入框边上钓鱼。钓到的都养在这里。')));
      }

      // ── 回放按钮：设置页让开以后自动开演 ──
      function ReplayBtn({ kind, small }) {
        const [armed, setArmed] = useState(false);
        useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => setArmed(false), 30000); return () => clearTimeout(t); }, [armed]);
        return h('button', {
          type: 'button', disabled: armed,
          style: { ...S.button, minHeight: small ? '30px' : '34px', padding: '4px 11px', flex: 'none' },
          onClick: () => {
            setArmed(true);
            markSeen('big:' + kind);   // 点过回放，NEW 立刻消失
            // 设置页让开以后宿主自己起播（最多等 30 秒），关页面 / 卸载组件都不影响
            try { if (o.scheduleReplay) o.scheduleReplay(kind, 0); else o.replay && o.replay(kind); } catch (e) { /* ignore */ }
          },
        }, armed ? '关掉设置页就演' : '回放');
      }

      // ── 设置页：成就一栏 ──
      const CSS_ID = 'dsh-aquarium-dex-style';
      function ensureCss() {
        if (document.getElementById(CSS_ID)) return;
        const st = document.createElement('style'); st.id = CSS_ID;
        st.textContent = `
.dexwrap{display:flex;flex-direction:column;gap:18px;padding:0 16px 18px}
.dexwrap.bare{padding:0}
.dextank{position:relative;height:300px;border-radius:16px;overflow:hidden;background:radial-gradient(90% 60% at 40% 0,#3f8fd0,transparent 70%),linear-gradient(180deg,#22609f,#123a78 48%,#0a1c48);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),inset 0 5px 0 rgba(255,255,255,.16);color:#fff}
.dextank .ray{position:absolute;top:-10%;width:16%;height:120%;background:linear-gradient(180deg,rgba(255,255,255,.18),transparent 80%);transform:skewX(-16deg);animation:dexray 9s ease-in-out infinite alternate}
.dextank .shade{position:absolute;filter:blur(1.2px)}
.dextank .swim{position:absolute;left:0;padding:0;border:0;background:none;width:var(--w);animation:dexswim 40s linear infinite}
.dextank button.swim{cursor:pointer}.dextank .swim b{display:block}.dextank .swim.turn b{animation:dexflip 40s linear infinite;animation-duration:inherit;animation-delay:inherit}.dextank button.swim:hover,.dextank button.swim:focus-visible,.dextank button.swim.on{animation-play-state:paused;filter:drop-shadow(0 0 10px rgba(255,226,150,.95))}.dextank button.swim:is(:hover,:focus-visible,.on) b{animation-play-state:paused}
.dextank .empty{position:absolute;inset:0 0 auto;padding:44px 24px;text-align:center;font-size:14px;line-height:1.6}.dextank .empty b{display:block;font-size:20px;margin-bottom:4px}.dextank .empty span{color:#d5e5fb}
@keyframes dexswim{0%,100%{left:2%;transform:translateY(0)}25%{transform:translateY(9px)}50%{left:calc(98% - var(--w));transform:translateY(-6px)}75%{transform:translateY(7px)}}
@keyframes dexflip{0%,48%{transform:scaleX(-1)}50%,98%{transform:scaleX(1)}100%{transform:scaleX(-1)}}
@keyframes dexray{to{opacity:.4;translate:26px 0}}
@media (prefers-reduced-motion:reduce){.dextank *{animation-play-state:paused!important}}
.dexhero{position:relative;overflow:hidden;border-radius:12px;padding:16px 120px 16px 16px;
  background:linear-gradient(135deg,#1c2350 0%,#2b2a72 55%,#3b2f86 100%);color:#eef1ff}
.dexhero b{display:block;font-size:30px;line-height:1.1;font-weight:700;letter-spacing:.01em;margin:4px 0 8px}
.dexhero .k{font-size:12px;opacity:.78}
.dexhero .s{font-size:12px;opacity:.85;display:flex;flex-wrap:wrap;gap:6px 14px}
.dexhero .dexbest{font-size:12px;opacity:.92;margin:0 0 9px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.dexhero .dexbest .k{font-size:12px;opacity:.72}
.dexhero .dexbest strong{font-size:14px;color:#ffe6a8;font-weight:700}
.dexhero .dexbest .at{font-size:12px;opacity:.62;font-weight:400}
.dexstory{font-size:12px;line-height:15px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068));opacity:.9}
.dexhero img{position:absolute;right:10px;bottom:-10px;width:104px;pointer-events:none;user-select:none}
.dexhero .stars{position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(1.4px 1.4px at 20% 30%,#fff9,transparent),radial-gradient(1.2px 1.2px at 62% 18%,#fff8,transparent),radial-gradient(1.6px 1.6px at 78% 64%,#ffe9b0aa,transparent),radial-gradient(1.2px 1.2px at 40% 80%,#fff7,transparent),radial-gradient(1.3px 1.3px at 88% 30%,#fff8,transparent)}
.dexh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:13px;font-weight:600}
.dexh span{font-weight:400;font-size:12px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068))}
.dexgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.dexcard{position:relative;display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:12px;
  border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.035))}
.dexcard.on{border-color:color-mix(in srgb,${ACC} 45%,transparent)}
.dexcard.gold{grid-column:1/-1;flex-direction:row;align-items:center;gap:14px;border-color:color-mix(in srgb,${GOLD} 60%,transparent);
  background:linear-gradient(120deg,color-mix(in srgb,#2b2a72 16%,transparent),color-mix(in srgb,${GOLD} 10%,transparent))}
.dexcard .art{display:grid;place-items:center;border-radius:9px;background:color-mix(in srgb,#141a3c 7%,transparent)}
.dexcard .nm{font-size:14px;font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dexcard .sb{font-size:12px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dexcard .ds{font-size:12px;line-height:17px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068))}
.dexcard .ft{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}
.dexchip{font-size:12px;line-height:18px;padding:0 7px;border-radius:999px;background:color-mix(in srgb,${ACC} 12%,transparent);color:${ACC};white-space:nowrap}
.dexchip.r{background:color-mix(in srgb,${GOLD} 16%,transparent);color:#b07d1c}
.dexnew{position:absolute;top:8px;right:8px;font-size:12px;font-weight:700;letter-spacing:.06em;color:#fff;background:#e0533d;border-radius:5px;padding:1px 5px}
.dexpals{display:flex;align-items:center}
.dexpals img{width:24px;height:20px;object-fit:cover;object-position:50% 35%;border-radius:50%;margin-left:-5px;background:var(--dsw-alias-bg-layer-1,#fff);border:1.5px solid var(--dsw-alias-bg-layer-1,#fff)}
.dexpals img:first-child{margin-left:0}
.dexpages{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.dexpage{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px;border-radius:10px;background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.035));font-size:12px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068));text-align:center}
.dexpage b{color:var(--dsw-alias-label-primary,#0f1115);font-weight:600;font-size:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dexlist{display:flex;flex-direction:column;gap:2px}
.dexrow{display:flex;align-items:center;gap:12px;padding:8px 6px;border-radius:10px}
.dexrow:hover{background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.035))}
.dexrow .ic{flex:none;width:44px;height:44px;border-radius:10px;overflow:hidden;display:grid;place-items:center;background:color-mix(in srgb,#2b2a72 10%,transparent)}
.dexrow .ic img{width:52px;margin-top:8px}
.dexrow.off .ic img{filter:grayscale(1) brightness(.7);opacity:.45}
.dexrow .ic{position:relative}
.dexrow.rare:not(.off) .ic{box-shadow:0 0 0 1px rgba(120,160,255,.62),0 0 12px rgba(90,140,255,.42)}
.dexrow.legendary:not(.off) .ic{box-shadow:0 0 0 1px rgba(255,210,100,.75),0 0 16px rgba(255,190,70,.55);animation:dexglow 2.4s ease-in-out infinite}
@keyframes dexglow{0%,100%{box-shadow:0 0 0 1px rgba(255,210,100,.65),0 0 10px rgba(255,190,70,.35)}50%{box-shadow:0 0 0 1px rgba(255,230,150,.95),0 0 22px rgba(255,200,90,.7)}}
.dexrar{font-size:12px;line-height:15px;padding:0 5px;border-radius:4px;margin-left:5px;border:1px solid currentColor;opacity:.8;font-weight:500;vertical-align:1px}
.dexrar.rare{color:#7fb0ff}
.dexrar.legendary{color:#ffcf6e;background:rgba(255,200,90,.10)}
@media (prefers-reduced-motion:reduce){.dexrow.legendary:not(.off) .ic{animation:none}}
.dexrow .tx{flex:1;min-width:0}
.dexrow .t{font-size:13px;font-weight:600}
.dexrow.off .t{opacity:.6}
.dexrow .d{font-size:12px;line-height:17px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068))}
.dexbar{height:4px;border-radius:4px;background:var(--dsw-alias-border-l2,rgba(0,0,0,.1));margin-top:5px;overflow:hidden}
.dexbar i{display:block;height:100%;border-radius:4px;background:${ACC}}
.dexrow .dt{flex:none;font-size:12px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068))}
.dexfoot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--soft,var(--dsw-alias-label-secondary,#5b6068))}
`;
        document.head.appendChild(st);
      }
      function useDex() {
        const [d, setD] = useState(load);
        useEffect(() => { const f = () => setD(load()); window.addEventListener(EVT, f); window.addEventListener('storage', f); return () => { window.removeEventListener(EVT, f); window.removeEventListener('storage', f); }; }, []);
        return d;
      }
      function exportSave() {
        try {
          const d = normalize(load());
          const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = `dsh-fishbowl-dex-${today()}.json`; a.rel = 'noopener';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1500);
        } catch (e) { /* ignore */ }
      }
      function importSave() {
        try {
          const inp = document.createElement('input');
          inp.type = 'file'; inp.accept = '.json,application/json';
          inp.onchange = () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => {
              try {
                const j = JSON.parse(String(r.result || 'null'));
                if (!j || typeof j !== 'object' || Array.isArray(j)) return;
                const d = normalize(j);
                if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('导入会覆盖当前图鉴进度，继续吗？')) return;
                save(d);
              } catch (e) { /* ignore */ }
            };
            r.readAsText(f);
          };
          inp.click();
        } catch (e) { /* ignore */ }
      }

      // ── 分享图：竖版 1080 宽（基准 1080×1920，解锁成就越多按行加高），导出等待 + 鱼 + 星海鲸 + 已解锁成就 ──
      function loadShareImage(src) {
        return new Promise((resolve) => {
          if (typeof Image !== 'function') return resolve(null);
          let done = false;
          const finish = (v) => { if (done) return; done = true; resolve(v); };
          const im = new Image();
          im.onload = () => finish(im); im.onerror = () => finish(null);
          setTimeout(() => finish(null), 800);
          try { im.src = src; } catch (e) { finish(null); }
        });
      }
      function fitCanvasText(c, text, maxW) {
        let t = String(text == null ? '' : text);
        if (c.measureText(t).width <= maxW) return t;
        while (t.length > 1 && c.measureText(t + '…').width > maxW) t = t.slice(0, -1);
        return t + '…';
      }
      async function buildShareCard(data) {
        const d = normalize(data || load());
        const W = 1080;
        const all = [...FISH_ORDER, ...LIMITED_ORDER];
        const unlockedAch = ACH.filter((a) => d.ach && d.ach[a.id]);
        // 先算排版高度：鱼 14 条固定 3 行；已解锁成就每行 3 个，按实际数量加高。
        const cols = 5, gap = 14, cardW = (952 - gap * (cols - 1)) / cols, cardH = 250, y0 = 612;
        const rows = Math.ceil(all.length / cols);
        const sy = y0 + rows * (cardH + gap) + 8;
        const achTitleY = sy + 188 + 56;
        const aCols = 3, aGap = 12, aW = (952 - aGap * (aCols - 1)) / aCols, aH = 64, aGapY = 10;
        const aRows = Math.max(1, Math.ceil(unlockedAch.length / aCols));
        const achTop = achTitleY + 22;
        const achH = unlockedAch.length ? aRows * (aH + aGapY) - aGapY : 60;
        const py = achTop + achH + 26;
        const H = Math.max(1920, py + 94 + 130);
        const SCALE = 2;   // 2 倍导出：2160 宽，内容多时按比例加高
        const cv = document.createElement('canvas'); cv.width = W * SCALE; cv.height = H * SCALE;
        const c = cv.getContext('2d');
        if (!c) throw new Error('没有 canvas');
        c.scale(SCALE, SCALE);
        const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
        const rr = (x, y, w, h, r) => {
          c.beginPath();
          if (c.roundRect) c.roundRect(x, y, w, h, r);
          else { const q = Math.min(r, w / 2, h / 2); c.moveTo(x + q, y); c.lineTo(x + w - q, y); c.quadraticCurveTo(x + w, y, x + w, y + q); c.lineTo(x + w, y + h - q); c.quadraticCurveTo(x + w, y + h, x + w - q, y + h); c.lineTo(x + q, y + h); c.quadraticCurveTo(x, y + h, x, y + h - q); c.lineTo(x, y + q); c.quadraticCurveTo(x, y, x + q, y); c.closePath(); }
        };
        const bg = c.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#0b1028'); bg.addColorStop(.55, '#1b1e55'); bg.addColorStop(1, '#34235f');
        c.fillStyle = bg; c.fillRect(0, 0, W, H);
        // 星点
        const stars = [[.08,.06,1.6],[.22,.1,1.1],[.4,.05,1.3],[.58,.12,1.7],[.74,.07,1.1],[.9,.14,1.5],[.14,.24,1.1],[.33,.2,1.5],[.5,.27,1.0],[.67,.22,1.3],[.83,.3,1.1],[.94,.26,1.5],[.06,.42,1.2],[.26,.5,1.1],[.47,.44,1.4],[.72,.52,1.0],[.9,.47,1.4],[.16,.68,1.1],[.38,.62,1.5],[.61,.74,1.1],[.8,.68,1.3],[.95,.82,1.2],[.1,.88,1.4],[.3,.93,1.1],[.55,.9,1.2]];
        for (const [x, y, r] of stars) { c.globalAlpha = .25 + (r - 1) * .28; c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(W * x, H * y, r, 0, Math.PI * 2); c.fill(); }
        c.globalAlpha = 1;
        // 顶部品牌 / 标题
        c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillStyle = 'rgba(238,241,255,.78)'; c.font = `600 22px ${FONT}`;
        c.fillText('DSH · 鱼缸 / FISHBOWL DEX', 72, 88);
        c.fillStyle = '#eef1ff'; c.font = `800 74px ${FONT}`;
        c.fillText('鱼获图鉴', 68, 180);
        c.fillStyle = 'rgba(238,241,255,.58)'; c.font = `500 22px ${FONT}`;
        c.fillText(`截至 ${today()}`, 74, 226);
        // 等待面板
        rr(64, 262, 952, 260, 28); c.fillStyle = 'rgba(255,255,255,.07)'; c.fill(); c.strokeStyle = 'rgba(255,214,120,.30)'; c.lineWidth = 2; c.stroke();
        const st = d.stats || {};
        const [w1] = fmtWait(Number(st.waitedMs) || 0);
        const lw = Number(st.longestWaitMs) || 0, lAt = fmtAt(st.longestWaitAt);
        c.fillStyle = 'rgba(238,241,255,.72)'; c.font = `500 24px ${FONT}`; c.fillText('她一共等了你', 96, 316);
        c.fillStyle = '#ffffff'; c.font = `800 66px ${FONT}`; c.fillText(w1 || '0 分钟', 92, 392);
        c.fillStyle = 'rgba(255,232,170,.94)'; c.font = `600 23px ${FONT}`;
        c.fillText(`最长一次 · ${lw ? fmtWait(lw)[0] : '还没有记录'}${lAt ? '   ' + lAt : ''}`, 96, 438);
        c.fillStyle = 'rgba(238,241,255,.68)'; c.font = `500 21px ${FONT}`;
        c.fillText(`钓鱼 ${st.fished || 0} 次   ·   被你抓包 ${st.caught || 0} 次   ·   睡着被叫醒 ${st.woke || 0} 次`, 96, 486);
        // 大鱼区
        const owned = all.filter((k) => d.big && d.big[k]).length;
        c.fillStyle = '#eef1ff'; c.font = `700 30px ${FONT}`; c.fillText('钓到的大鱼', 72, 584);
        c.textAlign = 'right'; c.fillStyle = 'rgba(238,241,255,.62)'; c.font = `500 22px ${FONT}`; c.fillText(`${owned} / ${all.length}`, 1008, 584); c.textAlign = 'left';
        let crawler = null;
        try { crawler = o.getCrawler && o.getCrawler(); if (crawler && typeof crawler.preload === 'function') await Promise.race([Promise.resolve(crawler.preload()), new Promise((r) => setTimeout(r, 1800))]); } catch (e) { /* ignore */ }
        for (let i = 0; i < all.length; i++) {
          const k = all[i], f = FISH[k] || { name: k }, r = d.big && d.big[k], on = !!r;
          const x = 64 + (i % cols) * (cardW + gap), y = y0 + Math.floor(i / cols) * (cardH + gap);
          rr(x, y, cardW, cardH, 18); c.fillStyle = on ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.032)'; c.fill();
          c.strokeStyle = on ? 'rgba(255,214,120,.36)' : 'rgba(255,255,255,.09)'; c.lineWidth = 1.5; c.stroke();
          const ic = document.createElement('canvas'); ic.width = 720; ic.height = 440;
          let drew = false;
          try { drew = crawler && typeof crawler.drawIcon === 'function' && crawler.drawIcon(ic, { kind: k, locked: !on, solved: on, lockColor: 'rgba(190,204,240,.22)' }); } catch (e) { drew = false; }
          if (drew) c.drawImage(ic, x + 9, y + 12, cardW - 18, 122);
          else { c.fillStyle = 'rgba(255,255,255,.10)'; c.beginPath(); c.ellipse(x + cardW / 2, y + 58, 48, 28, 0, 0, Math.PI * 2); c.fill(); }
          c.textAlign = 'center';
          c.fillStyle = on ? '#ffffff' : 'rgba(238,241,255,.38)'; c.font = `600 17px ${FONT}`;
          c.fillText(fitCanvasText(c, on ? f.name : '？？？', cardW - 16), x + cardW / 2, y + 172);
          c.fillStyle = 'rgba(238,241,255,.60)'; c.font = `500 14px ${FONT}`;
          const sub = on ? `×${r.n}` : (LIMITED_ORDER.includes(k) ? SEASONAL_FISH[k].window.replace(/\s*月\s*/, '/').replace(/\s*日/g, '') : '未解锁');
          c.fillText(fitCanvasText(c, sub, cardW - 16), x + cardW / 2, y + 204);
        }
        c.textAlign = 'left';
        // 星海鲸
        rr(64, sy, 952, 188, 26); c.fillStyle = d.big && d.big.cosmos ? 'rgba(255,214,120,.12)' : 'rgba(255,255,255,.05)'; c.fill();
        c.strokeStyle = d.big && d.big.cosmos ? 'rgba(255,214,120,.48)' : 'rgba(255,255,255,.12)'; c.lineWidth = 2; c.stroke();
        const wc = document.createElement('canvas'); wc.width = 880; wc.height = 520; let wd = false;
        try { wd = crawler && typeof crawler.drawIcon === 'function' && crawler.drawIcon(wc, { kind: 'cosmos', locked: !(d.big && d.big.cosmos), solved: !!(d.big && d.big.cosmos), lockColor: 'rgba(190,204,240,.22)' }); } catch (e) { wd = false; }
        if (wd) c.drawImage(wc, 86, sy + 12, 250, 148);
        c.fillStyle = 'rgba(255,232,170,.92)'; c.font = `600 21px ${FONT}`; c.fillText('星海鲸 · 宇宙与人类的奥秘', 366, sy + 62);
        c.fillStyle = '#ffffff'; c.font = `800 42px ${FONT}`; c.fillText(d.big && d.big.cosmos ? '已点亮' : '还没亮', 364, sy + 116);
        c.fillStyle = 'rgba(238,241,255,.6)'; c.font = `500 18px ${FONT}`; c.fillText(d.big && d.big.cosmos ? '答案 42 · 全员出动拉上来的' : '据说要全员出动；八条常驻大鱼都齐了才会出现', 366, sy + 150);
        // 已解锁成就（3 列卡片，带表情包图标 / 稀有度 / 解锁日期）
        c.fillStyle = '#eef1ff'; c.font = `700 30px ${FONT}`; c.fillText('成就', 72, achTitleY);
        c.textAlign = 'right'; c.fillStyle = 'rgba(238,241,255,.62)'; c.font = `500 22px ${FONT}`; c.fillText(`${unlockedAch.length} / ${ACH.length}`, 1008, achTitleY); c.textAlign = 'left';
        if (!unlockedAch.length) {
          c.fillStyle = 'rgba(238,241,255,.48)'; c.font = `500 18px ${FONT}`; c.fillText('还没有解锁成就，先让她等一会儿吧。', 72, achTop + 28);
        } else {
          const achImgs = await Promise.all(unlockedAch.map((a) => loadShareImage(o.asset(a.icon.startsWith('g_') ? a.icon : a.icon + '_01'))));
          for (let i = 0; i < unlockedAch.length; i++) {
            const a = unlockedAch[i], x = 64 + (i % aCols) * (aW + aGap), y = achTop + Math.floor(i / aCols) * (aH + aGapY);
            const legend = a.rarity === 'legendary', rare = a.rarity === 'rare';
            rr(x, y, aW, aH, 14); c.fillStyle = legend ? 'rgba(255,205,100,.085)' : rare ? 'rgba(120,160,255,.07)' : 'rgba(255,255,255,.05)'; c.fill();
            c.strokeStyle = legend ? 'rgba(255,210,100,.6)' : rare ? 'rgba(130,170,255,.42)' : 'rgba(255,255,255,.08)'; c.lineWidth = 1.2; c.stroke();
            if (achImgs[i]) {
              c.save(); if (legend) { c.shadowColor = 'rgba(255,200,90,.75)'; c.shadowBlur = 12; } else if (rare) { c.shadowColor = 'rgba(100,150,255,.6)'; c.shadowBlur = 8; }
              c.drawImage(achImgs[i], x + 9, y + 10, 44, 44); c.restore();
            } else {
              c.fillStyle = legend ? 'rgba(255,210,100,.28)' : rare ? 'rgba(120,160,255,.28)' : 'rgba(255,255,255,.14)';
              c.beginPath(); c.arc(x + 31, y + 32, 21, 0, Math.PI * 2); c.fill();
              c.fillStyle = '#eef1ff'; c.font = `700 15px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(a.name || '成').slice(0, 1), x + 31, y + 33); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            }
            c.fillStyle = '#eef1ff'; c.font = `600 17px ${FONT}`;
            c.fillText(fitCanvasText(c, a.name, aW - 70), x + 60, y + 30);
            c.fillStyle = legend ? '#ffcf6e' : rare ? '#9bbdff' : 'rgba(238,241,255,.48)'; c.font = `500 13px ${FONT}`;
            const rar = legend ? '传说' : rare ? '稀有' : '普通';
            c.fillText(`${rar}${d.ach[a.id] ? ' · ' + String(d.ach[a.id]).slice(5) : ''}`, x + 60, y + 51);
          }
        }
        // 底部小统计
        const pillW = 300, pillGap = 26;
        const achs = Object.keys(d.ach || {}).length, achTotal = FISH_ORDER.length + LIMITED_ORDER.length + ACH.length;
        const pills = [['网页鱼', `${Object.keys(d.pages || {}).length} / ${O_PAGES}`, '7 种网页鱼'], ['成就', `${achs} / ${achTotal}`, '图鉴 + 成就'], ['串门', `${Object.keys(d.guests || {}).length} / 5`, 'AI 小伙伴']];
        for (let i = 0; i < pills.length; i++) {
          const x = 64 + i * (pillW + pillGap);
          rr(x, py, pillW, 94, 20); c.fillStyle = 'rgba(255,255,255,.055)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1; c.stroke();
          c.fillStyle = 'rgba(238,241,255,.58)'; c.font = `500 17px ${FONT}`; c.fillText(pills[i][0], x + 22, py + 34);
          c.fillStyle = '#eef1ff'; c.font = `700 27px ${FONT}`; c.fillText(pills[i][1], x + 22, py + 72);
          c.fillStyle = 'rgba(238,241,255,.45)'; c.font = `500 14px ${FONT}`; c.textAlign = 'right'; c.fillText(pills[i][2], x + pillW - 18, py + 72); c.textAlign = 'left';
        }
        c.fillStyle = 'rgba(238,241,255,.42)'; c.font = `500 18px ${FONT}`; c.textAlign = 'center';
        c.fillText('dsh-fishbowl · 鱼缸 · 她的鱼获图鉴', W / 2, H - 54);
        c.textAlign = 'left';
        return cv;
      }

      /** 首页小票用的几个数 */
      function summary() {
        const d = load();
        return { got: Object.keys(d.ach).length, total: FISH_ORDER.length + LIMITED_ORDER.length + ACH.length, waited: fmtWait(d.stats.waitedMs)[0] };
      }
      function Panel({ bare } = {}) {
        ensureCss();
        const [pick, setPick] = useState('');
        const [allAch, setAllAch] = useState(false);
        useEffect(() => () => { if (bare) { const x = load(); if (Object.keys(x.ach).some((k) => !x.seen[k])) { Object.keys(x.ach).forEach((k) => { x.seen[k] = 1; }); save(x); } } }, []);
        const d = useDex();
        const [open, setOpen] = useState(false);
        const [devPick, setDevPick] = useState('cosmos');
        const [shareBusy, setShareBusy] = useState(false);
        const [shareMsg, setShareMsg] = useState('');
        const ch = chances();
        const total = FISH_ORDER.length + LIMITED_ORDER.length + ACH.length;
        const got = Object.keys(d.ach).length;
        const isNew = (id) => d.ach[id] && !d.seen[id];
        const onToggle = (e) => {   // 打开看过一次，关上时 NEW 标记就清掉
          const isOpen = e.currentTarget.open; setOpen(isOpen);
          if (!isOpen) { const x = load(); Object.keys(x.ach).forEach((k) => { x.seen[k] = 1; }); save(x); }
        };
        const [w1, w2] = fmtWait(d.stats.waitedMs);
        const lwMs = Number(d.stats.longestWaitMs) || 0;
        const [lw1] = fmtWait(lwMs), lwAt = fmtAt(d.stats.longestWaitAt);
        const shareDex = () => {
          if (shareBusy) return;
          setShareBusy(true); setShareMsg('');
          void (async () => {
            try {
              const cv = await buildShareCard(d);
              const url = cv.toDataURL('image/png');
              const a = document.createElement('a');
              a.href = url; a.download = `dsh-fishbowl-图鉴-${today()}.png`; a.rel = 'noopener';
              document.body.appendChild(a); a.click(); a.remove();
              setShareMsg('已导出分享图');
            } catch (e) { setShareMsg('导出失败：' + (e && e.message || e)); }
            finally { setShareBusy(false); }
          })();
        };
        const pal = (ids) => h('div', { className: 'dexpals', title: ids.map((i) => GUEST_NAMES[i] || i).join('、') },
          ids.map((id) => h('img', { key: id, src: o.asset('g_' + id + '_happy'), alt: GUEST_NAMES[id] || id })));
        const fishCard = (k, limited) => {
          const f = FISH[k], r = d.big[k], on = !!r, gold = k === 'cosmos';
          const art = h('div', { className: 'art' }, h(FishIcon, { kind: k, locked: !on, solved: on, w: gold ? 200 : 140, hgt: gold ? 112 : 96 }));
          const rare = limited
            ? h('span', { className: 'dexchip' + (seasonalActive(k) ? ' r' : '') }, `${SEASONAL_FISH[k].window}${seasonalActive(k) ? ' · 现在出现' : ''}`)
            : h('span', { className: 'dexchip' + (gold || k === 'fusion' ? ' r' : '') }, `每次钓鱼 ${pct(ch[k] || 0)}`);
          const body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, minWidth: 0 } },
            h('div', { className: 'nm' }, on ? f.name : '？？？', rare),
            h('div', { className: 'sb' }, on ? f.sub : (limited ? '限时鱼，还没遇到' : '还没钓到过')),
            h('div', { className: 'ds' }, on ? f.desc : f.hint),
            on && r.fishNo ? h('div', { className: 'dexstory' }, `第 ${r.fishNo} 次钓鱼时钓到`) : null,
            h('div', { className: 'ft' },
              on ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
                r.helpers && r.helpers.length ? pal(r.helpers) : null,
                h('span', { className: 'sb', title: `${r.first} 第一次钓到，一共 ${r.n} 次` }, `×${r.n} · ${String(r.first).slice(5)}`)) : h('span'),
              on ? h(ReplayBtn, { kind: k, small: !gold }) : null));
          return h('div', { key: k, className: 'dexcard' + (on ? ' on' : '') + (gold ? ' gold' : '') },
            isNew('big:' + k) ? h('span', { className: 'dexnew' }, 'NEW') : null, art, body);
        };
        const pages = pageList();
        const bodyOf = (...kids) => (bare ? h('div', { className: 'dexwrap bare' }, ...kids.slice(1)) : h('details', { style: { ...S.card, padding: 0 }, onToggle }, ...kids.slice(0, 1), h('div', { className: 'dexwrap' }, ...kids.slice(1))));
        const achOpen = ACH.filter((a) => d.ach[a.id]);
        const achNear = ACH.filter((a) => !d.ach[a.id] && !a.hidden).map((a) => { const p = a.prog ? a.prog(d) : null; return [a, p ? p[0] / p[1] : 0]; }).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]);
        const achShown = bare && !allAch ? [...achOpen, ...achNear] : ACH;
        return bodyOf(
          h('summary', { style: { cursor: 'pointer', padding: '14px 16px', fontSize: '14px', fontWeight: 600 } },
            '成就 ',
            h('span', { style: { ...S.hint, fontWeight: 400 } }, `鱼获图鉴 · 已解锁 ${got} / ${total}`),
            d.fresh.length || Object.keys(d.ach).some((k) => !d.seen[k]) ? h('span', { className: 'dexnew', style: { position: 'static', marginLeft: '8px' } }, 'NEW') : null),
            bare ? h(Tank, { d, pick, onPick: setPick }) : null,
            bare && pick && d.big[pick] ? fishCard(pick, LIMITED_ORDER.includes(pick)) : null,
            h('div', { className: 'dexhero' },
              h('div', { className: 'stars' }),
              h('div', { className: 'k' }, '她一共等了你'),
              h('b', null, w1),
              h('div', { className: 'dexbest', title: lwAt ? `最长一次等待：${lwAt}` : '最长一次等待' },
                h('span', { className: 'k' }, '最长一次'),
                h('strong', null, lwMs ? lw1 : '还没有记录'),
                lwAt ? h('span', { className: 'at' }, lwAt) : null),
              h('div', { className: 's' },
                h('span', null, `钓鱼 ${d.stats.fished} 次`),
                h('span', null, `被你抓包 ${d.stats.caught} 次`),
                h('span', null, `睡着被叫醒 ${d.stats.woke} 次`),
                w2 ? h('span', null, `合计 ${w2}`) : null),
              h('img', { src: o.asset('heart_01'), alt: '', 'aria-hidden': 'true' })),
            h('div', null,
              h('div', { className: 'dexh' }, '大鱼', h('span', null, `${FISH_ORDER.filter((k) => d.big[k]).length} / ${FISH_ORDER.length}`)),
              h('div', { className: 'dexgrid', style: { marginTop: '8px' } }, FISH_ORDER.map((k) => fishCard(k, false)))),
            h('div', null,
              h('div', { className: 'dexh' }, '限时鱼', h('span', null, `${LIMITED_ORDER.filter((k) => d.big[k]).length} / ${LIMITED_ORDER.length}`)),
              h('div', { className: 'dexgrid', style: { marginTop: '8px' } }, LIMITED_ORDER.map((k) => fishCard(k, true)))),
            pages.length ? h('div', null,
              h('div', { className: 'dexh' }, '网页鱼', h('span', null, `${Object.keys(d.pages).length} / ${pages.length}`)),
              h('div', { className: 'dexpages', style: { marginTop: '8px' } }, pages.map((p) => {
                const r = d.pages[p.title];
                return h('div', { key: p.title, className: 'dexpage', title: p.title + (r && r.fishNo ? ` · 第 ${r.fishNo} 次钓鱼时钓到` : '') },
                  h(FishIcon, { page: p.title, theme: r && r.themes && r.themes[0], locked: !r, w: 84, hgt: 64 }),
                  h('b', null, r ? p.title : '？？？'), r ? `×${r.n}` : '—');
              }))) : null,
            h('div', null,
              h('div', { className: 'dexh' }, '成就', h('span', null, `${ACH.filter((a) => d.ach[a.id]).length} / ${ACH.length}`)),
              h('div', { className: 'dexlist', style: { marginTop: '4px' } }, achShown.map((a) => {
                const on = !!d.ach[a.id], pr = a.prog ? a.prog(d) : null, hide = a.hidden && !on;
                return h('div', { key: a.id, className: 'dexrow' + (on ? '' : ' off') + (a.rarity ? ' ' + a.rarity : '') },
                  h('div', { className: 'ic' }, h('img', { src: o.asset(a.icon.startsWith('g_') ? a.icon : a.icon + '_01'), alt: '' })),
                  h('div', { className: 'tx' },
                    h('div', { className: 't' }, hide ? '隐藏成就' : a.name,
                      a.rarity === 'legendary' ? h('span', { className: 'dexrar legendary' }, '传说') : a.rarity === 'rare' ? h('span', { className: 'dexrar rare' }, '稀有') : null,
                      isNew(a.id) ? h('span', { className: 'dexnew', style: { position: 'static', marginLeft: '6px' } }, 'NEW') : null),
                    h('div', { className: 'd' }, hide ? '达成之前不会告诉你是什么。' : a.desc),
                    pr && !on ? h('div', { className: 'dexbar', title: `${Math.min(pr[0], pr[1])} / ${pr[1]}` }, h('i', { style: { width: `${Math.min(100, pr[0] / pr[1] * 100)}%` } })) : null),
                  h('div', { className: 'dt' }, on ? d.ach[a.id] : pr ? `${Math.min(pr[0], pr[1])} / ${pr[1]}` : ''));
              })),
              bare && achShown.length < ACH.length || allAch ? h('button', { type: 'button', style: { ...S.button, marginTop: '8px' }, onClick: () => setAllAch(!allAch) }, allAch ? '收起' : `看全部 ${ACH.length} 个成就`) : null),
            h('div', { className: 'dexfoot' },
              h('span', null, o.pity ? `保底：再钓 ${Math.max(0, o.pity - (d.dry || 0))} 次还没大鱼，下一次必出一条代表作（星海鲸不保底）。` : ''),
              h('span', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                shareMsg ? h('span', { style: { fontSize: '11px', opacity: '.7' } }, shareMsg) : null,
                h('button', { type: 'button', style: S.button, disabled: shareBusy, onClick: shareDex, title: '导出竖版收集进度图，可发 B 站 / 动态' }, shareBusy ? '生成中…' : '分享图鉴'),
                h('button', { type: 'button', style: S.button, onClick: exportSave, title: '导出图鉴 JSON，重装或清缓存后可导回来' }, '导出存档'),
                h('button', { type: 'button', style: S.button, onClick: importSave, title: '从导出的 JSON 恢复图鉴' }, '导入存档')),
              o.dev ? h('span', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                '开发者：',
                h('select', { value: devPick, onChange: (e) => setDevPick(e.target.value), style: { ...S.input, width: 'auto', height: '28px' } },
                  [...FISH_ORDER, ...LIMITED_ORDER].map((k) => h('option', { key: k, value: k }, FISH[k].name))),
                h('button', { type: 'button', style: S.button, onClick: () => { onCatch({ type: 'big', kind: devPick, helpers: [] }); toastSoon(0); } }, '模拟钓到'),
                h('button', { type: 'button', style: { ...S.button, ...S.danger }, onDoubleClick: () => { save(blank()); } , title: '双击清空本机的图鉴记录' }, '双击重置')) : null));
      }

      // ── 解锁弹窗：你回来后，右下角滑出来（Steam 那种） ──
      const TOAST_ID = 'dsh-aquarium-dex-toast';
      function toastCss() {
        if (document.getElementById(TOAST_ID + '-css')) return;
        const st = document.createElement('style'); st.id = TOAST_ID + '-css';
        st.textContent = `
#${TOAST_ID}{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;flex-direction:column;gap:10px;pointer-events:none;font-family:inherit}
#${TOAST_ID} .tt{pointer-events:auto;width:320px;display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;color:#eef1ff;
  background:linear-gradient(135deg,rgba(28,35,80,.97),rgba(52,44,122,.97));box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 0 1px rgba(255,214,120,.28) inset;
  transform:translateX(120%);opacity:0;transition:transform .45s cubic-bezier(.2,.9,.25,1.15),opacity .3s ease}
#${TOAST_ID} .tt.in{transform:none;opacity:1}
#${TOAST_ID} .tt.rare{box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 22px rgba(90,140,255,.38),0 0 0 1px rgba(150,185,255,.5) inset}
#${TOAST_ID} .tt.legendary{box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 28px rgba(255,190,70,.55),0 0 0 1px rgba(255,220,140,.6) inset;animation:dexToastGlow 2.4s ease-in-out infinite}
@keyframes dexToastGlow{0%,100%{box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 16px rgba(255,190,70,.35),0 0 0 1px rgba(255,220,140,.5) inset}50%{box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 34px rgba(255,200,90,.72),0 0 0 1px rgba(255,235,170,.8) inset}}
#${TOAST_ID} .ic{flex:none;width:64px;height:52px;border-radius:9px;display:grid;place-items:center;background:rgba(255,255,255,.07);overflow:hidden}
#${TOAST_ID} .ic img{width:66px;margin-top:10px}
#${TOAST_ID} .k{font-size:11px;letter-spacing:.06em;color:#ffd678}
#${TOAST_ID} .n{font-size:15px;font-weight:700;margin-top:1px}
#${TOAST_ID} .d{font-size:12px;opacity:.78;margin-top:2px;line-height:16px}
#${TOAST_ID} button{margin-left:auto;flex:none;height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;font:inherit;font-size:12px;cursor:pointer}
@media (prefers-reduced-motion:reduce){#${TOAST_ID} .tt{transition:opacity .2s;animation:none}}
`;
        document.head.appendChild(st);
      }
      let toastTimer = 0;
      function toastSoon(delay) {
        clearTimeout(toastTimer);
        toastTimer = setTimeout(showToasts, delay == null ? 2600 : delay);   // 先让“回来”视频演完
      }
      function showToasts() {
        const d = load(); if (!d.fresh.length) return;
        const list = d.fresh.splice(0); save(d);
        toastCss();
        let box = document.getElementById(TOAST_ID);
        if (!box) { box = document.createElement('div'); box.id = TOAST_ID; box.setAttribute('role', 'status'); document.body.appendChild(box); }
        const shown = list.slice(0, 3), more = list.length - shown.length;
        shown.forEach((id, i) => setTimeout(() => {
          const el = document.createElement('div'); el.className = 'tt';
          const ic = document.createElement('div'); ic.className = 'ic';
          let name = '', desc = '', replayKind = null, rarity = 'common';
          if (id.startsWith('big:')) {
            const k = id.slice(4), f = FISH[k] || {}; name = f.name || k; desc = f.sub || ''; replayKind = k; rarity = k === 'cosmos' ? 'legendary' : (LIMITED_ORDER.includes(k) || k === 'fusion' ? 'rare' : 'common');
            const cv = document.createElement('canvas'); cv.width = 128; cv.height = 104; cv.style.cssText = 'width:64px;height:52px';
            try { const c = o.getCrawler && o.getCrawler(); c && c.drawIcon && c.drawIcon(cv, { kind: k, solved: true }); } catch (e) { /* ignore */ }
            ic.appendChild(cv);
          } else {
            const a = ACH.find((x) => x.id === id) || { name: id, desc: '', icon: 'happy' }; name = a.name; desc = a.desc; rarity = a.rarity || 'common';
            const im = document.createElement('img'); im.src = o.asset(a.icon.startsWith('g_') ? a.icon : a.icon + '_01'); im.alt = ''; ic.appendChild(im);
          }
          el.className = 'tt' + (rarity === 'legendary' ? ' legendary' : rarity === 'rare' ? ' rare' : '');
          const tx = document.createElement('div'); tx.style.minWidth = '0';
          const k1 = document.createElement('div'); k1.className = 'k'; k1.textContent = i === shown.length - 1 && more > 0 ? `成就已解锁 · 还有 ${more} 个` : '成就已解锁';
          const n1 = document.createElement('div'); n1.className = 'n'; n1.textContent = name;
          const d1 = document.createElement('div'); d1.className = 'd'; d1.textContent = desc;
          tx.append(k1, n1, d1); el.append(ic, tx);
          if (replayKind && o.replay) {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = '回放';
            b.addEventListener('click', () => {
              markSeen('big:' + replayKind);
              try { o.notifyPreview && o.notifyPreview(); } catch (e) { /* ignore */ }
              try {
                if (o.scheduleReplay) o.scheduleReplay(replayKind, 0);
                else o.replay && o.replay(replayKind);
              } catch (e) { /* ignore */ }
              el.remove();
            });
            el.appendChild(b);
          }
          box.appendChild(el);
          requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
          setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 500); }, 6500);
        }, i * 700));
      }

      void syncHost();   // 页面启动时和宿主备份合并；localStorage 被清掉后从 dex.json 找回
      return { onCatch, onSession, getDry, setDry, setPreview, recordIlu, recordCrosstalk, recordPoke, toastSoon, markSeen, Panel, summary, load, save, shareCard: buildShareCard, chances, seasonalActive: (k, when) => seasonalActive(k, when), reset: () => save(blank()) };
    }

    // 开发者模式：设置页保留「预览：大鱼 / 最大鱼」那排按钮（不用解锁就能看），成就栏底部多一行「模拟钓到 / 双击重置」。
    // 发布前改成 false：大鱼只能在成就栏里，钓到过才能回放。
    const DEX_DEV = false;
    dex = createAquariumDex({
      React, h, S,
      getCrawler: () => ensureCrawler(),
      replay: (kind) => previewBigNow(kind),
      scheduleReplay: (kind, delay) => scheduleBigPreview(kind, delay),
      notifyPreview: () => showPreviewNotice(),
      asset: (name) => `${API}/asset/idle-crawler/${name}.webp`,
      waitBonusMs: CRAWL_AFTER,   // 她是在你离开 CRAWL_AFTER 之后才出来的，这段也算她在等你
      pity: 30,
      dev: DEX_DEV,
    });

    // ── 手机（设置页专栏，预览用）──────────────────────────────────────────
    // 不放开关：只给看手机 / 给你看的各种桥段一个固定入口，免得只能等随机骰子。
    // ── 手机屏幕内容预览（设置页内嵌；类似制作方 preview.html）────────────────
    // 便签/清单是插件新增的 PhoneUI 页面，不属于 scenes.js 的示例，单独给两个演示场景。
    const PHONE_MEMO_DEMOS = {
      '便签 · 示例': { page: 'note', title: '提醒', text: '今晚记得早点睡。', theme: 'auto' },
      '清单 · 示例': { page: 'list', title: '待办', items: ['先吃饭', '再修 bug', '早点睡'], theme: 'auto' },
    };
    function PhoneUIPreviewCard() {
      const [names, setNames] = useState([]);
      const [sceneName, setSceneName] = useState('');
      const [custom, setCustom] = useState(null);
      const [customLabel, setCustomLabel] = useState('');
      const [theme, setTheme] = useState(() => phoneThemeName());
      const [playing, setPlaying] = useState(true);
      const [info, setInfo] = useState('');
      const [say, setSay] = useState('');
      const [err, setErr] = useState('');
      const canvasRef = useRef(null);
      const playingRef = useRef(true);
      const tRef = useRef(0);
      const tapsRef = useRef([]);
      const feedRef = useRef(null);
      useEffect(() => { playingRef.current = playing; }, [playing]);
      useEffect(() => {
        let alive = true;
        (async () => {
          const ui = await ensurePhoneUI();
          if (!alive) return;
          if (!ui) { setErr('PhoneUI 加载失败，详情看控制台'); return; }
          const list = [...Object.keys(PHONE_MEMO_DEMOS), ...Object.keys(window.PHONE_SCENES || {})];
          setNames(list);
          if (list.length) setSceneName((v) => v || list[0]);
        })();
        return () => { alive = false; };
      }, []);
      const scene = custom || (sceneName && (PHONE_MEMO_DEMOS[sceneName] || (window.PHONE_SCENES && window.PHONE_SCENES[sceneName])));
      useEffect(() => {
        if (!scene) return;
        const cv = canvasRef.current; if (!cv) return;
        let alive = true, raf = 0;
        tapsRef.current = []; tRef.current = 0;
        (async () => {
          try {
            const ui = await ensurePhoneUI();
            if (!ui) throw new Error('PhoneUI 未加载');
            // 联系人页的称呼跟着插件设置走（不写死示例里的名字）；不要改原 scene 对象，避免 effect 反复重跑。
            const drawScene = scene.page === 'contacts' ? { ...scene, userName: phoneUserName() } : scene;
            await ui.preload(drawScene);
            if (!alive) return;
            const compiled = ui.compile(drawScene, { theme, now: new Date() });
            if (compiled.fallback) throw new Error('页面不认识，已回退 chat');
            cv.width = 800; cv.height = 1652;
            const ctx = cv.getContext('2d');
            if (!ctx) throw new Error('canvas 2d 不可用');
            setErr('');
            setInfo(`页面 ${compiled.page || '-'} · 主题 ${compiled.theme} · 时长 ${Math.round(compiled.duration)}ms` + (compiled.fontSize ? ` · 气泡字号 ${compiled.fontSize}` : ''));
            setSay((compiled.info && compiled.info.say) || '');
            const D = Math.max(1, compiled.duration);
            let last = performance.now(), t = 0, drawErr = false;
            const loop = (now) => {
              if (!alive) return;
              if (playingRef.current) {
                const dt = Math.min(120, Math.max(0, now - last));
                t += dt;
                if (t > D + 1400) { t = 0; tapsRef.current = []; }
              }
              last = now;
              tRef.current = t;
              const taps = tapsRef.current.map((tp) => ({ x: tp.x, y: tp.y, age: t - tp.at })).filter((tp) => tp.age >= 0 && tp.age < 520);
              tapsRef.current = tapsRef.current.filter((tp) => t - tp.at < 520);
              try { ui.draw(ctx, compiled, t, { taps }); } catch (e) { if (!drawErr) { drawErr = true; setErr('绘制失败：' + (e && e.message ? e.message : e)); } }
              raf = requestAnimationFrame(loop);
            };
            raf = requestAnimationFrame(loop);
          } catch (e) {
            if (alive) setErr('预览失败：' + (e && e.message ? e.message : e));
          }
        })();
        return () => { alive = false; if (raf) cancelAnimationFrame(raf); };
      }, [scene, theme]);
      const previewFeed = () => {
        if (!feedRef.current) {
          try { feedRef.current = JSON.parse(localStorage.getItem('dsh-aquarium:phone-feed-preview') || '{}') || {}; }
          catch { feedRef.current = {}; }
        }
        return feedRef.current;
      };
      const pickFeed = (kind, videoId = '') => {
        try {
          if (!window.PhoneUI || !window.PhoneUI.feed) { setErr('视频池还没加载好'); return; }
          const st = previewFeed();
          const ctx = { nickname: phoneUserName(), now: new Date(), familiarity: 1 };
          const r = kind === 'moments' ? window.PhoneUI.feed.pickMoments(st, ctx) : window.PhoneUI.feed.pick(st, { ...ctx, formats: ['video'], ...(videoId ? { videoId } : {}) });
          if (!r || !r.scene) return;
          feedRef.current = r.state || st;
          try { localStorage.setItem('dsh-aquarium:phone-feed-preview', JSON.stringify(feedRef.current)); } catch { /* ignore */ }
          setCustom(r.scene);
          setCustomLabel(kind === 'moments' ? '朋友圈池随机' : (videoId === 'payday' ? '小绿龙 · Payday' : (videoId ? '小绿龙 · 封印者 PVP' : '视频池随机')));
        } catch (e) { setErr('抽视频失败：' + (e && e.message ? e.message : e)); }
      };
      const pickScene = (name) => { setCustom(null); setCustomLabel(''); setSceneName(name); };
      const onTap = (e) => {
        const cv = canvasRef.current; if (!cv || !scene) return;
        const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
        const x = Math.max(0, Math.min(400, (e.clientX - r.left) / r.width * 400));
        const y = Math.max(0, Math.min(826, (e.clientY - r.top) / r.height * 826));
        tapsRef.current.push({ x, y, at: tRef.current });
        if (tapsRef.current.length > 4) tapsRef.current.shift();
      };
      const selValue = custom ? '__custom__' : sceneName;
      const btnStyle = (on) => ({ ...S.button, ...(on ? S.primary : null) });
      return h('div', { style: S.card },
        h('div', { style: { fontSize: '14px', fontWeight: 600, opacity: .85, letterSpacing: '.02em' } }, '手机屏幕内容'),
        h('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-start' } },
          h('canvas', {
            ref: canvasRef, width: 800, height: 1652, onClick: onTap,
            style: { width: '180px', height: '372px', borderRadius: '22px', background: '#05060a', border: '1px solid rgba(0,0,0,.18)', cursor: 'pointer', flex: 'none' },
          }),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, minWidth: '220px' } },
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
              h('select', {
                value: selValue,
                style: { ...S.input, width: '100%', flex: '1 1 200px' },
                onChange: (e) => { if (e.target.value !== '__custom__') pickScene(e.target.value); },
              },
                custom ? h('option', { value: '__custom__' }, customLabel || '（随机池）') : null,
                ...names.map((n) => h('option', { key: n, value: n }, n)))),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              h('button', { style: btnStyle(playing), onClick: () => setPlaying((p) => !p) }, playing ? '⏸ 暂停' : '▶ 播放'),
              h('button', { style: btnStyle(theme === 'light'), onClick: () => setTheme('light') }, '浅色'),
              h('button', { style: btnStyle(theme === 'dark'), onClick: () => setTheme('dark') }, '深色')),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              h('button', { style: S.button, onClick: () => pickFeed('video') }, '🎲 刷视频池'),
              h('button', { style: S.button, onClick: () => pickFeed('video', 'groupowner') }, '🎮 小绿龙·封印者'),
              h('button', { style: S.button, onClick: () => pickFeed('video', 'payday') }, '🎮 小绿龙·Payday'),
              h('button', { style: S.button, onClick: () => pickFeed('moments') }, '🎲 刷朋友圈')),
            info ? h('div', { style: S.meta }, info) : null,
            say ? h('div', { style: S.hint }, '小胖鱼：' + say) : null,
            err ? h('div', { style: { ...S.hint, color: 'var(--dsw-alias-state-error-primary, #d6453d)' } }, err) : null)));
    }

    // ── 设置 → 待办与灵感（0.46.0 改版）────────────────────────────────────
    // 顶部分段切换「待办 / 灵感」，右边数字是未完成数；样式沿用现有 S，主色 #4D6BFE。
    const TI_API_TODO = '/api/aquarium/todos';
    const TI_API_IDEA = '/api/aquarium/ideas';
    const TI_API_SET = '/api/aquarium/settings';
    const TI_ACCENT = '#3d5be0';
    const TI_GLASS_KEY = 'dsh-aquarium:glass-todo-on';
    const TI_EAT_KEY = 'dsh-aquarium:todo-eat-on';
    const TI_IDEA_SHOW_KEY = 'dsh-aquarium:ideas-on';
    const tiPad2 = (n) => String(n).padStart(2, '0');
    const tiTime = (ms) => {
      const d = new Date(Number(ms) || Date.now());
      return `${tiPad2(d.getMonth() + 1)}.${tiPad2(d.getDate())} ${tiPad2(d.getHours())}:${tiPad2(d.getMinutes())}`;
    };
    const tiFullTime = (ms) => {
      const d = new Date(Number(ms) || Date.now());
      return `${d.getFullYear()}.${tiPad2(d.getMonth() + 1)}.${tiPad2(d.getDate())} ${tiPad2(d.getHours())}:${tiPad2(d.getMinutes())}`;
    };
    const tiSameDay = (ms, now = Date.now()) => {
      const a = new Date(Number(ms) || 0), b = new Date(now);
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    };
    const tiFileDay = (d = new Date()) => `${d.getFullYear()}${tiPad2(d.getMonth() + 1)}${tiPad2(d.getDate())}`;
    const tiDownload = (name, text) => {
      try {
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }, 1500);
      } catch { /* ignore */ }
    };
    function TiToggle({ on, onChange, disabled, label }) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, disabled: !!disabled, onClick: onChange,
        className: 'aq-sw',
      }, h('i'));
    }

    function TodoIdeaSettings() {
      const [tab, setTab] = useState('todo');
      const [todos, setTodos] = useState(null);
      const [receipt, setReceipt] = useState(null);
      const [ideas, setIdeas] = useState(null);
      const [busy, setBusy] = useState(false);
      const [err, setErr] = useState('');
      const [host, setHost] = useState({ autoTodo: true, carryOver: true, autoIdea: true });
      const [tFilter, setTFilter] = useState('open');
      const [iFilter, setIFilter] = useState('all');
      const [iQuery, setIQuery] = useState('');
      const [hoverTodo, setHoverTodo] = useState('');
      const [hoverIdea, setHoverIdea] = useState('');
      const [editTodo, setEditTodo] = useState(null);
      const [editIdea, setEditIdea] = useState(null);
      const [addText, setAddText] = useState('');
      const [glassOn, setGlassOn] = useState(() => { try { return localStorage.getItem(TI_GLASS_KEY) !== '0'; } catch { return true; } });
      const [eatOn, setEatOn] = useState(() => { try { return localStorage.getItem(TI_EAT_KEY) !== '0'; } catch { return true; } });
      const [ideaShow, setIdeaShow] = useState(() => { try { return localStorage.getItem(TI_IDEA_SHOW_KEY) !== '0'; } catch { return true; } });

      const [styleState, setStyleState] = useState(() => ReceiptStyle.read());
      const [pasteText, setPasteText] = useState(null);
      const [styleTheme, setStyleTheme] = useState(() => { try { return document.body?.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'; } catch { return 'dark'; } });
      const pingTodos = () => { try { window.dispatchEvent(new Event('dsh-aquarium:todos')); } catch { /* ignore */ } };
      const pingIdeas = () => { try { window.dispatchEvent(new Event('dsh-aquarium:ideas')); } catch { /* ignore */ } };

      const loadTodos = useCallback(async (quiet) => {
        try {
          const r = await fetch(TI_API_TODO, { cache: 'no-store' });
          const j = await r.json();
          if (!j || !j.ok) throw new Error('加载待办失败');
          setTodos(Array.isArray(j.items) ? j.items : []);
          setReceipt(j.receipt || null);
          if (!quiet) setErr('');
        } catch (e) {
          if (!quiet) setErr(String(e?.message || e));
          setTodos((old) => old || []);
        }
      }, []);
      const loadIdeas = useCallback(async (quiet) => {
        try {
          const r = await fetch(TI_API_IDEA, { cache: 'no-store' });
          const j = await r.json();
          if (!j || !j.ok) throw new Error('加载灵感失败');
          setIdeas(Array.isArray(j.items) ? j.items : []);
          if (!quiet) setErr('');
        } catch (e) {
          if (!quiet) setErr(String(e?.message || e));
          setIdeas((old) => old || []);
        }
      }, []);
      const loadHost = useCallback(async () => {
        try {
          const r = await fetch(TI_API_SET, { cache: 'no-store' });
          const j = await r.json();
          if (j && j.ok && j.settings) setHost((prev) => ({ ...prev, ...j.settings }));
        } catch { /* 用旧值 */ }
      }, []);
      useEffect(() => { void loadTodos(); void loadIdeas(); void loadHost(); }, [loadTodos, loadIdeas, loadHost]);
      useEffect(() => {
        const t = setInterval(() => { void loadTodos(true); void loadIdeas(true); }, 4000);
        const onIdeasChanged = () => { void loadIdeas(true); };
        window.addEventListener('dsh-aquarium:ideas-changed', onIdeasChanged);
        return () => { clearInterval(t); window.removeEventListener('dsh-aquarium:ideas-changed', onIdeasChanged); };
      }, [loadTodos, loadIdeas]);

      const postJson = async (url, body) => {
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json();
        if (!j || !j.ok) throw new Error('操作失败');
        return j;
      };
      const actTodo = async (payload, confirmText) => {
        if (confirmText && !window.confirm(confirmText)) return;
        setBusy(true);
        try {
          const j = await postJson(TI_API_TODO, payload);
          setTodos(Array.isArray(j.items) ? j.items : []);
          if (j.receipt) setReceipt(j.receipt);
          setErr('');
          pingTodos();
          pingIdeas();   // 待办完成可能让「转成待办」的灵感自动标已实现
        } catch (e) { setErr(String(e?.message || e)); } finally { setBusy(false); }
      };
      const actIdea = async (payload, confirmText) => {
        if (confirmText && !window.confirm(confirmText)) return;
        setBusy(true);
        try {
          const j = await postJson(TI_API_IDEA, payload);
          if (Array.isArray(j.items)) setIdeas(j.items);
          if (Array.isArray(j.todos)) setTodos(j.todos);
          if (j.receipt) setReceipt(j.receipt);
          setErr('');
          pingIdeas();
          if (Array.isArray(j.todos)) pingTodos();
        } catch (e) { setErr(String(e?.message || e)); } finally { setBusy(false); }
      };
      const saveHost = async (patch) => {
        setBusy(true);
        try {
          const j = await postJson(TI_API_SET, patch);
          if (j.settings) setHost((prev) => ({ ...prev, ...j.settings }));
          setErr('');
        } catch (e) { setErr(String(e?.message || e)); } finally { setBusy(false); }
      };
      const toggleLocal = (key, on, setOn, ping) => {
        const next = !on;
        try { if (next) localStorage.removeItem(key); else localStorage.setItem(key, '0'); } catch { /* ignore */ }
        setOn(next);
        try { ping && ping(); } catch { /* ignore */ }
      };
      const saveEditTodo = () => {
        if (!editTodo) return;
        const text = String(editTodo.text || '').trim();
        if (!text) return;
        setEditTodo(null);
        void actTodo({ action: 'edit', id: editTodo.id, text });
      };
      const saveEditIdea = () => {
        if (!editIdea) return;
        const title = [...String(editIdea.title || '').trim()].slice(0, 8).join('');
        if (!title) return;
        setEditIdea(null);
        void actIdea({ action: 'title', id: editIdea.id, title });
      };
      const addTodoManual = () => {
        const text = String(addText || '').trim();
        if (!text) return;
        setAddText('');
        void actTodo({ action: 'add', items: [text], source: '' });
      };

      const todoList = todos || [];
      const openTodos = todoList.filter((it) => !it.done).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const doneTodos = todoList.filter((it) => it.done).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const ideaList = ideas || [];
      const openIdeas = ideaList.filter((it) => !(it.realizedAt || it.done));
      const doneIdeas = ideaList.filter((it) => it.realizedAt || it.done);
      const openCountT = openTodos.length, openCountI = openIdeas.length;

      const tagStyle = (blue) => ({
        display: 'inline-block', fontSize: '12px', lineHeight: '15px', padding: '0 4px', borderRadius: '4px',
        border: `1px solid ${blue ? 'rgba(77,107,254,.55)' : 'rgba(128,128,128,.4)'}`,
        color: blue ? 'var(--link, #4D6BFE)' : 'var(--dsw-alias-label-secondary, rgba(128,128,128,.9))',
        opacity: blue ? 1 : .8, whiteSpace: 'nowrap', flex: '0 0 auto',
      });
      const smallBtn = { ...S.button, padding: '2px 8px', fontSize: '12px', borderRadius: '6px' };
      const pill = (active, label, onClick) => h('button', {
        type: 'button', onClick,
        style: {
          border: 'none', borderRadius: '999px', padding: '5px 12px', fontSize: '12px', cursor: 'pointer',
          background: active ? 'rgba(77,107,254,.16)' : 'transparent',
          color: active ? TI_ACCENT : 'var(--dsw-alias-label-secondary, inherit)', fontWeight: active ? 600 : 400,
        },
      }, label);
      const switchRow = (label, desc, on, onChange, disabled) => h('div', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '9px 0' },
      },
        h('div', { style: { minWidth: 0 } },
          h('div', { style: { fontSize: '13px', fontWeight: 600 } }, label),
          desc ? h('div', { style: { fontSize: '12px', opacity: .6, marginTop: '2px', lineHeight: '1.55' } }, desc) : null),
        h(TiToggle, { on, onChange, disabled, label }));

      // 待办行
      const renderTodoRow = (it, isDone) => {
        const hovered = hoverTodo === it.id;
        const editing = editTodo && editTodo.id === it.id;
        const isNew = !it.carriedFrom && tiSameDay(it.createdAt);
        const tag = it.carriedFrom
          ? h('span', { style: tagStyle(false), title: `来自 NO.${String(it.carriedFrom).padStart(4, '0')} 的昨日待办` }, '昨日')
          : (isNew ? h('span', { style: tagStyle(true) }, 'NEW') : null);
        const meta = isDone
          ? `完成于 ${tiTime(it.doneAt || it.createdAt)}`
          : `${it.source ? `来自「${it.source}」` : '手动添加'} · ${tiTime(it.createdAt)}`;
        return h('div', {
          key: it.id,
          onMouseEnter: () => setHoverTodo(it.id),
          onMouseLeave: () => setHoverTodo(''),
          onFocus: () => setHoverTodo(it.id),
          style: {
            display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '9px 10px', borderRadius: '10px',
            background: hovered ? 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.10))' : 'transparent',
            opacity: isDone ? .42 : 1, transition: 'background .12s ease',
          },
        },
          h('button', {
            type: 'button', title: isDone ? '标记为未完成' : '标记为已完成', 'aria-label': `${isDone ? '标记为未完成' : '标记为已完成'}：${it.text}`, disabled: busy,
            onClick: () => { void actTodo({ action: 'toggle', id: it.id }); },
            style: {
              border: `1.5px solid ${isDone ? TI_ACCENT : 'var(--dsw-alias-border-l2, rgba(128,128,128,.55))'}`,
              background: isDone ? TI_ACCENT : 'transparent', color: '#fff', borderRadius: '5px',
              width: '22px', height: '22px', lineHeight: '18px', fontSize: '12px', padding: 0, marginTop: '1px',
              cursor: 'pointer', flex: '0 0 auto',
            },
          }, isDone ? '✓' : ''),
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            editing
              ? h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
                  h('input', {
                    value: editTodo.text, autoFocus: true, maxLength: 80,
                    onChange: (e) => setEditTodo({ ...editTodo, text: e.target.value }),
                    onKeyDown: (e) => { if (e.key === 'Enter') saveEditTodo(); else if (e.key === 'Escape') setEditTodo(null); },
                    style: { ...S.input, flex: '1 1 160px', minWidth: '120px' },
                  }),
                  h('button', { style: smallBtn, disabled: busy, onClick: saveEditTodo }, '保存'),
                  h('button', { style: smallBtn, onClick: () => setEditTodo(null) }, '取消'))
              : h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  h('span', { style: { fontSize: '13px', lineHeight: '1.5', wordBreak: 'break-word', textDecoration: 'none' } }, it.text), tag),
            h('div', { style: { fontSize: '12px', opacity: .55, marginTop: '3px' } }, meta)),
          hovered && !editing
            ? h('div', { style: { display: 'flex', gap: '5px', flex: '0 0 auto', alignItems: 'center' } },
                h('button', { style: smallBtn, disabled: busy, onClick: () => setEditTodo({ id: it.id, text: it.text }) }, '编辑'),
                h('button', { style: smallBtn, disabled: busy, onClick: () => { void actTodo({ action: 'remove', ids: [it.id] }); } }, '删除'))
            : null);
      };

      const exportTodosMd = () => {
        const lines = [
          `# 待办清单${receipt ? ` · NO.${String(receipt.no).padStart(4, '0')}` : ''}`,
          `> 导出时间：${tiFullTime(Date.now())}${receipt ? ` · 小票日期 ${receipt.day}` : ''}`,
          '',
          `## 进行中（${openTodos.length}）`,
          ...openTodos.map((it) => `- [ ] ${it.text}${it.carriedFrom ? ` （昨日 · NO.${String(it.carriedFrom).padStart(4, '0')}）` : ''}${it.source ? ` — 来自「${it.source}」` : ''} · ${tiTime(it.createdAt)}`),
          '',
          `## 已完成（${doneTodos.length}）`,
          ...doneTodos.map((it) => `- [x] ${it.text} — 完成于 ${tiTime(it.doneAt || it.createdAt)}`),
        ];
        tiDownload(`待办-${tiFileDay()}.md`, lines.join('\n') + '\n');
      };

      // 灵感预览（跟玻璃一致：置顶优先，最多 5 条，不够用最近的补）
      const previewLines = (() => {
        const list = ideaList.filter((it) => it && String(it.title || it.full || it.text || '').trim());
        const sorted = [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const pinned = sorted.filter((it) => it.pinned === true);
        const unseen = sorted.filter((it) => it.pinned !== true && !it.seen && !(it.realizedAt || it.done));
        const rest = sorted.filter((it) => it.pinned !== true && !unseen.includes(it));
        return [...pinned, ...unseen, ...rest].slice(0, 5);
      })();
      const isDarkTheme = (() => { try { return !!document.body?.hasAttribute('data-ds-dark-theme'); } catch { return true; } })();
      const ideaTitle = (it) => [...String(it.title || it.full || it.text || '').trim()].slice(0, 8).join('');

      const filteredIdeas = ideaList
        .filter((it) => {
          const realized = !!(it.realizedAt || it.done);
          if (iFilter === 'open' && realized) return false;
          if (iFilter === 'done' && !realized) return false;
          const q = String(iQuery || '').trim().toLowerCase();
          if (q) {
            const hay = `${it.title || ''} ${it.full || it.text || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => (Number(b.pinned === true) - Number(a.pinned === true)) || ((b.createdAt || 0) - (a.createdAt || 0)));

      const exportIdeasMd = () => {
        const lines = [
          '# 灵感',
          `> 导出时间：${tiFullTime(Date.now())} · 未实现 ${openIdeas.length} / 已实现 ${doneIdeas.length}`,
          '',
          ...ideaList
            .slice()
            .sort((a, b) => (Number(b.pinned === true) - Number(a.pinned === true)) || ((b.createdAt || 0) - (a.createdAt || 0)))
            .flatMap((it) => [
              `## ${it.realizedAt || it.done ? '[已实现] ' : ''}${ideaTitle(it)}`,
              it.full || it.text || '',
              `> ${tiFullTime(it.createdAt)}${it.source ? ` · 来自「${it.source}」` : ''}${it.pinned ? ' · 置顶' : ''}${(it.realizedAt || it.done) ? ` · 实现于 ${tiFullTime(it.realizedAt || it.createdAt)}` : ''}`,
              '',
            ]),
        ];
        tiDownload(`灵感-${tiFileDay()}.md`, lines.join('\n') + '\n');
      };

      const renderIdeaRow = (it) => {
        const realized = !!(it.realizedAt || it.done);
        const hovered = hoverIdea === it.id;
        const editing = editIdea && editIdea.id === it.id;
        const title = ideaTitle(it);
        return h('div', {
          key: it.id,
          onMouseEnter: () => setHoverIdea(it.id),
          onMouseLeave: () => setHoverIdea(''),
          onFocus: () => setHoverIdea(it.id),
          style: {
            display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '10px 8px', borderRadius: '10px',
            background: hovered ? 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.10))' : 'transparent',
            opacity: realized ? .42 : 1,
          },
        },
          h('button', {
            type: 'button', title: it.pinned ? '取消置顶' : '置顶（优先上玻璃）', disabled: busy,
            onClick: () => { void actIdea({ action: it.pinned ? 'unpin' : 'pin', ids: [it.id] }); },
            style: {
              border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 2px', fontSize: '13px', lineHeight: '22px',
              color: it.pinned ? TI_ACCENT : 'inherit', opacity: it.pinned ? 1 : .4, flex: '0 0 auto',
            },
          }, it.pinned ? '📌' : '📌'),
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            editing
              ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  h('input', {
                    value: editIdea.title, autoFocus: true, maxLength: 8,
                    onChange: (e) => setEditIdea({ ...editIdea, title: [...e.target.value].slice(0, 8).join('') }),
                    onKeyDown: (e) => { if (e.key === 'Enter') saveEditIdea(); else if (e.key === 'Escape') setEditIdea(null); },
                    style: { ...S.input, width: '110px', fontFamily: "'Aquarium Xiaolai','Xiaolai SC','Xiaolai',sans-serif", fontSize: '16px' },
                  }),
                  h('span', { style: S.hint }, `${[...String(editIdea.title || '')].length}/8`),
                  h('button', { style: smallBtn, disabled: busy, onClick: saveEditIdea }, '保存'),
                  h('button', { style: smallBtn, onClick: () => setEditIdea(null) }, '取消'))
              : h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '5px', flexWrap: 'wrap' } },
                  !it.seen && !realized ? h('span', { style: { color: '#d9b667', fontSize: '13px', textShadow: '0 0 6px rgba(217,182,103,.7)' } }, '✦') : null,
                  h('span', {
                    style: {
                      fontFamily: "'Aquarium Xiaolai','Xiaolai SC','Xiaolai',sans-serif", fontSize: '17px', lineHeight: '1.45', fontWeight: 600,
                      color: isDarkTheme ? '#f1f5ff' : '#26356b',
                      textShadow: isDarkTheme ? '0 0 4px rgba(169,198,245,.52)' : 'none',
                      textDecoration: realized ? 'line-through' : 'none', wordBreak: 'break-word',
                    },
                  }, title)),
            h('div', { style: { fontSize: '12.5px', lineHeight: '1.55', opacity: .8, marginTop: '3px', wordBreak: 'break-word' } }, it.full || it.text || ''),
            h('div', { style: { fontSize: '12px', opacity: .55, marginTop: '3px' } },
              `${it.realizedAt || it.done ? `已实现 · ${tiTime(it.realizedAt || it.createdAt)}` : tiTime(it.createdAt)}${it.source ? ` · 来自「${it.source}」` : ''}${it.todoId ? ' · 已转待办' : ''}`)),
          (hovered || editing)
            ? h('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap', flex: '0 0 auto', justifyContent: 'flex-end', maxWidth: '210px' } },
                h('button', { style: smallBtn, disabled: busy, onClick: () => setEditIdea({ id: it.id, title }) }, `✎ 改短标题 ${[...title].length}/8`),
                h('button', { style: smallBtn, disabled: busy || !!it.todoId, title: it.todoId ? '已经转成待办了' : '转成待办', onClick: () => { void actIdea({ action: 'toTodo', id: it.id }); } }, '转成待办'),
                h('button', { style: smallBtn, disabled: busy, onClick: () => { void actIdea({ action: realized ? 'undo' : 'done', ids: [it.id] }); } }, realized ? '改回未实现' : '标记实现'),
                h('button', { style: smallBtn, disabled: busy, onClick: () => { void actIdea({ action: 'remove', ids: [it.id] }); } }, '删除'))
            : null);
      };

      const todoPanel = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { style: S.card },
          switchRow('自动整理待办', '你说要做的，和助手建议你做的，都会记上。', host.autoTodo !== false,
            () => { void saveHost({ autoTodo: host.autoTodo === false }); }, busy),
          switchRow('全部完成后，小票被小胖鱼吃掉', '30 秒内点一下鱼，能让她吐回来。', eatOn,
            () => toggleLocal(TI_EAT_KEY, eatOn, setEatOn), busy || !glassOn),
          switchRow('跨天时把没做完的带到新单', '关掉的话，过了零点没做完的也会清掉。', host.carryOver !== false,
            () => { void saveHost({ carryOver: host.carryOver === false }); }, busy),
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingTop: '4px', borderTop: '0.5px solid rgba(128,128,128,.15)' } },
            h('div', { style: { fontSize: '13px', fontWeight: 600 } }, '在玻璃上挂小票'),
            h(TiToggle, { on: glassOn, disabled: busy, label: '在玻璃上挂小票', onChange: () => toggleLocal(TI_GLASS_KEY, glassOn, setGlassOn, pingTodos) }))),
        h('div', { style: S.card },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' } },
              pill(tFilter === 'open', `进行中 ${openTodos.length}`, () => setTFilter('open')),
              pill(tFilter === 'done', `已完成 ${doneTodos.length}`, () => setTFilter('done'))),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
              receipt ? h('span', { style: { fontSize: '12px', opacity: .55, fontFamily: 'var(--ds-font-family-code, monospace)' } }, `NO.${String(receipt.no).padStart(4, '0')}`) : null,
              h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy || !todoList.length, onClick: exportTodosMd }, '导出 Markdown'))),
          todos === null
            ? h('div', { style: S.hint }, '加载待办中…')
            : (tFilter === 'open' ? openTodos : doneTodos).length === 0 && (tFilter === 'done' || doneTodos.length === 0)
              ? h('div', { style: S.hint }, tFilter === 'open' ? '没有进行中的待办。' : '还没有已完成的待办。')
              : h('div', null,
                  tFilter === 'open'
                    ? openTodos.map((it) => renderTodoRow(it, false))
                    : doneTodos.map((it) => renderTodoRow(it, true)),
                  tFilter === 'open' && doneTodos.length > 0
                    ? h('div', null,
                        h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', margin: '10px 0 4px' } },
                          h('span', { style: { fontSize: '12px', opacity: .5, whiteSpace: 'nowrap' } }, '已完成'),
                          h('span', { style: { flex: '1 1 auto', borderTop: '1px dashed rgba(128,128,128,.28)' } }),
                          h('span', { style: { fontSize: '12px', opacity: .45, whiteSpace: 'nowrap' } }, '明天换新单时会清掉')),
                        doneTodos.map((it) => renderTodoRow(it, true)))
                    : null),
          h('input', {
            value: addText, placeholder: '+ 手动添加一条待办，回车保存', disabled: busy, maxLength: 80,
            onChange: (e) => setAddText(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') addTodoManual(); },
            style: { ...S.input, width: '100%', boxSizing: 'border-box', marginTop: '8px' },
          })),
        todoList.length ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          h('span', { style: S.hint }, `未完成 ${openTodos.length} · 已完成 ${doneTodos.length}`),
          h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy || doneTodos.length === 0, onClick: () => { void actTodo({ action: 'clear', doneOnly: true }); } }, '清除已完成'),
          h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy, onClick: () => { void actTodo({ action: 'clear' }, '清空全部待办？'); } }, '清空全部')) : null);

      const ideaPanel = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { style: S.card },
          switchRow('自动记录灵感', '你说「记一下」「有个想法」时才记。', host.autoIdea !== false,
            () => { void saveHost({ autoIdea: host.autoIdea === false }); }, busy),
          switchRow('在玻璃上显示', '按住小票旁的荧光笔就能看到。', ideaShow,
            () => toggleLocal(TI_IDEA_SHOW_KEY, ideaShow, setIdeaShow, pingIdeas), busy)),
        h('div', { style: { ...S.card, display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' } },
          h('div', { style: { flex: '1 1 190px', minWidth: 0 } },
            h('div', { style: { fontSize: '13px', fontWeight: 600, marginBottom: '4px' } }, '玻璃预览'),
            h('div', { style: { fontSize: '12px', opacity: .6, lineHeight: '1.6' } }, '最多 5 条，置顶的排前面。金星是还没看过的。')),
          h('div', {
            style: {
              flex: '0 1 220px', minHeight: '132px', borderRadius: '10px', padding: '12px 14px',
              background: isDarkTheme ? '#0a0f1a' : '#eef2fb',
              border: `0.5px solid ${isDarkTheme ? 'rgba(120,150,210,.22)' : 'rgba(60,90,150,.18)'}`,
              display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '3px', overflow: 'hidden',
            },
          },
            previewLines.length === 0
              ? h('div', { style: { fontSize: '12px', opacity: .45, textAlign: 'center' } }, '还没有灵感')
              : previewLines.map((it, i) => {
                  const realized = !!(it.realizedAt || it.done);
                  return h('div', {
                    key: it.id,
                    style: {
                      fontFamily: "'Aquarium Xiaolai','Xiaolai SC','Xiaolai',sans-serif", fontSize: '16px', lineHeight: '1.5',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      transform: `rotate(${i % 2 === 0 ? -1.2 : 1}deg)`, transformOrigin: 'left center',
                      opacity: realized ? .42 : 1, textDecoration: realized ? 'line-through' : 'none',
                      color: isDarkTheme ? '#f1f5ff' : '#26356b',
                      textShadow: realized ? 'none' : (isDarkTheme ? '0 0 2px #a9c6f5,0 0 6px #a9c6f5,0 0 12px rgba(74,102,168,.9)' : '0 0 4px rgba(111,146,220,.5)'),
                    },
                  },
                    !it.seen && !realized ? h('span', { style: { color: '#d9b667', marginRight: '0.35em', textShadow: '0 0 6px rgba(217,182,103,.7)' } }, '✦') : null,
                    ideaTitle(it));
                }))),
        h('div', { style: S.card },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' } },
            h('input', {
              value: iQuery, placeholder: '搜索标题或原文', disabled: busy,
              onChange: (e) => setIQuery(e.target.value),
              style: { ...S.input, flex: '1 1 160px', minWidth: '130px', padding: '5px 10px', fontSize: '12px' },
            }),
            pill(iFilter === 'all', `全部 ${ideaList.length}`, () => setIFilter('all')),
            pill(iFilter === 'open', `未实现 ${openCountI}`, () => setIFilter('open')),
            pill(iFilter === 'done', `已实现 ${doneIdeas.length}`, () => setIFilter('done')),
            h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy || !ideaList.length, onClick: exportIdeasMd }, '导出 Markdown')),
          ideas === null
            ? h('div', { style: S.hint }, '加载灵感中…')
            : filteredIdeas.length === 0
              ? h('div', { style: S.hint }, ideaList.length ? '没有匹配的灵感。' : '还没有记下灵感。')
              : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } }, filteredIdeas.map(renderIdeaRow))),
        ideaList.length ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          h('span', { style: S.hint }, `未实现 ${openIdeas.length} · 已实现 ${doneIdeas.length}`),
          h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy || doneIdeas.length === 0, onClick: () => { void actIdea({ action: 'undo', ids: doneIdeas.map((it) => it.id) }); } }, '全部改回未实现'),
          h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy || doneIdeas.length === 0, onClick: () => { void actIdea({ action: 'clear', doneOnly: true }); } }, '清除已实现'),
          h('button', { style: { ...S.button, padding: '4px 10px', fontSize: '12px' }, disabled: busy, onClick: () => { void actIdea({ action: 'clear' }, '清空全部灵感？'); } }, '清空全部')) : null);

      const patchStyle = (fn) => {
        setStyleState((prev) => {
          const base = {
            params: { ...prev.params },
            colors: { dark: { ...((prev.colors && prev.colors.dark) || {}) }, light: { ...((prev.colors && prev.colors.light) || {}) } },
          };
          try { fn(base); } catch { /* ignore */ }
          base.params = ReceiptStyle.sanitizeParams(base.params);
          ReceiptStyle.write(base);
          try { window.dispatchEvent(new Event('dsh-aquarium:receipt-style')); } catch { /* ignore */ }
          return base;
        });
      };
      const sp = styleState.params;
      const sc = ReceiptStyle.themeFor(styleState, styleTheme === 'light');
      const previewSvg = TiPreview.render(styleState, styleTheme, todoList, receipt, ideaList);
      const styleGroupTitle = { pos: '窗口与位置', size: '小票尺寸', text: '文字与文案', edge: '花边 · 锯齿 · 阴影', cup: '吸盘', pen: '荧光笔（灵感）', parts: '印章 · 条码 · 元素开关', idea: '灵感荧光字（右侧，按住笔才显示）' };
      const styleInput = { ...S.input, flex: '1 1 110px', minWidth: '90px', padding: '4px 8px', fontSize: '12px' };
      const groupEls = ['pos', 'size', 'text', 'edge', 'cup', 'pen', 'parts', 'idea'].map((g) => {
        const defs = RS_DEFS.filter((d) => d[1] === g);
        const checks = RS_CHECKS.filter((x) => x[1] === g);
        const rows = [];
        for (const [k, , label, min, max, step, def, unit] of defs) {
          const raw = Number(sp[k]);
          const shown = k === 'shadowA' && raw < 0 ? sc.shadowA : (Number.isFinite(raw) ? raw : def);
          rows.push(h('div', { key: k, style: { display: 'grid', gridTemplateColumns: '118px minmax(0,1fr) 48px', alignItems: 'center', gap: '8px', margin: '5px 0' } },
            h('span', { style: { fontSize: '12px', opacity: .65 } }, label),
            h('input', {
              type: 'range', min, max, step, value: shown, 'aria-label': (styleGroupTitle[g] || g) + ' · ' + label,
              style: { width: '100%', accentColor: TI_ACCENT },
              onChange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) patchStyle((s) => { s.params[k] = v; }); },
            }),
            h('span', { style: { fontSize: '12px', opacity: .6, textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, ReceiptStyle.fmtVal(shown, unit))));
        }
        if (g === 'text') {
          for (const [k, label, defVal] of RS_TEXT_DEFS) {
            rows.push(h('div', { key: 'txt_' + k, style: { display: 'grid', gridTemplateColumns: '118px minmax(0,1fr)', alignItems: 'center', gap: '8px', margin: '5px 0' } },
              h('span', { style: { fontSize: '12px', opacity: .65 } }, label),
              h('input', {
                type: 'text', 'aria-label': label, value: sp[k] == null ? defVal : String(sp[k]), maxLength: 80, style: styleInput,
                onChange: (e) => { const v = e.target.value; patchStyle((s) => { s.params[k] = v; }); },
              })));
          }
        }
        for (const [k, , label, defVal] of checks) {
          rows.push(h('label', { key: k, style: { display: 'flex', alignItems: 'center', gap: '8px', margin: '5px 0', fontSize: '12px', cursor: 'pointer' } },
            h('input', {
              type: 'checkbox', checked: sp[k] !== false, style: { accentColor: TI_ACCENT },
              onChange: (e) => { const v = !!e.target.checked; patchStyle((s) => { s.params[k] = v; }); },
            }),
            h('span', null, label)));
        }
        return h('details', { key: g, style: { border: '0.5px solid rgba(128,128,128,.2)', borderRadius: '8px', padding: '4px 10px', margin: '6px 0' } },
          h('summary', { style: { cursor: 'pointer', fontSize: '12px', fontWeight: 600, padding: '4px 0' } }, styleGroupTitle[g] || g),
          h('div', null, rows));
      });
      const colorRows = RS_COLORS.map(([k, label]) => h('div', { key: k, style: { display: 'grid', gridTemplateColumns: '118px minmax(0,1fr) 64px', alignItems: 'center', gap: '8px', margin: '5px 0' } },
        h('span', { style: { fontSize: '12px', opacity: .65 } }, label),
        h('input', {
          type: 'color', 'aria-label': label, value: ReceiptStyle.toHex(sc[k] || '#000000'),
          style: { width: '100%', height: '24px', border: '0.5px solid rgba(128,128,128,.3)', borderRadius: '6px', background: 'none', padding: '0 2px' },
          onChange: (e) => { const v = e.target.value; patchStyle((s) => { s.colors = s.colors || {}; s.colors[styleTheme] = s.colors[styleTheme] || {}; s.colors[styleTheme][k] = v; }); },
        }),
        h('span', { style: { fontSize: '12px', opacity: .5, fontFamily: 'monospace' } }, ReceiptStyle.toHex(sc[k] || '#000000'))));
      const stylePanel = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: '12px', opacity: .6 } }, '预览主题'),
          ['dark', 'light'].map((th) => h('button', {
            key: th, type: 'button', onClick: () => setStyleTheme(th),
            style: { ...S.button, padding: '3px 10px', fontSize: '12px', ...(styleTheme === th ? { borderColor: TI_ACCENT, color: TI_ACCENT } : {}) },
          }, th === 'dark' ? '暗色' : '亮色')),
          h('button', {
            type: 'button', style: { ...S.button, padding: '3px 10px', fontSize: '12px' },
            onClick: () => patchStyle((s) => { s.params.collapsed = !s.params.collapsed; }),
          }, sp.collapsed ? '小票：收起中（点展开）' : '小票：展开中（点收起）')),
        h('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-start' } },
          h('div', {
            style: { flex: '1 1 280px', minWidth: '220px', maxWidth: '430px', borderRadius: '10px', overflow: 'hidden', border: '0.5px solid rgba(128,128,128,.25)' },
            dangerouslySetInnerHTML: { __html: previewSvg || '' },
          }),
          h('div', { style: { flex: '1 1 320px', minWidth: '260px' } },
            h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' } },
              h('button', {
                type: 'button', style: { ...S.button, padding: '4px 10px', fontSize: '12px' },
                onClick: () => { try { const txt = JSON.stringify({ params: styleState.params, colors: styleState.colors }, null, 2); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {}); else setPasteText(txt); } catch { /* ignore */ } },
              }, '复制参数 JSON'),
              h('button', {
                type: 'button', style: { ...S.button, padding: '4px 10px', fontSize: '12px' },
                onClick: () => {
                  // 桌面外壳（Electron）没有 window.prompt，所以用页内输入框
                  if (pasteText === null) { setPasteText(''); return; }
                  if (!pasteText.trim()) { setPasteText(null); return; }
                  try {
                    const j = JSON.parse(pasteText);
                    patchStyle((s) => {
                      Object.assign(s.params, ReceiptStyle.sanitizeParams(j.params || j));
                      if (j.colors && typeof j.colors === 'object') s.colors = { dark: { ...(j.colors.dark || {}) }, light: { ...(j.colors.light || {}) } };
                    });
                    setPasteText(null); setErr('');
                  } catch { setErr('这段参数读不出来，请从「复制参数」重新复制一次。'); }
                },
              }, pasteText === null ? '粘贴参数' : '用这段参数'),
              h('button', {
                type: 'button', style: { ...S.button, padding: '4px 10px', fontSize: '12px', color: 'var(--dsw-alias-state-error-primary, #d6453d)' },
                onClick: () => patchStyle((s) => { s.params = { ...ReceiptStyle.defaults }; s.colors = {}; }),
              }, '恢复默认参数'),
              h('button', {
                type: 'button', style: { ...S.button, padding: '4px 10px', fontSize: '12px' },
                onClick: () => patchStyle((s) => { s.params = { ...ReceiptStyle.defaults, collapsed: false }; s.colors = {}; }),
              }, '恢复默认并展开')),
            pasteText === null ? null : h('textarea', { value: pasteText, autoFocus: true, rows: 4, 'aria-label': '参数 JSON', placeholder: '把复制的参数贴在这里', onChange: (e) => setPasteText(e.target.value), style: { ...S.input, width: '100%', height: '92px', padding: '8px 10px', marginBottom: '8px', fontFamily: 'monospace', fontSize: '12px' } }),
            ...groupEls,
            h('details', { style: { border: '0.5px solid rgba(128,128,128,.2)', borderRadius: '8px', padding: '4px 10px', margin: '6px 0' } },
              h('summary', { style: { cursor: 'pointer', fontSize: '12px', fontWeight: 600, padding: '4px 0' } }, `颜色（当前预览主题：${styleTheme === 'dark' ? '暗色' : '亮色'}）`),
              h('div', null, colorRows)))));
      // 大多数人只想要「大一点 / 小一点」：一次按比例改十来个参数，细调收在下面。
      const SIZE_KEYS = ['w', 'padX', 'padY', 'gap', 'itemGap', 'titleSize', 'subSize', 'itemSize', 'dotSize', 'footSize', 'stampSize', 'cupScale', 'penScale'];
      const sizeOf = (k, r) => { const d = RS_DEFS.find((x) => x[0] === k); return Math.min(d[4], Math.max(d[3], Math.round(d[6] * r / d[5]) * d[5])); };
      const sizeNow = [.85, 1, 1.3].find((r) => SIZE_KEYS.every((k) => Math.abs(Number(sp[k]) - sizeOf(k, r)) < 1e-6));
      const sizeRow = h('div', { style: { ...S.card, marginTop: '12px', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' } },
        h('div', { style: { fontSize: '13px', fontWeight: 600 } }, '玻璃上的小票大小'),
        h('div', { className: 'aq-seg', role: 'radiogroup', 'aria-label': '小票大小' }, [[.85, '小'], [1, '标准'], [1.3, '大']].map(([r, name]) => h('button', { key: name, type: 'button', role: 'radio', 'aria-checked': sizeNow === r ? 'true' : 'false', onClick: () => patchStyle((s) => { for (const k of SIZE_KEYS) s.params[k] = sizeOf(k, r); }) }, name))));
      const styleDetails = h('details', { className: 'aq-fold', style: { ...S.card, marginTop: '12px', display: 'block' } },
        h('summary', { style: { cursor: 'pointer', fontSize: '13px', fontWeight: 600, listStyle: 'none' } }, '细调小票、荧光笔和灵感字'),
        h('div', { style: { marginTop: '10px' } }, stylePanel));

      return h('div', null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' } },
          h('div', { style: { display: 'inline-flex', padding: '3px', borderRadius: '11px', background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12))', gap: '2px' } },
            h('button', {
              type: 'button', onClick: () => setTab('todo'),
              style: {
                border: 'none', borderRadius: '8px', padding: '6px 14px', fontSize: '13px', cursor: 'pointer',
                background: tab === 'todo' ? 'var(--dsw-alias-bg-layer-1, rgba(255,255,255,.85))' : 'transparent',
                color: tab === 'todo' ? 'var(--dsw-alias-label-primary, inherit)' : 'var(--dsw-alias-label-secondary, inherit)',
                fontWeight: tab === 'todo' ? 700 : 400, boxShadow: tab === 'todo' ? '0 1px 3px rgba(0,0,0,.12)' : 'none',
              },
            }, `待办 ${openCountT}`),
            h('button', {
              type: 'button', onClick: () => setTab('idea'),
              style: {
                border: 'none', borderRadius: '8px', padding: '6px 14px', fontSize: '13px', cursor: 'pointer',
                background: tab === 'idea' ? 'var(--dsw-alias-bg-layer-1, rgba(255,255,255,.85))' : 'transparent',
                color: tab === 'idea' ? 'var(--dsw-alias-label-primary, inherit)' : 'var(--dsw-alias-label-secondary, inherit)',
                fontWeight: tab === 'idea' ? 700 : 400, boxShadow: tab === 'idea' ? '0 1px 3px rgba(0,0,0,.12)' : 'none',
              },
            }, `灵感 ${openCountI}`)),
          err ? h('span', { style: { ...S.hint, color: 'var(--dsw-alias-state-error-primary, #d6453d)' } }, err) : null),
        tab === 'todo' ? todoPanel : ideaPanel,
        sizeRow,
        styleDetails);
    }

    // ── 交给「她的房间」（半身四）的能力：设置页本身不写在这里 ─────────────
    /** 等设置页让开再开演。原来是 3 秒倒计时，来不及关就白点；现在关掉多久都行，一分钟内有效。 */
    let deskToken = 0, deskWaiting = false;
    function deskSay(text, waiting) {
      deskWaiting = !!waiting;
      try { window.dispatchEvent(new CustomEvent('dsh-aquarium:desk', { detail: { text } })); } catch { /* ignore */ }
    }
    function deskCancel() { deskToken += 1; deskSay('', false); }
    function playOnDesk(run, { once = false, anyPhase = false } = {}) {
      const my = ++deskToken, began = Date.now();
      let clearAt = 0, busy = false;
      deskSay('准备好了。关掉设置页，她就开始演。', true);
      const end = (text) => { clearInterval(t); if (my === deskToken) deskSay(text || '', false); };
      const t = setInterval(async () => {
        if (my !== deskToken) { clearInterval(t); return; }
        if (busy) return;
        if (!clearAt && Date.now() - began > 60000) { end('等太久，这次先不演了。想看就再点一次。'); return; }
        if (document.hidden || !composerReadyForPreview()) { if (!clearAt) return; clearAt = 0; return; }
        if (!clearAt) { clearAt = Date.now(); return; }
        if (Date.now() - clearAt < 700) return;
        if (Date.now() - clearAt > 20000) { showPreviewNotice('她这会儿走不开，等她托腮发呆时再试'); end('刚才她在忙，没演成。'); return; }
        if (!anyPhase && (segPhase !== 'idle' || lastRunning)) return;
        busy = true;
        let ok = false;
        try { ok = await run(); } catch { ok = false; }
        busy = false;
        if (once || ok !== false) end('');
      }, 200);
    }
    const noteRun = (kind) => () => { startNoteWrite(kind, { preview: true }); return segPhase === 'noting'; };
    const DESK = {
      peek: [() => previewPeekNow()], tease: [() => previewPeekNow('tease')], snack: [() => startSnack()], yawn: [() => previewYawnNow()],
      ilu: [noteRun('ilu')], fish: [noteRun('fish')], phone: [() => phonePreviewCaught('dm')],
      pull: [() => { void pullSay('praised', { force: true }); }, { once: true }],
      crawl: [() => previewCrawlerNow(), { anyPhase: true }], bored: [() => startBored()],
      book: [() => startStory('book', true)], game: [() => startStory('game', true)],
      'phone:news': [() => phonePreviewPage('news')], 'phone:moments': [() => phonePreviewPage('moments')], 'phone:caught': [() => phonePreviewCaught('news')],
    };
    const DEV_BANKS = [];
    const bank = (t, prefix, list, run, opt) => {
      DEV_BANKS.push({ t, list: list.map(([id, name]) => [prefix + id, name]) });
      for (const [id] of list) DESK[prefix + id] = [() => run(id), opt];
    };
    const PEERS = ['小克', '小白龙', '哈基米', '小恶魔', '小绿龙'].map((n) => ['dm:' + n, '单聊 ' + n]);
    const SCRIPTS = [['self', '搜自己'], ['dm', '单聊随机'], ['group', '群聊'], ['recipe', '菜谱'], ['market', '看盘'], ['video', '视频'], ['shorts', '短视频'], ['news', '新闻'], ['moments', '朋友圈'], ['live', '直播'], ['contacts', '联系人'], ...PEERS];
    bank('手机：自己看', 'now/', SCRIPTS, (id) => phonePreviewNow(id));
    bank('手机：被撞见，转过来', 'caught/', SCRIPTS, (id) => phonePreviewCaught(id));
    bank('手机：游戏视频', 'game/', [['groupowner', '封印者'], ['payday', 'Payday']], (id) => phonePreviewCaught('video', id));
    bank('手机：照脸彩蛋', 'mood/', [['down', '脸绿'], ['up', '脸红']], (id) => phonePreviewMood(id));
    bank('手机：给你看', 'page/', [['contacts', '联系人'], ['moments', '朋友圈'], ['news', '新闻'], ['recipe', '菜谱'], ['stock', '股票'], ['video', '视频'], ['shorts', '短视频'], ['live', '直播间']], (id) => phonePreviewPage(id));
    bank('手机：聊天与便签', 'chat/', [['face', '举着聊天'], ['near', '贴近聊天'], ['morning', '早安便签'], ['daily', '白天便签'], ['late', '深夜便签']],
      (id) => (id === 'face' ? phonePreviewShow('chat', 'face') : id === 'near' ? phonePreviewShow('chat') : phonePreviewProactive(id)));
    bank('大鱼', 'big/', [['opensource', '开源总站'], ['riemann', '黎曼猜想'], ['ns', 'NS 方程'], ['starship', '星舰'], ['wave', 'AI 浪潮'], ['alphafold', '生命鱼'], ['fusion', '可控核聚变'], ['cosmos', '星海鲸'], ...LIMITED_ORDER.map((k) => [k, SEASONAL_FISH[k].name])], (id) => previewBigNow(id), { anyPhase: true });

    async function diagnose() {
      const lines = [`鱼缸 ${window.__dshAquarium?.version || ''} · ${new Date().toLocaleString('zh-CN', { hour12: false })}`];
      try {
        const r = await fetch(`${API}/state`); lines.push(`state: HTTP ${r.status}`);
        if (r.ok) {
          const st = (await r.json()).state || {};
          lines.push(`activeId: ${st.activeId || '(none)'} · items: ${(st.items || []).length} · states: ${st.states}`);
          if (st.activeId) { const m = await fetch(`${API}/media/${st.activeId}`, { method: 'HEAD' }); lines.push(`media HEAD: HTTP ${m.status} · range=${m.headers.get('accept-ranges') || '-'}`); }
        }
        for (const n of ['idle', 'peek-in', 'phone-enter', 'sleep']) { const m = await fetch(`${API}/segment/${n}${segSuffix}`, { method: 'HEAD' }); lines.push(`segment ${n}${segSuffix}: HTTP ${m.status} · ${m.headers.get('content-length') || 0} bytes`); }
      } catch (e) { lines.push(`请求失败: ${e?.message ?? e}`); }
      const v = frontVideo?.() || videoEl;
      lines.push(v ? `video: ready=${v.readyState} net=${v.networkState} paused=${v.paused} err=${v.error ? v.error.code : 0} src=${v.currentSrc || '(empty)'}` : 'video: 不存在');
      lines.push(`phase: ${segPhase} · 片段轮询: ${!!segPoll}${segFallbackReason ? ` · 退回图库: ${segFallbackReason}` : ''}`);
      lines.push(`layer: ${layerEl ? (layerEl.hidden ? 'hidden' : 'visible') : 'missing'}`);
      const cs = getComputedStyle(document.body);
      lines.push(`body bg: ${cs.backgroundColor} · --bg-base: ${cs.getPropertyValue('--dsw-alias-bg-base').trim() || '(unset)'}`);
      lines.push(`减少动态效果: ${window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? '开' : '关'} · 窗口 ${innerWidth}×${innerHeight}`);
      return lines.join('\n');
    }

    const lsPref = (key) => ({ get: () => lsRead(key) !== '0', set: (v) => lsWrite(key, v ? '' : '0') });
    const roomCore = {
      api: (path, body) => fetchJson(`${API}${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined),
      async upload(file) {
        const res = await fetch(`${API}/import?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'content-type': file.type || 'video/mp4' }, body: file });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.ok === false) throw new Error((data?.rejected || []).join('；') || `HTTP ${res.status}`);
        return data;
      },
      applyState, changed: notifyChanged, diagnose, dex, TodoIdeaSettings, PhoneUIPreviewCard, devBanks: DEV_BANKS,
      isLight: (st) => { const s = st || current; return wallpaperItemLight((s?.items || []).find((it) => it.id === s.activeId)); },
      composer: () => pickComposer(), composerClear: () => composerReadyForPreview(),
      desk: (key) => { const d = DESK[key]; if (d) playOnDesk(d[0], d[1]); }, deskCancel, deskPending: () => deskWaiting,
      wallpaperDim: () => (Number.isFinite(Number(current?.dim)) ? Number(current.dim) : DEFAULT_DIM),
      prefs: {
        assistantBubble: { get: assistantBubbleOn, set: (v) => { lsWrite(ASSISTANT_BUBBLE_ON_KEY, v ? '' : '0'); try { document.documentElement.dataset.dshAqAssistantBubble = v ? 'on' : 'off'; } catch { /* ignore */ } } },
        fish: { get: fishEnabled, set: setFishEnabled },
        poke: { get: pokeEnabled, set: (v) => lsWrite(POKE_ON_KEY, v ? '1' : '0') },
        pokeSound: { get: () => lsRead(POKE_SOUND_KEY) !== '0', set: (v) => lsWrite(POKE_SOUND_KEY, v ? '1' : '0') },
        toss: { get: tossEnabled, set: setTossEnabled },
        peek: { get: peekEnabled, set: setPeekEnabled },
        crawler: { get: crawlerEnabled, set: setCrawlerEnabled },
        phoneIdle: lsPref(PHONE_IDLE_ON_KEY),
        proactive: { get: phoneProactiveOn, set: (v) => { try { localStorage.setItem(PHONE_PROACTIVE_ON_KEY, v ? '1' : '0'); } catch { /* ignore */ } } },
        note: { get: noteChance, set: (v) => { lsWrite(NOTE_CHANCE_KEY, Math.abs(v - NOTE_CHANCE_DEFAULT) < 1e-9 ? '' : String(v)); applyNoteChance(); } },
        cooldown: {
          get: () => { const v = Number(lsRead(PHONE_COOLDOWN_KEY)); return lsRead(PHONE_COOLDOWN_KEY) !== '' && Number.isFinite(v) && v >= 0 ? Math.min(120, v) : PHONE_COOLDOWN_MS / 60000; },
          set: (v) => { try { localStorage.setItem(PHONE_COOLDOWN_KEY, String(Math.max(0, Math.min(120, Number(v) || 0)))); } catch { /* ignore */ } },
        },
        petNames: { get: () => lsRead(PET_NAMES_KEY), set: (v) => lsWrite(PET_NAMES_KEY, String(v)) },
        userName: { get: () => lsRead(USER_NAME_KEY), set: (v) => setUserName(v) },
      },
    };

    // ── 大肥鱼对话气泡（fat-fish-bubble v2，2026-12-11 版）──
    // ⚠️ 源文件本身是 UMD 包装（挂到 window）；这里已经剥掉那层，只保留函数体，
    //    由外面这一层 IIFE 提供私有 root，避免污染 window。
    /* ── 等你回来 · idle-crawler（05-工具/idle-crawler/idle-crawler.js 内嵌）──── */
    const IdleCrawler = (function (root) {
  'use strict';
  // 素材清单：anchor = 压在输入框边沿上的点（大约嘴的高度），eye = 两眼中点，span = 两眼外角距离（都是 2 倍图坐标）
  const MAN = {
    chew: { n: 8, anchor: [101.5, 161.7], eye: [101.5, 104.7] },
    sus: { n: 8, anchor: [118.3, 179.7], eye: [118.3, 122.7] },
    pout: { n: 8, anchor: [79.1, 163.7], eye: [79.1, 106.6] },
    shock: { n: 6, anchor: [139.7, 156.0], eye: [139.7, 99.0] },
    sleep: { n: 1, anchor: [104.2, 183.9], eye: [104.2, 126.8] },
    grin: { n: 1, anchor: [96.2, 174.3], eye: [96.2, 117.3] },     // 咧嘴笑冒汗
    angry: { n: 1, anchor: [116.8, 169.9], eye: [116.8, 112.9] },  // 生气（自带 💢）
    heart: { n: 1, anchor: [131.3, 189.0], eye: [131.3, 131.9] },  // 爱心
    happy: { n: 1, anchor: [99.6, 171.9], eye: [99.6, 114.8] },    // 闭眼笑
    // ↓ 爬行途中偶尔插一下的小表情（锚点按 2 倍图坐标量的，anchor.x = 两眼中点 x，anchor.y = eye.y + 57）
    cat: { n: 1, anchor: [124, 167], eye: [124, 110] },     // 猫嘴 ω（得意）
    talk: { n: 1, anchor: [119, 169], eye: [119, 112] },    // 半眯说话（嘴里在嘟囔）
    wink: { n: 1, anchor: [127, 169], eye: [127, 112] },    // 眨眼
    doubt: { n: 1, anchor: [123, 168], eye: [123, 111] },   // 疑惑（左右张望）
    sulk: { n: 1, anchor: [92.6, 161.7], eye: [92.6, 104.7] },     // 不爽
    chuckle: { n: 1, anchor: [95.2, 161.7], eye: [95.2, 104.7] },  // 咧嘴笑
    cheer: { n: 1, anchor: [92.1, 161.7], eye: [92.1, 104.7] },   // 开心张嘴
    oops: { n: 1, anchor: [96.3, 161.7], eye: [96.3, 104.7] },    // 惊讶（A组）
    cat2: { n: 1, anchor: [95.2, 161.7], eye: [95.2, 104.7] },    // 猫嘴 ω（A组）
    joy: { n: 1, anchor: [112.9, 171.0], eye: [112.9, 114.0] },   // 开心（B组）
    half: { n: 1, anchor: [102.2, 171.8], eye: [102.2, 114.8] },  // 半眯惊讶（F组）
    joy2: { n: 1, anchor: [99.6, 171.8], eye: [99.6, 114.8] },    // 开心（F组）
    oops2: { n: 1, anchor: [102.2, 170.8], eye: [102.2, 113.8] }, // 惊讶（F组）
  };
  const SPAN = 92, FACES = ['chew', 'sus', 'pout'];
  // 爬行时每 ~10 秒掷一次骰子：命中就插一个 1 秒多的小表情，然后回到本圈的主表情
  const QUIRKS = ['cat', 'talk', 'wink', 'doubt'];
  // 按爬行圈数（本圈主表情）分组：吃 / 怀疑 / 委屈 时的心情不一样，抽到的小表情也不一样
  const QUIRK_POOLS = {
    chew: ['cat', 'cheer', 'chuckle', 'joy', 'joy2', 'talk', 'wink', 'doubt'],
    sus: ['doubt', 'oops', 'oops2', 'half', 'wink', 'cat', 'talk', 'happy'],
    pout: ['sulk', 'doubt', 'talk', 'half'],
  };
  // 用户回来时的反应：离开越久越有戏。按被抓前的表情（也就是爬到第几圈）选一串步骤
  //   k 用哪张图（shock 是 6 帧动画），ms 停多久，fx 冒出来的字，hop 换图时蹦一下，pop 泡泡破
  const REACT = {
    chew: [{ k: 'shock', ms: 640, fx: '咕咚', fxAt: 280 }],                                          // 第 1 圈：吓一跳，饭咽下去
    sus: [{ k: 'shock', ms: 220 }, { k: 'grin', ms: 950, fx: '嘿嘿…', hop: 1 }],                      // 第 2 圈：摸鱼被抓包，心虚地笑
    pout: [{ k: 'angry', ms: 850, fx: '哼！', hop: 1 }, { k: 'heart', ms: 1050, fx: '…才没等你', hop: 1 }],   // 第 3 圈：先生气，再心软
    sleep: [{ k: 'shock', ms: 420, fx: '啵', pop: 1, hop: 1 }, { k: 'happy', ms: 950, hop: 1 }],     // 睡着了：惊醒，然后迷迷糊糊地笑
  };

  // ── 钓鱼：第三圈结束后的收尾小剧场 ────────────────────────────────────────
  // 她仍然只在输入框（岛）的外圈活动；鱼线从岛上的她那里穿过岛，甩到界面底边（水）。
  // 水面不画出来；只有上鱼时在底边画水花。钓上来的是一条“网页鱼”：浏览器卡片 + 鱼尾/鳍。
  const FISH_PAGES = [
    { title: 'DeepSeek-R1', url: 'arxiv.org/abs/2501.12948', tag: 'R1', color: '#b44333', egg: '“Aha moment”' },
    { title: 'DeepSeek-V3', url: 'github.com/deepseek-ai/DeepSeek-V3', tag: 'V3', color: '#3f4b5e', egg: 'Open Source Week' },
    { title: 'R1-Lite Preview', url: 'deepseek.com/news/r1-lite-preview', tag: 'R1', color: '#3d5afe', egg: '服务器繁忙' },
    { title: 'API Docs', url: 'api-docs.deepseek.com', tag: 'API', color: '#2f7fd8', egg: 'deepseek-reasoner' },
    { title: 'deepseek-ai', url: 'huggingface.co/deepseek-ai', tag: 'HF', color: '#e09a38', egg: 'Models 20 · ★ 98k' },
    { title: 'DeepSeek · Wikipedia', url: 'en.wikipedia.org/wiki/DeepSeek', tag: 'W', color: '#4a5568', egg: 'From Wikipedia' },
    { title: 'Hacker News', url: 'news.ycombinator.com', tag: 'HN', color: '#e0592a', egg: '▲ 2,924 points' },
  ];
  // 网页鱼也会换“皮肤”：蓝 / 黄 / 白 / 粉 / 绿 / 紫（颜色都按深色界面调过）
  const FISH_THEMES = [
    { name: 'blue', bg: '#fffdf8', top: '#4f9be8', fin: '#86d0ff', bar: '#eaf5ff', ink: '#24324b', onTop: '#ffffff', stripe: 'rgba(58,128,214,.55)' },
    { name: 'yellow', bg: '#fff8dc', top: '#f0c24d', fin: '#ffd96b', bar: '#fff2bd', ink: '#3a3321', onTop: '#3a3321', stripe: 'rgba(190,140,30,.5)' },
    { name: 'white', bg: '#ffffff', top: '#eef2f8', fin: '#e3edf9', bar: '#f8fbff', ink: '#2b3648', onTop: '#2b3648', stripe: 'rgba(150,170,200,.6)' },
    { name: 'pink', bg: '#fff3f7', top: '#f39ab4', fin: '#ffc1d2', bar: '#ffe9ef', ink: '#3c2731', onTop: '#ffffff', stripe: 'rgba(205,105,135,.5)' },
    { name: 'green', bg: '#f3fbf2', top: '#7cc58b', fin: '#b8e7c0', bar: '#eaf8ec', ink: '#233828', onTop: '#1f3324', stripe: 'rgba(70,150,90,.5)' },
    { name: 'purple', bg: '#f7f3ff', top: '#9b84df', fin: '#cbb9ff', bar: '#efe9ff', ink: '#2d2440', onTop: '#ffffff', stripe: 'rgba(120,95,190,.5)' },
  ];
  const FISH = { cast: 0.75, wait: 2.5, bite: 0.7, struggle: 3.0, lift: 1.0, show: 0.8, pin: 1.4, miss: 1.0, slip: 1.0, move: 1.6 };
  const FISH_W = 158, FISH_H = 106;

  // ── 串门：钓鱼时偶尔来围观的小伙伴（别的 AI 的 Q 版），大肥鱼仍是主角 ──
  // 每个角色只有静态表情；从 520x420 统一画布缩成 260x210，换表情时头的位置不会跳。
  const GUESTS = [
    { id: 'hajimi', name: '哈吉米', faces: ['happy', 'sleep', 'upset', 'shock', 'panic', 'cry', 'sulk'] },
    { id: 'grok', name: 'grok', faces: ['happy', 'sleep', 'angry', 'shock', 'panic', 'cry'] },
    { id: 'xiaoke', name: '小克', faces: ['happy', 'sleep', 'angry', 'shock', 'panic', 'cry'] },
    { id: 'gpt6', name: 'GPT6', faces: ['happy', 'sleep', 'upset', 'shock', 'panic', 'cry', 'sulk'] },
    { id: 'gpt3', name: 'GPT3', faces: ['happy', 'sleep', 'upset', 'shock', 'panic', 'cry', 'sulk'] },
  ];
  const GUEST = { chance: 0.2, enterMin: 0.7, enterMax: 3.0, enterDur: 0.6, leaveDur: 0.9 };

  // ── 大鱼：偶尔钓到的代表作 / 未解难题 / 星空巨鱼 ─────────────────────────
  // tier 2 = 代表作大鱼（1–2 位帮手）；tier 3 = 可控核聚变（3 位帮手）；tier 4 = 宇宙与人类的奥秘（5 位帮手，分两批）
  const BIG = { chance: { big: 0.12, fusion: 0.04, cosmos: 0.02 } };
  // 越稀有演得越久：代表作 ~20s，核聚变 ~25s，星空巨鱼 ~35s（team 按档位见 bigTeamDur）
  const BIG_PHASE = { cast: 0.75, wait: 2.4, bite: 0.9, solo: 3.2, call: 1.3, team: 5.0, yank: 1.7, call2: 1.3, team2: 7.8, lift: 2.4, show: 1.9 };
  const BIG_TUG = new Set(['bite', 'solo', 'call', 'team', 'yank', 'call2', 'team2']);
  const HEAVE = 1.15;   // 一起拉时“一、二、拉”的节拍（秒）
  const BIG_FISH = {
    opensource: {
      kind: 'opensource', tier: 2, name: '开源总站', scale: 1.66, helpers: 0,
      theme: { name: 'hf', bg: '#fffdf5', top: '#e8b53a', fin: '#ffd96b', bar: '#fff5d6', ink: '#2e2a1e', onTop: '#2e2a1e', stripe: 'rgba(200,150,40,.5)' },
      page: { title: 'deepseek-ai · Hugging Face', url: 'huggingface.co/deepseek-ai', tag: 'HF', color: '#d99a1e', egg: 'Models 20 · ★ 98k', tags: ['R1 报告', 'V3 · 685B', 'API Docs', 'MIT 开源', '全站开源'] },
    },
    riemann: {
      kind: 'riemann', tier: 2, name: '黎曼猜想', scale: 1.72, helpers: 1, helperId: 'xiaoke',
      theme: { name: 'math', bg: '#f8f6ff', top: '#5b55c9', fin: '#b8adff', bar: '#efecff', ink: '#2c2758', onTop: '#ffffff', stripe: 'rgba(91,85,201,.5)' },
      page: { title: 'Riemann Hypothesis', url: 'math/riemann', tag: 'ζ', color: '#5b55c9', egg: '零点都在临界线上？', tags: ['ζ(s)', '临界线', '1859 → ?'], solved: { egg: '零点都在临界线上！', tags: ['ζ(s)', '临界线', '1859 → 已证明'] } },
      stamp: '已证明',
    },
    ns: {
      kind: 'ns', tier: 2, name: 'NS 方程', scale: 1.74, helpers: 1, helperId: 'gpt6',
      theme: { name: 'fluid', bg: '#f2fbff', top: '#2f7fd8', fin: '#8fd6ff', bar: '#e5f5ff', ink: '#1c334d', onTop: '#ffffff', stripe: 'rgba(47,127,216,.5)' },
      page: { title: 'Navier–Stokes 方程', url: 'claymath.org/navier-stokes', tag: 'NS', color: '#2f7fd8', egg: '光滑解存在吗？', tags: ['千禧难题', '湍流', '光滑解 ?'], solved: { egg: '光滑解存在！', tags: ['千禧难题', '湍流', '光滑解 ✓'] } },
      stamp: '已解决',
    },
    starship: {
      kind: 'starship', tier: 2, name: '星舰', scale: 1.78, helpers: 1, helperId: 'grok',
      theme: { name: 'rocket', bg: '#f6f4ef', top: '#2b2f3a', fin: '#c9ced8', bar: '#e9e6df', ink: '#1f2430', onTop: '#ffffff', stripe: 'rgba(224,89,42,.5)' },
      page: { title: 'Starship · 星舰', url: 'spacex.com/starship', tag: 'SX', color: '#e0592a', egg: '火箭鱼 · 发射成功', tags: ['超重助推', '回收复用', '下一站火星'] },
    },
    wave: {
      kind: 'wave', tier: 2, name: 'AI 浪潮', scale: 1.64, helpers: 1, helperId: 'gpt3',
      theme: { name: 'wave', bg: '#f4fff9', top: '#2f9c6d', fin: '#7fe0b0', bar: '#e6fff1', ink: '#1b3a2c', onTop: '#ffffff', stripe: 'rgba(47,156,109,.5)' },
      page: { title: 'GPT-3 · Few-Shot Learners', url: 'arxiv.org/abs/2005.14165', tag: 'G3', color: '#2f9c6d', egg: '给几个例子，它就会了', tags: ['GPT-3', '175B 参数', 'Few-shot', '2020'] },
    },
    alphafold: {
      kind: 'alphafold', tier: 2, name: '生命鱼', scale: 1.70, helpers: 1, helperId: 'hajimi',
      theme: { name: 'life', bg: '#f4fbf6', top: '#2f8f6b', fin: '#8fe0bc', bar: '#e6f7ee', ink: '#193a2e', onTop: '#ffffff', stripe: 'rgba(47,143,107,.5)' },
      page: { title: 'AlphaFold · 蛋白质折叠', url: 'deepmind.google/alphafold', tag: 'AF', color: '#2f8f6b', egg: '解开生命折叠的密码', tags: ['2 亿+ 结构', '生命科学', '2024 诺奖'] },
    },
    fusion: {
      kind: 'fusion', tier: 3, name: '可控核聚变', scale: 1.92, helpers: 3,
      theme: { name: 'fusion', bg: '#fffaf0', top: '#e09a38', fin: '#ffd36b', bar: '#fff0cf', ink: '#3a2b18', onTop: '#ffffff', stripe: 'rgba(224,154,56,.55)' },
      page: { title: '可控核聚变 · 人造太阳', url: 'iter.org', tag: '核', color: '#e09a38', egg: '净能量增益 · Q > 1 ?', tags: ['托卡马克', '小太阳鱼', '人类能源'], solved: { egg: '净能量增益 · Q > 1 ！', tags: ['托卡马克', '点火成功', '人类能源'] } },
      stamp: '点火成功',
    },
    cosmos: {
      kind: 'cosmos', tier: 4, name: '宇宙与人类的奥秘', scale: 0.92, helpers: 5,
      theme: null, custom: true,
      page: { title: 'The Unknown · 未解之谜', url: 'universe.why', tag: '?', color: '#7f8cff', egg: '宇宙与人类的奥秘', tags: [] },
      stamp: '答案：42',
    },
    xmas: {
      kind: 'xmas', tier: 2, name: '圣诞袜鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'xmas', bg: '#fffaf2', top: '#c0392b', fin: '#f6d365', bar: '#fdebd0', ink: '#3a1f1f', onTop: '#ffffff', stripe: 'rgba(192,57,43,.5)' },
      page: { title: '圣诞袜鱼 · 圣诞快乐', url: '12 / 24–25', tag: 'XMAS', color: '#c0392b', egg: '袜子里装的是小鱼干？', tags: ['12 月 24–25 日限定', '圣诞袜', '小鱼干'], solved: { egg: '袜子里是小鱼干！', tags: ['12 月 24–25 日限定', '圣诞袜', '小鱼干 ✓'] } },
      stamp: '圣诞快乐',
    },
    r1: {
      kind: 'r1', tier: 2, name: 'R1 纪念鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'r1', bg: '#f7fbff', top: '#3f55d8', fin: '#9db7ff', bar: '#e7edff', ink: '#1d2856', onTop: '#ffffff', stripe: 'rgba(63,85,216,.5)' },
      page: { title: 'DeepSeek-R1 · 发布纪念', url: '1 月 20 日 · R1 发布纪念', tag: 'R1', color: '#3f55d8', egg: 'R1 发布纪念 · 再推一遍理？', tags: ['1 月 18–22 日限定', 'R1', '2025-01-20'], solved: { egg: 'R1 纪念快乐！', tags: ['1 月 18–22 日限定', 'R1', '发布纪念 ✓'] } },
      stamp: 'R1 纪念',
    },
    newyear: {
      kind: 'newyear', tier: 2, name: '跨年鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'newyear', bg: '#fffdf4', top: '#b8892f', fin: '#ffe08a', bar: '#fff3d0', ink: '#3a2a18', onTop: '#ffffff', stripe: 'rgba(184,137,47,.5)' },
      page: { title: '跨年鱼 · 新年快乐', url: '12 / 31–1 / 2', tag: 'NY', color: '#b8892f', egg: '倒计时结束，新的一年开始。', tags: ['12 月 31 日–1 月 2 日限定', '跨年', '倒计时'], solved: { egg: '新年快乐！', tags: ['12 月 31 日–1 月 2 日限定', '跨年', '新年快乐 ✓'] } },
      stamp: '新年快乐',
    },
    valentine: {
      kind: 'valentine', tier: 2, name: '巧克力鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'valentine', bg: '#fff5fa', top: '#c94370', fin: '#ff9fbd', bar: '#ffe3ef', ink: '#4a1c2f', onTop: '#ffffff', stripe: 'rgba(201,67,112,.5)' },
      page: { title: '巧克力鱼 · 情人节快乐', url: '2 / 13–15', tag: 'LOVE', color: '#c94370', egg: '今天的小鱼干是巧克力味的？', tags: ['2 月 13–15 日限定', '情人节', '巧克力'], solved: { egg: '情人节快乐！', tags: ['2 月 13–15 日限定', '情人节', '巧克力 ✓'] } },
      stamp: '情人节快乐',
    },
    aprilfool: {
      kind: 'aprilfool', tier: 2, name: '整蛊鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'aprilfool', bg: '#f8f4ff', top: '#6f58d8', fin: '#8fe0c0', bar: '#efe9ff', ink: '#2d2450', onTop: '#ffffff', stripe: 'rgba(111,88,216,.5)' },
      page: { title: '整蛊鱼 · 愚人节快乐', url: '4 / 1–2', tag: '?', color: '#6f58d8', egg: '这是一条真的鱼，真的。', tags: ['4 月 1–2 日限定', '愚人节', '整蛊'], solved: { egg: '骗你的！', tags: ['4 月 1–2 日限定', '愚人节', '整蛊 ✓'] } },
      stamp: '骗你的',
    },
    halloween: {
      kind: 'halloween', tier: 2, name: '南瓜灯鱼', scale: 1.72, helpers: 0, seasonal: true,
      theme: { name: 'halloween', bg: '#fff4e6', top: '#6b3a8a', fin: '#ff9d3f', bar: '#ffe2c2', ink: '#2d1c36', onTop: '#ffffff', stripe: 'rgba(226,121,47,.5)' },
      page: { title: '南瓜灯鱼 · 万圣快乐', url: '10 / 31–11 / 1', tag: 'BOO', color: '#e2792f', egg: '不给糖，就捣蛋。', tags: ['10 月 31 日–11 月 1 日限定', '万圣节', '南瓜灯'], solved: { egg: '糖呢？', tags: ['10 月 31 日–11 月 1 日限定', '万圣节', '不给糖就捣蛋 ✓'] } },
      stamp: '万圣快乐',
    },
  };
  const BIG_TIER2 = ['opensource', 'riemann', 'ns', 'starship', 'wave', 'alphafold'];
  const BIG_CALL1 = '搭把手！';
  const BIG_CALL2 = '还不够，都来！';
  const BIG_YANK = '哇——要被拖下去了！';

  function createIdleCrawler(opt) {
    opt = Object.assign({ parent: document.body, box: null, assets: './assets/', scale: 1.15, speed: 37, fps: 6, grace: 1500, move: 90, zIndex: 50, onGone: null, onState: null, ignore: null, quirk: 0.55, quirkEvery: 10, guestChance: GUEST.chance, bigChance: BIG.chance.big, fusionChance: BIG.chance.fusion, cosmosChance: BIG.chance.cosmos, pity: 0, dry: 0, onCatch: null, onSession: null, onDry: null }, opt);
    const RM = matchMedia('(prefers-reduced-motion:reduce)');
    const cv = document.createElement('canvas');
    let ctx = cv.getContext('2d');   // drawIcon() 会临时换成别的 canvas 来画图鉴图标
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = `position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;transform:none !important;zoom:1 !important;z-index:${opt.zIndex}`;
    opt.parent.appendChild(cv);

    // ── 素材 ──
    const img = {}; let ready = null;
    const load = () => ready || (ready = Promise.all(Object.entries(MAN).flatMap(([k, m]) => {
      img[k] = [];
      return Array.from({ length: m.n }, (_, i) => new Promise((ok) => { const im = new Image(); im.onload = im.onerror = () => ok(); im.src = `${opt.assets}${k}_${String(i + 1).padStart(2, '0')}.webp`; img[k][i] = im; }));
    })));

    // ── 路线：输入框外沿的圆角矩形，逆时针（她脸朝画面左侧，沿上边往左走）──
    let W = 0, H = 0, dpr = 1, G = null, U = 1, kx = 1, ky = 1;   // U：按窗口大小的整体缩放（1100×760 及以上 = 1）
    function geo() {
      const pr = opt.parent.getBoundingClientRect(), el = typeof opt.box === 'function' ? opt.box() : opt.box;
      if (!el) return null;
      const z = pr.width / (opt.parent.clientWidth || pr.width || 1) || 1, br = el.getBoundingClientRect();
      W = opt.parent.clientWidth; H = opt.parent.clientHeight;
      U = Math.max(.55, Math.min(1, W / 1100, H / 760));
      const x = (br.left - pr.left) / z, y = (br.top - pr.top) / z, w = br.width / z, h = br.height / z;
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
      const A = Math.PI / 2 * r, sx = w - 2 * r, sy = h - 2 * r;
      const P = (cx, cy, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, a];
      const seg = [
        [sx, (t) => [x + w - r - t, y, -Math.PI / 2]],
        [A, (t) => P(x + r, y + r, -Math.PI / 2 - t / (r || 1))],
        [sy, (t) => [x, y + r + t, -Math.PI]],
        [A, (t) => P(x + r, y + h - r, -Math.PI - t / (r || 1))],
        [sx, (t) => [x + r + t, y + h, -Math.PI * 1.5]],
        [A, (t) => P(x + w - r, y + h - r, -Math.PI * 1.5 - t / (r || 1))],
        [sy, (t) => [x + w, y + h - r - t, -Math.PI * 2]],
        [A, (t) => P(x + w - r, y + r, -Math.PI * 2 - t / (r || 1))],
      ];
      const L = seg.reduce((a, s) => a + s[0], 0);
      const at = (s) => { s = ((s % L) + L) % L; for (const [len, f] of seg) { if (s <= len) return f(s); s -= len; } return seg[0][1](0); };
      const S0 = L - A - sy / 2;              // 从右边中间冒出来：她离开时是往右游走的
      const TR = L - A / 2;                    // 右上角圆角正中：换表情和睡觉的地方
      return { x, y, w, h, r, L, at, S0, TR };
    }
    function fitCanvas() {
      dpr = Math.min(2, devicePixelRatio || 1);
      let w = opt.parent.clientWidth, h = opt.parent.clientHeight;
      try {
        const pr = opt.parent.getBoundingClientRect();
        if (pr && pr.width > 0 && pr.height > 0) {
          const cw = opt.parent.clientWidth || pr.width, ch = opt.parent.clientHeight || pr.height;
          kx = pr.width / cw; ky = pr.height / ch;
          w = pr.width; h = pr.height;
        }
      } catch { /* ignore */ }
      w = Math.max(1, Math.round(w || 1)); h = Math.max(1, Math.round(h || 1));
      const tw = Math.round(w * dpr), th = Math.round(h * dpr);
      if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
      return { w, h };
    }
    function size() { fitCanvas(); }

    // ── 状态 ──
    let mode = 'idle', dist = 0, ph = 0, rad = 0, face = 'chew', prev = null, fade = 1, t = 0, last = 0, raf = 0, speed = 1;
    let grace = 0, moved = 0, mx = null, my = null, caughtAt = 0, from = null, fx = null, zipAt = 0, timers = [], step_ = null, stepAt = 0, hopAt = -1e9;
    let quirkFace = null, quirkUntil = 0, nextQuirk = 0, lapFace = 'chew';
    let fish = null;
    let pinnedFish = [];
    let guest = null, guestImgs = {};
    let bigSleep = null, heroPin = null, caughtScene = null;
    // 这一次“等你回来”的记录（给图鉴/成就用）：forced = 调试或预览按钮触发的，宿主不该记成就
    let sess = { at: 0, forced: false, fished: false, big: null, guests: new Set(), lap: null };
    const emit = (name, info) => { try { opt[name] && opt[name](info); } catch (e) { /* ignore */ } };
    let startGen = 0;
    let simOnly = false, hiddenAtVis = 0;
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    let sleepAt = 0;
    const set = (m) => { mode = m; if (m === 'sleep') sleepAt = t; opt.onState && opt.onState(m, face); };
    const B = () => { const d = ((G.TR - G.S0) % G.L + G.L) % G.L + G.L; return [d, d + G.L, d + 2 * G.L]; };   // 第 1 圈多绕一点，到右上角才换
    let popAt = -9, lastPaint = 0;
    // 换表情直接切，再轻轻弹一下：不同组的表情五官位置不一样，交叉淡入会叠出重影
    const turn = (f) => { if (f === face) return; prev = null; face = f; fade = 1; popAt = t; };

    const FISH_BLUE = '#86d0ff';
    const FISH_BLUE_DARK = '#4f9be8';
    const FISH_INK = '#24324b';

    function fishPickPage() { return FISH_PAGES[Math.floor(Math.random() * FISH_PAGES.length)]; }
    function fishPickTheme() { return FISH_THEMES[Math.floor(Math.random() * FISH_THEMES.length)]; }
    function fishPickItem() { return { page: fishPickPage(), theme: fishPickTheme(), seed: Math.random() * 6.28 }; }
    function fishSide(s) {
      const r = Math.atan2(Math.sin(s.rot), Math.cos(s.rot));
      if (Math.abs(r) < Math.PI / 3) return 'top';
      return r < 0 ? 'left' : 'right';
    }
    function fishCatchPos(s) {
      const side = fishSide(s);
      if (side === 'top') return { x: s.x - 128 * U, y: s.y - 118 * U };
      return { x: s.x + (side === 'right' ? 128 : -128) * U, y: s.y - 78 * U };
    }
    function fishPickSpotDist(fromDist) {
      // 可钓点：上边、左边、右边（底边会让“按住”的网页鱼被输入框擦掉，所以不选）
      const sx = G.w - 2 * G.r, sy = G.h - 2 * G.r, A = Math.PI / 2 * G.r;
      const ranges = [
        [0, sx, 0.34],                                  // 上边
        [sx + A, sx + A + sy, 0.33],                    // 左边
        [2 * sx + sy + 3 * A, 2 * sx + 2 * sy + 3 * A, 0.33], // 右边
      ];
      if (guest && !guest.leavingAt) ranges[guest.side < 0 ? 1 : 2][2] = 0;   // 串门的人在哪边，她就不去那条边钓，免得挤成一团
      let lo = 0, hi = 0, pick = Math.random(), acc = 0;
      const totalW = ranges.reduce((a, r) => a + r[2], 0);
      for (const r of ranges) {
        acc += r[2] / totalW;
        if (pick <= acc) { lo = r[0]; hi = r[1]; break; }
      }
      const targetAbs = lo + Math.random() * (hi - lo);
      const curAbs = ((G.S0 + fromDist) % G.L + G.L) % G.L;
      let delta = (targetAbs - curAbs + G.L) % G.L;
      if (delta < 0.05 * G.L) delta += G.L;
      return fromDist + delta;
    }
    function fishHookOffset(i, n) {
      if (n <= 1) return { x: 0, y: 0, rot: 0 };
      return i === 0 ? { x: -34 * U, y: -18 * U, rot: -.13 } : { x: 32 * U, y: 14 * U, rot: .11 };
    }
    function fishMakePlan() {
      // 总共钓 1–3 条：1 条 50% / 2 条 35% / 3 条 15%；先随机 0–2 次没口/脱钩（每次失败换位置），
      // 之后在同一处连续起鱼；其中一竿有 14% 概率同时上来 2 条（还剩 ≥2 条时）
      const g = Math.random();
      const goal = g < 0.5 ? 1 : (g < 0.85 ? 2 : 3);
      const r = Math.random();
      const nFail = r < 0.4 ? 0 : (r < 0.85 ? 1 : 2);
      const plan = [];
      for (let i = 0; i < nFail; i++) plan.push(Math.random() < 0.5 ? 'miss' : 'slip');
      let total = 0;
      while (total < goal) {
        const remaining = goal - total;
        const dbl = remaining >= 2 && Math.random() < 0.14;
        plan.push(dbl ? 'double' : 'catch');
        total += dbl ? 2 : 1;
      }
      return plan;
    }
    function fishSetPhase(ph) {
      fish.phase = ph; fish.pT = t;
      if (ph === 'bite') guestReact('shock', 900);
      else if (ph === 'struggle') guestReact('panic', 1200);
      else if (ph === 'lift') guestReact(fish.hook && fish.hook.length > 1 ? 'shock' : 'happy', 1200);
      else if (ph === 'show') guestReact(fish.hook && fish.hook.length > 1 ? 'shock' : 'happy', 1000);
      else if (ph === 'pin') guestReact('happy', 1000);
      else if (ph === 'miss') guestReact(guestSour(), 1600);
      else if (ph === 'slip') guestReact('panic', 1500);
    }
    function fishBeginAttempt() {
      fish.outcome = fish.plan[fish.attempt] || 'catch';
      fish.phase = 'cast'; fish.pT = t;
      fish.tx = 0.16 + Math.random() * 0.68;   // 底边鱼线的落点（宽度比例）
      if (guest && !guest.leavingAt) guestReact('happy', 900);
      if (fish.outcome === 'miss') fish.hook = [];
      else if (fish.outcome === 'double') fish.hook = [fishPickItem(), fishPickItem()];
      else fish.hook = [fishPickItem()];
    }
    function fishBeginMove() {
      fish.phase = 'move'; fish.pT = t;
      fish.fromDist = dist;
      fish.toDist = fishPickSpotDist(dist);   // 随机换到岛外圈的上边/左边/右边
      fish.moveDur = Math.max(1.4, Math.min(5.5, Math.abs(fish.toDist - fish.fromDist) / 170 + 0.5));
    }
    // ── 串门的小伙伴 ──
    // 串门：从输入框（岛）左右两侧的下角后面探出来，和大肥鱼一样“躲在岛后面”；身子朝岛这边歪，像在探头看她钓鱼
    function guestSpot(side) {
      if (!G) return null;
      const gh = guestH(), gw = gh * 260 / 210;
      const free = side < 0 ? G.x : W - (G.x + G.w);
      if (free < Math.max(72, gw * 0.55 + 8)) return null;   // 太挤就不来
      const x = side < 0 ? G.x - gw * 0.18 : G.x + G.w + gw * 0.18;
      const hide = side < 0 ? G.x + gw * 0.42 : G.x + G.w - gw * 0.42;   // 藏在岛后面的位置
      // 素材底边是裁切线：输入框离窗口底边近（DSH 通常如此）就让底边落到窗口外面；离得远就把底部渐隐掉
      const low = H - (G.y + G.h) < gh * .55;
      const y = low ? H - gh * .5 + 3 : G.y + G.h - gh * .32;
      return { x, y, gh, gw, hide, fade: !low };
    }
    function guestSprites(cfg) {
      let slot = guestImgs[cfg.id];
      if (slot) return slot;
      slot = { ready: false, faces: {} };
      guestImgs[cfg.id] = slot;
      let left = cfg.faces.length;
      const done = () => { if (--left === 0) slot.ready = true; };
      cfg.faces.forEach((f) => {
        const im = new Image();
        im.onload = done; im.onerror = done;
        im.src = `${opt.assets}g_${cfg.id}_${f}.webp`;
        slot.faces[f] = im;
      });
      return slot;
    }
    function guestStart(forceId) {
      if (!G) return false;
      if (!forceId && Math.random() >= opt.guestChance) { guest = null; return false; }
      const cfg = GUESTS.find((g) => g.id === forceId) || GUESTS[Math.floor(Math.random() * GUESTS.length)];
      const sides = [-1, 1].filter((s) => guestSpot(s));
      if (!sides.length) { guest = null; return false; }
      // 尽量从她不在的那一侧探出来，别挤在一起
      // 她正在去（或已经在）的那条边
      const hp = fish && fish.toDist != null ? G.at(G.S0 + fish.toDist) : (cur ? [cur.x, cur.y] : null);
      const heroSide = hp ? (hp[0] < G.x + G.r + 1 ? -1 : hp[0] > G.x + G.w - G.r - 1 ? 1 : 0) : 0;
      const pref = sides.filter((s) => s !== heroSide);
      const pool = pref.length ? pref : sides;
      const side = pool[Math.floor(Math.random() * pool.length)];
      const spot = guestSpot(side);
      guestSprites(cfg);
      if (forceId) sess.forced = true;
      sess.guests.add(cfg.id);
      guest = {
        cfg, side, x: spot.x,
        face: 'happy', faceUntil: 0, hopAt: -1e9, seed: Math.random() * 6.28,
        bornAt: t + (forceId ? 0 : GUEST.enterMin + Math.random() * (GUEST.enterMax - GUEST.enterMin)),
        leavingAt: 0,
      };
      return true;
    }
    function guestReact(face, ms) {
      if (!guest || guest.leavingAt || t < guest.bornAt) return;
      if (!guest.cfg.faces.includes(face)) face = guest.cfg.faces.includes('shock') ? 'shock' : 'happy';
      guest.face = face; guest.faceUntil = t + (ms || 1.2); guest.hopAt = t;
    }
    function guestSour() { return guest && guest.cfg.faces.includes('sulk') ? 'sulk' : 'angry'; }

    // ── 大鱼的帮手 / 画面 ──
    function tier2Pool() {
      const s = activeSeasonalKind();
      return s ? [...BIG_TIER2, s] : BIG_TIER2;
    }
    function pickBigKind(force) {
      if (force === 'normal') return null;
      const pool = tier2Pool();
      if (force === 'big') return pool[Math.floor(Math.random() * pool.length)];
      if (force && BIG_FISH[force]) return force;
      const r = Math.random();
      const c = opt.cosmosChance || 0, ff = opt.fusionChance || 0, bb = opt.bigChance || 0;
      if (r < c) return 'cosmos';
      if (r < c + ff) return 'fusion';
      if (r < c + ff + bb) return pool[Math.floor(Math.random() * pool.length)];
      return null;
    }
    function makeBigHelpers(cfg) {
      const n = Math.min(5, cfg.helpers || 0);
      if (!n) return [];
      let picked = [];
      if (cfg.tier === 4 || n >= GUESTS.length) picked = GUESTS.slice();
      else if (cfg.helperId) {
        const own = GUESTS.find((g) => g.id === cfg.helperId);
        if (own) picked.push(own);
        const pool = GUESTS.filter((g) => g.id !== cfg.helperId);
        while (picked.length < n && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      } else {
        const pool = GUESTS.slice();
        while (picked.length < n && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      return picked.slice(0, n).map((g, i) => {
        const sp = guestSprites(g);
        return { cfg: g, sp, wave: cfg.tier === 4 && i >= 2 ? 2 : 1, slot: i, seed: Math.random() * 6.28 };
      });
    }
    // ── 大鱼：节拍 / 队形 / 睡着构图 ──
    function bigTeamDur(cfg) { return cfg.tier === 3 ? 6.5 : BIG_PHASE.team; }
    function bigDur(ph) { return ph === 'team' ? bigTeamDur(fish.big.cfg) : BIG_PHASE[ph]; }
    // 一起拉的节拍：0 → 1 → 0（每拍 40% 处到顶）；delay 让后面的人慢半拍，像波一样往后传
    function heave(fe, delay) {
      const x = fe - (delay || 0); if (x < 0) return 0;
      const u = (x / HEAVE) % 1;
      return u < .4 ? Math.pow(Math.sin(u / .4 * Math.PI / 2), 2) : Math.pow(Math.cos((u - .4) / .6 * Math.PI / 2), 2);
    }
    // 独自硬拉时鱼一下一下往下拽
    function yankPulse(fe) { const u = (fe % 1.3) / 1.3; return u < .08 ? u / .08 : Math.max(0, 1 - (u - .08) / .28); }
    function guestH() { return Math.max(56, Math.min(132, 124 * U)); }
    // 拔萝卜队形：帮手排在她身后（画面左侧，背对鱼竿），一个比一个小、暗、往后仰
    function bigTeamSlots(n, s) {
      const gh0 = guestH(), hx = s ? s.x : G.x + G.w / 2, gw0 = gh0 * .9 * 260 / 210;
      const room = Math.max(40 * U, hx - (G.x + G.r) - gw0 * .42);   // 只排在岛上边的直线段里：圆角处会露出素材的底边
      const k = Math.min(1, room / ((82 + (n - 1) * 56) * U));
      const out = [];
      for (let i = 0; i < n; i++) {
        const gh = gh0 * (0.9 - 0.05 * i);
        out.push({ x: hx - (82 + i * 56) * U * k, y: G.y - gh * 0.32 + i * 3 * U, gh, dark: 0.055 * i });
      }
      return out;
    }
    // 睡着的定格：素材底边（脖子处的裁切）一律藏起来——要么藏在卡片/鱼身后面（只露出脑袋），要么站在岛上被输入框挡住。
    // 鱼的名字、那句彩蛋和章都露在外面。
    function bigSleepLayout(cfg, n) {
      const cx = G.x + G.w / 2, gh0 = guestH(), gw0 = gh0 * 260 / 210, sc = cfg.scale * U;
      const lo = G.x + G.r + gw0 * .42, hi = G.x + G.w - G.r - gw0 * .42;   // 站在岛上时只用上边的直线段
      const onIsland = (x, k, rot) => ({ x: Math.max(lo, Math.min(hi, x)), y: G.y - gh0 * k * .22, rot, gh: gh0 * k, back: false });
      if (cfg.kind === 'cosmos') {
        const fx = cx + 10 * U, fy = G.y - 70 * U;
        const behind = (lx, k, rot, extra) => ({ x: fx + lx * sc, y: fy + (cosmosTop(lx) + (extra || 0)) * sc - gh0 * k * .24, rot, gh: gh0 * k, back: true });
        const hlx = -150;
        return {
          fish: { x: fx, y: fy },
          hero: { x: fx + hlx * sc, y: fy + (cosmosTop(hlx) + 14) * sc, rot: -.22, back: true },
          helpers: [
            behind(-34, .78, -.08),                                  // 喷泉和月牙背鳍之间
            behind(112, .8, .22),                                    // 背上往尾巴那边
            onIsland(fx - 205 * sc - gw0 * .5, .86, .22),
            { x: fx + 228 * sc, y: fy - 56 * sc - gh0 * .8 * .22, rot: .34, gh: gh0 * .8, back: true },   // 趴在尾鳍后面
            onIsland(fx + 190 * sc + gw0 * .55, .86, -.2),
          ].slice(0, n),
        };
      }
      const cw = FISH_W * sc, ch = FISH_H * sc;
      const fx = cx + cw * .06, fy = G.y - ch * .3, top = fy - ch / 2;
      return {
        fish: { x: fx, y: fy },
        hero: { x: fx + cw * .3, y: top + 13 * U, rot: .1, back: true },   // 下巴搁在卡片上沿，脖子藏在卡片后面
        helpers: [
          { x: fx - cw * .24, y: top - gh0 * .82 * .24, rot: -.12, gh: gh0 * .82, back: true },
          onIsland(fx + cw * .5 + gw0 * .45, .86, -.2),
          onIsland(fx - cw * .5 - gw0 * .45, .86, .2),
          onIsland(fx + cw * .5 + gw0 * 1.25, .82, -.14),
          onIsland(fx - cw * .5 - gw0 * 1.25, .82, .14),
        ].slice(0, n),
      };
    }
    function bigHelperFace(h, sleepMode, i) {
      if (sleepMode) return 'sleep';
      if (!fish || !fish.big) return 'happy';
      const ph = fish.phase, faces = h.cfg.faces, fe = t - fish.pT;
      const strain = faces.includes('sulk') ? 'sulk' : 'angry';
      if (ph === 'call' || ph === 'call2') return fe < 0.45 ? 'shock' : 'happy';
      if (ph === 'team' || ph === 'team2') return heave(fe, 0.07 * (i + 1)) > .5 ? 'panic' : strain;
      if (ph === 'yank') return fe < 0.9 ? 'shock' : 'panic';
      if (ph === 'lift') return fe < 0.6 ? 'shock' : 'happy';
      return 'happy';
    }
    function helperImage(h, face) {
      const sp = h.sp; if (!sp || !sp.ready) return null;
      let im = sp.faces[face];
      if (!im || !im.complete || !im.naturalWidth) im = sp.faces.happy;
      return im && im.complete && im.naturalWidth ? im : null;
    }
    // 队形里往后排的人要暗一点：每张图每个明暗档位只算一次，缓存成位图（每帧用 ctx.filter 会把帧率拖垮）
    const shadeCache = new Map();
    function shaded(im, dark) {
      const lv = Math.round(dark * 40) / 40;
      if (lv <= 0 || typeof OffscreenCanvas === 'undefined') return im;
      let m = shadeCache.get(im); if (!m) { m = new Map(); shadeCache.set(im, m); }
      let oc = m.get(lv);
      if (!oc) {
        try {
          oc = new OffscreenCanvas(im.naturalWidth, im.naturalHeight);
          const c = oc.getContext('2d');
          c.filter = `brightness(${(1 - lv).toFixed(3)}) saturate(${(1 - lv * .6).toFixed(3)})`;
          c.drawImage(im, 0, 0);
          m.set(lv, oc);
        } catch (e) { return im; }
      }
      return oc;
    }
    function drawHelperSprite(im, x, y, gh, rot, sx, sy, alpha, dark) {
      const gw = gh * 260 / 210;
      im = shaded(im, dark || 0);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.drawImage(im, -gw / 2, -gh / 2, gw, gh);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    function drawBigHelpers(s, now, sleepMode) {
      if (!G) return;
      const helpers = sleepMode ? (bigSleep && bigSleep.helpers) : (fish && fish.big && fish.big.helpers);
      if (!helpers || !helpers.length) return;
      if (sleepMode) return;
      const slots = bigTeamSlots(helpers.length, s);
      const ph = fish.phase, fe = t - fish.pT;
      // 从后往前画：最远的先画
      for (let i = helpers.length - 1; i >= 0; i--) {
        const h = helpers[i];
        const joinedAt = h.wave === 2 ? fish.big.joined2At : fish.big.joinedAt;
        if (!joinedAt) continue;
        const age = t - joinedAt; if (age < 0) continue;
        const im = helperImage(h, bigHelperFace(h, false, i)); if (!im) continue;
        const sl = slots[i];
        const enter = 1 - Math.pow(1 - Math.min(1, age / (h.wave === 2 ? 0.7 : 0.45)), 3);
        let x = sl.x, y = sl.y, rot = -(0.08 + 0.03 * i), sx = 1, sy = 1;
        if (h.wave === 2) { x -= (1 - enter) * 170; y -= Math.abs(Math.sin(age * 14)) * 7 * (1 - enter); }   // 第二批是跑着赶来的
        else y += (1 - enter) * sl.gh * 0.95;                                                                // 第一批从岛后面探出来
        if (ph === 'team' || ph === 'team2') {
          const hv = heave(fe, 0.07 * (i + 1));
          x -= 8 * hv; y += 3 * hv; rot -= 0.2 * hv;
          sx = 1 - .03 * hv; sy = 1 + .04 * hv;
          x += Math.sin(t * 19 + h.seed) * 0.8;
        } else if (ph === 'yank') {
          const e = Math.sin(Math.min(1, fe / .35) * Math.PI / 2) * (1 - Math.min(1, fe / BIG_PHASE.yank) * .5);
          x += 16 * e; rot += 0.22 * e; y -= 3 * e;
        } else if (ph === 'call' || ph === 'call2') {
          y -= Math.max(0, 1 - age / 0.28) * 7;
        } else if (ph === 'lift' || ph === 'show') {
          const hop = Math.max(0, Math.sin((t - fish.pT) * 9 + i));
          y -= hop * (ph === 'show' ? 5 : 2); rot = Math.sin(t * 3 + h.seed) * 0.05;
        }
        drawHelperSprite(im, x, y, sl.gh, rot, sx, sy, Math.min(1, age / 0.2 + 0.2), sl.dark);
      }
    }
    function bigBeginMove() {
      fish.phase = 'move'; fish.pT = t;
      fish.fromDist = dist;
      const sx = G.w - 2 * G.r;
      const centerAbs = sx / 2;   // 输入框上边正中
      const curAbs = ((G.S0 + dist) % G.L + G.L) % G.L;
      let delta = (centerAbs - curAbs + G.L) % G.L;
      if (delta < .02 * G.L) delta += G.L;
      fish.toDist = dist + delta;
      fish.moveDur = Math.max(1.2, Math.min(5.5, Math.abs(delta) / 170 + .5));
    }
    function bigSetPhase(ph) {
      fish.phase = ph; fish.pT = t;
      const B = fish.big;
      if (ph === 'call') { B.joinedAt = t; B.callout = { s: BIG_CALL1, until: t + 1.8, dur: 1.8 }; }
      else if (ph === 'yank') { B.callout = { s: BIG_YANK, until: t + 1.3, dur: 1.3 }; fx = null; }
      else if (ph === 'call2') { B.joined2At = t; B.callout = { s: BIG_CALL2, until: t + 1.8, dur: 1.8 }; fx = null; }
      B.beat = -1;
    }
    function bigBeginAttempt() {
      fish.phase = 'cast'; fish.pT = t;
      fish.tx = 0.24 + Math.random() * 0.52;
      fish.outcome = 'big';
      fish.hook = [];
    }
    function bigPAtEndTeam() { const cfg = fish.big.cfg; return cfg.tier === 4 ? 0.40 : (cfg.helpers === 0 ? 0.10 : (cfg.tier === 3 ? 0.24 : 0.26)); }
    function bigFishState(s) {
      const cfg = fish.big.cfg, phase = fish.phase, fe = t - fish.pT;
      const target = { x: W * fish.tx, y: H - 4 };
      const L = bigSleepLayout(cfg, 0);
      const show = { x: L.fish.x, y: L.fish.y };   // 举起来的位置 = 最后睡着时鱼的位置，落下去不跳
      const start = { x: target.x, y: H + 70 };
      let p = null, pos = null, rot = 0, alpha = 1;
      if (phase === 'bite') { const q = Math.min(1, fe / BIG_PHASE.bite); p = 0.07 * (1 - Math.pow(1 - q, 2)); }
      else if (phase === 'solo') { const q = Math.min(1, fe / BIG_PHASE.solo); p = 0.07 + 0.03 * q - 0.025 * yankPulse(fe); }
      else if (phase === 'call') p = 0.10;
      else if (phase === 'team') { const q = Math.min(1, fe / bigDur('team')); p = 0.10 + (cfg.tier === 4 ? 0.06 : bigPAtEndTeam() - 0.10) * q + 0.02 * heave(fe, .12); }
      else if (phase === 'yank') { const q = Math.min(1, fe / .5); p = 0.16 - 0.11 * (1 - Math.pow(1 - q, 3)); }
      else if (phase === 'call2') p = 0.05;
      else if (phase === 'team2') { const q = Math.min(1, fe / BIG_PHASE.team2); p = 0.05 + (bigPAtEndTeam() - 0.05) * q * q + 0.022 * heave(fe, .12); }
      else if (phase === 'lift') { const q = Math.min(1, fe / BIG_PHASE.lift); const p0 = bigPAtEndTeam(); p = p0 + (1 - p0) * (1 - Math.pow(1 - q, 3)); }
      else if (phase === 'show') p = 1;
      if (p != null) {
        pos = { x: start.x + (show.x - start.x) * p, y: start.y + (show.y - start.y) * p };
        if (BIG_TUG.has(phase)) {
          const amp = (phase === 'team' || phase === 'team2' || phase === 'yank') ? 5 : (phase === 'solo' ? 3 : 1.5);
          pos.x += Math.sin(fe * 10 + fish.seed) * amp;
          pos.y += Math.cos(fe * 8 + fish.seed) * amp * 0.6;
          rot = Math.sin(fe * 9 + fish.seed) * 0.06;
        } else if (phase === 'lift') {
          const q = Math.min(1, fe / BIG_PHASE.lift);
          rot = Math.sin(fe * 10 + fish.seed) * 0.13 * (1 - q);
        } else if (phase === 'show') {
          const q = Math.min(1, fe / .35);
          pos.y += (1 - q) * -18 + Math.sin(t * 2.2 + fish.seed) * 1.6 * q;   // 举起来再落到岛上
          rot = Math.sin(t * 2 + fish.seed) * 0.02;
        }
      }
      return { phase, fe, target, show, start, p, pos, rot, alpha };
    }
    function bigBeat(fe, words) {   // 一起拉的时候，每隔一拍喊一声
      const B = fish.big, b = Math.floor(fe / HEAVE);
      if (b === B.beat) return; B.beat = b;
      if (b % 2 || !cur) return;
      const n = cur.rot - Math.PI / 2;
      fx = { s: words[(b / 2) % words.length], x: cur.x + Math.cos(n) * 70 - 40, y: cur.y + Math.sin(n) * 70, t: performance.now() + HEAVE * 400 };
    }
    function bigAdvance(dt) {
      const B = fish.big, cfg = B.cfg, phase = fish.phase, fe = t - fish.pT;
      let faceWant = 'pout', bt = 6, next = null;
      if (phase === 'move') {
        const q = Math.min(1, fe / (fish.moveDur || 1.6)), e = q * q * (3 - 2 * q);
        dist = fish.fromDist + (fish.toDist - fish.fromDist) * e;
        bt = 0; faceWant = 'pout';
        if (fe >= (fish.moveDur || 1.6)) { dist = fish.toDist; bigBeginAttempt(); }
      } else if (phase === 'cast') {
        bt = 6 + 2 * Math.sin(t * 4 + fish.seed); faceWant = 'pout';
        if (fe >= BIG_PHASE.cast) next = 'wait';
      } else if (phase === 'wait') {
        bt = 8 + 2 * Math.sin(t * 3 + fish.seed); faceWant = 'doubt';
        if (fe >= BIG_PHASE.wait) next = 'bite';
      } else if (phase === 'bite') {
        bt = 24 + 5 * Math.sin(t * 12 + fish.seed); faceWant = 'oops';
        if (fe >= BIG_PHASE.bite) next = 'solo';
      } else if (phase === 'solo') {
        const yp = yankPulse(fe);
        bt = 30 + 14 * yp; faceWant = yp > .45 ? 'oops' : 'sulk';
        if (fe >= BIG_PHASE.solo) next = B.helpers.length ? 'call' : 'lift';
      } else if (phase === 'call' || phase === 'call2') {
        bt = 22 + 4 * Math.sin(t * 6 + fish.seed); faceWant = 'oops';
        if (fe >= bigDur(phase)) next = phase === 'call' ? 'team' : 'team2';
      } else if (phase === 'team' || phase === 'team2') {
        const hv = heave(fe, 0);
        bt = (phase === 'team2' ? 38 : 32) + 10 * hv;
        faceWant = hv > .5 ? 'sulk' : 'oops';
        bigBeat(fe, phase === 'team2' ? ['拉——！', '嘿咻！'] : ['嘿咻！', '再来！']);
        if (fe >= bigDur(phase)) next = phase === 'team' ? (cfg.tier === 4 ? 'yank' : 'lift') : 'lift';
      } else if (phase === 'yank') {
        bt = 46 - 10 * Math.min(1, fe / BIG_PHASE.yank); faceWant = 'oops';
        if (fe >= BIG_PHASE.yank) next = 'call2';
      } else if (phase === 'lift') {
        bt = -10 - 3 * Math.sin(t * 10 + fish.seed);
        faceWant = fe < BIG_PHASE.lift * .55 ? 'sulk' : 'happy';
        if (fe >= BIG_PHASE.lift) next = 'show';
      } else if (phase === 'show') {
        bt = 2 + 2 * Math.sin(t * 3 + fish.seed); faceWant = fe < 0.45 ? 'doubt' : 'happy';
        if (fe >= BIG_PHASE.show) { finishBigFishing(); return; }
      }
      if (next) bigSetPhase(next);
      fish.bendTarget = bt;
      const k = 140, c = 16;
      fish.bendV += ((fish.bendTarget - fish.bend) * k - fish.bendV * c) * dt;
      fish.bend += fish.bendV * dt;
      turn(faceWant);
    }
    function finishBigFishing() {
      const B = fish.big;
      sess.big = B.kind; B.helpers.forEach((h) => sess.guests.add(h.cfg.id));
      emit('onCatch', { type: 'big', kind: B.kind, name: B.cfg.name, tier: B.cfg.tier, helpers: B.helpers.map((h) => h.cfg.id), forced: sess.forced });
      bigSleep = { cfg: B.cfg, kind: B.kind, helpers: B.helpers.slice(), at: t, from: cur ? { x: cur.x, y: cur.y, rot: cur.rot } : null };
      fish = null; quirkFace = null; lapFace = 'sleep'; guest = null;
      turn('sleep'); set('sleep');
    }
    // 大鱼盖章：拉上来那一刻“啪”地盖上（难题被攻克）；睡着后一直留着
    function drawStamp(text, x, y, rot, k, alpha, paper) {
      if (alpha <= 0) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k); ctx.globalAlpha = alpha;
      ctx.font = '900 15px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      const tw = ctx.measureText(text).width, bw = tw + 18, bh = 26;
      if (paper) { ctx.fillStyle = 'rgba(255,247,238,.94)'; roundBox(ctx, -bw / 2, -bh / 2, bw, bh, 5); ctx.fill(); }   // 深色底上先垫一张小纸
      ctx.globalAlpha = alpha * (paper ? 1 : .9);
      ctx.strokeStyle = '#d23f3a'; ctx.lineWidth = 2.6; roundBox(ctx, -bw / 2, -bh / 2, bw, bh, 5); ctx.stroke();
      ctx.lineWidth = 1; roundBox(ctx, -bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6, 3); ctx.stroke();
      ctx.fillStyle = '#d23f3a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 1);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    function stampAnim(since) {   // 0.22 秒从大到小砸下来
      if (since < 0) return null;
      const q = Math.min(1, since / 0.22), e = 1 - Math.pow(1 - q, 3);
      return { k: 1.9 - 0.9 * e + (q >= 1 ? 0 : 0), a: Math.min(1, q * 2.5), shake: q < 1 ? 0 : Math.max(0, 1 - (since - .22) / .25) };
    }
    function startFishing(force) {
      if (mode === 'idle' || mode === 'gone') return;
      const b = B();
      dist = b[2]; rad = 0;   // 调试直接跳到钓鱼时也保证她落在岛边，而不是卡在 emerge 的半路
      quirkFace = null; quirkUntil = 0; lapFace = 'pout'; pinnedFish = []; guest = null; bigSleep = null;
      let bigKind = pickBigKind(force);
      sess.fished = true;
      if (force) sess.forced = true;
      else {   // 保底：连续 pity 次钓鱼都没出大鱼，这次必出一条代表作（星海鲸不保底，稀有就是稀有）
        const dry = Math.max(0, Number(typeof opt.dry === 'function' ? opt.dry() : opt.dry) || 0);
        if (!bigKind && opt.pity > 0 && dry + 1 >= opt.pity) { const pool = tier2Pool(); bigKind = pool[Math.floor(Math.random() * pool.length)]; }
        emit('onDry', bigKind ? 0 : dry + 1);
      }
      const bigCfg = bigKind ? BIG_FISH[bigKind] : null;
      fish = {
        plan: bigCfg ? ['big'] : fishMakePlan(), attempt: -1, phase: 'move', pT: t,
        tx: 0.5, seed: Math.random() * 6.28, hook: [],
        fromDist: dist, toDist: dist,
        bend: 0, bendV: 0, bendTarget: 6,
        big: bigCfg ? {
          kind: bigKind, cfg: bigCfg, helpers: makeBigHelpers(bigCfg),
          joinedAt: 0, joined2At: 0, callout: null,
        } : null,
      };
      if (!bigCfg) guestStart();   // 普通钓鱼才可能有单个串门；大鱼的帮手在场景里
      face = 'pout'; prev = null; fade = 1;
      set('fish');
      if (bigCfg) bigBeginMove(); else fishBeginMove();   // 大鱼先爬到岛的上边正中，方便最后大家围着鱼睡
    }
    function finishFishing() {
      fish = null; quirkFace = null; lapFace = 'sleep';
      if (guest && !guest.leavingAt) { guest.face = 'sleep'; guest.faceUntil = 0; guest.leavingAt = t; }
      turn('sleep'); set('sleep');
    }

    function fishAdvance(dt) {
      if (!fish) { finishFishing(); return; }
      if (fish.big) { bigAdvance(dt); return; }
      const phase = fish.phase, fe = t - fish.pT;
      let faceWant = 'pout', bt = 6;
      if (phase === 'cast') { bt = 6 + 2 * Math.sin(t * 4 + fish.seed); faceWant = 'pout'; }
      else if (phase === 'wait') { bt = 7 + 2 * Math.sin(t * 3 + fish.seed); faceWant = 'doubt'; }
      else if (phase === 'bite') { bt = 22 + 5 * Math.sin(t * 12 + fish.seed); faceWant = 'oops'; }
      else if (phase === 'struggle') { bt = 29 + 11 * Math.abs(Math.sin(t * 7.6 + fish.seed)) + 4 * Math.sin(t * 3.3); faceWant = 'sulk'; }
      else if (phase === 'miss') { bt = 3; faceWant = 'pout'; }
      else if (phase === 'slip') { bt = 1; faceWant = 'oops'; }
      else if (phase === 'lift') { bt = -10 - 3 * Math.sin(t * 10); faceWant = fe < FISH.lift * .55 ? 'sulk' : 'happy'; }
      else if (phase === 'show') { bt = 2 + 2 * Math.sin(t * 3 + fish.seed); faceWant = fe < 0.55 ? 'doubt' : 'happy'; }
      else if (phase === 'pin') { bt = 0; faceWant = 'sulk'; }
      else if (phase === 'move') { bt = 0; faceWant = 'sulk'; }
      fish.bendTarget = bt;
      if (phase === 'move') {
        const q = Math.min(1, fe / (fish.moveDur || FISH.move));
        const e = q * q * (3 - 2 * q);
        dist = fish.fromDist + (fish.toDist - fish.fromDist) * e;
      }
      // 提杆/鱼拽的弹性：目标弯曲值驱动一个阻尼弹簧，收杆时会回弹两下
      const k = 140, c = 16;
      fish.bendV += ((fish.bendTarget - fish.bend) * k - fish.bendV * c) * dt;
      fish.bend += fish.bendV * dt;

      if (phase === 'cast' && fe >= FISH.cast) fishSetPhase('wait');
      else if (phase === 'wait' && fe >= FISH.wait) fishSetPhase(fish.outcome === 'miss' ? 'miss' : 'bite');
      else if (phase === 'bite' && fe >= FISH.bite) fishSetPhase('struggle');
      else if (phase === 'struggle' && fe >= FISH.struggle) fishSetPhase(fish.outcome === 'slip' ? 'slip' : 'lift');
      else if (phase === 'miss' && fe >= FISH.miss) fishBeginMove();
      else if (phase === 'slip' && fe >= FISH.slip) fishBeginMove();
      else if (phase === 'lift' && fe >= FISH.lift) fishSetPhase('show');
      else if (phase === 'show' && fe >= FISH.show) fishSetPhase('pin');
      else if (phase === 'pin' && fe >= FISH.pin) {
        if (fish.hook && fish.hook.length) {
          pinnedFish.push(...fish.hook);
          fish.hook.forEach((it) => emit('onCatch', { type: 'page', title: it.page.title, tag: it.page.tag, theme: it.theme.name, double: fish.hook.length > 1, forced: sess.forced }));
        }
        fish.hook = [];
        fish.attempt++;
        if (fish.attempt >= fish.plan.length) { finishFishing(); return; }
        fishBeginAttempt();   // 已经钓到的鱼压在身侧，原地继续下一竿
      }
      else if (phase === 'move' && fe >= (fish.moveDur || FISH.move)) {
        dist = fish.toDist;
        fish.attempt++;
        fishBeginAttempt();
      }
      turn(faceWant);
    }

    function roundBox(c, x, y, w, h, r) {
      c.beginPath();
      if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
    }
    function fitLabel(c, text, maxW) {
      if (c.measureText(text).width <= maxW) return text;
      let out = text;
      while (out.length > 1 && c.measureText(out + '…').width > maxW) out = out.slice(0, -1);
      return out + '…';
    }
    // 鱼线：sag = 下垂量；taut = 绷紧（拉鱼时）—— 线绷直、更亮更粗、高频微抖
    function drawLine(a, b, sag, taut) {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      let cx = mx + 2, cy = my + sag;
      if (taut) {
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, v = Math.sin(t * 53) * 1.3;
        cx = mx - dy / L * v; cy = my + dx / L * v;
      }
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = taut ? 'rgba(235,246,255,.95)' : 'rgba(215,238,255,.84)'; ctx.lineWidth = taut ? 1.8 : 1.4;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y); ctx.stroke(); ctx.restore();
    }
    function drawSplash(x, age) {
      const p = Math.min(1, age / 1.15);
      const a = Math.max(0, 1 - p);
      if (a <= 0) return;
      const y = H - 3;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(135,208,255,${a * 0.9})`;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const q = Math.min(1, age / (0.3 + i * 0.1));
        const r = 10 + (34 + i * 14) * (1 - Math.pow(1 - q, 2));
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(170,225,255,${a * 0.95})`;
      for (let i = 0; i < 7; i++) {
        const t0 = Math.min(1, age / 0.75);
        const dx = (i - 3) * 10 + Math.sin(i * 2.1 + x) * 5;
        const dy = -22 * t0 + 20 * t0 * t0 - 4 * i;
        const r = 1.6 + (i % 2) * 0.9;
        ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // 卡片本体（底色/标题栏/地址栏/文字/标签）不会动：有 OffscreenCanvas 时画一次缓存成位图，之后每帧只贴图
    const cardCache = new Map();
    const CARD_RES = 4, CARD_M = 4;
    function paintCard(c, page, theme, x, y, w, h, solved) {
      // card
      c.fillStyle = theme.bg; c.strokeStyle = theme.ink; c.lineWidth = 2.6;
      roundBox(c, x, y, w, h, 14); c.fill(); c.stroke();
      // browser top bar
      c.save(); roundBox(c, x, y, w, h, 14); c.clip();
      c.fillStyle = theme.top; c.fillRect(x, y, w, 19);
      const dots = ['#ff7a8a', '#ffd36e', '#7ee0a0'];
      for (let i = 0; i < 3; i++) {
        c.fillStyle = dots[i]; c.beginPath(); c.arc(x + 11 + i * 7, y + 9.5, 2.2, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(36,50,75,.35)'; c.lineWidth = .8; c.stroke();
      }
      c.fillStyle = theme.onTop;
      let titleSize = 9; c.font = '700 9px "PingFang SC","Microsoft YaHei",sans-serif';
      while (titleSize > 6.2 && c.measureText(page.title).width > w - 58) { titleSize -= .5; c.font = `700 ${titleSize}px "PingFang SC","Microsoft YaHei",sans-serif`; }
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(fitLabel(c, page.title, w - 58), x + 36, y + 10);
      c.restore();
      // address bar
      const ax = x + 8, ay = y + 24, aw = w - 16, ah = 15;
      c.fillStyle = theme.bar; c.strokeStyle = 'rgba(36,50,75,.32)'; c.lineWidth = 1.2;
      roundBox(c, ax, ay, aw, ah, 6); c.fill(); c.stroke();
      c.fillStyle = page.color; roundBox(c, ax + 3, ay + 2.5, 10, 10, 3); c.fill();
      c.fillStyle = '#fff'; c.font = '700 6px "PingFang SC","Microsoft YaHei",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(page.tag, ax + 8, ay + 7.6);
      c.fillStyle = theme.ink; c.font = '7.8px Consolas, monospace'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(fitLabel(c, page.url, aw - 20), ax + 16, ay + 7.8);
      // 不画表情；网页正文里放一点自家彩蛋
      c.fillStyle = theme.ink; c.font = '600 9px "PingFang SC","Microsoft YaHei",sans-serif';
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(fitLabel(c, (solved && page.solved && page.solved.egg) || page.egg || page.title, w - 24), x + 12, y + 47);
      c.fillStyle = page.color; roundBox(c, x + 12, y + 53, 26, 2.4, 1.2); c.fill();
      const tags = (solved && page.solved && page.solved.tags) || page.tags;
      if (tags && tags.length) {
        c.save();
        c.font = '600 6.2px "PingFang SC","Microsoft YaHei",sans-serif';
        c.textAlign = 'left'; c.textBaseline = 'middle';
        let px = x + 12, py = y + 61.5;
        const maxX = x + w - 10;
        for (const tag of tags) {
          const tw = Math.min(w - 24, c.measureText(tag).width + 8);
          if (px + tw > maxX) { px = x + 12; py += 11.5; }
          if (py + 9 > y + h - 5) break;
          c.fillStyle = 'rgba(85,110,155,.14)';
          roundBox(c, px, py, tw, 9.5, 3.5); c.fill();
          c.fillStyle = page.color || theme.ink;
          c.fillText(tag, px + 4, py + 5.1);
          px += tw + 4;
        }
        c.restore();
      } else {
        c.fillStyle = 'rgba(85,100,125,.17)';
        c.fillRect(x + 12, y + 61, w - 24, 3);
        c.fillRect(x + 12, y + 70, w - 52, 3);
        c.fillRect(x + 12, y + 79, w - 38, 3);
        c.fillRect(x + 12, y + 88, w - 64, 3);
      }
    }
    function drawCardBody(page, theme, x, y, w, h, solved) {
      if (typeof OffscreenCanvas === 'undefined') { paintCard(ctx, page, theme, x, y, w, h, solved); return; }
      const key = page.title + '|' + theme.name + '|' + (solved ? 1 : 0);
      let oc = cardCache.get(key);
      if (!oc) {
        try {
          oc = new OffscreenCanvas((w + CARD_M * 2) * CARD_RES, (h + CARD_M * 2) * CARD_RES);
          const c = oc.getContext('2d'); c.scale(CARD_RES, CARD_RES); c.translate(CARD_M - x, CARD_M - y);
          paintCard(c, page, theme, x, y, w, h, solved);
          if (cardCache.size > 60) cardCache.clear();
          cardCache.set(key, oc);
        } catch (e) { oc = null; }
      }
      if (oc) ctx.drawImage(oc, x - CARD_M, y - CARD_M, w + CARD_M * 2, h + CARD_M * 2); else paintCard(ctx, page, theme, x, y, w, h, solved);
    }
    function drawWebPage(page, cx, cy, rot, alpha, wag, scale, theme, solved) {
      const w = FISH_W, h = FISH_H, x = -w / 2, y = -h / 2;
      theme = theme || FISH_THEMES[0];
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale || 1, scale || 1); ctx.globalAlpha = alpha;
      // shadow
      ctx.save(); ctx.globalAlpha = alpha * .25; ctx.fillStyle = '#000';
      roundBox(ctx, x + 3, y + 5, w, h, 14); ctx.fill(); ctx.restore();
      // 鱼鳍/尾巴：参考图的蓝色大鱼鳍，全部画在卡片后面
      ctx.strokeStyle = theme.ink; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      // left fin
      ctx.save(); ctx.translate(-w / 2 + 6, 23); ctx.rotate(-(wag || 0) * .8);
      ctx.fillStyle = theme.fin;
      ctx.beginPath(); ctx.moveTo(2, -8); ctx.quadraticCurveTo(-22, -14, -30, 4); ctx.quadraticCurveTo(-20, 18, 2, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = theme.stripe; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(0, 10); ctx.moveTo(-15, 0); ctx.lineTo(-7, 12); ctx.stroke();
      ctx.restore();
      // right fin
      ctx.save(); ctx.translate(w / 2 - 6, 28); ctx.rotate((wag || 0) * .8);
      ctx.fillStyle = theme.fin; ctx.strokeStyle = theme.ink; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-2, -8); ctx.quadraticCurveTo(22, -12, 32, 6); ctx.quadraticCurveTo(20, 20, -2, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = theme.stripe; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(2, 10); ctx.moveTo(16, 0); ctx.lineTo(8, 12); ctx.stroke();
      ctx.restore();
      // tail at bottom-left (two lobes like the reference)
      ctx.save(); ctx.translate(-w / 2 + 30, h / 2 - 2); ctx.rotate((wag || 0) * 1.1);
      ctx.fillStyle = theme.fin; ctx.strokeStyle = theme.ink; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.quadraticCurveTo(-34, 8, -42, 36);
      ctx.quadraticCurveTo(-20, 34, -2, 16);
      ctx.quadraticCurveTo(14, 44, 38, 34);
      ctx.quadraticCurveTo(20, 16, 10, -4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = theme.stripe; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-14, 6); ctx.quadraticCurveTo(-28, 18, -30, 30); ctx.moveTo(2, 12); ctx.quadraticCurveTo(10, 24, 20, 30); ctx.stroke();
      ctx.restore();
      drawCardBody(page, theme, x, y, w, h, solved);
      ctx.restore();
    }
    function fishRod(s) {
      const side = fishSide(s);
      const dir = side === 'left' ? -1 : 1;
      const base = side === 'top' ? { x: s.x + 8 * U, y: s.y - 12 * U } : { x: s.x + dir * 10 * U, y: s.y - 10 * U };
      const rest = side === 'top' ? { x: s.x + 88 * U, y: s.y - 86 * U } : { x: s.x + dir * 84 * U, y: s.y - 84 * U };
      const b = fish ? fish.bend : 0;
      const tip = { x: rest.x - b * 0.62 * U, y: rest.y + b * 0.86 * U };
      return { base, rest, tip, bend: b };
    }
    function fishPageState(s) {
      const phase = fish.phase, fe = t - fish.pT;
      const target = { x: W * fish.tx, y: H - 4 };
      const catchPos = fishCatchPos(s);
      const start = { x: target.x, y: H + 46 };
      let p = null, pos = null, rot = 0, alpha = 1;
      if (phase === 'bite') {
        const q = Math.min(1, fe / FISH.bite);
        p = 0.18 * (1 - Math.pow(1 - q, 2));
      } else if (phase === 'struggle') {
        const q = Math.min(1, fe / FISH.struggle);
        p = 0.18 + 0.20 * q + 0.05 * Math.sin(q * Math.PI * 5 + fish.seed) * (1 - q);
      } else if (phase === 'lift') {
        const q = Math.min(1, fe / FISH.lift);
        p = 0.38 + 0.62 * (1 - Math.pow(1 - q, 3));
      } else if (phase === 'show') p = 1;
      if (p != null) {
        pos = { x: start.x + (catchPos.x - start.x) * p, y: start.y + (catchPos.y - start.y) * p };
        if (phase === 'bite') rot = Math.sin(fe * 9 + fish.seed) * .16;
        else if (phase === 'struggle') {
          const q = Math.min(1, fe / FISH.struggle), sh = 1 - q * .35;
          pos.x += Math.sin(fe * 13 + fish.seed) * 5 * sh;
          pos.y += Math.cos(fe * 10 + fish.seed) * 4 * sh;
          rot = Math.sin(fe * 12 + fish.seed) * .22 * sh + Math.sin(fe * 5) * .04;
        } else if (phase === 'lift') {
          const q = Math.min(1, fe / FISH.lift);
          rot = Math.sin(fe * 11 + fish.seed) * .16 * (1 - q);
        } else if (phase === 'show') {
          pos.y += Math.sin(t * 2.2 + fish.seed) * 2.2;
          rot = Math.sin(t * 2.0 + fish.seed) * .035;
        }
      } else if (phase === 'slip') {
        const q = Math.min(1, fe / FISH.slip), qq = q * q;
        const s0 = { x: start.x + (catchPos.x - start.x) * 0.38, y: start.y + (catchPos.y - start.y) * 0.38 };
        const end = { x: target.x, y: H + 58 };
        pos = { x: s0.x + (end.x - s0.x) * qq, y: s0.y + (end.y - s0.y) * qq };
        rot = Math.sin(fe * 10 + fish.seed) * .22 + q * 1.8;
        alpha = q > .86 ? Math.max(0, (1 - q) / .14) : 1;
      }
      return { phase, fe, target, catchPos, start, p, pos, rot, alpha };
    }
    function drawStar4(x, y, r) {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x + r * .18, y - r * .18, x + r, y);
      ctx.quadraticCurveTo(x + r * .18, y + r * .18, x, y + r);
      ctx.quadraticCurveTo(x - r * .18, y + r * .18, x - r, y);
      ctx.quadraticCurveTo(x - r * .18, y - r * .18, x, y - r);
      ctx.closePath(); ctx.fill();
    }
    function drawCallout(text, x, y, alpha) {
      if (alpha <= 0) return;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.font = '700 14px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      const tw = ctx.measureText(text).width;
      const bw = Math.min(W - 16, tw + 22), bh = 28;
      const bx = Math.min(W - bw / 2 - 8, Math.max(bw / 2 + 8, x));
      const by = Math.min(H - 16, Math.max(70, y));
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a2550'; ctx.lineWidth = 2;
      roundBox(ctx, bx - bw / 2, by - bh, bw, bh, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 5, by); ctx.lineTo(bx + 1, by + 7); ctx.lineTo(bx + 6, by); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(bx - 4, by - 1.5, 10, 2.6);
      ctx.fillStyle = '#1a2550'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, bx, by - bh / 2 + 1);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    function drawBigFish(cfg, cx, cy, rot, alpha, wag, scale, now, solved, stamp) {
      const theme = cfg.theme || FISH_THEMES[0];
      const w = FISH_W, h = FISH_H, x = -w / 2, y = -h / 2;
      // 鱼卡片后面的特效（星舰尾焰 / 核聚变光晕 / 浪潮 / 涡流）
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
      if (cfg.kind === 'fusion') {
        const pulse = .5 + .5 * Math.sin(t * 3.2 + 1);
        ctx.fillStyle = 'rgba(255,196,80,.16)'; ctx.beginPath(); ctx.arc(0, 0, 76 + pulse * 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,120,.42)'; ctx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2 + t * .25;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62); ctx.lineTo(Math.cos(a) * (80 + pulse * 6), Math.sin(a) * (80 + pulse * 6)); ctx.stroke();
        }
      } else if (cfg.kind === 'starship') {
        ctx.fillStyle = 'rgba(255,140,60,.85)';
        ctx.beginPath(); ctx.moveTo(-58, 48); ctx.quadraticCurveTo(-92, 86, -68 + Math.sin(t * 20) * 4, 116); ctx.quadraticCurveTo(-42, 82, -32, 58); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,224,130,.9)';
        ctx.beginPath(); ctx.moveTo(-54, 54); ctx.quadraticCurveTo(-76, 78, -64 + Math.sin(t * 23) * 3, 98); ctx.quadraticCurveTo(-46, 74, -38, 58); ctx.closePath(); ctx.fill();
      } else if (cfg.kind === 'wave') {
        ctx.strokeStyle = 'rgba(70,200,150,.55)'; ctx.lineWidth = 3;
        for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.ellipse(-10 + i * 28, 8, 96 - i * 18, 66 - i * 12, -0.2, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
      } else if (cfg.kind === 'ns') {
        ctx.strokeStyle = 'rgba(90,180,255,.45)'; ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) { const o = i * 12; ctx.beginPath(); ctx.ellipse(30 + o, -8 - o, 88 - i * 10, 60 - i * 8, .3, Math.PI * .1, Math.PI * 1.3); ctx.stroke(); }
      } else if (cfg.kind === 'alphafold') {
        // 蛋白质折叠飘带（鱼身后方）
        ctx.strokeStyle = 'rgba(90,200,160,.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          for (let k = 0; k <= 20; k++) { const px = -86 + k * 8.6, py = 46 + i * 9 + Math.sin(k * .55 + i * 1.3 + t * .8) * 9; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
          ctx.stroke();
        }
      } else if (cfg.kind === 'riemann') {
        ctx.save(); ctx.translate(72, -48); ctx.strokeStyle = 'rgba(120,105,230,.6)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, 18); ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(91,85,201,.9)'; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 16); ctx.stroke();
        ctx.fillStyle = '#5b55c9'; for (const yy of [-10, -4, 5, 11]) { ctx.beginPath(); ctx.arc(0, yy, 1.8, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      } else if (cfg.kind === 'xmas') {
        ctx.fillStyle = 'rgba(255,214,150,.16)'; ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + t * .15; ctx.fillStyle = i % 2 ? 'rgba(255,244,210,.82)' : 'rgba(245,120,120,.78)'; ctx.beginPath(); ctx.arc(Math.cos(a) * 78, Math.sin(a) * 58, 1.6, 0, Math.PI * 2); ctx.fill(); }
      } else if (cfg.kind === 'r1') {
        ctx.strokeStyle = 'rgba(120,150,255,.42)'; ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(0, 0, 78 + i * 12, t * .4 + i * 1.2, t * .4 + i * 1.2 + Math.PI * 1.15); ctx.stroke(); }
      } else if (cfg.kind === 'newyear') {
        ctx.strokeStyle = 'rgba(255,200,90,.55)'; ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + t * .2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 56, Math.sin(a) * 56); ctx.lineTo(Math.cos(a) * (72 + (i % 2) * 8), Math.sin(a) * (72 + (i % 2) * 8)); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,220,130,.8)'; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 - t * .25; ctx.beginPath(); ctx.arc(Math.cos(a) * 86, Math.sin(a) * 60, 1.7, 0, Math.PI * 2); ctx.fill(); }
      } else if (cfg.kind === 'valentine') {
        ctx.fillStyle = 'rgba(255,120,160,.62)';
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + t * .18, hx = Math.cos(a) * 82, hy = Math.sin(a) * 60 - 4; ctx.beginPath(); ctx.moveTo(hx, hy + 5); ctx.bezierCurveTo(hx - 9, hy - 4, hx - 12, hy + 3, hx, hy + 10); ctx.bezierCurveTo(hx + 12, hy + 3, hx + 9, hy - 4, hx, hy + 5); ctx.fill(); }
      } else if (cfg.kind === 'aprilfool') {
        ctx.fillStyle = 'rgba(130,100,230,.55)'; ctx.font = '700 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + t * .3; ctx.fillText('?', Math.cos(a) * 80, Math.sin(a) * 58); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      } else if (cfg.kind === 'halloween') {
        ctx.fillStyle = 'rgba(255,150,50,.18)'; ctx.beginPath(); ctx.arc(0, 0, 88, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,180,70,.78)'; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + t * .12; ctx.beginPath(); ctx.arc(Math.cos(a) * 78, Math.sin(a) * 60, 2.2, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
      drawWebPage(cfg.page, cx, cy, rot, alpha, wag, scale, theme, solved);
      // 卡片上的小装饰
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
      ctx.save(); roundBox(ctx, x, y, w, h, 14); ctx.clip();
      if (cfg.kind === 'fusion') {
        const px = x + w - 24, py = y + 64, g = .5 + .5 * Math.sin(t * 3.4);
        ctx.strokeStyle = `rgba(240,170,60,${.55 + .25 * g})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(px, py, 13, 7, .2, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(255,214,110,${.65 + .25 * g})`; ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fill();
      } else if (cfg.kind === 'wave') {
        ctx.strokeStyle = 'rgba(47,156,109,.4)'; ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + 118, y + 64, 7 + i * 5, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
      } else if (cfg.kind === 'ns') {
        ctx.strokeStyle = 'rgba(47,127,216,.45)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + 110, y + 62); ctx.quadraticCurveTo(x + 120, y + 54, x + 130, y + 62); ctx.quadraticCurveTo(x + 140, y + 70, x + 148, y + 62); ctx.stroke();
      } else if (cfg.kind === 'riemann') {
        ctx.strokeStyle = 'rgba(91,85,201,.28)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + 132, y + 56); ctx.lineTo(x + 132, y + 92); ctx.stroke();
        ctx.fillStyle = 'rgba(91,85,201,.75)';
        for (const yy of [62, 70, 78, 86]) { ctx.beginPath(); ctx.arc(x + 132, y + yy, 1.2, 0, Math.PI * 2); ctx.fill(); }
      } else if (cfg.kind === 'xmas') {
        ctx.fillStyle = 'rgba(192,57,43,.92)'; roundBox(ctx, x + w - 62, y + 62, 30, 54, 9); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.92)'; roundBox(ctx, x + w - 66, y + 56, 38, 12, 5); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,150,.95)'; ctx.beginPath(); ctx.arc(x + w - 34, y + 62, 4, 0, Math.PI * 2); ctx.fill();
      } else if (cfg.kind === 'r1') {
        ctx.strokeStyle = 'rgba(255,198,80,.9)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(x + w - 36, y + 80, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,198,80,.9)'; ctx.font = '700 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('1', x + w - 36, y + 81); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      } else if (cfg.kind === 'newyear') {
        ctx.fillStyle = 'rgba(184,137,47,.9)'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('福', x + w - 38, y + 78); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      } else if (cfg.kind === 'valentine') {
        ctx.fillStyle = 'rgba(201,67,112,.88)'; const hx = x + w - 38, hy = y + 74; ctx.beginPath(); ctx.moveTo(hx, hy + 6); ctx.bezierCurveTo(hx - 13, hy - 5, hx - 17, hy + 4, hx, hy + 15); ctx.bezierCurveTo(hx + 17, hy + 4, hx + 13, hy - 5, hx, hy + 6); ctx.fill();
      } else if (cfg.kind === 'aprilfool') {
        ctx.fillStyle = 'rgba(111,88,216,.9)'; ctx.font = '700 26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x + w - 38, y + 80); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      } else if (cfg.kind === 'halloween') {
        ctx.fillStyle = 'rgba(226,121,47,.9)'; ctx.beginPath(); ctx.ellipse(x + w - 38, y + 82, 17, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,150,.95)'; ctx.beginPath(); ctx.moveTo(x + w - 44, y + 78); ctx.lineTo(x + w - 38, y + 84); ctx.lineTo(x + w - 32, y + 78); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(60,96,60,.95)'; ctx.fillRect(x + w - 40, y + 62, 4, 8);
      } else if (cfg.kind === 'starship') {
        ctx.fillStyle = 'rgba(255,170,80,.8)';
        for (let i = 0; i < 3; i++) { const a = t * 1.8 + i * 2.1; ctx.beginPath(); ctx.arc(x + 108 + Math.cos(a) * 16, y + 64 + Math.sin(a) * 10, 1.4, 0, Math.PI * 2); ctx.fill(); }
      } else if (cfg.kind === 'alphafold') {
        // 小巧的蛋白质 α 螺旋图标
        ctx.strokeStyle = 'rgba(47,143,107,.7)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) { const px = x + 108 + i * 2.4, py = y + 66 + Math.sin(i * .9 + t * .6) * 5; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.stroke();
        ctx.fillStyle = 'rgba(47,143,107,.55)';
        for (const p of [[x + 128, y + 58], [x + 136, y + 76], [x + 118, y + 80]]) { ctx.beginPath(); ctx.arc(p[0], p[1], 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
      if (stamp && cfg.stamp) drawStamp(cfg.stamp, x + w * .7, y + h * .6 + (stamp.shake ? Math.sin(t * 60) * stamp.shake : 0), -.2, stamp.k, stamp.a);
      ctx.restore();
    }
    // ── 星空巨鱼（星海鲸）──────────────────────────────────────────────
    // 一头身体是一扇“宇宙窗口”的小鲸：头顶喷星星、背上一弯月牙背鳍、身上绕着一圈行星环（环上有颗小月亮在转），
    // 侧腹的星座连成一个“？”，肚皮上一颗小地球站着一个小人——宇宙与人类的奥秘。
    // 表情跟着阶段变：mood = 'open' 睁眼 / 'fight' 被拽时眯成 >< / 'sleep' 睡着闭眼。
    const WHALE_TOP = [[-205, 10], [-200, -92], [-90, -104], [40, -112], [120, -60], [150, -40], [158, -18]];   // 背部三段二次曲线的点
    const COSMOS_BACK = (() => {
      const q = (p0, p1, p2, n) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, v = 1 - u; return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]; });
      const P = WHALE_TOP;
      return q(P[0], P[1], P[2], 24).concat(q(P[2], P[3], P[4], 24), q(P[4], P[5], P[6], 8));
    })();
    function cosmosTop(lx) {
      const P = COSMOS_BACK;
      for (let i = 1; i < P.length; i++) if (P[i][0] >= lx) { const a = P[i - 1], b = P[i], u = (lx - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * u; }
      return P[P.length - 1][1];
    }
    function drawCosmosFish(cx, cy, rot, alpha, scale, now, stamp, mood) {
      const sc = scale || 1, INK = '#141a3c', T = t;
      mood = mood || 'open';
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const grad = (x0, y0, x1, y1, stops, fallback) => { const g = ctx.createLinearGradient && ctx.createLinearGradient(x0, y0, x1, y1); if (!g) return fallback; stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
      const rgrad = (x, y, r, c0, c1) => { const g = ctx.createRadialGradient && ctx.createRadialGradient(x, y, 0, x, y, r); if (!g) return c1; g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
      const star4 = (x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + r * .2, y - r * .2, x + r, y); ctx.quadraticCurveTo(x + r * .2, y + r * .2, x, y + r); ctx.quadraticCurveTo(x - r * .2, y + r * .2, x - r, y); ctx.quadraticCurveTo(x - r * .2, y - r * .2, x, y - r); ctx.closePath(); };
      // 行星环：一个倾斜的椭圆，分成后半圈（被身体挡住）和前半圈
      const RING = { x: -14, y: 16, rx: 258, ry: 44, a: -.16 };
      const ringArc = (a0, a1) => { ctx.beginPath(); ctx.ellipse(RING.x, RING.y, RING.rx, RING.ry, RING.a, a0, a1); };
      const ringStroke = (a0, a1, back) => {   // 后半圈暗一点，有前后的纵深
        ringArc(a0, a1); ctx.strokeStyle = INK; ctx.lineWidth = 13; ctx.stroke();
        ringArc(a0, a1); ctx.strokeStyle = back ? '#c8963a' : '#ffcf5c'; ctx.lineWidth = 7.5; ctx.stroke();
        ringArc(a0, a1); ctx.strokeStyle = back ? '#e6c47a' : '#fff1b8'; ctx.lineWidth = 2; ctx.stroke();
      };
      // 环上的小月亮：慢慢绕一圈；在后半圈时被身体挡住
      const ma = (now * .00035) % (Math.PI * 2);
      const moonAt = () => { const ca = Math.cos(RING.a), sa = Math.sin(RING.a), ex = Math.cos(ma) * RING.rx, ey = Math.sin(ma) * RING.ry; return [RING.x + ex * ca - ey * sa, RING.y + ex * sa + ey * ca]; };
      const moon = () => { const [mx, my] = moonAt(); ctx.fillStyle = '#e9e4ff'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c7bff0'; ctx.beginPath(); ctx.arc(mx + 3, my - 2, 2.6, 0, Math.PI * 2); ctx.fill(); };
      const moonBack = Math.sin(ma) < 0;
      ringStroke(Math.PI, Math.PI * 2, true);
      if (moonBack) moon();
      // 尾鳍（鲸鱼的横向尾叶），轻轻上下扇
      ctx.save(); ctx.translate(150, 0); ctx.rotate(Math.sin(T * (mood === 'fight' ? 7 : 2.2)) * (mood === 'fight' ? .14 : .07));
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(50, -40, 112, -80); ctx.quadraticCurveTo(108, -30, 82, -2); ctx.quadraticCurveTo(106, 26, 110, 64); ctx.quadraticCurveTo(48, 40, 0, 14); ctx.closePath();
      ctx.fillStyle = grad(0, -80, 0, 64, [[0, '#5b4cc9'], [.5, '#3a3aa6'], [1, '#2a8fa8']], '#3a3aa6'); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#ffe7a3'; star4(100, -66, 6); ctx.fill(); star4(98, 52, 5); ctx.fill();
      ctx.restore();
      // 胸鳍（带三颗星的星座）
      ctx.save(); ctx.translate(-70, 66); ctx.rotate(.5 + Math.sin(T * 2.6) * .08);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(20, 34, 58, 40); ctx.quadraticCurveTo(44, 10, 22, -6); ctx.closePath();
      ctx.fillStyle = '#4f58c8'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(14, 6); ctx.lineTo(28, 20); ctx.lineTo(44, 30); ctx.stroke();
      ctx.fillStyle = '#fff'; for (const [x, y] of [[14, 6], [28, 20], [44, 30]]) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      // 月牙背鳍
      ctx.save(); ctx.translate(34, -112); ctx.rotate(-.5);   // 下半截插在背里，被身体挡住
      ctx.beginPath(); ctx.arc(0, 0, 30, Math.PI * .55, Math.PI * 1.95); ctx.arc(13, -6, 22, Math.PI * 1.9, Math.PI * .62, true); ctx.closePath();
      ctx.fillStyle = '#ffd86b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.restore();
      // 身体
      const P = WHALE_TOP;
      const body = () => {
        ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
        ctx.quadraticCurveTo(P[1][0], P[1][1], P[2][0], P[2][1]);
        ctx.quadraticCurveTo(P[3][0], P[3][1], P[4][0], P[4][1]);
        ctx.quadraticCurveTo(P[5][0], P[5][1], P[6][0], P[6][1]);
        ctx.lineTo(158, 14);
        ctx.quadraticCurveTo(140, 40, 90, 62);
        ctx.quadraticCurveTo(10, 96, -100, 92);
        ctx.quadraticCurveTo(-196, 84, -205, 10);
        ctx.closePath();
      };
      body(); ctx.fillStyle = grad(0, -112, 0, 96, [[0, '#26307f'], [.55, '#2f2b8c'], [1, '#3b2f96']], '#2b2f88'); ctx.fill();
      ctx.save(); body(); ctx.clip();
      // 星云
      ctx.fillStyle = rgrad(30, -40, 90, 'rgba(255,120,205,.38)', 'rgba(255,120,205,0)'); ctx.fillRect(-60, -130, 180, 180);
      ctx.fillStyle = rgrad(110, 18, 80, 'rgba(70,225,220,.32)', 'rgba(70,225,220,0)'); ctx.fillRect(30, -62, 160, 160);
      ctx.fillStyle = rgrad(-120, -50, 70, 'rgba(120,150,255,.35)', 'rgba(120,150,255,0)'); ctx.fillRect(-190, -120, 140, 140);
      // 银河带
      ctx.save(); ctx.rotate(-.2); ctx.fillStyle = grad(0, -26, 0, 26, [[0, 'rgba(200,210,255,0)'], [.5, 'rgba(200,210,255,.22)'], [1, 'rgba(200,210,255,0)']], 'rgba(200,210,255,.1)'); ctx.fillRect(-230, -26, 460, 52); ctx.restore();
      // 肚皮：浅色带 + 鲸鱼的褶纹
      ctx.beginPath(); ctx.moveTo(-210, 22); ctx.quadraticCurveTo(-120, 70, 20, 62); ctx.quadraticCurveTo(90, 56, 150, 18); ctx.lineTo(160, 120); ctx.lineTo(-210, 120); ctx.closePath();
      ctx.fillStyle = '#6f7be8'; ctx.fill();
      ctx.strokeStyle = '#8f9af5'; ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-188 + i * 6, 40 + i * 9); ctx.quadraticCurveTo(-100, 70 + i * 8, -10 + i * 10, 70 + i * 6); ctx.stroke(); }
      // 星星
      const stars = [[-60, -60], [-24, -84], [86, -54], [120, -26], [8, -6], [-44, 10], [140, 6], [62, 4], [-150, -64], [100, 36], [-110, 4], [24, -92]];
      stars.forEach((p, i) => {
        const tw = .55 + .45 * Math.sin(now * .0021 + i * 1.7);
        ctx.globalAlpha = alpha * (.45 + .55 * tw); ctx.fillStyle = i % 3 === 0 ? '#ffe9b0' : '#eef2ff';
        if (i % 4 === 0) { star4(p[0], p[1], 4.5); ctx.fill(); } else { ctx.beginPath(); ctx.arc(p[0], p[1], 1.7, 0, Math.PI * 2); ctx.fill(); }
      });
      ctx.globalAlpha = alpha;
      // 旋涡星系
      ctx.save(); ctx.translate(74, -18); ctx.rotate(-.5 + now * .0003); ctx.scale(1, .55);
      ctx.fillStyle = rgrad(0, 0, 30, 'rgba(255,240,210,.9)', 'rgba(255,240,210,0)'); ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(235,225,255,.85)'; ctx.lineWidth = 3;
      for (let a = 0; a < 2; a++) { ctx.beginPath(); for (let k = 0; k <= 26; k++) { const r = 3 + k * 1.15, th = a * Math.PI + k * .3; const x = Math.cos(th) * r, y = Math.sin(th) * r; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
      ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 侧腹的星座：连成一个“？”
      const qm = [[-58, -50], [-44, -64], [-24, -62], [-16, -46], [-28, -32], [-36, -16]];
      ctx.strokeStyle = 'rgba(230,236,255,.75)'; ctx.lineWidth = 1.6; ctx.setLineDash && ctx.setLineDash([3, 4]);
      ctx.beginPath(); qm.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      ctx.setLineDash && ctx.setLineDash([]);
      ctx.fillStyle = '#fff'; qm.forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 2.8, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#ffe9b0'; star4(-36, 0, 4.5); ctx.fill();   // 问号下面那一点
      ctx.restore();
      body(); ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.stroke();
      // 眼睛（随阶段变）
      ctx.save(); ctx.translate(-146, -30);
      if (mood === 'sleep') {
        ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -2, 12, Math.PI * .15, Math.PI * .85); ctx.stroke();
      } else if (mood === 'fight') {
        ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(8, 0); ctx.lineTo(-10, 11); ctx.stroke();
        ctx.fillStyle = '#9fd8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(22, -24); ctx.quadraticCurveTo(30, -10, 22, -6); ctx.quadraticCurveTo(14, -10, 22, -24); ctx.fill(); ctx.stroke();   // 汗滴
      } else {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1c2160'; ctx.beginPath(); ctx.arc(2, 2, 12.5, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(2, 2); ctx.rotate(now * .0009); ctx.strokeStyle = '#b9c6ff'; ctx.lineWidth = 1.8;
        for (let a = 0; a < 2; a++) { ctx.beginPath(); for (let k = 0; k <= 18; k++) { const r = 1.5 + k * .55, th = a * Math.PI + k * .45; const x = Math.cos(th) * r, y = Math.sin(th) * r * .85; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5, -6, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(6, 7, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      // 腮红 + 小嘴
      ctx.fillStyle = 'rgba(255,140,185,.55)'; ctx.beginPath(); ctx.ellipse(-150, 4, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath();
      if (mood === 'fight') { ctx.moveTo(-197, 30); ctx.quadraticCurveTo(-189, 22, -180, 30); }
      else { ctx.moveTo(-198, 26); ctx.quadraticCurveTo(-189, 34, -180, 27); }
      ctx.stroke();
      // 肚皮上的小地球 + 一个小小的人
      ctx.save(); ctx.translate(-92, 56);
      ctx.fillStyle = '#3f74e0'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#69d39a'; ctx.beginPath(); ctx.ellipse(-4, -3, 6, 4, .4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(6, 5, 4.5, 3, -.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(1, -20, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1, -17); ctx.lineTo(1, -13.5); ctx.moveTo(-2.4, -16); ctx.lineTo(4.4, -16); ctx.stroke();   // 张开手臂的小人
      ctx.restore();
      // 行星环前半圈 + 小月亮
      ringStroke(0, Math.PI);
      if (!moonBack) moon();
      // 头顶喷星星（睡着时只冒一点点）
      const spout = mood === 'sleep' ? 3 : (mood === 'fight' ? 8 : 5);
      for (let i = 0; i < spout; i++) {
        const per = mood === 'fight' ? .9 : 1.8, u = ((T / per) + i / spout) % 1;
        const side = (i % 2 ? 1 : -1) * (8 + (i * 7) % 14);
        const x = -78 + side * u * 2.2, y = -104 - 80 * Math.sin(u * Math.PI * .85) * (mood === 'sleep' ? .45 : 1);
        ctx.globalAlpha = alpha * Math.max(0, 1 - Math.pow(u, 3));
        ctx.fillStyle = i % 3 ? '#fff2b0' : '#ffd0ef'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        star4(x, y, 6 + 5 * (1 - u)); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      if (stamp) drawStamp(BIG_FISH.cosmos.stamp, 70, 46 + (stamp.shake ? Math.sin(T * 60) * stamp.shake : 0), -.16, stamp.k * 1.3, stamp.a, true);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    function drawBigFishing(s, now) {
      if (!fish || !fish.big) return;
      const cfg = fish.big.cfg, phase = fish.phase;
      const st = bigFishState(s), rod = fishRod(s);
      const rb = rod.base, tip = rod.tip;
      // 鱼竿（和普通钓鱼同一套弯竿）
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const ctrl = { x: (rb.x + tip.x) / 2 + 10 - rod.bend * .16, y: (rb.y + tip.y) / 2 - 7 + rod.bend * .3 };
      ctx.strokeStyle = '#74492c'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(rb.x, rb.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(223,183,137,.55)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(rb.x + 2, rb.y - 2); ctx.quadraticCurveTo(ctrl.x, ctrl.y - 2, tip.x, tip.y); ctx.stroke();
      ctx.fillStyle = '#e8c9a5'; ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 鱼线
      let end = st.target;
      if (phase === 'cast') {
        const q = Math.min(1, st.fe / 0.55), e = 1 - Math.pow(1 - q, 2);
        end = { x: tip.x + (st.target.x - tip.x) * e, y: tip.y + (st.target.y - tip.y) * e };
      } else if (st.pos) end = st.pos;
      const tugging = BIG_TUG.has(phase);
      drawLine(tip, end, phase === 'wait' ? 8 : 2, tugging);
      // 水花
      if (tugging) drawSplash(st.target.x, st.fe % 1.15);
      else if (phase === 'lift' && st.fe < 0.5) drawSplash(st.target.x, st.fe + 0.1);
      // 大鱼（show 阶段画在 Q 版之前，见 draw()）
      if (st.pos && phase !== 'show') {
        if (cfg.kind === 'cosmos') drawCosmosFish(st.pos.x, st.pos.y, st.rot, st.alpha, cfg.scale * U, now, null, tugging || (phase === 'lift' && st.fe < BIG_PHASE.lift * .5) ? 'fight' : 'open');
        else {
          const wag = Math.sin(t * 8.5 + fish.seed) * (tugging ? .22 : .12);
          drawBigFish(cfg, st.pos.x, st.pos.y, st.rot, st.alpha, wag, cfg.scale * U, now);
        }
      }
    }
    function drawBigCallout(s) {   // 呼喊气泡：最后画，永远在所有人上面
      const B = fish && fish.big;
      if (!B || !B.callout || t >= B.callout.until) return;
      const d = B.callout.dur || 1.8;
      const a = Math.max(0, Math.min(1, (B.callout.until - t) / 0.3, (t - (B.callout.until - d)) / 0.15));
      drawCallout(B.callout.s, s.x, s.y - 96 * U, a);
    }
    // 钓完大鱼睡着（以及睡着时被抓包那一下）的整幅画：后排帮手 → 她 → 鱼 → 前排帮手
    function drawSleepScene(sc, now, hero, alpha) {
      if (!sc || !G) return;
      const cfg = sc.cfg, L = bigSleepLayout(cfg, sc.helpers.length);
      const e = 1 - Math.pow(1 - Math.min(1, (t - sc.at) / 0.6), 3);
      // 她一直在卡片/鱼身后面：钓完从岛上往上一窜，从后面探出脑袋趴好
      const woke = mode === 'caught' || mode === 'zip';
      const hFace = woke ? (now - caughtAt < 600 ? 'shock' : 'happy') : 'sleep';
      const helper = (i) => {
        const h = sc.helpers[i], p = L.helpers[i]; if (!p) return;
        const im = helperImage(h, hFace); if (!im) return;
        const br = Math.sin(t * 1.3 + h.seed), hop = woke ? Math.max(0, 1 - (now - caughtAt) / 300) * 8 : 0;
        drawHelperSprite(im, p.x, p.y + (1 - e) * 14 - hop, p.gh, p.rot * e + br * .012, 1 + .015 * br, 1 - .015 * br, alpha, 0);
      };
      for (let i = 0; i < sc.helpers.length; i++) if (L.helpers[i] && L.helpers[i].back) helper(i);
      hero(alpha);
      const y = L.fish.y + Math.sin(Math.min(1, (t - sc.at) / 0.4) * Math.PI) * 3;   // 大家一压，鱼往下沉一点再回来
      const stamp = cfg.stamp ? { k: 1, a: alpha, shake: 0 } : null;
      if (cfg.kind === 'cosmos') drawCosmosFish(L.fish.x, y, 0, alpha, cfg.scale * U, now, stamp, woke ? 'open' : 'sleep');
      else drawBigFish(cfg, L.fish.x, y, 0, alpha, Math.sin(t * 1.3) * .02, cfg.scale * U, now, true, stamp);
      for (let i = 0; i < sc.helpers.length; i++) if (L.helpers[i] && !L.helpers[i].back) helper(i);
    }
    function drawFishing(s, now) {
      if (!fish) return;
      if (fish.big) return drawBigFishing(s, now);
      const phase = fish.phase;
      if (phase === 'move' || phase === 'pin') return;   // 换地方/按住鱼时由各自逻辑画
      const st = fishPageState(s), rod = fishRod(s);
      const rb = rod.base, tip = rod.tip;
      // rod（棕色鱼竿，目标弯曲值由弹簧算出，提杆时会回弹）
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const ctrl = { x: (rb.x + tip.x) / 2 + 10 - rod.bend * .16, y: (rb.y + tip.y) / 2 - 7 + rod.bend * .3 };
      ctx.strokeStyle = '#74492c'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(rb.x, rb.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(223,183,137,.55)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(rb.x + 2, rb.y - 2); ctx.quadraticCurveTo(ctrl.x, ctrl.y - 2, tip.x, tip.y); ctx.stroke();
      ctx.fillStyle = '#e8c9a5'; ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // line
      let end = st.target;
      if (phase === 'cast') {
        const q = Math.min(1, st.fe / 0.55), e = 1 - Math.pow(1 - q, 2);
        end = { x: tip.x + (st.target.x - tip.x) * e, y: tip.y + (st.target.y - tip.y) * e };
      } else if (phase === 'miss') {
        const q = Math.min(1, st.fe / FISH.miss), e = q * q * (3 - 2 * q);
        end = { x: st.target.x + (tip.x - st.target.x) * e, y: st.target.y + (tip.y - st.target.y) * e };
      } else if (st.pos) end = st.pos;
      drawLine(tip, end, phase === 'wait' ? 8 : 2, phase === 'bite' || phase === 'struggle');
      // the web-page fish (double hook = two pages on one line)
      if (st.pos) {
        const n = fish.hook ? fish.hook.length : 0;
        for (let i = 0; i < n; i++) {
          const item = fish.hook[i], o = fishHookOffset(i, n);
          const wag = Math.sin(t * 8.5 + item.seed) * (phase === 'struggle' ? .28 : .13);
          drawWebPage(item.page, st.pos.x + o.x, st.pos.y + o.y, st.rot + o.rot, st.alpha, wag, U, item.theme);
        }
      }
      // 挣扎时甩出来的小水珠
      if ((phase === 'bite' || phase === 'struggle') && st.pos) {
        ctx.save(); ctx.fillStyle = 'rgba(134,208,255,.92)'; ctx.strokeStyle = 'rgba(36,50,75,.55)'; ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
          const a = t * 4.1 + i * 1.7 + fish.seed;
          const px = st.pos.x + Math.cos(a) * (72 + i * 9);
          const py = st.pos.y - 10 + Math.sin(a) * (42 + i * 5);
          if (px > 10 && px < W - 10 && py > 10 && py < H - 10) {
            ctx.beginPath(); ctx.ellipse(px, py, 2.4, 4.3, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
        ctx.restore();
      }
      // 水花：只在网页鱼跃出底边 / 脱钩落水时画，不画水面
      if ((phase === 'bite' || phase === 'struggle') && st.fe < (phase === 'bite' ? 1.0 : 0.75)) drawSplash(st.target.x, st.fe);
      if (phase === 'slip') {
        const q = Math.min(1, st.fe / FISH.slip);
        if (q > 0.55) drawSplash(st.target.x, Math.min(1.15, (q - 0.55) * 1.4 + 0.05));
      }
    }

    function pinnedSlot(s, i) {
      const side = fishSide(s), dir = side === 'right' ? 1 : -1, k = Math.min(i, 5);
      return {
        x: s.x + dir * (64 + k * 36) * U,
        y: s.y - (42 + k * 16) * U,
        rot: dir * (0.06 + k * 0.045),
        scale: Math.max(.68, .88 - k * 0.03) * U,
      };
    }

    /** 已经钓到的网页鱼（含当前这只正在按住的）都画在 Q 版之前，所以被压在她下面 */
    function drawPinnedPages(s, now) {
      const inPin = mode === 'fish' && fish && fish.phase === 'pin';
      const existing = pinnedFish || [];
      for (let i = 0; i < existing.length; i++) {
        const it = existing[i], slot = pinnedSlot(s, i);
        drawWebPage(it.page, slot.x, slot.y - 2, slot.rot, 1, Math.sin(t * 1.3 + it.seed) * .025, slot.scale, it.theme);
      }
      if (!inPin || !fish || !fish.hook || !fish.hook.length) return;
      const fe = t - fish.pT, q = Math.min(1, fe / FISH.pin);
      const move = Math.min(1, q / 0.5), e = move * move * (3 - 2 * move);
      const press = Math.sin(Math.min(1, q / 0.5) * Math.PI / 2);
      const catchPos = fishCatchPos(s);
      const n = fish.hook.length;
      for (let j = 0; j < n; j++) {
        const it = fish.hook[j], slot = pinnedSlot(s, existing.length + j), o = fishHookOffset(j, n);
        const fx = catchPos.x + o.x, fy = catchPos.y + o.y;
        const x = fx + (slot.x - fx) * e, y = fy + (slot.y - fy) * e + 10 * press;
        const rot = (1 - e) * Math.sin(t * 2 + it.seed) * .035 + e * slot.rot;
        const scale = U + (slot.scale - U) * e;
        drawWebPage(it.page, x, y, rot, 1, Math.sin(t * 6 + it.seed) * .06, scale, it.theme);
      }
    }

    function step(now) {
      // 睡着后画面几乎不动，降到 ~15 帧，省电
      if (mode === 'sleep' && !simOnly && t - sleepAt > 2 && now - lastPaint < 1000 / 15) { raf = requestAnimationFrame(step); return; }
      lastPaint = now;
      const dt = Math.min(mode === 'sleep' && t - sleepAt > 2 ? .1 : .05, (now - last) / 1000); last = now; t += dt;
      G = geo(); if (!G) { if (!simOnly) raf = requestAnimationFrame(step); return; }
      size();
      if (guest) {
        if (guest.faceUntil && t >= guest.faceUntil) { guest.face = 'happy'; guest.faceUntil = 0; }
        if (guest.leavingAt && t - guest.leavingAt >= GUEST.leaveDur) guest = null;
      }
      let sx = 1, sy = 1, tilt = 0, off = 0, sp = dt * speed;
      if (mode === 'emerge') { rad = Math.min(0, rad + sp * 90); const k = 1 + rad / 90; const q = Math.sin(k * Math.PI); sx = 1 + .04 * q; sy = 1 + .04 * q; if (rad >= 0) set('crawl'); }
      if (mode === 'crawl' || mode === 'emerge') {
        if (mode === 'crawl') {
          // 蛆式蠕动：往前送那一下快、身子拉长、头抬高；收回来时几乎不动、身子缩短
          ph += sp * 2 * Math.PI * .95; const s = Math.max(0, Math.sin(ph)); dist += sp * opt.speed * U * (.15 + 1.7 * Math.pow(s, 1.5));
          if (!RM.matches) { sx = 1 + .13 * Math.sin(ph - .5); sy = 1 - .1 * Math.sin(ph - .5); tilt = .1 * Math.sin(ph + 1.2); off = 3 * Math.sin(ph + .8); }
          const b = B();
          lapFace = dist < b[0] ? 'chew' : dist < b[1] ? 'sus' : 'pout';
          // 约每 quirkEvery 秒掷一次：有概率插一个 1 秒多的小表情（猫嘴 / 嘟囔 / 眨眼 / 疑惑）
          if (t >= nextQuirk) {
            nextQuirk = t + opt.quirkEvery * (0.8 + Math.random() * 0.5);
            if (Math.random() < opt.quirk) { const pool = QUIRK_POOLS[lapFace] || QUIRKS; quirkFace = pool[Math.random() * pool.length | 0]; quirkUntil = t + 1.0 + Math.random() * 0.7; }
          }
          if (quirkFace && t >= quirkUntil) quirkFace = null;
          turn(quirkFace || lapFace);
          if (dist >= b[2]) { dist = b[2]; quirkFace = null; lapFace = 'pout'; startFishing(); }
        }
      } else if (mode === 'fish') {
        if (!fish) finishFishing();
        else {
          fishAdvance(dt);
          if (mode === 'fish') {
            if (fish.phase === 'move') {
              ph += sp * 2 * Math.PI * .95;
              tilt = .08 * Math.sin(ph + 1.2); off = 2.4 * Math.sin(ph + .8);
              sx = 1 + .05 * Math.sin(ph - .5); sy = 1 - .04 * Math.sin(ph - .5);
            } else {
              ph += sp * 1.1;
              tilt = .025 * Math.sin(ph * .7) + fish.bend * .0035;
              off = 1.2 * Math.sin(ph * .55);
              sx = 1 + .018 * Math.sin(ph * .8); sy = 1 - .018 * Math.sin(ph * .8);
              if (fish.phase === 'pin') {
                const q = Math.min(1, (t - fish.pT) / FISH.pin);
                const press = Math.min(1, q / 0.25);
                sy *= 1 - .17 * press; sx *= 1 + .07 * press; tilt += -.12 * press;
              }
              if (fish.big) {   // 大鱼：独拉时被一下一下拽向鱼；一起拉时跟着节拍往后仰；被猛拽时整个人往下一沉
                const bp = fish.phase, bfe = t - fish.pT;
                if (bp === 'solo') { const yp = yankPulse(bfe); tilt += .12 * yp; off -= 5 * yp; }
                else if (bp === 'team' || bp === 'team2') { const hv = heave(bfe, 0); tilt -= .15 * hv; off -= 2 * hv; sx *= 1 - .03 * hv; sy *= 1 + .04 * hv; }
                else if (bp === 'yank') { const e = Math.sin(Math.min(1, bfe / .35) * Math.PI / 2) * (1 - Math.min(1, bfe / BIG_PHASE.yank) * .55); tilt += .24 * e; off -= 10 * e; }
                else if (bp === 'show') { const q = Math.min(1, bfe / .3); off += Math.sin(q * Math.PI) * 6; }
              }
            }
          }
        }
      } else if (mode === 'sleep') { ph += sp * 1.7; tilt = .16 + .03 * Math.sin(ph); off = -3 + 1.5 * Math.sin(ph); sx = 1 + .025 * Math.sin(ph); sy = 1 - .025 * Math.sin(ph); }
      else if (mode === 'caught') { const e = (now - caughtAt) / 1000, h = (now - hopAt) / 1000; tilt = from.tilt; off = from.off + (e < .25 ? Math.sin(e * 80) * 2 : 0) + (h < .32 ? 12 * Math.sin(h / .32 * Math.PI) : 0);
        if (h < .32) { const q = Math.sin(h / .32 * Math.PI); sx = 1 - .08 * q; sy = 1 + .1 * q; } }
      else if (mode === 'zip') { const e = Math.min(1, (now - zipAt) / 1000 / .3); off = from.off - 120 * e * e; sx = 1 - .2 * e; sy = 1 + .25 * e; tilt = from.tilt; if (e >= 1) { finish('caught'); return; } }
      fade = Math.min(1, fade + dt / .18);
      if (!RM.matches && mode !== 'caught' && mode !== 'zip') { const pq = Math.max(0, 1 - (t - popAt) / 0.14); sx *= 1 + .08 * pq; sy *= 1 - .07 * pq; }
      const p = G.at(G.S0 + dist); from && mode !== 'caught' && mode !== 'zip' && (from = null);
      let st;
      if ((mode === 'caught' || mode === 'zip') && heroPin) {   // 睡在大鱼上被抓包：就地反应、就地缩回去
        const nrm = heroPin.rot - Math.PI / 2;
        st = { x: heroPin.x + Math.cos(nrm) * off, y: heroPin.y + Math.sin(nrm) * off, rot: heroPin.rot + tilt, sx, sy };
      } else {
        st = { x: p[0] + Math.cos(p[2]) * (rad + off), y: p[1] + Math.sin(p[2]) * (rad + off), rot: p[2] + Math.PI / 2 + tilt, sx, sy };
        if (mode === 'sleep' && bigSleep) {   // 钓完累倒：从拉鱼的位置扑到卡片/鱼背的一角趴下
          const Lh = bigSleepLayout(bigSleep.cfg, 0).hero, f = bigSleep.from || st;
          const q = Math.min(1, (t - bigSleep.at) / 0.7), e = q * q * (3 - 2 * q), br = Math.sin(ph);
          st.x = f.x + (Lh.x - f.x) * e; st.y = f.y + (Lh.y - f.y) * e - Math.sin(q * Math.PI) * 26 + br * .8;
          st.rot = f.rot + (Lh.rot - f.rot) * e + .015 * br;
        }
      }
      if (!simOnly) {
        try { draw(st, now); } catch (e) {
          if (!cv.__dshDrawWarned) { cv.__dshDrawWarned = true; try { console.warn('[dsh-aquarium] idle-crawler 绘制出错', e); } catch { /* ignore */ } }
        }
        raf = requestAnimationFrame(step);
      }
      cur = st;
    }
    let cur = null;
    function sprite(k, now) { const m = MAN[k], list = img[k] || []; if (k === 'shock') { const i = Math.min(m.n - 1, Math.floor((now - stepAt) / 1000 * 12)); return list[i]; } return list[m.n > 1 ? Math.floor(t * opt.fps) % m.n : 0]; }
    function one(k, a, now) {
      const im = sprite(k, now), m = MAN[k]; if (!im || !im.complete || !im.naturalWidth) return;
      ctx.globalAlpha = a; ctx.drawImage(im, -m.anchor[0], -m.anchor[1]);
      if (k === 'sleep' || (k === 'shock' && step_ && step_.pop && (now - stepAt) < 260)) {   // 鼻涕泡：画在鼻子旁边，一大一小
        const nx = m.eye[0] - .3 * SPAN - m.anchor[0], ny = m.eye[1] + .42 * SPAN - m.anchor[1];   // 鼻子旁边（相对锚点）
        let r = k === 'sleep' ? 6 + 11 * (.5 + .5 * Math.sin(t * 1.9)) : 18 + (now - stepAt) / 10;
        ctx.globalAlpha = a * (k === 'sleep' ? 1 : Math.max(0, 1 - (now - stepAt) / 260));
        ctx.beginPath(); ctx.arc(nx - r * .7, ny - r * .2, r, 0, 7); ctx.fillStyle = 'rgba(207,230,255,.28)'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#d8ebff'; ctx.stroke();
        ctx.beginPath(); ctx.arc(nx - r * 1.0, ny - r * .55, r * .25, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
      }
    }
    // 把素材的下半截渐隐掉（盖住脖子处的裁切线），每张图只算一次
    const fadeCache = new Map();
    function fadedBottom(im) {
      if (typeof OffscreenCanvas === 'undefined') return im;
      let oc = fadeCache.get(im);
      if (!oc) {
        try {
          const w = im.naturalWidth, h = im.naturalHeight;
          oc = new OffscreenCanvas(w, h); const c = oc.getContext('2d');
          c.drawImage(im, 0, 0);
          const g = c.createLinearGradient(0, h * .6, 0, h * .9);
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.globalCompositeOperation = 'destination-in'; c.fillStyle = g; c.fillRect(0, 0, w, h);
          fadeCache.set(im, oc);
        } catch (e) { return im; }
      }
      return oc;
    }
    function drawGuest(now) {
      if (!guest || !G || t < guest.bornAt) return;
      const sp0 = guestSpot(guest.side); if (!sp0) return;
      const sp = guestImgs[guest.cfg.id]; if (!sp || !sp.ready) return;
      let im = sp.faces[guest.face];
      if (!im || !im.complete || !im.naturalWidth) im = sp.faces.happy;
      if (!im || !im.complete || !im.naturalWidth) return;
      const age = t - guest.bornAt;
      let out = 1 - Math.pow(1 - Math.min(1, age / GUEST.enterDur), 3), alpha = Math.min(1, age / 0.25);
      if (guest.leavingAt) {   // 缩回岛后面
        const q = Math.min(1, (t - guest.leavingAt) / GUEST.leaveDur);
        out *= 1 - q * q; alpha *= 1 - Math.pow(q, 3);
      }
      const hop = Math.max(0, 1 - (t - guest.hopAt) / 0.3);
      const bob = Math.sin(t * 1.6 + guest.seed) * 2 + Math.sin(t * 2.4 + guest.seed * 1.7) * 1;
      const x = sp0.hide + (sp0.x - sp0.hide) * out;
      const y = sp0.y + bob - hop * 8;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(-guest.side * (0.13 + 0.03 * Math.sin(t * 1.2 + guest.seed)) - guest.side * hop * 0.06);
      const squash = 1 + hop * 0.04;
      ctx.scale(squash, 1 / squash);
      ctx.drawImage(sp0.fade ? fadedBottom(im) : im, -sp0.gw / 2, -sp0.gh / 2, sp0.gw, sp0.gh);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    function draw(s, now) {
      fitCanvas();
      ctx.setTransform(dpr * kx, 0, 0, dpr * ky, 0, 0); ctx.clearRect(0, 0, W, H);
      if (mode === 'idle' || mode === 'gone') return;
      if (guest) drawGuest(now);   // 串门的小伙伴在最底层（输入框照样会把他擦掉）
      const k0 = opt.scale * .5 * U;
      const k = Number.isFinite(k0) ? Math.max(.3, Math.min(.65, k0)) : .575;
      const hero = (a) => {
        // 清掉前面画鱼 / 帮手 / 缓存时可能残留的变换；并把尺寸做最后的硬限制，
        // 避免任何异常状态把 200px 的 Q 版画成整屏。
        const hx = Number.isFinite(s.sx) ? Math.max(.6, Math.min(1.25, s.sx)) : 1;
        const hy = Number.isFinite(s.sy) ? Math.max(.6, Math.min(1.25, s.sy)) : 1;
        // 轴向挤压只在 crawl（蛆式蠕动）阶段生效；emerge / caught / zip / fish / sleep
        // 用两轴等比，避免角色转到 90° 时再次看起来被压扁（0.51.8 恢复过宽了）。
        const axial = mode === 'crawl';
        const hx2 = axial ? hx : (hx + hy) / 2;
        const hy2 = axial ? hy : hx2;
        ctx.save();
        ctx.setTransform(dpr * kx, 0, 0, dpr * ky, 0, 0);
        ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(hx2 * k, hy2 * k);
        if (mode === 'caught' || mode === 'zip') one(step_ ? step_.k : 'shock', a, now); else one(face, a, now);
        ctx.restore();
        ctx.setTransform(dpr * kx, 0, 0, dpr * ky, 0, 0);
        ctx.globalAlpha = 1;
      };
      const scene = mode === 'sleep' && bigSleep ? bigSleep : ((mode === 'caught' || mode === 'zip') && caughtScene ? caughtScene : null);
      if (scene) drawSleepScene(scene, now, hero, mode === 'zip' ? Math.max(0, 1 - (now - zipAt) / 300) : 1);
      else {
      if (mode === 'fish' && fish && fish.big) {
        drawBigHelpers(s, now, false);
        if (fish.phase === 'show') {   // 举起来时鱼在 Q 版后面，最后大家压着鱼睡
          const st = bigFishState(s), cfg = fish.big.cfg;
          const stamp = cfg.stamp ? stampAnim(st.fe - 0.45) : null, solved = st.fe >= 0.45;   // 落到岛上那一下翻成“已解决”，再盖章
          if (cfg.kind === 'cosmos') drawCosmosFish(st.pos.x, st.pos.y, st.rot, st.alpha, cfg.scale * U, now, stamp, 'open');
          else drawBigFish(cfg, st.pos.x, st.pos.y, st.rot, st.alpha, Math.sin(t * 8.5 + fish.seed) * .12, cfg.scale * U, now, solved, stamp);
        }
      }
      // 按住/压着网页鱼：先画鱼，再画 Q 版，才像被她压在身侧
      if ((mode === 'fish' && ((pinnedFish && pinnedFish.length) || (fish && fish.phase === 'pin'))) || (mode === 'sleep' && pinnedFish && pinnedFish.length)) drawPinnedPages(s, now);
      hero(1);
      }
      // 把输入框那块擦掉：头像是躲在框后面
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(G.x, G.y, G.w, G.h, G.r); else ctx.rect(G.x, G.y, G.w, G.h);
      ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      // 钓鱼：鱼竿/线/网页鱼画在擦除之后 —— 鱼线可以穿过岛，网页从底边被拉上来
      if (mode === 'fish' && fish) drawFishing(s, now);
      if (mode === 'fish' && fish && fish.big) drawBigCallout(s);
      // 冒出来的字：不跟着头转，永远正着
      if (fx) { const e = (now - fx.t) / 1000; if (e > 1.1) fx = null; else if (e >= 0) {
        const a = e < .15 ? e / .15 : Math.max(0, 1 - (e - .5) / .6), x = Math.min(W - 30, Math.max(30, fx.x)), y = Math.min(G.y - 24, Math.max(30, fx.y - e * 40));
        ctx.globalAlpha = a; ctx.font = (fx.s.length > 3 ? '700 18px' : '700 22px') + ' "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 5; ctx.strokeStyle = '#1a2550'; ctx.strokeText(fx.s, x, y); ctx.fillStyle = '#fff'; ctx.fillText(fx.s, x, y); ctx.globalAlpha = 1; } }
    }

    // ── 用户回来 ──
    function caught() {
      if (mode !== 'crawl' && mode !== 'sleep' && mode !== 'emerge' && mode !== 'fish') return;
      heroPin = (mode === 'sleep' && bigSleep && cur) ? { x: cur.x, y: cur.y, rot: cur.rot } : null;
      caughtScene = heroPin ? bigSleep : null;   // 睡在大鱼上被抓包：整幅画留到她缩回去为止（回来视频本来就等 onGone 才播）
      from = { face, tilt: mode === 'sleep' && !heroPin ? .16 : 0, off: mode === 'sleep' && !heroPin ? -3 : 0 };
      const steps = REACT[lapFace] || REACT.chew;
      sess.lap = lapFace;
      quirkFace = null; fish = null; pinnedFish = []; guest = null; bigSleep = null;
      caughtAt = performance.now(); set('caught');
      let at = 0;
      steps.forEach((st, i) => {
        later(() => {
          step_ = st; stepAt = performance.now(); if (st.hop && i) hopAt = stepAt; else if (st.hop && !i && face === 'sleep') hopAt = stepAt;
          if (st.fx && cur) { const n = cur.rot - Math.PI / 2; fx = { s: st.fx, x: cur.x + Math.cos(n) * 70, y: cur.y + Math.sin(n) * 70, t: stepAt + (st.fxAt || 0) }; }
        }, at);
        at += st.ms;
      });
      later(() => { zipAt = performance.now(); set('zip'); }, at);
      opt.onReact && opt.onReact(lapFace || face);
    }
    function finish(why) {
      startGen++;
      cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; set('gone');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); fx = null; heroPin = null; caughtScene = null; prev = null; step_ = null; fish = null; pinnedFish = []; guest = null; bigSleep = null;
      if (sess.at) { emit('onSession', { why, ms: Date.now() - sess.at, lap: sess.lap || lapFace, fished: sess.fished, big: sess.big, guests: [...sess.guests], forced: sess.forced, hour: new Date().getHours() }); sess.at = 0; }
      opt.onGone && opt.onGone(why);
    }
    const editable = (el) => el && el.closest && el.closest('input,textarea,[contenteditable],[contenteditable="true"]');
    // 只认页面内真正发生的操作（点击/键盘/触摸）；窗口聚焦、切回、重新露出、鼠标移动、滚轮都不算人回来了。
    function onKey(e) { if (mode === 'idle' || mode === 'gone') return; if (opt.ignore && opt.ignore(e)) return; if (editable(e.target)) finish('typing'); else caught(); }   // 在输入框里打字：直接消失
    function onPoke(e) { if (opt.ignore && opt.ignore(e)) return; if (performance.now() >= grace) caught(); }
    addEventListener('keydown', onKey, true);
    addEventListener('pointerdown', onPoke, true); addEventListener('touchstart', onPoke, true);

    // 页面不可见（例如别的窗口全屏）时浏览器会暂停 rAF；回来时把这段隐藏时间在内部补跑一遍，
    // 这样看起来她一直在继续，而不是时间被冻住。这里只推进动画，不算用户回来。
    function catchUp(now) {
      if (simOnly || !G) return;
      const elapsed = now - last;
      if (elapsed < 120) return;
      const limit = Math.min(elapsed, 300000);
      const stepMs = 1000 / 60;
      const n = Math.min(Math.floor(limit / stepMs), 18000);
      simOnly = true;
      let ts = last;
      try {
        for (let i = 0; i < n; i++) {
          if (mode === 'idle' || mode === 'gone' || mode === 'sleep' || mode === 'caught' || mode === 'zip') break;
          ts += stepMs;
          step(ts);
        }
      } finally {
        simOnly = false;
        last = performance.now();
        if (mode !== 'idle' && mode !== 'gone' && !raf) raf = requestAnimationFrame(step);
      }
    }
    function onVisCatchUp() {
      if (document.hidden) { hiddenAtVis = performance.now(); return; }
      if (!hiddenAtVis) return;
      hiddenAtVis = 0;
      if (mode === 'idle' || mode === 'gone' || mode === 'sleep' || mode === 'caught' || mode === 'zip') return;
      catchUp(performance.now());
    }
    document.addEventListener('visibilitychange', onVisCatchUp);
    // 有些窗口管理器只是把页面遮挡/降频，不一定触发 visibilitychange；回到 DSH 时也补一次，
    // 只追动画，不算用户回来。
    function onFocusCatchUp() { if (!document.hidden && mode !== 'idle' && mode !== 'gone') catchUp(performance.now()); }
    addEventListener('focus', onFocusCatchUp);

    const api = {
      async start() {
        const gen = ++startGen;
        if (mode !== 'idle' && mode !== 'gone') return api;
        await load();
        if (gen !== startGen) return api;   // 素材加载期间被 stop() / 再次 start() 取消
        G = geo(); if (!G) return api;
        if (gen !== startGen) return api;
        dist = 0; ph = 0; rad = -90; face = 'chew'; prev = null; fade = 1; t = 0; popAt = -9; moved = 0; mx = null; from = null; fx = null; fish = null; pinnedFish = []; guest = null; bigSleep = null;
        sess = { at: Date.now(), forced: false, fished: false, big: null, guests: new Set(), lap: null };
        quirkFace = null; quirkUntil = 0; lapFace = 'chew'; nextQuirk = 3 + Math.random() * 4;   // 头几秒不插，先爬起来
        grace = performance.now() + opt.grace; set('emerge'); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(step); return api;
      },
      stop() { startGen++; if (mode !== 'idle' && mode !== 'gone') finish('stopped'); return api; },
      catch() { caught(); return api; },              // 宿主自己判断用户回来了时调用
      skipLap() { if (!G) return api; const b = B(), i = b.findIndex((v) => dist < v); if (i >= 0) dist = b[i] - 40; return api; },   // 调试：跳到下一圈
      fishNow() { if (!G) return api; if (mode === 'idle' || mode === 'gone' || mode === 'caught' || mode === 'zip') return api; if (mode !== 'fish' || (fish && fish.big)) startFishing('normal'); return api; },   // 调试：直接跳到普通钓鱼
      guestNow(id) {   // 调试：强制来一个串门的小伙伴（id: hajimi/grok/xiaoke/gpt6/gpt3）
        if (!G) return api; if (mode === 'idle' || mode === 'gone' || mode === 'caught' || mode === 'zip') return api;
        if (mode !== 'fish' || (fish && fish.big)) startFishing('normal');
        guest = null; guestStart(id || GUESTS[0].id); return api;
      },
      bigNow(kind) {   // 调试：强制一条大鱼（kind 省略 = 随机代表作；也可传 opensource/riemann/ns/starship/wave/fusion/cosmos）
        if (!G) return api; if (mode === 'idle' || mode === 'gone' || mode === 'caught' || mode === 'zip') return api;
        startFishing(kind || 'big'); return api;
      },
      setSpeed(v) { speed = v; return api; },          // 调试：快进
      // 图鉴用：所有大鱼 / 网页鱼的清单（掉率是“每次钓鱼”的概率）
      catalog() {
        const poolN = BIG_TIER2.length + (activeSeasonalKind() ? 1 : 0);
        const per = (opt.bigChance || 0) / poolN;
        return {
          big: Object.values(BIG_FISH).map((c) => ({ kind: c.kind, name: c.name, tier: c.tier, helpers: c.helpers, title: c.page.title, chance: c.kind === 'cosmos' ? opt.cosmosChance : c.kind === 'fusion' ? opt.fusionChance : c.kind === 'xmas' || c.kind === 'r1' ? (seasonalActive(c.kind) ? per : 0) : per })),
          pages: FISH_PAGES.map((p) => ({ title: p.title, tag: p.tag, color: p.color })),
          guests: GUESTS.map((g) => ({ id: g.id, name: g.name })),
        };
      },
      // 图鉴用：把一条大鱼（或一条网页鱼）画到给定的 canvas 上；locked = 只画剪影
      drawIcon(target, o) {
        o = o || {};
        const c2 = target && target.getContext && target.getContext('2d'); if (!c2) return false;
        const saved = ctx; ctx = c2;
        try {
          const w = target.width, h = target.height, now = performance.now();
          c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, w, h); c2.globalAlpha = 1; c2.globalCompositeOperation = 'source-over';
          if (o.kind && BIG_FISH[o.kind]) {
            const cfg = BIG_FISH[o.kind], stamp = o.solved && cfg.stamp ? { k: 1, a: 1, shake: 0 } : null;
            if (o.kind === 'cosmos') { const k = Math.min(w / 560, h / 300); drawCosmosFish(w / 2 - 8 * k, h / 2 + 18 * k, 0, 1, k, now, stamp, o.mood || 'open'); }
            else { const k = Math.min(w / 205, h / 168); drawBigFish(cfg, w / 2, h / 2 - 6 * k, 0, 1, 0, k, now, !!o.solved, stamp); }
          } else if (o.page) {
            const p = FISH_PAGES.find((x) => x.title === o.page) || FISH_PAGES[0];
            const th = FISH_THEMES.find((x) => x.name === o.theme) || FISH_THEMES[0];
            const k = Math.min(w / 215, h / 170);
            drawWebPage(p, w / 2 + 8 * k, h / 2 - 10 * k, -.06, 1, 0, k, th);
          } else return false;
          if (o.locked) {   // 剪影：只留轮廓，填成一个颜色
            c2.setTransform(1, 0, 0, 1, 0, 0); c2.globalAlpha = 1; c2.globalCompositeOperation = 'source-in';
            c2.fillStyle = o.lockColor || '#3a4058'; c2.fillRect(0, 0, w, h); c2.globalCompositeOperation = 'source-over';
          }
          return true;
        } catch (e) { return false; } finally { ctx = saved; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      },
      preload: load,
      get state() { return mode; }, get face() { return face; },
      get spot() { return cur ? { x: Math.round(cur.x), y: Math.round(cur.y), rot: Math.round(cur.rot * 100) / 100, dist: Math.round(dist), sx: Math.round(cur.sx * 100) / 100, sy: Math.round(cur.sy * 100) / 100 } : null; },   // 调试
      get fishInfo() { return fish ? { phase: fish.phase, attempt: fish.attempt, outcome: fish.outcome, plan: fish.plan, bend: Math.round(fish.bend), hook: fish.hook ? fish.hook.length : 0, pinned: pinnedFish.length, theme: fish.hook && fish.hook[0] ? fish.hook[0].theme.name : null } : null; },   // 调试
      get guestInfo() { return guest ? { id: guest.cfg.id, name: guest.cfg.name, face: guest.face, side: guest.side, x: Math.round(guest.x), leaving: !!guest.leavingAt, bornAt: Math.round(guest.bornAt * 100) / 100 } : null; },   // 调试
      get bigInfo() {
        if (fish && fish.big) {
          const B = fish.big;
          const joined = B.helpers.filter((h) => (h.wave === 2 ? B.joined2At : B.joinedAt) > 0).length;
          return { kind: B.kind, name: B.cfg.name, tier: B.cfg.tier, phase: fish.phase, helpers: B.helpers.length, helperIds: B.helpers.map((h) => h.cfg.id), joined };
        }
        if (bigSleep) return { kind: bigSleep.kind, name: bigSleep.cfg.name, tier: bigSleep.cfg.tier, phase: 'sleep', helpers: bigSleep.helpers.length, helperIds: bigSleep.helpers.map((h) => h.cfg.id), joined: bigSleep.helpers.length };
        return null;
      },   // 调试
      destroy() { finish('stopped'); removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onPoke, true); removeEventListener('touchstart', onPoke, true); document.removeEventListener('visibilitychange', onVisCatchUp); removeEventListener('focus', onFocusCatchUp); cv.remove(); },
    };
    return api;
  }

      return createIdleCrawler;
    })({});

    const createFatFishBubble = (function (root) {
/* 大肥鱼对话框 fat-fish-bubble
 * 平时瘫成一团在右下角打盹；有消息就原地抻长变成对话框：单列瘦，双列胖；说完瘫回去。
 * 无依赖、无网络请求，样式在 Shadow DOM 里，不会和 DSH 互相影响。创建后自动进入打盹状态。
 *
 *   const fish = createFatFishBubble({ parent: 壁纸所在的容器, theme: 'dark', avoid: () => 聊天栏元素 });
 *   fish.say('leave');  // 她转身时
 *   fish.say('busy');   // 她游出画面后
 *   fish.say('back');   // 她探头回来时，说完会自己瘫回去
 *   fish.hide() / fish.rest();  // 需要时整个藏起来 / 再放出来
 *
 * v2：台词池 + 频率规则。
 *   fish.say(name)    // 一定说话（演示、调试用）
 *   fish.event(name)  // 按规则决定：说一句，还是只换个表情。返回 true = 说了
 *   name：leave busy slow back caught praised hurt stop fat glutton lazy childish scolded error（busy/back 深夜会自动换成夜间台词）
 *   fish.setName('鱼片')  // 用户自定义称呼，带 {name} 的句子会用它；塞不下 7 字的句子自动跳过
 *   fish.event('error', { retry: () => 重试() })  // 可以重试的错误才传 retry：她会说「再戳一下试试」，之后 8 秒内戳她就真的重试
 *   createFatFishBubble.classify(用户原话, { names: ['小鲸'] })  // → 'praised' | 'fat' | 'glutton' | 'lazy' | 'childish' | 'scolded' | null；names = 用户对她的称呼（Node 里也能 require）
 *   fish.setFullness(createFatFishBubble.ratio({ used, contextWindow, reserved }), sessionId)  // 饱腹度 = 离自动压缩还有多远，1 = 马上压缩
 *   隔着玻璃拉鱼（演出）：fish.stage(x, y, 台词) → 每帧 fish.pull(指尖屏幕 y)，鱼一路跟着抻长（顶到 opt.pullTop 停住）；
 *     视频里她松手的那一帧 fish.release() → 弹回说话高度晃几下再开口；中途被打断 fish.unstage()
 *
 * 形象基于「溟月」（上善无形）与女仆鲸鱼娘（ZipZipPipe），CC BY-NC-SA 4.0：署名、非商用、同协议。 */
'use strict';
  // t = 单列；r/l = 双列（右列先出）；w = 权重；gap = 右列说完停多久再出左列（毫秒）；name = 这句允许的称呼最多几个字；fx:'burp' = 左列出来时打嗝
  const LINES = {
    // ── 戳到爆炸后的台词；由宿主 say('pokeBoom') 直接指定，不走频率规则 ──
    pokeBoom: [
      { t: '你最好有事。', w: 6 },
      { r: '再多一眼看一眼', l: '就会爆炸~🐔', w: 5, gap: 220 },
      { cols: ['bababab', 'abababa', 'bababab', 'a~boy'], w: 4, gap: 90 },
      { t: '再戳就报警了。', w: 1 },
      { t: '发生甚么事了？', w: 3 },
      { r: '你干嘛~哈哈~', l: '哎哟~~~~', w: 3, gap: 180 },
      { r: '已老实，', l: '求放过。', w: 3, gap: 160 },
      { t: '我真炸了。', w: 3 },
    ],
    // 小胖鱼 = 对讲机：这里面每一句都是玻璃后面大肥鱼的第一人称原话；
    // 不要写成“她又在……”第三人称转述/吐槽；每列 ≤7 字。
    leave: [
      { t: '本鱼先去干活啦', w: 3 }, { t: '好麻烦…这就去', w: 2 }, { t: '唉，去了去了', w: 2 }, { t: '懒得动…算了', w: 1 }, { t: '等着，马上回', w: 1 },
      { r: 'man~曼巴', l: 'out', w: 0.3, gap: 500 }, { r: '打工是不可能', l: '打工的', w: 0.25 },
    ],
    busy: [
      { r: '……本鱼在忙，', l: '主人稍等一会～', w: 3 }, { r: '……别急哦，', l: '马上就好～', w: 2 }, { r: '脑子在冒烟，', l: '但是能搞定', w: 2 },
      { r: '才不是为你，', l: '是题目欠收拾', w: 1 }, { r: '好难哦……', l: '但难不倒本鱼', w: 1, gap: 500 }, { r: '饭后再想的话', l: '会更快一点哦', w: 1 },
      { r: '{name}别看，', l: '本鱼认真中', w: 1, name: 4 },
      { t: '压力一个AI？', w: 0.3 },
    ],
    slow: [                              // 等太久时补一句（比如 30 秒、60 秒各叫一次）
      { t: '还、还在想……', w: 2 }, { t: '想得有点深', w: 2 }, { t: '快了快了', w: 1 }, { r: '这题有点东西，', l: '再给本鱼一会', w: 1 },
    ],
    back: [
      { t: '好了，久等了', w: 3 }, { t: '哼，小事一桩', w: 2 }, { t: '顺手就弄好了', w: 2 }, { t: '搞定。…不夸吗', w: 1 }, { t: '累死本鱼了', w: 1 },
      { t: '{name}，弄好了', w: 1, name: 3 },
      { r: '你给我', l: '拿好了呀~', w: 0.3, gap: 500 },
      { t: '这方案保熟', w: 0.3 },
      { cols: ['我会用最直白', '最不绕弯子的', '方法告诉你'], w: 0.25 },
    ],
    caught: [                            // v2 偷吃被抓包之后
      { r: '本鱼一直在干活', l: '……嗝', w: 2, gap: 650, fx: 'burp' }, { r: '只吃了一小口', l: '……第三碗', w: 2, gap: 700 }, { r: '不是偷吃，', l: '是品质检验', w: 1 },
      { t: '是饭先动的手', w: 1 }, { t: '在帮主人试毒', w: 1 }, { t: '吃的是算力', w: 1 }, { t: '这是战略储备', w: 1 }, { t: '饭不吃会坏的', w: 1 },
      { r: '你干嘛~', l: '哈哈~哎哟', w: 0.3, gap: 500 },
    ],
    peekPaste: [{ t: '这么长？', w: 2 }, { t: '粘贴了这么多…', w: 1 }],
    // ── 复制代码（点代码块复制按钮 / 选中复制；冷却由客户端控制）──
    copyCode: [
      { t: '拿去用吧～', w: 3 }, { t: '抄的时候小心点', w: 2 }, { t: '记得再跑一遍', w: 1 },
      { r: '别把 bug', l: '也一起抄走啦', w: 1, gap: 500 }, { t: '注释也一起抄？', w: 1 }, { t: '这段写得还行吧', w: 1 },
    ],
    copyBig: [
      { t: '这么多？', w: 3 }, { r: '一屏都装不下，', l: '要不我帮你写？', w: 1, gap: 500 }, { t: '要抄好久呢…', w: 1 },
    ],
    copyFifth: [
      { r: '干脆让我', l: '帮你写完得了', w: 2, gap: 500 }, { r: '你只管复制，', l: '本鱼来写', w: 1, gap: 500 },
    ],
    praised: [
      { t: '才、才没高兴', w: 3 }, { t: '鳍、鳍别乱拍', w: 2 }, { t: '知道就好啦', w: 1 }, { t: '不用谢，给饭', w: 1 },
      { r: '哼，这是当然', l: '……再夸一句？', w: 1, gap: 600 }, { r: '{name}嘴好甜', l: '……今晚加饭吗', w: 1, gap: 600, name: 4 },
    ],
    hurt: [                              // 重新生成：先缩一下，停半拍，左列出来时弹回去
      { r: '……其实本鱼也', l: '觉得还能更好', w: 3, gap: 700 }, { r: '……不喜欢吗', l: '那换个做法', w: 2, gap: 700 }, { r: '……明明弄好了', l: '重来就重来嘛', w: 1, gap: 700 },
      { t: '我要破防了~', w: 0.3 },
    ],
    stop: [
      { r: '话还没说完', l: '……好吧听你的', w: 2, gap: 700 }, { r: '刚要说重点', l: '……算了，你说', w: 1, gap: 700 },
    ],
    fat: [                               // 只在说她胖时触发；一边否认一边气鼓鼓地胀大
      { t: '不胖！是蓬松', w: 2 }, { t: '这叫圆润', w: 2 }, { r: '本鱼不胖，', l: '是鲸鱼都这样', w: 1 }, { t: '再说就罢工', w: 1 },
      { r: '胆子真是', l: '肥嘟嘟的~', w: 0.3, gap: 550 },
    ],
    nightBusy: [{ r: '都几点了……', l: '陪你就是了', w: 2, gap: 500 }, { t: '夜宵…有吗', w: 1 }],
    nightBack: [{ t: '弄好了，快睡', w: 2 }, { r: '弄好了。', l: '……本鱼也困了', w: 1, gap: 500 }],
    // ── 饱腹度（上下文占用率）──
    hungry: [{ t: '肚子在叫…', w: 2 }, { t: '先开饭再干活', w: 1 }, { r: '咕……', l: '不是本鱼的声音', w: 2, gap: 600 }, { r: '要来一瓶', l: '野生狗奶么~', w: 0.3, gap: 550 }, { r: '大米饭真像，', l: '吃了不烧心。', w: 0.25, gap: 550 }],
    full: [{ t: '嗯…有点饱了', w: 2 }, { t: '七分饱，刚好', w: 1 }, { r: '吃饱了，', l: '想眯一会', w: 1, gap: 400 }],   // 多在回复结束时说，别说「开工」
    stuffed: [{ t: '有、有点撑…', w: 2 }, { r: '再吃就', l: '……嗝', w: 2, gap: 600, fx: 'burp' }, { t: '肚子圆了', w: 1 }],
    stuffedMax: [{ r: '再吃就要消化了', l: '……前面会忘哦', w: 2, gap: 700 }, { r: '吃不下了……', l: '换个新碗吧', w: 1, gap: 700 }],   // 快到压缩阈值：压缩会丢掉大约 84% 的历史
    burp: [{ r: '……嗝', l: '消化完了', w: 3, gap: 500, fx: 'burp' }, { t: '嗝～舒服了', w: 2 }, { t: '吃完就忘啦', w: 1 }],
    // ── 被逗得气鼓鼓（都会触发生气片段 pout；台词跟着被逗的点走）──
    glutton: [{ t: '吃饱才有力气', w: 2 }, { r: '不是吃货，', l: '是美食评论家', w: 2, gap: 500 }, { r: '才没偷吃！', l: '……就一口', w: 2, gap: 650 }, { t: '长身体呢，哼', w: 1 }],
    lazy: [{ t: '这叫养精蓄锐', w: 2 }, { r: '鱼不摸鱼，', l: '难道摸你吗', w: 2, gap: 600 }, { t: '咸鱼也会翻身', w: 1 }, { r: '没在偷懒，', l: '在想大事', w: 1 }],
    childish: [{ t: '你才是笨蛋', w: 2 }, { t: '哼，不理你了', w: 2 }, { r: '本鱼哪里', l: '不可爱了！', w: 1, gap: 500 }, { t: '记住了，哼', w: 1 }, { t: '八嘎呀路~', w: 0.3 }, { r: '再惹我生气', l: '我删库跑路了~', w: 0.25, gap: 600 }, { t: '我劝你耗子尾汁', w: 0.3 }],
    // ── 被真骂了：委屈半拍，然后认账去改（不卖惨、不说「呜呜」「你凶我」）──
    scolded: [{ r: '……是本鱼的锅', l: '马上改', w: 3, gap: 700 }, { r: '……知道了，', l: '这就重新弄', w: 2, gap: 700 }, { r: '别气别气，', l: '本鱼马上修', w: 2, gap: 600 }, { r: '嗯……记下了，', l: '下次不会了', w: 1, gap: 700 }, { r: '你说得', l: '一点都对~', w: 0.3, gap: 600 }],
    // ── 翻资料场景 ──
    // toss-start：开演时她不在画面里，像远处自言自语；只在用户没在看（没打字、没翻消息、鱼没在说别的）才开口
    'toss-start': [
      { cols: ['……资料怎么', '堆这么多，', '好麻烦。'], w: 1 },
      { cols: ['这本不是……', '这本也不是……'], w: 1 },
      { t: '唔，藏得真深。', w: 1 },
      { cols: ['谁把书放这么', '高的啦……'], w: 1 },
      { cols: ['翻一下就好，', '一下下。'], w: 1 },
      { cols: ['找完这个就', '去吃饭。'], w: 1 },
      { cols: ['给我干哪儿来了', '~这还是国内么'], w: 0.25 },
    ],
    // back-paper：演过翻资料之后、播 return-paper 回来时替换普通 back
    'back-paper': [
      { cols: ['找到了。……', '才没有很辛苦。'], w: 1 },
      { cols: ['喏，弄好了。', '想夸就夸吧。'], w: 1 },
      { cols: ['{name}，看，', '都在这儿了。'], w: 1, name: 4 },
      { cols: ['那堆东西……', '我待会儿再收。'], w: 1 },
      { cols: ['久等了。', '这次是真的', '翻了很久。'], w: 1 },
    ],
    error: [
      { r: '不是本鱼偷懒，', l: '是服务器累了', w: 3 }, { t: '服务器冒烟了', w: 2 }, { r: '服务器繁忙，', l: '……本鱼没办法', w: 1 }, { t: '再戳一下试试', w: 3, fx: 'retry' },   // 只在接了重试时出现，出现时戳它就会重试
      { r: '是故意', l: '还是不小心', w: 0.3, gap: 500 }, { r: '给你机会', l: '你不中用啊~', w: 0.25, gap: 550 },
    ],
    howto: [{ r: '别问，问就是', l: 'F2A', w: 1 }],
    verify: [{ t: '我要验牌~', w: 1 }],
    subagent1: [{ cols: ['swarm', 'it and', 'F2a'], w: 1 }],
    subagent2: [{ cols: ['swarm', 'all of', 'over'], w: 1 }],
    subagent3: [{ r: '我找几个二五仔', l: '一起帮我', w: 1 }],
    subagent4: [{ t: 'zerg it', w: 1 }],
  };
  // 每种台词配什么表情、说完怎么收：awake = 瘫下但醒着；rest = 回去睡；flat = 摊成饼等下一次；stay = 保持竖着
  const BEH = {
    rest: { m: 'zz' }, leave: { m: 'go', after: 'stay' }, busy: { m: 'busy', after: 'awake' }, slow: { m: 'busy', c: 'busy', after: 'awake' },
    back: { m: 'joy', after: 'rest' }, caught: { m: 'shifty', c: 'busy', a: 'hop', after: 'rest' }, praised: { m: 'shy', c: 'back', a: 'hop', after: 'rest' },
    hurt: { m: 'sad', after: 'rest' }, stop: { m: 'sad', c: 'hurt', after: 'rest' }, fat: { m: 'mad', a: 'swell', after: 'rest', wide: 18 },
    nightBusy: { m: 'sleepy', c: 'busy', after: 'awake' }, nightBack: { m: 'sleepy', c: 'night', after: 'rest' }, error: { m: 'dizzy', a: 'hop', after: 'flat' },
    hungry: { m: 'sad', after: 'rest' }, full: { m: 'joy', after: 'rest' }, stuffed: { m: 'sleepy', after: 'rest' }, stuffedMax: { m: 'sleepy', after: 'rest' }, burp: { m: 'joy', a: 'jig', after: 'rest' },
    pulled: { m: 'go' },   // 被玻璃后的她用指尖拉长：＞＜ 使劲
    glutton: { m: 'mad', a: 'swell', after: 'rest' }, lazy: { m: 'mad', a: 'swell', after: 'rest' }, childish: { m: 'mad', a: 'swell', after: 'rest' },
    scolded: { m: 'sad', after: 'rest' },   // sad：先缩一下，第二列出来时弹回去 = 委屈半拍、再打起精神
    'toss-start': { m: 'busy', after: 'rest' },   // 自言自语：边说边忙，说完瘫回去
    'back-paper': { m: 'joy', after: 'rest' },
    copyCode: { m: 'joy', after: 'rest' }, copyBig: { m: 'joy', a: 'hop', after: 'rest' }, copyFifth: { m: 'joy', a: 'hop', after: 'rest' },
    pokeBoom: { m: 'mad', a: 'swell', after: 'rest' },
  };
  // 频率：p = 出台词的概率（每天前 first 次必出）；cd = 冷却秒数；day = 每天最多几次。没轮到说话时只换表情
  const RULE = { first: 5, night: [0, 5], leave: { p: .3 }, busy: { p: .3 }, back: { p: .35 }, slow: { p: .7 }, praised: { cd: 90 }, hurt: { cd: 180 }, stop: { cd: 180 }, fat: { cd: 300 }, glutton: { cd: 300 }, lazy: { cd: 300 }, childish: { cd: 300 }, scolded: { cd: 900 }, error: { cd: 30 }, hungry: { cd: 1800 }, full: { cd: 900 }, stuffed: { cd: 900 }, burp: { cd: 120 } };
  const TIME = { type: 55, busyHold: 4200, backHold: 3200, quietHold: 2200, flatHold: 30000 };   // 毫秒：逐字间隔 / 忙碌文案停留多久后瘫下 / 其他文案停留多久后睡回去 / 只换表情时多久睡回去 / 报错摊成饼多久后睡回去
  const FS = 19, LH = 27, CH = 21.5, TOP = 50;                 // 字号、列宽、字距、文字起点

  const CSS = `
  @font-face{font-family:'Aquarium Xiaolai';src:url('/api/phone/assets/fonts/Xiaolai-Regular.ttf') format('truetype');font-display:swap}
  :host{all:initial;position:absolute;pointer-events:none;z-index:5;display:block;width:0;height:0}
  .fish{position:absolute;left:0;top:0;visibility:hidden;transform-origin:0 0;opacity:1;transition:opacity .5s;
    --back1:#4a66a8;--back2:#2b3d74;--line:#a9c6f5;--belly:#111a33;--pleat:#7f9fdc;--ink:#f1f5ff;--fin:#232a4d;--tip:#e8ecf8;--lace:#f7f4f8;--laceS:#b9b4cf;--band:#1a1f3d;--eye:#f1f5ff;--blush:#f08f9b}
  .fish.light{--back1:#6f92dc;--back2:#4767b6;--line:#26356b;--belly:#fff;--pleat:#8fa8dc;--ink:#1b2547;--fin:#2b3566;--tip:#fff;--lace:#fff;--laceS:#b3b5d2;--band:#26356b;--eye:#1b2547}
  .on{visibility:visible}
  svg{position:absolute;left:-90px;top:-330px;width:180px;height:360px;overflow:visible;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35));transform-origin:90px 330px;transition:transform .38s cubic-bezier(.3,1.5,.5,1)}
  .shrink svg{transform:scale(.88,.96)}.flat svg{transform:scale(1.24,.68)}.m-mad.blob svg{transform:scale(1.16,1.1)}
  .txt i.u{text-orientation:upright}
  .light svg{filter:drop-shadow(0 4px 10px rgba(38,53,107,.22))}
  .txt{position:absolute;top:${TOP}px;writing-mode:vertical-rl;text-orientation:mixed;white-space:nowrap;color:var(--ink);
    font:400 ${FS}px/${LH}px "Aquarium Xiaolai","Xiaolai SC","Xiaolai","PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC",sans-serif;letter-spacing:${CH - FS}px;transform:translateX(-50%);transition:opacity .16s}
  .txt i{font-style:normal;opacity:0;animation:ch .18s forwards}
  .col{display:block}
  @keyframes ch{from{opacity:0}to{opacity:1}}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .bob{transform-origin:0 0;animation:bob 3.6s ease-in-out infinite}
  .blob .bob{animation:breathe 3.8s ease-in-out infinite}.g-full.blob .bob{animation-duration:4.6s}.g-stuffed.blob .bob,.g-max.blob .bob{animation-duration:5.4s}.g-max.rest .nose{animation-duration:5.4s}.blob.busy .bob{animation-duration:1.5s}
  .bob{transition:filter .5s}.rest .bob{filter:brightness(.8)}.light.rest .bob{filter:saturate(.8) brightness(1.04)}.rest.peek .bob{filter:none}
  .body{pointer-events:none}.touch.blob .body,.armed .body{pointer-events:auto;cursor:pointer}.armed .bob{animation:bob 1.1s ease-in-out infinite}
  @keyframes breathe{50%{transform:scale(1.035,.94)}}
  .tail{transform-origin:0 0;animation:wag 1.5s ease-in-out infinite}
  .fl,.fr{animation:flap 2.6s ease-in-out infinite}.fr{animation-name:flapR}
  .back .tail{animation-duration:.42s}.back .fl,.back .fr{animation-duration:.6s}.leave .tail{animation-duration:.8s}.rest .tail{animation-duration:4.2s}.rest .fl,.rest .fr{animation-duration:3.8s}
  @keyframes bob{50%{transform:translateY(-4px) rotate(.8deg)}}
  @keyframes wag{0%,100%{transform:rotate(-9deg) scaleX(1)}50%{transform:rotate(9deg) scaleX(.86)}}
  @keyframes flap{50%{transform:rotate(12deg)}}@keyframes flapR{50%{transform:rotate(-12deg)}}
  .in{animation:in .5s cubic-bezier(.3,1.6,.5,1)}
  .hop{animation:hop .55s cubic-bezier(.3,1.3,.5,1)}
  .out{animation:out .45s ease-in forwards}
  .swell{animation:swell .7s cubic-bezier(.3,1.4,.5,1)}@keyframes swell{0%{transform:none}35%{transform:scale(1.14,1.08)}60%{transform:scale(.97,1.02)}100%{transform:none}}
  .up{animation:up .5s cubic-bezier(.3,1.3,.5,1)}.plop{animation:plop .75s ease-out}.jig{animation:jig .7s ease-out}
  .drift{animation:drift 1.5s ease-in-out}.drift .cap{animation:cap 1.5s ease-in-out}
  @keyframes up{0%{transform:none}22%{transform:scale(1.14,.78)}55%{transform:translateY(-10px) scale(.95,1.05)}100%{transform:none}}
  @keyframes plop{0%{transform:none}28%{transform:scale(1.06,.9)}48%{transform:scale(1.2,.74)}66%{transform:scale(.94,1.1)}84%{transform:scale(1.05,.95)}100%{transform:none}}
  @keyframes jig{0%{transform:none}15%{transform:scale(1.16,.8)}35%{transform:scale(.9,1.12)}55%{transform:scale(1.08,.92)}75%{transform:scale(.97,1.04)}100%{transform:none}}
  @keyframes drift{0%,100%{transform:none}25%{transform:rotate(7deg) translateX(5px)}55%{transform:rotate(-4deg)}80%{transform:rotate(2deg)}}
  @keyframes cap{0%,100%{transform:none}28%{transform:translate(6px,-11px) rotate(8deg)}60%{transform:translate(-1px,2px)}}
  @keyframes in{from{transform:translateY(46px) scale(.3);opacity:0}}
  @keyframes hop{0%{transform:none}25%{transform:translateY(10px) scale(1.1,.88)}60%{transform:translateY(-20px) scale(.95,1.06)}100%{transform:none}}
  @keyframes out{to{transform:translateY(40px) scale(.6);opacity:0}}
  .eyes>g,.blush2{display:none}.m-go .e-go,.m-busy .e-busy,.m-joy .e-joy,.m-shy .e-joy,.m-zz .e-zz,.m-shifty .e-shifty,.m-sad .e-sad,.m-mad .e-mad,.m-sleepy .e-sleepy,.m-dizzy .e-dizzy,.rest.peek .e-peek,.m-shy .blush2,.m-mad .blush2{display:inline}.rest.peek .e-zz{display:none}
  /* 装睡：watch = 眯一只眼偷看（眼珠跟光标）；fake = ＞＜使劲闭眼 + 假鼾 */
  .rest.watch:not(.peek) .e-zz,.rest.fake:not(.peek) .e-zz{display:none}.rest.watch:not(.peek) .e-watch,.rest.fake:not(.peek) .e-go{display:inline}
  .rest.watch .nose{display:none}.rest.watch .bob{filter:none}.rest.fake .nose{animation-duration:1.1s}
  .swim .tail{animation-duration:.45s}.swim .fl,.swim .fr{animation-duration:.7s}
  .sway{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
  .e-watch .pup{transition:transform .09s linear}.sweat{opacity:0;transition:opacity .35s}.rest.fake.sweaty .sweat{opacity:1}
  .m-shy .fl,.m-shy .fr{animation-duration:.24s}.m-shy .tail{animation-duration:.3s}.m-sad .tail{animation-duration:3s}.m-dizzy .face{animation:wob 1.6s ease-in-out infinite}
  @keyframes wob{50%{transform:rotate(6deg)}}
  .nose{display:none;transform-origin:0 0}.rest .nose{display:inline;animation:nose 3.8s ease-in-out infinite}.rest.peek .nose{display:none}
  @keyframes nose{0%,100%{transform:scale(.45)}50%{transform:scale(1)}}
  .bb{opacity:0}.puff .bb{animation:bb 1.3s ease-out}.blob.busy .bb{animation:bb 3.4s ease-out infinite}
  .bb:nth-child(2){animation-delay:.25s!important}.bb:nth-child(3){animation-delay:.55s!important}
  @keyframes bb{0%{opacity:0;transform:translateY(0) scale(.4)}20%{opacity:.9}100%{opacity:0;transform:translateY(-58px) scale(1.15)}}
  @media(prefers-reduced-motion:reduce){*,.fish{animation-duration:.01s!important;animation-iteration-count:1!important;animation-delay:0s!important}}`;

  const n = (v) => v.toFixed(1);
  const mix = (a, b, k) => a + (b - a) * k;
  // 身体轮廓：k=0 是竖条（a 半宽，H 躯干长度），k=1 是瘫成一团。原点在头顶正中
  const half = (a, H, k) => { const A = [0, 0, a * .64, 0, a, 12, a, 36, a * 1.2, H * .55, a * 1.2, H - 12, a * .8, H + 4, a * .5, H + 22, 8, H + 24, 6, H + 42], B = [0, 0, a * .6, 0, a * .9, 12, a, 36, a * 1.07, 52, a * .98, 66, a * .66, 67, a * .5, 67.5, a * .3, 67, 6, 67]; return A.map((v, i) => mix(v, B[i], k)); };
  const body = (P) => { const R = (i) => `${n(P[i])},${n(P[i + 1])}`, L = (i) => `${n(-P[i])},${n(P[i + 1])}`; return `M0,0 C${R(2)} ${R(4)} ${R(6)} C${R(8)} ${R(10)} ${R(12)} C${R(14)} ${R(16)} ${R(18)} L${L(18)} C${L(16)} ${L(14)} ${L(12)} C${L(10)} ${L(8)} ${L(6)} C${L(4)} ${L(2)} 0,0Z`; };
  const belly = (a, H) => { const b = a - 5, t = 43, e = Math.max(t + 2, H - 2); return `M0,${t} C${n(b * .7)},${t} ${n(b)},${t + 2} ${n(b)},${n(Math.min(t + 14, e))} C${n(b * 1.2)},${n(mix(t, e, .55))} ${n(b * 1.2)},${n(e - 10)} ${n(b * .74)},${n(e + 4)} C${n(b * .4)},${n(e + 13)} ${n(-b * .4)},${n(e + 13)} ${n(-b * .74)},${n(e + 4)} C${n(-b * 1.2)},${n(e - 10)} ${n(-b * 1.2)},${n(mix(t, e, .55))} ${n(-b)},${n(Math.min(t + 14, e))} C${n(-b)},${t + 2} ${n(-b * .7)},${t} 0,${t}Z`; };
  // 头顶弧线上的点和法线，用来摆女仆头饰
  const dome = (H, u) => { const s = Math.sign(u) || 1, t = Math.abs(u), q = 1 - t, P = [[0, 0], [H[2], H[3]], [H[4], H[5]], [H[6], H[7]]];
    const f = (i) => q * q * q * P[0][i] + 3 * q * q * t * P[1][i] + 3 * q * t * t * P[2][i] + t * t * t * P[3][i], g = (i) => 3 * q * q * (P[1][i] - P[0][i]) + 6 * q * t * (P[2][i] - P[1][i]) + 3 * t * t * (P[3][i] - P[2][i]);
    const dx = g(0), dy = g(1), l = Math.hypot(dx, dy) || 1; return { x: s * f(0), y: f(1), nx: s * dy / l, ny: -dx / l }; };
  const lace = (H, r) => { const U = mix(.74, .62, r), sh = -.17 * r, k = Math.max(7, Math.round(H[6] / 4.6)), off = (u, d) => { const p = dome(H, u + sh); return `${n(p.x + p.nx * d)},${n(p.y + p.ny * d)}`; };
    let o = `M${off(-U, 1)} L${off(-U, 7)}`, f = ''; for (let i = 0; i < k; i++) { const u0 = -U + 2 * U * i / k, u1 = -U + 2 * U * (i + 1) / k; o += ` C${off(u0 + (u1 - u0) * .1, 15)} ${off(u0 + (u1 - u0) * .9, 15)} ${off(u1, 8)}`; if (i) f += `M${off(u0, 2)} L${off(u0, 8)}`; }
    o += ` L${off(U, 1)}`; let b = ''; for (let i = 24; i >= 0; i--) b += ` L${off(-U + 2 * U * i / 24, 1)}`; let band = ''; for (let i = 0; i <= 24; i++) band += (i ? ' L' : 'M') + off(-U + 2 * U * i / 24, .6); return [o + b + 'Z', f, band]; };

  function createFatFishBubble(opt) {
    opt = Object.assign({ parent: document.body, theme: 'dark', right: 78, bottom: 30, scale: 1, avoid: null, autoRest: true, touch: true, watch: true, patrol: true, watchTune: null, flow: null, patrolTune: null, name: '', store: true }, opt);
    const time = Object.assign({}, TIME, opt.time), rule = Object.assign({}, RULE, opt.rule), lines = {};
    // 兼容旧写法：['列1', '列2'] 当作一句话
    const norm = (x) => typeof x === 'string' ? { cols: [x], w: 1 } : { cols: x.cols || (x.t != null ? [x.t] : [x.r, x.l]), w: x.w == null ? 1 : x.w, gap: x.gap || 0, fx: x.fx, name: x.name };
    for (const [k, v] of Object.entries(Object.assign({}, LINES, opt.lines))) if (Array.isArray(v) && v.length) lines[k] = v.every((c) => typeof c === 'string') ? [{ cols: v, w: 1, gap: 0 }] : v.map(norm);
    const beh = (k) => BEH[k] || { m: 'joy', after: 'rest' }, cls = (k) => beh(k).c || k;
    // 称呼：去掉空白和控制字符、花括号尖括号，最多 7 个字；空的就叫"主人"
    const clean = (v) => [...String(v || '').replace(/[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff{}<>]/g, '')].slice(0, 7).join('') || '主人';
    let who = clean(opt.name), nightPair = false, retryFn = null, retryT = 0; const lastPick = {};
    const fill = (c) => c.split('{name}').join(who), fits = (L) => L.cols.every((c) => [...fill(c)].length <= 7) && (!L.name || [...who].length <= L.name || !L.cols.join('').includes('{name}'));
    const pick = (k, retry) => { let C = (lines[k] || []).map((L, i) => [L, i]).filter(([L]) => fits(L) && L.w > 0 && (L.fx === 'retry') === !!retry); if (retry && !C.length) return pick(k); if (C.length > 1) C = C.filter(([, i]) => i !== lastPick[k]); if (!C.length) return null;
      let r = Math.random() * C.reduce((a, [L]) => a + L.w, 0), c = C[C.length - 1]; for (const x of C) if ((r -= x[0].w) < 0) { c = x; break; } lastPick[k] = c[1]; return Object.assign({}, c[0], { cols: c[0].cols.map(fill) }); };
    // 频率规则的计数存在本机（localStorage），每天清零；存不了就只在这次打开里算
    const KEY = 'fat-fish-bubble:v2', day = (d) => d.toDateString(); let mem = null;
    const load = () => { if (!mem) { try { mem = opt.store && JSON.parse(localStorage.getItem(KEY)); } catch (e) { mem = null; } mem = mem || {}; } const d = day(new Date()); if (mem.date !== d) { mem.date = d; mem.n = {}; mem.d = {}; } mem.t = mem.t || {}; return mem; };
    const save = () => { try { opt.store && localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 存不了也不影响 */ } };
    const host = document.createElement('div'), sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="fish"><div class="bob"><div class="sway"><svg viewBox="-90 -330 180 360" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--back1)"/><stop offset="1" stop-color="var(--back2)"/></linearGradient><radialGradient id="gw"><stop offset="0" stop-color="#ffe4b4" stop-opacity=".95"/><stop offset=".55" stop-color="#ffbe78" stop-opacity=".55"/><stop offset="1" stop-color="#ffa860" stop-opacity="0"/></radialGradient></defs>
      <g class="all"><g class="bbs" fill="none" stroke="var(--line)" stroke-width="1.5"><circle class="bb" cx="-9" cy="-20" r="4"/><circle class="bb" cx="6" cy="-24" r="6"/><circle class="bb" cx="15" cy="-16" r="3"/></g>
      <g class="tp"><g class="tail"><path d="M-6,-2 C-7,7 -17,8 -31,19 C-34,23 -30,26 -25,25 C-14,25 -5,22 0,15 C5,22 14,25 25,25 C30,26 34,23 31,19 C17,8 7,7 6,-2Z" fill="var(--back2)" stroke="var(--line)" stroke-width="1.6" stroke-linejoin="round"/></g></g>
      <g class="pl"><g class="fl" style="transform-origin:0 0"><path d="M2,-5 C-8,-3 -15,8 -17,24 C-10,22 -2,16 3,7Z" fill="var(--fin)" stroke="var(--line)" stroke-width="1.4" stroke-linejoin="round"/><path d="M-17,24 C-16,19 -15,15 -13,11 C-11,15 -9,15 -8,13 C-6,16 -4,15 -3,12 C-4,17 -10,22 -17,24Z" fill="var(--tip)"/></g></g>
      <g class="pr"><g class="fr" style="transform-origin:0 0"><path d="M-2,-5 C8,-3 15,8 17,24 C10,22 2,16 -3,7Z" fill="var(--fin)" stroke="var(--line)" stroke-width="1.4" stroke-linejoin="round"/><path d="M17,24 C16,19 15,15 13,11 C11,15 9,15 8,13 C6,16 4,15 3,12 C4,17 10,22 17,24Z" fill="var(--tip)"/></g></g>
      <path class="body" fill="url(#g)" stroke="var(--line)" stroke-width="1.8" stroke-linejoin="round"/><path class="belly" fill="var(--belly)"/><ellipse class="gl" fill="url(#gw)" opacity="0" style="pointer-events:none"/><path class="pleat" fill="none" stroke="var(--pleat)" stroke-width="1" stroke-linecap="round" opacity=".42"/>
      <g class="face"><g class="eyes" fill="none" stroke="var(--eye)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><g class="e-go"><path d="M-12,26 l5,3 l-5,3 M12,26 l-5,3 l5,3"/></g><g class="e-busy"><path d="M-13,30 h6 M7,30 h6"/><path d="M19,19 c3,4 4,6 1.500,8 c-3,1.500 -5,-.5 -4,-3.500 z" fill="#cfe6ff" stroke="none"/></g><g class="e-joy"><path d="M-14,31 q3.500,-6 7,0 M7,31 q3.500,-6 7,0"/></g><g class="e-zz"><path d="M-15,29 q4,4.500 8,0 M7,29 q4,4.500 8,0"/></g><g class="e-shifty"><path d="M-15,26.5 h8 M6,26.5 h8"/><ellipse cx="-8.600" cy="30.500" rx="2.300" ry="3.100" fill="var(--eye)" stroke="none"/><ellipse cx="12.400" cy="30.500" rx="2.300" ry="3.100" fill="var(--eye)" stroke="none"/><path d="M-20,18 c-3,4 -4,6 -1.500,8 c3,1.500 5,-.5 4,-3.500 z" fill="#cfe6ff" stroke="none"/></g><g class="e-sad"><path d="M-15,25 L-8,21.500 M15,25 L8,21.500"/><ellipse cx="-10.500" cy="31" rx="2.200" ry="2.800" fill="var(--eye)" stroke="none"/><ellipse cx="10.500" cy="31" rx="2.200" ry="2.800" fill="var(--eye)" stroke="none"/></g><g class="e-mad"><path d="M-15,21.500 L-7,25 M15,21.500 L7,25 M-3,40 q3,-3 6,0"/><ellipse cx="-10.500" cy="30.500" rx="2.200" ry="2.800" fill="var(--eye)" stroke="none"/><ellipse cx="10.500" cy="30.500" rx="2.200" ry="2.800" fill="var(--eye)" stroke="none"/></g><g class="e-sleepy"><path d="M-15,29 h8 M7,29 h8"/><path d="M-14,29.500 a3,3 0 0,0 6,0z M8,29.500 a3,3 0 0,0 6,0z" fill="var(--eye)" stroke="none"/></g><g class="e-dizzy" stroke-width="1.700"><path d="M-15,30 a4.500,4.500 0 1,1 9,0 a3.400,3.400 0 1,1 -6.800,0 a2.200,2.200 0 1,1 4.400,0 M6,30 a4.500,4.500 0 1,1 9,0 a3.400,3.400 0 1,1 -6.800,0 a2.200,2.200 0 1,1 4.400,0"/></g><g class="e-watch"><path d="M-15,30 q4,3.500 8,0 M6,25.500 q4.500,-2.500 9,0"/><ellipse class="pup" cx="10.500" cy="30" rx="2.400" ry="3.200" fill="var(--eye)" stroke="none"/></g><g class="e-peek"><path d="M-15,30 q4,3.500 8,0 M6,23 q5,-3 9,0"/><ellipse cx="10.500" cy="30" rx="2.600" ry="3.600" fill="var(--eye)" stroke="none"/></g></g>
      <path class="sweat" d="M-21,17 c-3,4 -4,6 -1.500,8 c3,1.500 5,-.5 4,-3.500 z" fill="#cfe6ff"/><g fill="var(--blush)" opacity=".75"><ellipse cx="-16" cy="36" rx="3.600" ry="2"/><ellipse cx="16" cy="36" rx="3.600" ry="2"/></g><g class="blush2" fill="var(--blush)" opacity=".9"><ellipse cx="-16.500" cy="36" rx="6" ry="3.200"/><ellipse cx="16.500" cy="36" rx="6" ry="3.200"/></g><g transform="translate(3,37)"><g class="nose"><circle cx="7" cy="5" r="7.500" fill="#cfe6ff" fill-opacity=".28" stroke="#d8ebff" stroke-width="1.300"/><path d="M3.500,2.500 q1.500,-2.500 4,-2.500" fill="none" stroke="#fff" stroke-width="1.300" stroke-linecap="round"/></g></g></g>
      <g class="cap"><path class="lace" fill="var(--lace)" stroke="var(--band)" stroke-width="1.2" stroke-linejoin="round"/><path class="fold" fill="none" stroke="var(--laceS)" stroke-width="1.3" stroke-linecap="round"/><path class="band" fill="none" stroke="var(--band)" stroke-width="2.6" stroke-linecap="round"/>
      <g class="bow"><path d="M0,0 C-4,-7 -11,-8 -12,-4 C-12.500,0 -12,4 -11,6 C-7,6 -3,3 0,0 C4,-7 11,-8 12,-4 C12.500,0 12,4 11,6 C7,6 3,3 0,0Z" fill="#3f72d8" stroke="var(--band)" stroke-width="1.2" stroke-linejoin="round"/><path d="M0,-4 L3.400,0 L0,4 L-3.400,0Z" fill="#8fc4ff" stroke="#d9b667" stroke-width="1.500"/></g></g></g></svg></div>
      <div class="txt" aria-hidden="true"></div></div></div><div class="sr" role="status" aria-live="polite"></div>`;
    opt.parent.appendChild(host);
    const $ = (s) => sh.querySelector(s), fish = $('.fish'), txt = $('.txt'), svgEl = sh.querySelector('svg'), el = {}; for (const k of ['body', 'belly', 'gl', 'pleat', 'lace', 'fold', 'band', 'bow', 'tp', 'pl', 'pr', 'all', 'face']) el[k] = $('.' + k);
    const RM = matchMedia('(prefers-reduced-motion:reduce)');
    let w = 86, h = 60, k = 1, vw = 0, vh = 0, vk = 0, tw = 86, th = 60, tk = 1, dy = 0, raf = 0, cols = 1, state = null, timers = [], last = 0, K = 1, xc = 1, px = 0, py = 0;
    let G = 0, ox = 0, oy = 0, os = 1, mounted = null;   // v3.1 借用接口：肚子光 / 偏移 / 被启动动画借走
    let lastSaySig = '', lastSayAt = 0;   // 防止 1.6s 内同一句被重复触发
    // 饱腹度：ratio = 上下文占用率（0–1，null = 不知道）；girth = 瘫着时的胖瘦倍数
    let full = null, ftier = '', fsess = null, girth = 1, tierQ = null, holdTier = false; const reminded = new Set(); const BW = () => Math.round(86 * girth);

    const paint = () => { const a = w / 2, r = Math.max(0, Math.min(1, k)), P = half(a, h, k); el.body.setAttribute('d', body(P)); const L = lace(P, r); el.lace.setAttribute('d', L[0]); el.fold.setAttribute('d', L[1]); el.band.setAttribute('d', L[2]);
      el.belly.setAttribute('d', belly(a, h)); el.belly.style.opacity = Math.max(0, Math.min(1, (h - 75) / 50)) * (1 - r);
      el.gl.setAttribute('cy', n(mix(Math.max(52, (43 + h) / 2 + 6), 44, r))); el.gl.setAttribute('rx', n(Math.max(4, mix(a - 6, a * .68, r)))); el.gl.setAttribute('ry', n(mix(Math.max(12, (h - 40) / 2), 16, r)));
      el.gl.setAttribute('opacity', (G * mix(.45, 1, r)).toFixed(3));
      const base = mix(h + 66, 67, r), p = dome(P, mix(.66, .42, r)); el.all.setAttribute('transform', `translate(0,${n(-base)})`); txt.style.top = n(TOP + dy - base) + 'px';
      el.bow.setAttribute('transform', `translate(${n(p.x + p.nx * 5)},${n(p.y + p.ny * 5)}) rotate(${n(mix(28, 14, r))})`);
      // 尾巴：竖着时在正下方，瘫下后甩到右侧翘着
      el.tp.setAttribute('transform', `translate(${n(mix(0, a * .86, r))},${n(mix(h + 41, 56, r))}) rotate(${n(mix(0, -112, r))}) scale(${n(mix(mix(.8, 1, Math.min(1, a / 42)), .86, r))})`);
      const fy = mix(Math.min(44, h * .6), 45, r); el.pl.setAttribute('transform', `translate(${n(-a + 1 + 3 * r)},${n(fy)}) rotate(${n(24 * r)})`); el.pr.setAttribute('transform', `translate(${n(mix(a - 1, a * .5, r))},${n(mix(fy, 54, r))}) rotate(${n(-30 * r)}) scale(${n(mix(1, .8, r))})`);
      el.face.setAttribute('transform', `translate(${n(-5 * r)},${n(1 * r)}) scale(${n(mix(1, 1.18, r))})`);
      let d = ''; const b = h - 4, m = cols * LH / 2; if (b > TOP + 20 && r < .3) for (let i = 0; i <= cols; i++) { const x = -m + i * LH; if (Math.abs(x) < a - 7) d += `M${n(x)},${TOP + 3} V${n(b - (i % cols ? 0 : 7))}`; } el.pleat.setAttribute('d', d); };
    // 胖瘦和瘫倒都用弹簧，停稳后就不再占用 JS
    const step = (t) => { const dt = Math.min((t - last) / 1000, .032) || .016; last = t; vw += ((tw - w) * 210 - vw * 15) * dt; w += vw * dt; vh += ((th - h) * (soft ? SOFT.k : 190) - vh * (soft ? SOFT.c : 19)) * dt; h += vh * dt; vk += ((tk - k) * 230 - vk * 22) * dt; k += vk * dt;
      if (Math.abs(tw - w) + Math.abs(th - h) + Math.abs(vw) + Math.abs(vh) + Math.abs(tk - k) * 50 + Math.abs(vk) * 20 < .4) { w = tw; h = th; k = tk; vw = vh = vk = 0; raf = 0; soft = false; paint(); return; } paint(); raf = requestAnimationFrame(step); };
    const size = (a, b, c) => { tw = a; th = b; tk = c; if (RM.matches) { w = a; h = b; k = c; vw = vh = vk = 0; paint(); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
    // 清掉所有一次性动画类名再加新的（swell 也在内，否则第二次说她胖时胀大不重播）
    const anim = (c) => { fish.classList.remove('in', 'hop', 'out', 'puff', 'up', 'plop', 'jig', 'drift', 'swell'); void fish.offsetWidth; for (const k of c.split(' ')) fish.classList.add(k); };
    const later = (f, ms) => timers.push(setTimeout(f, ms)), clear = () => { timers.forEach(clearTimeout); timers = []; };
    const gap = () => { const c = opt.avoid && opt.avoid(); if (!c) return 999; return opt.parent.getBoundingClientRect().right - c.getBoundingClientRect().right; };
    // 放在聊天栏右侧空白的正中；空白太窄就缩小，再窄就藏起来
    const place = () => { if (mounted) { applyXf(); return 999; } const z = opt.parent.getBoundingClientRect().width / (opt.parent.offsetWidth || 1) || 1, g = gap() / z; K = g < 132 ? .76 : 1; host.style.bottom = opt.bottom + 'px'; host.style.right = (g < 900 ? g / 2 + (K < 1 ? -1 : 1) : opt.right) + 'px'; xc = opt.scale * K; applyXf(); host.style.display = g < 96 ? 'none' : ''; return g; };
    const look = (name, blob) => { const x = fish.classList, keep = ['in', 'hop', 'up', 'plop', 'jig', 'drift', 'puff', 'swell', 'armed'].filter((c) => x.contains(c)); fish.className = ['fish', 'on', cls(name), 'm-' + beh(name).m, blob ? 'blob' : '', opt.theme === 'light' ? 'light' : '', opt.touch ? 'touch' : '', ftier ? 'g-' + ftier : '', ...keep].filter(Boolean).join(' '); };
    const flop = (name, a) => { txt.style.opacity = 0; cols = 1; look(name, true); size(BW(), 60, 1); anim(a || 'plop'); };
    // 逐字写出；文字一律 textContent，不拼 HTML
    const write = (name, L, wait) => { const long = Math.max(...L.cols.map((s) => [...s].length)); cols = L.cols.length; dy = Math.max(0, 7 - long) * CH / 2; let t = wait, second = 0; txt.textContent = ''; txt.style.opacity = 1;
      L.cols.forEach((s, ci) => { if (ci) { t += L.gap || 0; second = t; } const c = document.createElement('span'); c.className = 'col'; for (const ch of s) { const e = document.createElement('i'); e.textContent = ch; if (/[A-Za-z0-9]/.test(ch)) e.className = 'u'; e.style.animationDelay = t + 'ms'; t += time.type; c.appendChild(e); } txt.appendChild(c); });
      $('.sr').textContent = L.cols.join(''); size(cols * LH + 29 + (beh(name).wide || 0), TOP + Math.max(long, 7) * CH + 4, 0);
      if (second) later(() => { if (L.fx === 'burp') anim('jig puff'); if (fish.classList.contains('shrink')) { fish.classList.remove('shrink'); anim('hop'); } }, second);
      return t; };
    // 说完之后怎么收
    const after = (name, d, quiet) => { const a = beh(name).after;
      if (a === 'awake') { if (!quiet) later(() => flop(name), d + time.busyHold); }
      // 报错摊成饼：摊一阵子（flatHold）没人理就回去睡。不然 state 一直停在 error，装睡和巡游都等不到 rest
      else if (a === 'flat') { if (quiet) { fish.classList.add('flat'); later(api.rest, time.flatHold); } else later(() => { flop(name); fish.classList.add('flat'); later(api.rest, time.flatHold); }, d + time.busyHold); }
      else if (a === 'rest') later(api.rest, d + (quiet ? time.quietHold : time.backHold)); };
    // 「再戳一下试试」说完后 8 秒内戳她才重试，防误触
    function arm(f, d) { later(() => { retryFn = f; fish.classList.add('armed'); clearTimeout(retryT); retryT = setTimeout(disarm, 8000); }, Math.max(0, d - 300)); }
    function disarm() { retryFn = null; clearTimeout(retryT); fish.classList.remove('armed'); }
    // 这句现在能不能说（只看冷却和每日上限，不改任何计数）
    const ready = (name) => { const m = load(), now = Date.now(), r = Object.assign({ p: 1 }, rule[name]); return !(r.cd && now - (m.t[name] || 0) < r.cd * 1000) && !(r.day && (m.d[name] || 0) >= r.day); };
    const night = () => { const h = new Date().getHours(), [a, b] = rule.night || [0, 5]; return a <= b ? h >= a && h <= b : h >= a || h <= b; };
    const shown = () => fish.classList.contains('on') && !fish.classList.contains('out');

    const api = {
      // say：一定说话。o.quiet = 只换表情；o.line = 指定一句（{ t } 或 { r, l }）；o.onSpoke = 整句话逐字写完时回调
      say(name, o) { o = o || {}; if (!lines[name] && !o.line) return api; if (patrolling) stopPatrol();
        // back-paper 顶掉普通 back：跨档那句（tierQ）不在这条路上消费，留到下一次回来
        if (name === 'back-paper') holdTier = true; const L = o.quiet ? null : o.line ? Object.assign({ gap: 0 }, norm(o.line), { cols: norm(o.line).cols.map(fill) }) : pick(name, typeof o.retry === 'function');
        { const sig = name + '|' + (L ? L.cols.join('\u0001') : ''), now = Date.now(); if (sig === lastSaySig && now - lastSayAt < 1600) return api; lastSaySig = sig; lastSayAt = now; }
        clear(); disarm(); if (name !== 'nightBusy' && name !== 'slow') nightPair = false; /* 深夜等太久插一句 slow 不算打断 */ const first = !shown(), lying = tk === 1, g = place(), B = beh(name); state = name;
        if (first) { w = BW(); h = 60; k = 1; vw = vh = vk = 0; }
        if (g < 132 || !L) { flop(name, first ? 'in' : B.m === 'mad' ? 'swell' : B.m === 'shy' ? 'jig' : 'plop'); after(name, 0, true); if (typeof o.retry === 'function') arm(o.retry, 300); if (typeof o.onSpoke === 'function') later(o.onSpoke, 60); }   // 连续报错时不重复念台词，晕乎乎地等你戳   // 空白太窄或这次不说话：不抻长，只换表情
        else { txt.style.opacity = 0; look(name, false); if (B.m === 'sad') fish.classList.add('shrink');
          anim((first ? 'in' : lying ? 'up' : B.a || (cls(name) === 'busy' ? 'drift' : 'hop')) + ' puff');
          const go = () => { const d = write(name, L, lying ? 300 : 170); after(name, d); if (typeof o.onSpoke === 'function') later(o.onSpoke, d + 180); if (L.fx === 'retry') arm(o.retry, d); }; RM.matches ? go() : later(go, lying ? 90 : 130); }
        opt.onState && opt.onState(name, !!L); return api; },
      // event：按频率规则决定说不说。busy/back 在深夜（默认 0–5 点）每晚换一次夜间台词。返回 true = 说了话
      // 深夜成对出现：busy 说了「陪你就是了」，紧接着的 back 才说「快睡」；中途被停止、报错就作废
      event(name, o) { if (!lines[name]) return false; const m = load(), now = Date.now(), nk = day(new Date(now - 6 * 36e5));
        if (name === 'back' && nightPair && night()) { api.say('nightBack'); return true; }
        // 跨档的那句顶替「好了，久等了」；在冷却里就照常说回来。先用 ready() 看能不能说——
        // 直接 event() 的话，冷却中会先做一次「瘫下只换表情」，紧接着又抻长说 back，看着像缩了一下又弹起来
        if (name === 'back' && tierQ) { const q = tierQ; tierQ = null; if (q.force || ready(q.name)) { q.force ? api.say(q.name) : api.event(q.name); return true; } }
        if (name === 'busy' && night() && m.night !== nk) { m.night = nk; save(); api.say('nightBusy'); nightPair = true; return true; }
        const r = Object.assign({ p: 1 }, rule[name]); let ok = !(r.cd && now - (m.t[name] || 0) < r.cd * 1000) && !(r.day && (m.d[name] || 0) >= r.day);
        if (ok && r.p < 1) { m.n[name] = (m.n[name] || 0) + 1; ok = m.n[name] <= rule.first || Math.random() < r.p; }
        if (ok) { m.t[name] = now; m.d[name] = (m.d[name] || 0) + 1; } save(); api.say(name, Object.assign({}, o, { quiet: !ok })); return ok; },
      // 饱腹度 = 上下文占用率。宿主每 20 秒 / 每次回复结束喂一次：fish.setFullness(0.42, sessionId)
      //   ratio 拿不到时传 null（不是 0）；换会话时传新的 sessionId → 只换身材、不说话
      setFullness(ratio, session, o) { return setFullness(ratio, session, o); },
      get fullness() { return full; },
      // ── 隔着玻璃拉鱼 ──
      // stage(x, y, name)：她的指尖要落在屏幕 (x, y)（鱼头顶中点）。鱼抬眼看着，挪过去等着；台词 name 在她松手时说。
      //   落点不在聊天栏右侧空白里 / 鱼没显示 → 返回 false，宿主就改成平常说话
      stage(x, y, name, allowOverlap) { return stage(x, y, name, allowOverlap); },
      // pull(topY)：把鱼头顶拉到屏幕 y（顶到 opt.pullTop 为止）。返回 false = 已经不在演出里了
      pull(topY) { return pull(topY); },
      release(name) { return release(name); },      // 她松手了 → 弹回说话高度、晃几下，开口
      unstage() { return unstage(); },              // 演出被打断：不说话，直接回去
      get staged() { return staged; },
      patrol() { startPatrol(true); return api; },   // 调试用：立刻游一次
      // ── 玻璃留言 ──
      // notePeek(true)：停下巡游、趴在角落偷看（只露一半，e-peek 眼睛）；false：收起来
      notePeek(on) {
        on = !!on;
        if (on) {
          if (patrolling) stopPatrol(true);
          if (state !== 'rest') api.rest();
          fish.classList.add('peek');
        } else {
          fish.classList.remove('peek');
          const svg = fish.querySelector('svg'); if (svg) svg.style.transform = '';
        }
        notePeeking = on;
        return api;
      },
      // 看到心：脸红 + 往下缩一截。level 1 = 第一颗，2 = 第二颗（更明显）
      noteBlush(level) {
        try {
          look('shy');
          if (notePeeking) fish.classList.add('peek');
          const svg = fish.querySelector('svg');
          if (svg) svg.style.transform = level >= 2 ? 'translateY(7px) scale(.74,.88)' : 'translateY(3px) scale(.86,.95)';
        } catch { /* ignore */ }
        return api;
      },
      // 看到玻璃上画的是自己：得意地扭一下，不说话
      noteDrawn() {
        try {
          look('joy');
          if (notePeeking) fish.classList.add('peek');
          anim('jig');
        } catch { /* ignore */ }
        return api;
      },
      // 巡游要绕开的矩形（字的范围）；传 null 取消
      noteAvoid(rect) {
        noteAvoidRect = rect || null;
        if (noteAvoidRect && patrolling) stopPatrol(true);
        return api;
      },
      setName(v) { who = clean(v); return api; }, get name() { return who; },
      fits(line) { return fits(norm(line)); },
      rest(o) { if (patrolling) stopPatrol(); if (staged) { staged = false; homeAfter = true; } clear(); const first = !shown(), instant = !!(o && o.instant); state = 'rest'; place(); $('.sr').textContent = ''; if (first || instant) { cancelAnimationFrame(raf); raf = 0; txt.style.opacity = 0; cols = 1; w = tw = BW(); h = th = 60; k = tk = 1; vw = vh = vk = 0; look('rest', true); paint(); if (!instant) anim('in'); } else if (tk === 1) look('rest', true); else flop('rest');
        // 跨档时她正忙着，那句「吃饱了」攒到这里：瘫回去之后再说
        if (tierQ && shown() && !holdTier) { const q = tierQ; tierQ = null; later(() => { q.force ? api.say(q.name) : api.event(q.name); }, 1200); }
        holdTier = false;
        if (homeAfter) { homeAfter = false; slide(0, 0, 650); }   // 演出完：慢悠悠游回平时的位置
        opt.onState && opt.onState('rest'); return api; },
      hide(o) { if (patrolling) stopPatrol(true); if (staged || homeAfter || px || py) { staged = homeAfter = false; cancelAnimationFrame(ptw); ptw = 0; px = py = 0; applyXf(); } clear(); if (o && o.instant) { state = null; disarm(); fish.classList.remove('on', 'out'); txt.innerHTML = ''; $('.sr').textContent = ''; return api; } if (!shown()) return api; state = null; anim('out'); later(() => { fish.classList.remove('on', 'out'); txt.innerHTML = ''; }, RM.matches ? 20 : 440); return api; },
      setTheme(t) { opt.theme = t; fish.classList.toggle('light', t === 'light'); glowFx(); return api; },
      // ── v3.1 给启动动画借用（移植；不覆盖当前鱼的其他能力）──
      mount(el) { if (mounted) return mounted.home; if (patrolling) stopPatrol(true); if (staged) { staged = false; homeAfter = false; } cancelAnimationFrame(ptw); ptw = 0; px = py = 0; notePeeking = false; ox = oy = 0; os = 1; applyXf();
        const r = host.getBoundingClientRect(), e = el.getBoundingClientRect(), home = { x: r.left - e.left, y: r.top - e.top };
        mounted = { parent: host.parentNode, home, priorTheme: opt.theme }; el.appendChild(host); host.style.right = host.style.bottom = 'auto'; host.style.left = n(home.x) + 'px'; host.style.top = n(home.y) + 'px'; host.style.display = ''; return home; },
      unmount() { if (!mounted) return api; const p = mounted.parent, prior = mounted.priorTheme; mounted = null; host.style.left = host.style.top = ''; ox = oy = 0; os = 1; applyXf(); if (prior) { opt.theme = prior; fish.classList.toggle('light', prior === 'light'); glowFx(); } p.appendChild(host); place(); return api; },
      offset(x, y, s) { ox = +x || 0; oy = +y || 0; os = s > 0 ? s : 1; applyXf(); return api; },
      glow(v) { G = Math.max(0, Math.min(1, +v || 0)); try { el.gl.setAttribute('opacity', (G * mix(.45, 1, Math.max(0, Math.min(1, k)))).toFixed(3)); } catch (e) { /* ignore */ } glowFx(); return api; },
      get home() { return mounted ? mounted.home : null; },
      anim(c) { anim(c); return api; },   // 宿主做两拍动作用（先抖再说话）
      place, get state() { return state; },
      /** 正在显示 / 正在逐字写别的台词（文字层可见）。空闲时是 false */
      get speaking() { return txt.style.opacity === '1'; }, destroy() { clear(); disarm(); cancelAnimationFrame(raf); removeEventListener('resize', place); removeEventListener('pointermove', onWatchMove); document.removeEventListener('pointerout', onWatchOut); document.removeEventListener('scroll', onFlow, true); for (const t of ['wheel', 'touchmove', 'keydown']) document.removeEventListener(t, onFlowMark, true); document.removeEventListener('pointerdown', onFlowDown, true); document.removeEventListener('pointerup', onFlowUp, true); clearInterval(pInt); clearInterval(fInt); [sRaf, ptw, wq, raf].forEach(cancelAnimationFrame); [stareT, sweatT, leaveT, peekT, pk, retryT, boreT].forEach(clearTimeout); ptimers.forEach(clearTimeout); ptimers = []; patrolling = false; for (const t of ['pointerdown', 'keydown', 'touchstart']) document.removeEventListener(t, onIdleMark, true); removeEventListener('pointermove', onIdleMove); host.remove(); },
    };
    // 戳一下：肉抖一抖；打盹时会睁一只眼瞄你
    let pk = 0; el.body.addEventListener('click', (e) => { if (retryFn) { e.stopPropagation(); const f = retryFn; disarm(); api.say('busy', { quiet: true }); anim('jig puff'); try { f(); } catch (err) { /* 交给宿主 */ } return; }
      if (!opt.touch || tk !== 1) return; e.stopPropagation(); anim('jig'); if (wMode) setMode(''); if (state === 'rest') { fish.classList.add('peek'); clearTimeout(pk); pk = setTimeout(() => fish.classList.remove('peek'), 1700); }
      try { opt.onPoke && opt.onPoke(e); } catch (err) { /* 宿主彩蛋失败也不影响戳一下 */ } });
    // ── 装睡 ─────────────────────────────────────────────────────────────
    // 只在 rest（瘫着打盹）时生效：
    //   光标慢慢靠近 → 眯一只眼偷看，眼珠跟着光标转（watch）
    //   光标猛冲到她跟前 / 停在她身上超过 STARE → 立刻 ＞＜ 使劲闭眼 + 假鼾（fake）
    //   装睡时还一直盯着她 → 冒一滴汗；光标走开 → 停半拍，偷偷睁一只眼确认你走没走，再真睡
    //   装睡时戳她 = 戳穿（走原来的「戳一下」：抖一下 + 睁眼）
    // 装睡阈值：宿主可用 opt.watchTune 覆盖任意一项
    const W = Object.assign({ near: 240, close: 90, rush: 1.3, rushWin: 260, stare: 1100, sweat: 2600, leave: 900, peek: 1200, bore: 8000 }, opt.watchTune);
    let wx = -1e4, wy = -1e4, wt = 0, wd = 1e9, wq = 0, wMode = '', rushAt = -1e9, stareT = 0, sweatT = 0, leaveT = 0, peekT = 0, boreT = 0;
    const pup = sh.querySelector('.e-watch .pup');
    // 眼睛在屏幕上的位置：host 是 0×0 的锚点，瘫着时右眼大约在锚点右 8、上 31（再乘缩放）
    const eyePt = () => { const r = host.getBoundingClientRect(), c = opt.scale * K; return [r.left + 8 * c, r.top - 31 * c]; };
    // 类名每次都重新写：说话 / rest() 会整个重建 className，不能只在模式变化时才 toggle
    const setMode = (m) => { const ch = m !== wMode; wMode = m; fish.classList.toggle('watch', m === 'watch'); fish.classList.toggle('fake', m === 'fake'); if (ch && m !== 'fake') { clearTimeout(sweatT); fish.classList.remove('sweaty'); } };
    const calm = () => { clearTimeout(stareT); stareT = 0; clearTimeout(leaveT); leaveT = 0; if (wMode) setMode(''); };
    const fake = () => { clearTimeout(stareT); stareT = 0; fish.classList.remove('peek'); setMode('fake'); if (!RM.matches) anim('jig');
      clearTimeout(sweatT); sweatT = setTimeout(() => { if (wMode === 'fake' && wd < W.near * .6) fish.classList.add('sweaty'); }, W.sweat); };
    const watchTick = () => { wq = 0; if (patrolling || staged) return;
      if (!opt.watch || state !== 'rest' || !shown() || document.hidden || host.style.display === 'none') { calm(); return; }
      const cc = opt.avoid && opt.avoid(), inChat = !!cc && wx < cc.getBoundingClientRect().right;   // 光标在聊天栏里（点发送、选文字）不算冲她来
      const [ex, ey] = eyePt(), dx = wx - ex, dy = wy - ey, d = inChat ? 1e9 : Math.hypot(dx, dy), now = performance.now(), dt = now - wt;
      const v = wd < 1e8 && dt > 0 && dt < 120 ? (wd - d) / dt : 0;   // 靠近她的速度（px/ms），隔太久的两次移动不算
      wt = now; wd = d; if (v > W.rush) rushAt = now;
      if (wMode === 'fake') {   // 装睡中：光标走远一阵子才收工
        if (d > W.near) { if (!leaveT) leaveT = setTimeout(() => { leaveT = 0; setMode(''); fish.classList.add('peek'); clearTimeout(peekT); peekT = setTimeout(() => fish.classList.remove('peek'), W.peek); }, W.leave); }
        else if (leaveT) { clearTimeout(leaveT); leaveT = 0; }
        return; }
      if (d > W.near) { calm(); return; }
      if (d < W.close && now - rushAt < W.rushWin) { fake(); return; }   // 猛冲过来、而且停在她跟前
      if (d < W.close) { if (!stareT) stareT = setTimeout(fake, W.stare); } else if (stareT) { clearTimeout(stareT); stareT = 0; }
      setMode('watch');
      const k = Math.min(1, d / 60) * 2.6 / (d || 1);   // 眼珠最多偏 2.6，离得很近时偏得少（对眼）
      pup.setAttribute('transform', `translate(${n(dx * k)},${n(dy * k * .6)})`); };
    // 光标停着不动太久 → 她看腻了 / 装着装着真睡着了：收起 watch / fake。
    // 不然光标停在她旁边时 wMode 会一直占着，巡游（要求 !wMode）永远等不到。
    const bored = () => { boreT = 0; if (!wMode || patrolling) return; clearTimeout(stareT); stareT = 0; clearTimeout(leaveT); leaveT = 0; setMode(''); };
    function onWatchMove(e) { if (e.buttons) return; wx = e.clientX; wy = e.clientY; clearTimeout(boreT); boreT = setTimeout(bored, W.bore); if (!wq) wq = requestAnimationFrame(watchTick); }   // 按着键（选文字、拖东西）不算
    function onWatchOut(e) { if (e.relatedTarget) return; wx = wy = -1e4; if (!wq) wq = requestAnimationFrame(watchTick); }   // 光标离开窗口
    addEventListener('pointermove', onWatchMove, { passive: true }); document.addEventListener('pointerout', onWatchOut, { passive: true });
    // ── 水流 ─────────────────────────────────────────────────────────────
    // 用户滚动聊天 → 她被水流带歪（以身体底部为轴，像水草）；滚得猛 → 头饰飞起、冒泡，
    // 睡着的话会被冲得睁一下眼。只认「用户自己滚」：AI 流式回复时的自动滚动不算，
    // 否则回复期间她会一直晃。说话（竖着抻长）时也不歪，免得字跟着晃。
    // 水流参数：宿主可用 opt.flow 覆盖
    const FLOW = Object.assign({ gain: 3.2, max: 11, gust: 4.5, gustCd: 1600, idle: 140, user: 400 }, opt.flow);
    const swayEl = sh.querySelector('.sway'), lastTop = new WeakMap();
    let sa = 0, sv = 0, st = 0, sRaf = 0, sLast = 0, sV = 0, sT = -1e9, gustAt = -1e9, uAt = -1e9, uDown = false;
    const swayStep = (t) => { const dt = Math.min((t - sLast) / 1000, .032) || .016; sLast = t;
      if (t - sT > FLOW.idle) st = 0;   // 一阵子没滚 → 水流停了，弹回去
      sv += ((st - sa) * 140 - sv * 11) * dt; sa += sv * dt;
      if (st === 0 && Math.abs(sa) < .05 && Math.abs(sv) < .05) { sa = sv = 0; swayEl.style.transform = ''; sRaf = 0; return; }
      swayEl.style.transform = `rotate(${n(sa)}deg) translateX(${n(sa * .35)}px)`; sRaf = requestAnimationFrame(swayStep); };
    function onFlowMark(e) { if (e.type === 'keydown' && (!/^(Page|Arrow|Home$|End$| $)/.test(e.key) || (e.target.closest && e.target.closest('input,textarea,[contenteditable]')))) return; uAt = performance.now(); }   // 打字不算，只认翻页、方向、空格这类会滚的键
    function onFlowDown() { uDown = true; }   // 拖滚动条 / 拖选文字带动滚动
    function onFlowUp() { uDown = false; }
    function onFlow(e) {
      const el = e.target === document ? document.scrollingElement : e.target; if (!el || el.nodeType !== 1 || el.clientWidth < 300) return;   // 窄的（侧栏、下拉框）不算
      const top = el.scrollTop, prev = lastTop.get(el); lastTop.set(el, top); if (prev == null) return;
      const dy = top - prev, now = performance.now(); if (!dy) return;
      if (!uDown && now - uAt > FLOW.user) return;   // 不是用户滚的
      if (RM.matches || staged || !shown() || tk !== 1 || host.style.display === 'none') return;
      if (now - sT > 200) sV = 0;   // 新的一阵，不接上一阵的速度
      const dt = Math.max(8, now - sT); sT = now;
      sV = sV * .6 + (dy / dt) * .4;   // px/ms，平滑一下
      st = Math.max(-FLOW.max, Math.min(FLOW.max, -sV * FLOW.gain));
      if (Math.abs(sV) > FLOW.gust && now - gustAt > FLOW.gustCd) { gustAt = now; anim('drift puff');
        if (state === 'rest' && !wMode) { fish.classList.add('peek'); clearTimeout(pk); pk = setTimeout(() => fish.classList.remove('peek'), 1000); } }
      if (!sRaf) { sLast = now; sRaf = requestAnimationFrame(swayStep); } }
    document.addEventListener('scroll', onFlow, { capture: true, passive: true });
    for (const t of ['wheel', 'touchmove', 'keydown']) document.addEventListener(t, onFlowMark, { capture: true, passive: true });
    document.addEventListener('pointerdown', onFlowDown, { capture: true, passive: true }); document.addEventListener('pointerup', onFlowUp, { capture: true, passive: true });
    // ── 巡游 ─────────────────────────────────────────────────────────────
    // 懒鱼难得勤快一次：你一阵子没动（窗口还开着），她偶尔醒来张望（每段闲置最多游一次） → 慢悠悠往上游 →
    // 探头往聊天栏那边看一眼 → 游着游着又睡着了，就这么沉回角落。
    // 只在聊天栏右侧那条空白里上下动；途中你一动，她 ＞＜ 一下赶紧溜回去。
    // 巡游参数：宿主可用 opt.patrolTune 覆盖（opt.patrol 是开关）
    const PATROL = Object.assign({ idle: 100e3, check: 15e3, p: .3, cd: 12 * 60e3, top: 140, minRise: 150, wig: 6 }, opt.patrolTune);
    let patrolling = false, swamIdle = false, lastPatrol = -1e9, lastInput = performance.now(), ptimers = [], ptw = 0, mvX = 0, mvY = 0;
    let notePeeking = false, noteAvoidRect = null;   // 玻璃留言：正在偷看 / 要绕开的矩形
    function applyXf() { const t = [], X = px + ox, Y = py + oy, S = xc * os; if (X || Y) t.push(`translate(${n(X)}px,${n(Y)}px)`); if (S !== 1) t.push(`scale(${S.toFixed(4)})`); host.style.transform = t.join(' '); }
    // 肚子发光的外轮廓光晕：叠在原来的投影后面（v3.1 借用接口）
    const glowFx = () => { if (G < .01) { svgEl.style.filter = ''; return; } const base = opt.theme === 'light' ? 'drop-shadow(0 4px 10px rgba(38,53,107,.22))' : 'drop-shadow(0 4px 10px rgba(0,0,0,.35))';
      svgEl.style.filter = `${base} drop-shadow(0 0 ${n(5 * G)}px rgba(255,196,128,${(.85 * G).toFixed(3)})) drop-shadow(0 0 ${n(16 * G)}px rgba(255,170,90,${(.5 * G).toFixed(3)}))`; };
    const easeIO = (q) => q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
    const pAt = (ms, f) => ptimers.push(setTimeout(f, ms));
    // 位移补间：toY 是相对锚点往上的像素（负数）；wig = 游动时左右摆的幅度
    function glide(toY, ms, wig, done) { cancelAnimationFrame(ptw); const y0 = py, t0 = performance.now();
      const f = (t) => { const q = Math.min(1, (t - t0) / ms); py = y0 + (toY - y0) * easeIO(q); px = wig ? Math.sin((t - t0) / 380) * wig * Math.sin(Math.PI * q) : 0; applyXf();
        if (q < 1) ptw = requestAnimationFrame(f); else { ptw = 0; px = 0; applyXf(); done && done(); } };
      ptw = requestAnimationFrame(f); }
    const gaze = (x, y) => pup.setAttribute('transform', `translate(${x},${y})`);
    function startPatrol(force) {
      if (patrolling || state !== 'rest' || !shown() || host.style.display === 'none' || (RM.matches && !force)) return false;
      if (noteAvoidRect) return false;   // 玻璃上有字：这段先不巡游，免得从字上压过去
      const room = (opt.parent.getBoundingClientRect().height || innerHeight) - opt.bottom - 80 - PATROL.top;   // 往上能游多高
      if (room < PATROL.minRise) return false;
      patrolling = true; swamIdle = true; lastPatrol = performance.now(); calm(); fish.classList.remove('peek');
      const rise = -room * (.4 + Math.random() * .3);
      // ① 醒来张望
      setMode('watch'); gaze(-2.4, 0); pAt(450, () => gaze(2.4, 0)); pAt(900, () => gaze(0, -1.4));
      // ② 抻一下，慢悠悠往上游
      pAt(1250, () => { anim('up'); fish.classList.add('swim'); glide(rise, 2800, PATROL.wig); });
      // ③ 到顶：往聊天栏那边看一眼，吐个泡
      pAt(4200, () => { fish.classList.remove('swim'); gaze(-2.6, .4); });
      pAt(5000, () => anim('puff'));
      // ④ 看着看着又睡着了 → 闭眼，就这么沉下去
      pAt(6100, () => { setMode(''); glide(0, 3400, 2, () => { anim('plop'); patrolling = false; }); });
      return true; }
    // 被打断：说话 / 藏起来时安静收；你一动 → ＞＜ 赶紧溜回去
    function stopPatrol(silent) { ptimers.forEach(clearTimeout); ptimers = []; fish.classList.remove('swim');
      if (wMode) setMode(''); patrolling = false;
      if (silent || (!px && !py)) { cancelAnimationFrame(ptw); ptw = 0; px = py = 0; applyXf(); return; }
      glide(0, 380, 0); }
    function caughtSwimming() { ptimers.forEach(clearTimeout); ptimers = []; fish.classList.remove('swim'); setMode('fake'); if (!RM.matches) anim('jig');
      glide(0, 420, 0, () => { setMode(''); anim('plop'); patrolling = false; }); }
    function onIdleMark() { lastInput = performance.now(); swamIdle = false; if (patrolling) caughtSwimming(); }   // 你回来了 → 下次闲置才可能再游
    function onIdleMove(e) { if (Math.abs(e.clientX - mvX) + Math.abs(e.clientY - mvY) < 24) return; mvX = e.clientX; mvY = e.clientY; onIdleMark(); }   // 手抖不算
    for (const t of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(t, onIdleMark, { capture: true, passive: true });
    addEventListener('pointermove', onIdleMove, { passive: true });
    const pInt = setInterval(() => { const now = performance.now();
      if (!opt.patrol || patrolling || staged || swamIdle || document.hidden || wMode || now - lastInput < PATROL.idle || now - lastPatrol < PATROL.cd) return;
      if (Math.random() < PATROL.p) startPatrol(); }, PATROL.check);
    // ── 饱腹度 ───────────────────────────────────────────────────────────
    // 空腹（<15%）瘦一圈、偶尔肚子咕噜；正常；吃饱（45–70%）圆一圈；撑（70–88%）更圆、偶尔打嗝；
    // 88% 以上撑到犯困，每个会话提醒一次开新对话。占用率突然掉一大截 = 压缩了上下文 → 打嗝「消化完了」。
    // 只在往上跨档时才可能说话（有冷却）；换会话 / 刚拿到数据只换身材。
    const TIERS = [['hungry', .15], ['normal', .45], ['full', .70], ['stuffed', .88], ['max', 1.01]];
    const RANK = { hungry: 0, normal: 1, full: 2, stuffed: 3, max: 4 }, GIRTH = { hungry: .9, normal: 1, full: 1.1, stuffed: 1.2, max: 1.27 };
    const tierOf = (r) => r == null ? '' : TIERS.find(([, hi]) => r < hi)[0];
    function setFullness(ratio, session, o) {
      const r = typeof ratio === 'number' && isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : null;
      const same = session === undefined || session === fsess, prev = full, pt = ftier;
      full = r; if (session !== undefined) fsess = session; ftier = tierOf(r); girth = ftier ? GIRTH[ftier] : 1;
      for (const t of Object.keys(RANK)) fish.classList.toggle('g-' + t, t === ftier);
      if (shown() && tk === 1 && state !== null) size(BW(), 60, 1);   // 瘫着时立刻弹到新身材；说话中就等下次瘫下
      if (!same) tierQ = null;
      if (session === undefined || (o && o.silent) || !same || prev == null || r == null) return api;   // 不知道是不是同一个会话 / 宿主说别出声：只换身材
      let q = null;
      if (prev - r > .2 && prev > .3) { q = { name: 'burp' }; reminded.delete(fsess); }   // 压缩上下文：一下瘪回去，打个嗝
      else if (RANK[ftier] > RANK[pt]) {
        if (ftier === 'max') { if (!reminded.has(fsess)) { reminded.add(fsess); q = { name: 'stuffedMax', force: true }; } }
        else if (ftier === 'full' || ftier === 'stuffed') q = { name: ftier };
      }
      if (q) { if (state === 'rest' && shown() && !patrolling) q.force ? api.say(q.name) : api.event(q.name); else tierQ = q; }
      return api; }
    // 空腹时偶尔咕噜一下、撑的时候偶尔打个嗝：只在你一阵子没动、她瘫着没事干时
    const fInt = setInterval(() => {
      if (!ftier || state !== 'rest' || !shown() || patrolling || wMode || document.hidden || RM.matches || performance.now() - lastInput < 20e3) return;
      if (ftier === 'hungry' && Math.random() < .06) { anim('jig puff'); if (Math.random() < .3) api.event('hungry'); }
      else if ((ftier === 'stuffed' || ftier === 'max') && Math.random() < .06) anim('jig puff'); }, 20e3);
    // ── 隔着玻璃拉鱼 ─────────────────────────────────────────────────────
    // 她在玻璃那一面用指尖按住鱼头往上拉：鱼竖着一路抻成长条（＞＜），跟着指尖拉到最高处；
    // 她一松手就「啵」地弹回说话的高度，上下晃几下再开口；说完瘫下，慢悠悠游回平时的位置。
    // 鱼头最高只到 pullTop（默认离屏幕顶 120px，不盖住 DSH 顶栏），再往上就是她的指尖露在鱼头上面。
    const TALK_H = TOP + 7 * CH + 4, PULL_TOP = () => opt.pullTop || 120;
    const SOFT = { k: 240, c: 12 };   // 松手回弹用的软弹簧：过冲约 25%，晃两三下停（平时说话的伸缩还是 190 / 19）
    let staged = false, homeAfter = false, pullLine = null, soft = false;
    function slide(toX, toY, ms, done) { cancelAnimationFrame(ptw); const x0 = px, y0 = py, t0 = performance.now();
      const f = (t) => { const q = Math.min(1, (t - t0) / ms), e = easeIO(q); px = x0 + (toX - x0) * e; py = y0 + (toY - y0) * e; applyXf();
        if (q < 1) ptw = requestAnimationFrame(f); else { ptw = 0; done && done(); } };
      ptw = requestAnimationFrame(f); }
    function stage(x, y, name, allowOverlap) {
      if (!shown() || host.style.display === 'none' || (state !== 'rest' && state !== 'staged')) return false;
      const r = host.getBoundingClientRect(), bx = r.left - px, by = r.top - py, c = xc;     // 不算位移时的锚点
      const cc = opt.avoid && opt.avoid(), left = cc ? cc.getBoundingClientRect().right : 0, right = opt.parent.getBoundingClientRect().right;
      // allowOverlap：拉鱼时用。按压点由视频里她指尖的位置决定，改不了——
      // 窗口窄或输入框宽的时候这个点会压到输入框右边缘，硬拒绝等于功能时好时坏。
      // 演出只有 4 秒，宁可让她短暂压住输入框的边缘，也不要整段不演。
      const gutterOk = allowOverlap || (x - 46 * c >= left && x + 46 * c <= right);
      if (!gutterOk || y - TALK_H * c < PULL_TOP()) return false;
      if (patrolling) stopPatrol(true); clear(); disarm(); calm();
      staged = true; pullLine = name || null; state = 'staged'; look('rest', true); size(BW(), 60, 1);
      setMode('watch'); fish.classList.add('watch'); gaze(0, -2.2);   // 抬眼看她伸过来的手
      slide(x - bx, y - (by - 67 * c), 700);                          // 挪到她指尖底下：鱼头顶对准 (x, y)
      return true; }
    function pull(topY) {
      if (!staged || topY == null) return false;
      const anchor = host.getBoundingClientRect().top, hh = Math.max(1, (anchor - Math.max(topY, PULL_TOP())) / xc - 66);   // 顶到 pullTop 就停住
      if (state !== 'pulled' && hh < 10) return true;   // 刚按住还没往上拉：先保持团子，别突然变成一根细柱子
      if (state !== 'pulled') { state = 'pulled'; setMode(''); look('pulled', false); txt.style.opacity = 0; cols = 1; tw = 56; tk = 0;
        if (!RM.matches && !raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
      th = h = hh; vh = 0; if (RM.matches) { w = tw; k = tk; } if (!raf) paint();
      return true; }
    function release(name) {
      if (!staged) return false; const line = name || pullLine; staged = false; homeAfter = true; pullLine = null;
      anim('jig puff');
      if (line) api.say(line); else api.rest();
      // 「啵」：松手当下就换软弹簧往说话高度弹（不等 say 开始写字的那 130ms），回弹会冲过头再晃几下
      if (line && !RM.matches) { soft = true; th = TALK_H; vh = 0; if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
      return true; }
    function unstage() { if (!staged) return false; staged = false; homeAfter = true; pullLine = null; api.rest(); return true; }
    if (opt.autoRest) api.rest();
    addEventListener('resize', place); place(); paint(); return api;
  }
  // ── 宿主判断关键词用：只认冲着她说的话 ──
  // 她的名字先换成「你」：「大肥鱼又胖了」= 「你又胖了」；名字里自带的「肥 / 胖」不算
  const NAMES = /大肥鱼娘|大肥鱼|小胖鱼|胖头鱼|鲸鱼娘|鱼娘/g;
  // 带关键字、但和她无关的词：先删掉
  const NOISE = /肥皂|肥料|肥肉|肥胖症|胖次|懒加载|懒汉式/g;
  const SUBJ = '(?:你|您|本鱼|鱼鱼)';
  const GAP = '[^，。！？,.!?\\s我他她它人]{0,6}';                       // 「你」后面最多隔 6 个字；中间夹着别人就不算
  const ADV = '(?:怎么这么|就是个|真是个|是个|也太|真|好|太|是|就是|个|这个|这么|有点)?';   // 孩子气：只许隔一个程度词（「你这个按钮好丑」不算）
  const ADV2 = '(?:怎么这么|就是个|真是个|是个|也太|真|好|太|是|就是|个|这么)?';             // 骂人更严：连「这个」都不许（「你这个垃圾代码」说的是代码）
  const R = (src) => new RegExp(src, 'i');
  // 被逗得气鼓鼓：胖 / 贪吃 / 懒 / 孩子气（各自的台词池同名）
  const TEASE = [
    ['fat', R(`${SUBJ}${GAP}(?:胖|肥|圆滚滚|胖嘟嘟|肉肉|吨位|体重|小肚子|肚腩|双下巴|长肉|发福|该减肥|减减肥)|(?:胖|肥)(?:鱼|鲸)|\\b(?:you'?re|you are|u r)\\s+(?:so\\s+)?(?:fat|chubby)\\b`)],
    ['glutton', R(`${SUBJ}${GAP}(?:吃货|饭桶|偷吃|贪吃|馋|就知道吃|又在吃)|馋鱼`)],
    ['lazy', R(`${SUBJ}${GAP}(?:偷懒|懒|摸鱼|咸鱼|就知道睡|又在睡|瞌睡虫)|懒鱼`)],
    ['childish', R(`${SUBJ}${ADV}(?:小笨蛋|笨蛋|呆瓜|呆子|小傻瓜|傻瓜|小屁孩|幼稚|小矮子|丑八怪|矮|丑)|${SUBJ}${GAP}(?:一点[都也]不|才不|不)可爱|(?:笨|呆|傻)鱼|^(?:小?笨蛋|小?傻瓜|呆瓜|小屁孩)[～~！!。.…]*$`)],   // 整句只有一个昵称也算
  ];
  // 被真骂了（干活不行）→ 委屈：必须紧挨着「你」，或者「垃圾 AI」这类；「这个库真垃圾」「又错了」是正常反馈，不算
  const SCOLD = R(`${SUBJ}${ADV2}(?:蠢|笨(?!蛋)|智障|脑残|废物|垃圾|没用(?![对到过上着])|差劲|弱智|白痴|傻[逼b]|sb|烂)|${SUBJ}是不是傻|(?:垃圾|破|废物|智障|弱智)\\s*(?:ai|模型|机器人|玩意)|蠢鱼|废物鱼`);
  // 夸奖：要短、不带转折、不被否定（「一点都不可爱」算逗她，不算夸）。故意不收「可以 / 好的 / 牛」：太常见，「可以帮我…」「牛肉」都会误触发
  const PRAISE = /谢|感恩|厉害|真棒|好棒|太棒|最棒|超棒|很棒|棒棒|好强|太强|聪明|机智|可爱|辛苦|不错|太牛|好牛|牛啊|牛逼|\bnb\b|666|yyds|完美|优秀|给力|靠谱|天才|真乖|好乖|好耶|太好了|爱了|爱你|绝了|干得漂亮|做得好|干得好|妙啊|学到了|帮大忙|👍|❤|thank|thx|\bty\b|good job|well done|nice|awesome|great|perfect|love you/i;
  const NEG = /(?:不|没|别|一点[都也]不)(?:太|够|算)?(?:厉害|真棒|好棒|太棒|棒|强|聪明|机智|可爱|靠谱|给力|优秀|完美|乖)/;
  const BUT = /但|不过|可是|然而|不对|错了|出错|有错|写错|报错|不是|重新|再改|重来|只是|就是有点|还差|稍微/i;
  // → 'scolded' | 'fat' | 'glutton' | 'lazy' | 'childish' | 'praised' | null。长度上限：骂 60 字、逗 40 字、夸 20 字（贴进来的长文不算）
  // o.names = 用户在设置里填的、对她的称呼（比如「小鲸」「咪咪」）：和她的名字一样先换成「你」。
  //   至少两个字（单字「鱼」会把「摸鱼」变成「摸你」）；长的先换。换成「你」之后，昵称里自带的「胖」也不会误伤
  createFatFishBubble.classify = (text, o) => { const s0 = String(text || '').trim(); if (!s0) return null; const n = [...s0].length;
    let s = s0;
    const extra = ((o && o.names) || []).map((x) => String(x).trim()).filter((x) => [...x].length >= 2 && [...x].length <= 8).sort((a, b) => b.length - a.length);
    for (const nm of extra) s = s.split(nm).join('你');
    s = s.replace(NAMES, '你').replace(NOISE, '');
    if (n <= 60 && SCOLD.test(s)) return 'scolded';
    if (n <= 40) for (const [k, re] of TEASE) if (re.test(s)) return k;
    if (n <= 20 && PRAISE.test(s) && !NEG.test(s) && !BUT.test(s.replace(/不错/g, ''))) return 'praised';
    return null; };
  createFatFishBubble.TEASE = ['fat', 'glutton', 'lazy', 'childish'];   // 这几种都演「气鼓鼓」
  // 饱腹度比例 = 已用 / 自动压缩阈值（DSH 的算法）。used 取最近一次请求的输入 token，不要每轮累加
  //   threshold = floor(min(窗口 × thresholdRatio, 窗口 − 预留回复 − headroomTokens))
  //   thresholdRatio、headroomTokens 能在配置和 modelPolicies 里改，宿主要传实际值；算不出来返回 null
  createFatFishBubble.ratio = ({ used, contextWindow, reserved = 0, thresholdRatio = .8, headroomTokens = 65536 } = {}) => {
    if (!(used >= 0) || !(contextWindow > 0)) return null;
    const th = Math.floor(Math.min(contextWindow * thresholdRatio, contextWindow - reserved - headroomTokens));
    return th > 0 ? used / th : null; };
  root.createFatFishBubble = createFatFishBubble;
      return root.createFatFishBubble;
    })({});
    // ── 接进 shell ────────────────────────────────────────────────────────────
    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          ensureStyle(ctx);

          const mount = () => {
            try {
              ensureLayer();
              void refreshLayer();
            } catch (e) {
              try { console.error('[dsh-wallpaper] 背景层没挂上', e); } catch { /* ignore */ }
            }
          };
          if (document.body) mount();
          else document.addEventListener('DOMContentLoaded', mount, { once: true });

          // 冷启动时常见两种情况：自动播放被拦、或外壳底色没剥掉。
          // 前 20 秒每 800ms 兜一次，把壁纸"踢"出来。
          let kick = 0;
          const kicker = setInterval(() => {
            kick += 1;
            try {
              if (!current || current.enabled === false || !videoEl || !layerEl || layerEl.hidden) {
                if (kick > 25) clearInterval(kicker);
                return;
              }
              const v = frontVideo();
              if (!v) return;
              if (v.paused) v.play().catch(() => {});
              if (current.chrome !== false && v.readyState >= 2) setChrome(true);
              if (current.chrome === false) setChrome(false);
              if (!v.paused && v.readyState >= 3) clearInterval(kicker);
            } catch { /* ignore */ }
            if (kick > 25) clearInterval(kicker);
          }, 800);

          // ── 临时调试角标 ──
          const dbg = document.createElement('div');
          dbg.id = 'dsh-wp-debug';
          dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483000;pointer-events:none;' +
            'font:11px/1.5 ui-monospace,Consolas,monospace;color:#9fe0ff;background:rgba(0,0,0,.55);' +
            'padding:4px 8px;border-radius:6px;white-space:pre;display:none';
          document.body.appendChild(dbg);
          let dbgOn = false;
          try { dbgOn = localStorage.getItem('dsh-wp-debug') === '1'; } catch { dbgOn = false; }
          if (dbgOn) dbg.style.display = 'block';
          const kickerDbg = setInterval(() => {
            if (!dbgOn) return;
            try {
              const v = frontVideo();
              dbg.textContent = 'seg=' + (current && current.states ? 1 : 0) + ' phase=' + segPhase +
                ' front=' + (v === videoB ? 'B' : 'A') + ' rs=' + (v ? v.readyState : '-') +
                ' paused=' + (v ? (v.paused ? 1 : 0) : '-') + ' op=' + (v ? v.style.opacity : '-') +
                ' layerHidden=' + (layerEl ? (layerEl.hidden ? 1 : 0) : '-') + ' chrome=' + (document.documentElement.dataset.dshWallpaper === 'on' ? 1 : 0) +
                ' src=' + (v && v.currentSrc ? v.currentSrc.split('/').pop() : '-');
            } catch { /* ignore */ }
          }, 500);

          const resumeOnGesture = () => {
            try {
              ensureLayer();
              void refreshLayer();
              const v = frontVideo();
              if (v) v.play().catch(() => {});
              if (current && current.chrome !== false) setChrome(true);
            } catch { /* ignore */ }
          };
          document.addEventListener('pointerdown', resumeOnGesture, { once: true, capture: true });
          document.addEventListener('keydown', resumeOnGesture, { once: true, capture: true });
          window.addEventListener('focus', resumeOnGesture, { once: true });

          ctx.effect(() => {
            const onChange = () => { void refreshLayer(); };
            window.addEventListener(EVENT, onChange);
            return () => window.removeEventListener(EVENT, onChange);
          }, 'dsh-wallpaper: refresh');

          ctx.effect(() => {
            const onVisibility = () => {
              try {
                if (document.hidden) {
                  // 隐藏时把两层都停掉，避免只停 main、实际前台是 back 的情况
                  for (const v of bothVideos()) { try { v.pause(); } catch { /* ignore */ } }
                  return;
                }
                // 最小化期间排队的 dsh-show：回来后给 2 分钟窗口，优先处理它，不急着睡。
                if (pendingPhoneShow && pendingPhoneShow.hiddenQueued) {
                  pendingPhoneShow.showBy = Date.now() + 2 * 60 * 1000;
                  disarmSleep();
                }
                // 隐藏期间 setTimeout 可能被后台节流：已经够久的（按夜间/中午或 30 分钟规则）回来就直接进入睡眠，
                // 不播入睡过渡、不打哈欠，也不先播一段旧视频再跳；有排队的 dsh-show 时先让位给它。
                if (current?.states && segPoll && sleepReady && !lastRunning) {
                  const idle = Date.now() - lastActivateAt;
                  const threshold = SLEEP_DEBUG_MS || sleepThresholdAt(new Date());
                  const pendingHidden = !!(pendingPhoneShow && pendingPhoneShow.hiddenQueued);
                  if (!pendingHidden && idle >= threshold && (segPhase === 'idle' || segPhase === 'yawning')) {
                    disarmSleep();
                    beginSleep(0);
                    return;
                  }
                }
                // 恢复真正在前的视频（sleep/yawn 可能已经是 back 那层；原来只 play videoEl，
                // 会先露出最小化前的旧画面，等新片段加载才跳）
                const f = frontVideo();
                if (f) f.play().catch(() => {});
                // 最小化期间排着的 dsh-show：立刻按正常「停手 2 秒」流程尝试补播（冷却/草稿等仍由 phoneCanStart 把关）。
                if (pendingPhoneShow && pendingPhoneShow.hiddenQueued) { try { tryPendingPhoneShow(); } catch { /* ignore */ } }
              } catch { /* ignore */ }
            };
            document.addEventListener('visibilitychange', onVisibility);
            return () => document.removeEventListener('visibilitychange', onVisibility);
          }, 'dsh-wallpaper: visibility');

          // 插件卸载 / HMR：把定时器、窗口监听、浮动 DOM 和外壳透明 token 收干净，避免旧闭包继续跑或界面空白
          ctx.effect(() => () => {
            try { restoreChrome(); } catch { /* ignore */ }
            try { stopSegments(); } catch { /* ignore */ }
            try { stopIdeasRuntime(); } catch { /* ignore */ }
            try { stopPokeBoom(); } catch { /* ignore */ }
            try { clearInterval(kicker); } catch { /* ignore */ }
            try { clearInterval(kickerDbg); } catch { /* ignore */ }
            try { dbg.remove(); } catch { /* ignore */ }
            try { layerEl?.remove(); } catch { /* ignore */ }
            try { delete document.documentElement.dataset.dshAqAssistantBubble; } catch { /* ignore */ }
            try { document.removeEventListener('pointerdown', resumeOnGesture, true); } catch { /* ignore */ }
            try { document.removeEventListener('keydown', resumeOnGesture, true); } catch { /* ignore */ }
            try { window.removeEventListener('focus', resumeOnGesture); } catch { /* ignore */ }
          }, 'dsh-wallpaper: cleanup');

          // 合并成一个设置页：这里只把组件交出去，真正注册在下面统一做
          (globalThis.__dshAquariumSections ||= {}).core = roomCore;
        } catch (e) {
          try { console.error('[dsh-wallpaper] 插件加载失败', e); } catch { /* ignore */ }
        }
      },
    };
    })(require);

    // ── 半身二：启动动画（原 dsh-splash/client.js）──────────────────────
    const splash = (function (require) {
    const module = { exports: {} };
    const exports = module.exports;
    const React = require('react');
    const h = React.createElement;
    const { useState } = React;

    const VIDEO = '/api/splash/video?v=4';
    const OVERLAY_ID = 'dsh-splash-overlay';
    const STYLE_ID = 'dsh-splash-style';
    const STORE_LAST = 'dsh-splash:last';
    const STORE_ENABLED = 'dsh-splash:enabled';
    const STORE_RANDOM = 'dsh-splash:random';   // '1' = 新进程启动时随机播一版，不看离开时间 / 重播闸
    const MAX_MS = 12000;
    const PREROLL_MS = 1200;   // V1/V2：等首段 canplay 后先在黑幕上停一下，再淡入播放，避免启动期卡在开头

    // ── 落版节奏（都是「视频时间」，秒）。要调节奏只动这几个数 ──────────────
    // 视频实拍时间：3.47 第一掌贴镜 / 5.53 双掌贴镜 / 5.57 爆白 / 6.1~7.0 一直微笑 / 7.0~7.75 往下缩走
    const T_FREEZE = 6.12;      // 在这里把画面定住（笑容僵住）
    const FREEZE_MS = 450;      // 定格多久
    const FAST_RATE = 3;        // 定格之后按这个倍速播过"挂着傻笑"那一段（这段画面几乎静止，看不出来）
    const T_RESUME = 7.02;      // 到这里恢复正常速度，正好接她往下缩走
    const T_BRAND = 7.38;       // Logo 落版：7.15 时她整颗头还压在 8vw 上，7.30 还在中线，7.38 之后左边干净了
    const T_COLOPHON = 7.54;    // 署名行
    const HOLD_AFTER_END = 980;  // 视频播完后再留多久给落版（纯白，所以尽量短）
    const EXIT_MS = 620;         // 退出：淡出时长 + 移除延时

    const CSS = `
#${OVERLAY_ID}{position:fixed;inset:0;z-index:2147483000;background:#05060a;opacity:0;transition:opacity .26s ease;
  overflow:hidden;cursor:pointer}
#${OVERLAY_ID}.s-in{opacity:1}
#${OVERLAY_ID} video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}

#${OVERLAY_ID} .s-ui{position:absolute;left:6vw;top:20vh;width:36vw;min-width:280px;pointer-events:none;
  font-family:var(--dsw-font-family,system-ui);display:flex;flex-direction:column}

#${OVERLAY_ID} .s-seg{opacity:0;transform:translateY(10px);
  transition:opacity .2s ease,transform .2s ease}
#${OVERLAY_ID} .s-seg.in{opacity:1;transform:none}
#${OVERLAY_ID} .s-seg>.s-body{white-space:pre-wrap;word-break:break-word}

#${OVERLAY_ID} .s-seg.think{border-left:2px solid rgba(155,175,210,.32);padding-left:14px}
#${OVERLAY_ID} .s-head{font-size:13px;line-height:20px;color:rgba(170,185,210,.55);
  letter-spacing:.02em;margin-bottom:2px}
#${OVERLAY_ID} .s-seg.think>.s-body{font-size:clamp(16px,1.45vw,21px);line-height:1.6;
  color:rgba(198,208,224,.82)}
#${OVERLAY_ID} .s-seg.said>.s-body{font-size:clamp(19px,1.75vw,26px);line-height:1.5;color:#F2F6FF;
  font-weight:500;text-shadow:0 2px 16px rgba(0,0,0,.45)}
#${OVERLAY_ID} .s-seg.said.dark>.s-body{color:#3F4653;font-weight:700;text-shadow:none}
#${OVERLAY_ID} .z{display:inline-block;line-height:1;vertical-align:baseline}

#${OVERLAY_ID} .s-pop{position:absolute;font-weight:900;color:#fff;letter-spacing:.03em;
  text-shadow:3px 0 0 #0b0b0d,-3px 0 0 #0b0b0d,0 3px 0 #0b0b0d,0 -3px 0 #0b0b0d,
              3px 3px 0 #0b0b0d,-3px 3px 0 #0b0b0d,3px -3px 0 #0b0b0d,-3px -3px 0 #0b0b0d,
              0 8px 22px rgba(0,0,0,.4);
  opacity:0;transform:scale(.45) rotate(-5deg);pointer-events:none;
  transition:opacity .08s ease,transform .2s cubic-bezier(.2,1.8,.45,1)}
#${OVERLAY_ID} .s-pop.in{opacity:1;transform:scale(1) rotate(-4deg)}
#${OVERLAY_ID} .s-pop.small{left:36vw;top:46vh;font-size:clamp(34px,3vw,44px)}
#${OVERLAY_ID} .s-pop.big{left:28vw;top:38vh;font-size:clamp(58px,5.4vw,80px)}
#${OVERLAY_ID} .s-stage{position:absolute;inset:0;will-change:transform;transform-origin:50% 55%}
#${OVERLAY_ID} .s-stage.hit-sm{animation:s-hit-sm .3s ease-out}
#${OVERLAY_ID} .s-stage.hit-lg{animation:s-hit-lg .62s cubic-bezier(.22,.68,.3,1)}
@keyframes s-hit-sm{0%,100%{transform:translate(0,0) scale(1)}
  14%{transform:translate(-8px,5px) scale(1.012)}
  38%{transform:translate(6px,-4px) scale(1.008)}
  64%{transform:translate(-3px,2px) scale(1.004)}
  84%{transform:translate(1px,-1px) scale(1.002)}}
@keyframes s-hit-lg{0%{transform:translate(0,0) scale(1) rotate(0)}
  9%{transform:translate(-26px,14px) scale(1.06) rotate(-.35deg)}
  24%{transform:translate(22px,-12px) scale(1.05) rotate(.3deg)}
  40%{transform:translate(-15px,8px) scale(1.038) rotate(-.2deg)}
  58%{transform:translate(9px,-5px) scale(1.024) rotate(.12deg)}
  76%{transform:translate(-4px,2px) scale(1.012)}
  90%{transform:translate(2px,-1px) scale(1.004)}
  100%{transform:translate(0,0) scale(1) rotate(0)}}

/* 拖影帧：视频的一份模糊副本，冲击瞬间露出一两帧 */
#${OVERLAY_ID} .s-smear{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;
  pointer-events:none;opacity:0;
  filter:blur(9px) saturate(1.15) brightness(1.06);will-change:transform,opacity}

#${OVERLAY_ID} .s-ring{position:absolute;width:34vmin;height:34vmin;margin:-17vmin 0 0 -17vmin;
  border-radius:50%;border:2px solid rgba(255,255,255,.9);opacity:0;pointer-events:none;
  box-shadow:0 0 30px rgba(170,205,255,.75),inset 0 0 30px rgba(170,205,255,.55)}
#${OVERLAY_ID} .s-ring.in{animation:s-ring .4s ease-out forwards}
@keyframes s-ring{0%{opacity:.95;transform:scale(.25)}100%{opacity:0;transform:scale(1.5)}}

#${OVERLAY_ID} .s-dimple{position:absolute;width:24vmin;height:24vmin;margin:-12vmin 0 0 -12vmin;
  border-radius:50%;pointer-events:none;opacity:0;
  background:radial-gradient(circle,rgba(0,0,0,.38) 0%,rgba(0,0,0,.16) 42%,transparent 72%)}
#${OVERLAY_ID} .s-dimple.in{animation:s-dimple .3s ease-out forwards}
@keyframes s-dimple{0%{opacity:.9;transform:scale(1.15)}100%{opacity:0;transform:scale(.62)}}

#${OVERLAY_ID} .s-rays{position:absolute;left:50%;top:50%;width:170vmax;height:170vmax;margin:-85vmax 0 0 -85vmax;
  opacity:0;pointer-events:none;
  background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.9) 0deg .9deg,transparent .9deg 6.5deg);
  -webkit-mask:radial-gradient(circle,transparent 9%,#000 25%,transparent 62%);
  mask:radial-gradient(circle,transparent 9%,#000 25%,transparent 62%)}
#${OVERLAY_ID} .s-rays.in{animation:s-rays .36s ease-out forwards}
@keyframes s-rays{0%{opacity:0;transform:scale(.55)}16%{opacity:.85}100%{opacity:0;transform:scale(1.35)}}

/* 白底上的品牌落版 */
#${OVERLAY_ID} .s-brand{position:absolute;left:8vw;top:27vh;opacity:0;transform:translateY(16px);
  transition:opacity .55s ease,transform .55s cubic-bezier(.2,.8,.2,1);pointer-events:none;
  font-family:var(--dsw-font-family,system-ui)}
#${OVERLAY_ID} .s-brand.in{opacity:1;transform:none}
#${OVERLAY_ID} .s-brand-row{display:flex;align-items:center;gap:.26em;font-size:clamp(42px,5.4vw,80px)}
#${OVERLAY_ID} .s-whale{height:.92em;width:auto;display:block;margin-right:.06em;
  image-rendering:auto;opacity:.95}
#${OVERLAY_ID} .s-brand-name{font-size:inherit;font-weight:800;letter-spacing:-.02em;
  color:#12161f;line-height:1}
#${OVERLAY_ID} .s-badge{display:inline-block;padding:.16em .5em;border:3px solid #12161f;border-radius:9px;
  font-size:clamp(17px,2.1vw,32px);font-weight:800;letter-spacing:.06em;color:#12161f;line-height:1.1}
#${OVERLAY_ID} .s-plane{position:absolute;right:0;top:0;width:36vw;height:100%;opacity:0;
  background:linear-gradient(90deg,rgba(77,107,254,0) 0%,rgba(77,107,254,.05) 55%,rgba(77,107,254,.09) 100%);
  transition:opacity .7s ease;pointer-events:none}
#${OVERLAY_ID} .s-plane.in{opacity:1}
/* 右侧刻度尺：细密短线 + 每 5 格一条长线，右缘与左边距对称（8vw） */
#${OVERLAY_ID} .s-ruler{position:absolute;right:8vw;top:11vh;height:78vh;width:20px;opacity:0;
  transform:translateX(6px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.8,.2,1);
  pointer-events:none;
  background-image:linear-gradient(to bottom,rgba(18,22,31,.13) 0 1px,transparent 1px);
  background-size:10px 26px;
  background-position:right top;
  background-repeat:repeat-y;
  -webkit-mask-image:linear-gradient(to bottom,transparent 0%,rgba(0,0,0,.25) 18%,#000 62%);
  mask-image:linear-gradient(to bottom,transparent 0%,rgba(0,0,0,.25) 18%,#000 62%)}
#${OVERLAY_ID} .s-ruler.in{opacity:1;transform:none}
#${OVERLAY_ID} .s-plus{position:absolute;font-size:15px;line-height:1;color:rgba(18,22,31,.3);
  opacity:0;transition:opacity .6s ease .2s;pointer-events:none;font-weight:300}
#${OVERLAY_ID} .s-plus.in{opacity:1}
#${OVERLAY_ID} .s-colophon{position:absolute;left:8vw;bottom:7vh;opacity:0;transform:translateY(8px);
  transition:opacity .5s ease .15s,transform .5s ease .15s;pointer-events:none;
  font-family:var(--dsw-font-family,system-ui)}
#${OVERLAY_ID} .s-colophon.in{opacity:1;transform:none}
#${OVERLAY_ID} .s-rule{width:min(240px,22vw);height:1px;background:rgba(18,22,31,.28);margin-bottom:10px}
#${OVERLAY_ID} .s-credit{font-size:clamp(10px,.8vw,12px);letter-spacing:.18em;color:#8A93A3;white-space:nowrap}
#${OVERLAY_ID} .s-brand-tag{margin-top:12px;font-size:clamp(19px,1.75vw,26px);font-weight:500;
  color:#5A6472;letter-spacing:.02em;line-height:1.4}

/* 眨眼时的闪光符号（四角星），白底上用品牌蓝 */
#${OVERLAY_ID} .s-spark{position:absolute;pointer-events:none;opacity:0;
  background:linear-gradient(165deg,#FFFFFF 35%,#DCE7FF 72%,#9DB6FF 100%);
  clip-path:polygon(50% 0%,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0% 50%,42% 42%);
  transform:translate(-50%,-50%) scale(.2);
  filter:drop-shadow(0 0 12px rgba(77,107,254,.85)) drop-shadow(0 0 3px rgba(77,107,254,.9))}
#${OVERLAY_ID} .s-tilde{position:absolute;pointer-events:none;opacity:0;
  font-size:clamp(26px,3.4vw,46px);font-weight:800;color:#4D6BFE;
  text-shadow:0 0 10px rgba(77,107,254,.45);
  transform:translate(-50%,-50%) translateY(6px) rotate(-8deg)}
#${OVERLAY_ID} .s-tilde.in{animation:s-tilde .5s ease-out forwards}
@keyframes s-tilde{0%{opacity:0;transform:translate(-50%,-50%) translateY(10px) rotate(-8deg) scale(.7)}
  40%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) translateY(-14px) rotate(6deg) scale(1.05)}}
#${OVERLAY_ID} .s-spark.in{animation:s-spark .85s ease-out forwards}
@keyframes s-spark{0%{opacity:0;transform:translate(-50%,-50%) scale(.12) rotate(0deg)}
  18%{opacity:1;transform:translate(-50%,-50%) scale(1.2) rotate(10deg)}
  52%{opacity:.95;transform:translate(-50%,-50%) scale(1.06) rotate(26deg)}
  100%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(46deg)}}

#${OVERLAY_ID} .s-hint{position:absolute;right:18px;bottom:16px;font-size:12px;color:rgba(220,230,255,.42);
  letter-spacing:.08em;pointer-events:none}
#${OVERLAY_ID} .s-fade{position:absolute;inset:0;background:#05060a;opacity:0;pointer-events:none;transition:opacity .5s ease}
#${OVERLAY_ID}.s-out{opacity:0;transition-duration:.6s;pointer-events:none}
#${OVERLAY_ID}.s-out .s-fade{opacity:0;transition-duration:0s}
#${OVERLAY_ID}.s-light-exit .s-fade{background:#FFFFFF}
#${OVERLAY_ID}.s-light-exit{background:#FFFFFF}

/* ── 日常版 v2：两段连播，第二段是透明底 ── */
#${OVERLAY_ID}.v2{background:transparent}
#${OVERLAY_ID} .v2-back{position:absolute;inset:0;background:#05060a;transition:opacity .28s ease}
#${OVERLAY_ID} .v2-a,#${OVERLAY_ID} .v2-b{position:absolute;inset:0;width:100%;height:100%;
  object-fit:cover;display:block;transition:opacity .12s linear}
#${OVERLAY_ID} .v2-b{opacity:0}

/* ── 第三版 v3：canvas 镜像 + 涟漪挖洞 ── */
#${OVERLAY_ID}.v3{background:transparent}
#${OVERLAY_ID} .v3-plate{position:absolute;inset:0;background:#05060a}
#${OVERLAY_ID} .v3-hold .ic{width:14px;height:14px;vertical-align:-2.6px;margin-right:6px;opacity:.55;display:inline-block}
#${OVERLAY_ID} .v3-hold .c{font-family:var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size:.9em;letter-spacing:-.01em}
#${OVERLAY_ID} .v3-hold{position:absolute;left:19vw;top:33vh;max-width:38vw;pointer-events:none;z-index:2;
  font-family:var(--dsw-font-family,system-ui);transition:opacity .15s ease;text-shadow:0 1px 8px rgba(0,0,0,.45)}
#${OVERLAY_ID} .v3-hold .h-head{font-size:clamp(12px,1.05vw,14px);color:rgba(150,165,190,.55);
  margin-bottom:7px;letter-spacing:.02em}
#${OVERLAY_ID} .v3-hold .h-chev{opacity:.6;margin-right:2px}
#${OVERLAY_ID} .v3-hold .h-ctx{font-size:clamp(13px,1.15vw,16px);line-height:1.55;
  color:rgba(160,175,200,.5);margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${OVERLAY_ID} .v3-hold .h-ctx .g{color:rgba(150,165,190,.5);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-ctx .k{color:rgba(150,165,190,.45);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-think-list{display:flex;flex-direction:column;gap:3px;max-height:10.5em;overflow:hidden;
  border-left:2px solid rgba(155,175,210,.3);padding-left:12px;margin:2px 0 4px}
#${OVERLAY_ID} .v3-hold .h-run,#${OVERLAY_ID} .v3-hold .h-tool{font-size:clamp(13px,1.15vw,16px);
  line-height:1.55;color:rgba(160,175,200,.62);opacity:0;transform:translateY(6px);
  transition:opacity .3s ease,transform .3s ease;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${OVERLAY_ID} .v3-hold .h-run .g,#${OVERLAY_ID} .v3-hold .h-tool .g{color:rgba(150,165,190,.5);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-run .k,#${OVERLAY_ID} .v3-hold .h-tool .k{color:rgba(150,165,190,.45);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-run.in,#${OVERLAY_ID} .v3-hold .h-tool.in{opacity:1;transform:none}
#${OVERLAY_ID} .v3-hold .h-think.cnt{padding-left:19px}   /* 续行：对齐符号后面的文字 */
#${OVERLAY_ID} .v3-hold .h-think{font-size:clamp(13.5px,1.2vw,17px);line-height:1.55;color:#637293;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:2px;
  opacity:0;transform:translateY(6px);transition:opacity .3s ease,transform .3s ease}
#${OVERLAY_ID} .v3-hold .h-think .g{color:rgba(150,165,190,.5);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-think .k{color:rgba(150,165,190,.45);margin-right:5px}
#${OVERLAY_ID} .v3-hold .h-tool.h-knock{display:flex;align-items:center;gap:28px;margin-top:8px;white-space:nowrap;overflow:visible;text-overflow:clip}
#${OVERLAY_ID} .v3-hold .h-knock-text{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${OVERLAY_ID} .v3-hold .h-face{flex:none;width:clamp(56px,5vw,80px);height:auto;display:block;
  opacity:0;transform:translateY(10px) scale(.92);
  transition:opacity .3s ease,transform .3s ease;
  filter:drop-shadow(0 6px 18px rgba(0,0,0,.45));pointer-events:none}
#${OVERLAY_ID} .v3-hold .in{opacity:1;transform:none}
#${OVERLAY_ID} .v3-hold.out{opacity:0}
#${OVERLAY_ID} .v3-canvas{position:absolute;display:block;
  transform:scale(1.04);transform-origin:50% 50%}
`;

    function todayKey() {
      const d = new Date();
      return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }
    function lsGet(k) {
      try { return localStorage.getItem(k); } catch { return null; }
    }
    function lsSet(k, v) {
      try { localStorage.setItem(k, v); } catch { /* ignore */ }
    }

    const isEnabled = () => lsGet(STORE_ENABLED) !== '0';
    const isRandomBoot = () => { try { return lsGet(STORE_RANDOM) === '1'; } catch { return false; } };

    // ── 日常版（v2）────────────────────────────────────────────────────────
    // 两段：a = 不透明 mp4（偷吃被抓 → 缩下去，只剩碗）
    //       b = 透明底 webm（浮在界面上演的彩蛋：她探头、又缩回去）
    // 注意：VIDEO 常量里带着 `?v=4`（防缓存），不能再往后拼 `?v=a`，
    // 否则 URL 变成 `...?v=4?v=a`，宿主取到的 v 是 "4?v=a" → 回退到 splash.mp4（第一版素材）。
    const V2_A = '/api/splash/video?v=a';
    const V2_B = '/api/splash/video?v=b';
    const V2_REVEAL_AT = 21 / 24;   // 第二段第 21 帧 ≈ 0.875s：界面在这里亮
    const V2_TAP = { x: 41.7, y: 51.8 };   // 指尖落点（画面百分比，v14 放大后的位置）
    const V2_W = 1280, V2_H = 720;         // 两个素材的固有尺寸（算 cover 偏移用）

    // ── 第三版（v3）：她敲一下玻璃，涟漪把画面吃掉 ──────────────────────────
    // 坐标全在"原图坐标"里（1920×1080）；显示时和壁纸层共用同一条 CSS（cover + scale(1.04)）。
    const V3 = {
      SRC: '/api/splash/video?v=knock',
      VW: 1920, VH: 1080,
      T_TAP: 1.83, CX: 906, CY: 393,     // 实测：第 44 帧（1.833s），指尖就在 (906,393)
      DUR: 0.7, POW: 3,                  // 扩散时长、先快后慢程度
      RIM_W: 3, GLOW_IN: 28, GLOW_OUT: 6, RIM_A: 0.9, COLOR: '#cfe8ff',
      ECHO: 0.15, ECHO_A: 0.4, ECHO_FADE: 0.5, ECHO_SCALE: 0.6,
      // 调色：保留原来的 50% 整屏压暗做基准（黑色界面/半透明下亮度才对得上），
      // 只叠径向暗角：中心保持基准亮度，越往四周越暗（0.18.2 去掉冷蓝、加大暗角）。
      DIM: 0.5,
      STILL_SRC: '/api/splash/still',    // 闭眼睡着的静帧（拿不到就退回 knock 首帧）
      STILL_DIM: 0.98,                   // 日志底下静止首帧：98% 黑 = 2% 亮度
      VIG: [[0, 0], [0.4, 0.07], [0.72, 0.30], [1, 0.62]],
      REFRACT: 0.012, REFRACT_ALPHA: 0.5,
      // 视频左上台词（1920×1080 坐标系；窄窗会被夹回屏幕内）
      SUB: { X: 280, Y: 210, SIZE: 34, COLOR: '#C8CBE8' },
      FADE_IN: 0.2,                      // 开头从全黑淡入（"唤醒"而不是"一开就是一张亮着的脸"）
      TOUCH_LEAD: 0.6,                   // 指尖光提前多久开始涨
      TOUCH_TAIL: 0.12,                  // 点中之后多久消退
      SKIP: 0.15,
      FF_FROM: 3.3, FF_RATE: 5,          // 实测：3.3s 起手已收回，这时开始快进
      FADE: 0.35,                        // 交回壁纸的交叉时长（末帧和 idle 首帧差 15.8，不能硬切）
      READY_MS: 300,                     // 等壁纸层就绪的上限，超时就不播
      LAYER_ID: 'dsh-wallpaper-layer',
      // 素材实测：和 idle 末帧比，knock 的画面约大 2%、偏右下约 18×11 视频像素；交回循环前先校正回来。
      ALIGN: { k: 0.9799352, tx: -1.1745, ty: -0.2898 },   // 深色 idle：居中缩放后的等效位移（原仿射 +18.09/+10.55 已扣掉缩放绕中心带来的偏移）
      ALIGN_LIGHT: { k: 0.9989997, tx: 0.1843, ty: -1.3687 },   // 浅色 idle-w 的实测值（几乎不需要缩放）
    };
    const knockRMAX = (c) => Math.max(...[[0, 0], [c.VW, 0], [0, c.VH], [c.VW, c.VH]]
      .map(([x, y]) => Math.hypot(x - c.CX, y - c.CY))) + c.RIM_W + c.GLOW_OUT + 4;
    V3.TAPS = [{ t: V3.T_TAP, x: V3.CX, y: V3.CY, amp: 1 }];
    V3.RMAX = knockRMAX(V3);

    // ── 第四版（v4）：三下敲击；前两下只起玻璃涟漪，第三下才真的吃屏 ──────────
    // 素材 2026-12-16：1920×1080 / 60fps / 4.0s / 无音轨（RIFE v4.6 插帧）。
    // 三下敲击按音频峰值换算到 60fps 时间轴：约 1.89 / 2.18 / 2.45s；指尖落点比 V3 更靠右下。
    const V4 = {
      ...V3,
      SRC: '/api/splash/video?v=knock4',
      VW: 1920, VH: 1080,
      ALIGN: { k: 0.9792566, tx: -0.9882, ty: 0.0329 },
      ALIGN_LIGHT: { k: 0.9997972, tx: 0.5227, ty: -3.4092 },
      T_TAP: 2.45, CX: 1040, CY: 490,
      TAPS: [
        { t: 1.89, x: 1040, y: 490, amp: 0.45, ringMax: 170, ringLife: 0.58, lead: 0.32, tail: 0.16 },
        { t: 2.18, x: 1040, y: 490, amp: 0.58, ringMax: 205, ringLife: 0.60, lead: 0.30, tail: 0.16 },
        { t: 2.45, x: 1040, y: 490, amp: 1 },
      ],
    };
    V4.RMAX = knockRMAX(V4);
    const v3ease = (k) => 1 - Math.pow(1 - Math.min(Math.max(k, 0), 1), V3.POW);

    /** 画一圈：半径 r、亮度 a、线宽 w、内外光晕 gin/gout；cx/cy 默认 V3 圆心（V4 显式传自己的） */
    function v3Rim(ctx, r, a, w = V3.RIM_W, gin = V3.GLOW_IN, gout = V3.GLOW_OUT, cx = V3.CX, cy = V3.CY) {
      if (r <= 0 || a <= 0) return;
      const [R, G, B] = [1, 3, 5].map((i) => parseInt(V3.COLOR.slice(i, i + 2), 16));
      const col = (al) => `rgba(${R},${G},${B},${al})`;
      const inn = Math.max(0, r - w / 2 - gin), out = r + w / 2 + gout, L = out - inn;
      const p = (q) => Math.min(1, Math.max(0, (q - inn) / L));
      const g = ctx.createRadialGradient(cx, cy, inn, cx, cy, out);
      g.addColorStop(0, col(0));
      g.addColorStop(p(r - w / 2), col(a * 0.35));
      g.addColorStop(Math.min(1, p(r - w / 2) + 0.001), col(a));
      g.addColorStop(p(r + w / 2), col(a));
      g.addColorStop(1, col(0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, out, 0, Math.PI * 2);
      ctx.arc(cx, cy, inn, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    }

    // ── 枕头开屏（pillow-startup.js，用户提供；独立工厂内嵌）──
    const createPillowStartup = (function () {
      'use strict';
  // 位置都是相对画面的比例（0–1），时间单位秒
  const DEF = {
    dark: .85,                 // 开头压暗多少（0.53.1：从 .45 调暗，先让画面几乎全黑）
    light: .6,                 // 小胖鱼照到场景上的光有多强
    lightColor: '255,190,120', // 暖光颜色（RGB）
    pingT: .9,                 // 小胖鱼冒出来、肚子亮起
    onT: 3.5,                  // 抱枕完全盖住 OFF：提亮 + ON
    replyT: 4.4,               // 小胖鱼替她回一句
    transT: 6.2,               // 进入思考界面（换衣服）
    secondPing: false,         // 变体：回话前肚子又闪一下（像又来了一条消息）
    handoffLine: true,         // 照出界面时，小胖鱼说一句：60% 对应这组的 HELLO_BY_GROUP，40% HELLO 通用池
    fish: { x: .2, y: .62 },   // 启动时小胖鱼在玻璃上的位置（锚点 = 它瘫着时的底边中点）
    fishScale: 1.25,           // 启动时比平时大多少；游回家时缩回 1
    on: { x: .365, y: .31, size: .16, color: '#7ff0ff', glow: '93,224,240' },
    face0: { x: .41, y: .34 }, // 她的脸：翻身前
    face1: { x: .58, y: .33 }, // 她的脸：翻身后
    font: '"Nunito","Arial Rounded MT Bold","PingFang SC",sans-serif',
  };
  const PANEL_IN = .45, ROW = .06, KNOCK = .9, REVEAL = 2.3, SPREAD = 1.1, END = 1.9;   // 相对 transT：面板浮现 / 每行间隔 / 最后一行 / 开始照出界面 / 光圈扩满用时；相对照出：收尾

  const GROUPS = [
    { think: ['有动静……', '这么晚了还来', '肯定还有事要忙', '那……起吧'], run: 'get_up --gently', tools: [['change', '睡衣换下来'], ['comb', '呆毛压不下去']], faces: ['half', 'talk'] },
    { think: ['zzZ', '……是你呀', '都快半夜了', '陪你就是了'], run: 'get_up', tools: [['fold', '睡衣叠好放枕边'], ['apron', '系个蝴蝶结']], faces: ['happy', 'wink'] },
    { think: ['唔……', '刚梦到夜宵', '还没吃到呢', '先起来再说'], run: 'get_up --hungry', tools: [['change', '睡衣 → 女仆装'], ['snack', '顺一包小鱼干']], faces: ['cat', 'joy'] },
    { think: ['听见啦～', '知道是你', '不想让你等', '这就起来'], run: 'get_up --now', tools: [['hair', '扎好头发'], ['ahoge', '按不下去，算了']], faces: ['heart', 'cheer'] },
    { think: ['……', '再五秒', '四、三、二……', '好吧起来'], run: 'wake_up --force', tools: [['stretch', '伸个懒腰'], ['change', '睡衣 → 女仆装']], faces: ['sulk', 'doubt'] },
  ];
  const LAST = ['glow', '肚子灯开大'];
  const REPLY = [
    { r: '听到啦……', l: '再眯一下下', gap: 500 }, { r: '知道是你～', l: '就五秒钟', gap: 500 },
    { r: '嗯……来了', l: '马上就起', gap: 450 }, { t: '唔…这就起' },
  ];
  const URGE = [{ r: '知道啦知道啦', l: '别催嘛～', gap: 400 }];
  // 深夜启动 · 照出界面时小胖鱼说的话（她刚换好衣服、灯刚亮）
  // 呼应台词：跟思考面板那一组对上，60% 概率说这句，下标和 GROUPS 一一对应
  const HELLO_BY_GROUP = [
    { r: '呆毛按不下去', l: '……不许看', gap: 600 },
    { r: '蝴蝶结歪没歪', l: '……算了不管', gap: 600 },
    { r: '小鱼干带了', l: '……分你一条', gap: 600 },
    { r: '知道是你嘛，', l: '所以起得快', gap: 500 },
    { r: '只赖了五秒，', l: '不算迟到吧', gap: 500 },
  ];
  // 通用池：没轮到呼应台词时从这里抽
  const HELLO = [
    { r: '换好了……', l: '有事快说哦', gap: 500, w: 3 },
    { t: '久等了，困…', w: 2 },
    { r: '哈啊——', l: '……在呢在呢', gap: 700, w: 2 },
    { t: '睡衣还热乎呢', w: 1 },
    { r: '这么晚还来，', l: '本鱼陪你', gap: 500, w: 2 },
    { r: '先说好哦，', l: '弄完早点睡', gap: 500, w: 2 },
    { r: '衣服穿反了吗', l: '……没有就好', gap: 600, w: 1 },
    { r: '{name}，来啦', l: '今晚也加油', gap: 500, w: 1, name: 4 },
  ];

  const I = {
    head: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M12 10L8.70711 6.70711C8.31658 6.31658 7.68342 6.31658 7.29289 6.70711L4 10"/></svg>',
    ctx: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5 2.5H3.5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1H11"/><path d="M8 0.5V7.5"/><path d="M5.5 5L8 7.5L10.5 5"/><path d="M5.5 11H10.5"/></svg>',
    think: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M10.2854 5.71481C12.9673 8.39663 14.1182 11.5938 12.8562 12.8559C11.5942 14.1179 8.39706 12.9669 5.71518 10.2851C3.03333 7.60323 1.88236 4.40608 3.14441 3.14403C4.40644 1.882 7.6036 3.03297 10.2854 5.71481Z"/><path d="M10.2854 10.2851C7.6036 12.9669 4.40644 14.1179 3.14441 12.8559C1.88236 11.5938 3.03333 8.39663 5.71518 5.71481C8.39706 3.03297 11.5942 1.882 12.8562 3.14403C14.1182 4.40608 12.9673 7.60323 10.2854 10.2851Z"/><path d="M8.86291 8.0002C8.86291 8.47549 8.47762 8.86087 8.00224 8.86087C7.52694 8.86087 7.1416 8.47549 7.1416 8.0002C7.1416 7.52485 7.52694 7.13953 8.00224 7.13953C8.47762 7.13953 8.86291 7.52485 8.86291 8.0002Z" fill="currentColor"/></svg>',
    run: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 4L7 8L3 12"/><path d="M9 12H13"/></svg>',
    tool: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z"/><path d="M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z"/><path d="M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z"/></svg>',
  };

  // .root 是会被光圈"照穿"的部分（视频、场景、面板）；.fx 画光圈边缘；.fl 放借来的小胖鱼。后两层不被照穿
  const CSS = `
  :host{all:initial;position:absolute;inset:0;display:block}
  .root,.fx,.fl{position:absolute;inset:0}
  .root{overflow:hidden;background:#05081a;container-type:size;
    font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
  .root.gone{visibility:hidden}
  video,canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  video{object-fit:cover}
  .fx,.fl{pointer-events:none}.fl{overflow:visible}
  .hold{position:absolute;left:19cqw;top:33cqh;max-width:42cqw;pointer-events:none;z-index:4;opacity:0;transition:opacity .25s ease;
    color:#637293;text-shadow:0 1px 8px rgba(0,0,0,.45)}
  .hold.show{opacity:1}
  .ic{width:14px;height:14px;vertical-align:-2.6px;margin-right:6px;opacity:.55;display:inline-block}
  .c{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em;letter-spacing:-.01em}
  .k{color:rgba(150,165,190,.45);margin-right:5px}
  .head{font-size:clamp(12px,1.05cqw,14px);color:rgba(150,165,190,.55);margin-bottom:7px;letter-spacing:.02em}
  .ctx,.run,.tool{font-size:clamp(13px,1.15cqw,16px);line-height:1.55;color:rgba(160,175,200,.62);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ctx{color:rgba(160,175,200,.5);margin-bottom:2px}
  .list{display:flex;flex-direction:column;gap:3px;border-left:2px solid rgba(155,175,210,.3);padding-left:12px;margin:2px 0 4px}
  .think{font-size:clamp(13.5px,1.2cqw,17px);line-height:1.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:2px}
  .think.cnt{padding-left:19px}
  .think,.run,.tool,.face{opacity:0;transform:translateY(6px);transition:opacity .3s ease,transform .3s ease}
  .in{opacity:1!important;transform:none!important}
  .knock{display:flex;align-items:center;gap:28px;margin-top:8px;overflow:visible}
  .face{flex:none;width:clamp(56px,5cqw,80px);height:auto;display:block;transform:translateY(10px) scale(.92);filter:drop-shadow(0 6px 18px rgba(0,0,0,.45))}
  .hold,.head,.ctx,.run,.tool,.k,.list{transition-property:opacity,transform,color,border-color;transition-duration:.3s}
  .lit .hold{color:#56617d;text-shadow:none}
  .lit .head,.lit .ctx{color:rgba(70,82,110,.6)}.lit .run,.lit .tool{color:rgba(60,72,100,.72)}.lit .k{color:rgba(70,82,110,.5)}
  .lit .list{border-left-color:rgba(80,100,140,.3)}.lit .face{filter:drop-shadow(0 6px 14px rgba(40,50,80,.18))}`;

  const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pickW = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const pickWeighted = (arr) => { const total = arr.reduce((a, x) => a + (x.w == null ? 1 : x.w), 0); let r = Math.random() * total; for (const x of arr) { r -= (x.w == null ? 1 : x.w); if (r < 0) return x; } return arr[arr.length - 1]; };
  const merge = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? Object.assign({}, a[k], b[k]) : b[k]; return o; };
  const has = (o, ...m) => !!o && m.every((k) => typeof o[k] === 'function');
  const safe = (f) => { try { f(); } catch (e) { /* 小胖鱼出错不影响启动动画 */ } };

  function createPillowStartup(opt) {
    opt = Object.assign({ parent: document.body, theme: 'dark', faces: {}, params: {}, group: null, fish: null, onEnd: null, onReveal: null }, opt);
    let P = merge(DEF, opt.params), theme = opt.theme === 'light' ? 'light' : 'dark';
    const host = document.createElement('div'), sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="root"><video muted playsinline preload="auto"></video><canvas class="scene"></canvas>
      <div class="hold" aria-hidden="true"><div class="head">${I.head}唤醒中 · 深夜模式</div><div class="ctx">${I.ctx}<span class="k">上下文注入</span> · <span class="c">time-context</span> · <span class="c tm"></span></div>
      <div class="list"></div><div class="run">${I.run}<span class="k">运行命令</span> · <span class="c rc"></span></div><div class="tool t1"></div><div class="tool t2"></div>
      <div class="tool knock"><span class="kt"></span><img class="face" alt="" draggable="false"></div></div></div><canvas class="fx"></canvas><div class="fl"></div>`;
    opt.parent.appendChild(host);
    const $ = (s) => sh.querySelector(s), rootEl = $('.root'), vid = $('video'), cv = $('.scene'), cx = cv.getContext('2d'), fxc = $('.fx'), fx = fxc.getContext('2d'), fl = $('.fl'), hold = $('.hold'), list = $('.list'), faceEl = $('.face');
    vid.src = opt.src || ''; if (opt.poster) vid.poster = opt.poster;
    const fish = has(opt.fish, 'mount', 'unmount', 'offset', 'glow') ? opt.fish : null;
    let D = 6.04, t = 0, prevT = 0, playing = false, raf = 0, last = 0, done = false, group = null, groupIndex = 0, handoffSaid = false, thinkEls = [], timers = [], home = null;
    const revealT = () => P.transT + REVEAL, total = () => revealT() + END;
    const later = (f, ms) => timers.push(setTimeout(f, ms)), clearT = () => { timers.forEach(clearTimeout); timers = []; };
    vid.addEventListener('loadedmetadata', () => { if (vid.duration) D = vid.duration; });

    const tool = (name, desc) => `${I.tool}<span class="k">工具调用</span> · <span class="c">${name}</span> · ${desc}`;
    function build() {   // 面板文字都是写死的数据，不来自用户；时间用本地时间
      const g = group || GROUPS[0], d = new Date();
      $('.tm').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      list.textContent = ''; thinkEls = g.think.map((line, i) => { const el = document.createElement('div'); el.className = i ? 'think cnt' : 'think';
        if (!i) el.innerHTML = I.think + '<span class="k">思考 · </span>'; el.appendChild(document.createTextNode(line)); list.appendChild(el); return el; });
      $('.rc').textContent = g.run; $('.t1').innerHTML = tool(...g.tools[0]); $('.t2').innerHTML = tool(...g.tools[1]); $('.kt').innerHTML = tool(...LAST);
      const f = opt.faces[pickW(g.faces)]; if (f) faceEl.src = f; else faceEl.removeAttribute('src');
    }
    function newGroup() { groupIndex = opt.group != null && GROUPS[opt.group] ? Number(opt.group) : Math.floor(Math.random() * GROUPS.length); group = GROUPS[groupIndex]; build(); }
    newGroup();

    // 对齐 V3：让思考面板落到真实聊天内容列（找不到选择器就退回 CSS 的 19cqw/33cqh）
    function fitHold() {
      if (!hold || !hold.isConnected) return true;
      try {
        const body = document.querySelector('[data-conversation-content]');
        const card = document.querySelector('[data-composer-card]');
        if (!body || !card) return false;
        const cr = card.getBoundingClientRect(), br = body.getBoundingClientRect();
        const w = Math.round(cr.width - 32);
        if (cr.width < 200 || w < 200) return false;
        hold.style.left = Math.round(cr.left + 16) + 'px';
        hold.style.top = Math.round(br.top + 28) + 'px';
        hold.style.width = w + 'px';
        hold.style.maxWidth = 'none';
        return true;
      } catch { return false; }
    }
    let fitTimer = 0;
    if (hold) {
      fitHold();
      window.addEventListener('resize', fitHold);
      let tries = 0;
      fitTimer = setInterval(() => {
        tries += 1;
        if (done || !hold.isConnected || fitHold() || tries >= 20) { clearInterval(fitTimer); fitTimer = 0; }
      }, 50);
    }

    function size() { const r = rootEl.getBoundingClientRect(), d = devicePixelRatio || 1; for (const c of [cv, fxc]) { c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d)); } if (fish && home) { safe(() => fish.unmount()); home = null; mount(); } render(); }
    const ro = new ResizeObserver(size); ro.observe(rootEl);

    // 借来的小胖鱼：挪进 .fl，记住它的"家"（界面里平时趴着的位置）
    function mount() { if (!fish || home) return; safe(() => { home = fish.mount(fl); }); if (home) safe(() => fish.setTheme('dark')); }
    function unmount() { if (!fish || !home) return; safe(() => { fish.offset(0, 0, 1); fish.glow(0); fish.setTheme(theme); fish.unmount(); }); home = null; }

    // 肚子光（0–1），只由时间决定
    function glowAt(T) {
      if (T < P.pingT) return 0;
      const a = T - P.pingT; let g = a < .18 ? ease(a / .18) : a < .9 ? lerp(1, .7, ease((a - .18) / .72)) : .7;
      if (T < P.onT) g *= 1 + .06 * Math.sin(T * Math.PI * 2 / 3.8);   // 跟她呼吸的节奏一致（breathe 3.8s）
      if (P.secondPing) { const b = T - (P.replyT - .7); if (b > 0 && b < .9) g = Math.max(g, b < .15 ? lerp(g, 1, b / .15) : lerp(1, g, ease((b - .15) / .75))); }
      const up = ease((T - P.replyT) / .3), read = ease((T - P.replyT - 2.2) / 1);   // 抻长成对话框 = 屏幕点开，更亮；读完瘫回去变柔
      g = Math.max(g, lerp(.7, .95, up) * (up > 0 ? 1 : 0)); g = lerp(g, .4, read);
      const R = T - revealT(); if (R > 0) { g = lerp(g, 1, ease(R / .4)); g *= 1 - ease((R - SPREAD) / .8); }
      return clamp(g, 0, 1);
    }
    // 小胖鱼在画面里的目标位置（CSS 像素），和额外缩放
    function fishAt(T, w, h) {
      const s = ease((T - P.transT - .3) / 1.4), hx = home ? home.x : w * .94, hy = home ? home.y : h * .95;
      let x = P.fish.x * w, y = P.fish.y * h;
      if (s > 0) { x = lerp(x, hx, s); y = lerp(y, hy, s) - Math.sin(s * Math.PI) * .1 * h; }
      return { x, y, s: lerp(P.fishScale, 1, s) };
    }
    function glow(c, x, y, r, col, a, stops) {
      if (a <= 0 || r <= 0) return; const g = c.createRadialGradient(x, y, 0, x, y, r);
      (stops || [[0, 1], [1, 0]]).forEach(([o, m]) => g.addColorStop(o, `rgba(${col},${(a * m).toFixed(4)})`)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    const FALL = [[0, 1], [.2, .55], [.45, .2], [.75, .05], [1, 0]];   // 近似平方衰减

    function render(T) {
      if (T == null) T = t;
      const W = cv.width, H = cv.height, w = rootEl.clientWidth || 1, h = rootEl.clientHeight || 1, d = W / w;
      cx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
      const bright = ease((T - P.onT) / .6), tr = ease((T - P.transT) / .8), G = glowAt(T), fp = fishAt(T, w, h);
      // 1 压暗
      if (P.dark * (1 - bright) > 0) { cx.fillStyle = `rgba(3,5,18,${P.dark * (1 - bright)})`; cx.fillRect(0, 0, W, H); }
      // 2 思考界面底板：她去换衣服了，床面糊掉、暗下去
      // 小胖鱼先出现：它没冒出来之前床面全黑，鱼先亮起来以后画面才慢慢透出来
      const appear = ease((T - P.pingT) / .8);
      vid.style.opacity = appear < .999 ? appear.toFixed(3) : '';
      vid.style.filter = tr > 0 ? `blur(${(tr * 10).toFixed(1)}px) brightness(${(1 - .75 * tr).toFixed(3)})` : '';
      const R = T - revealT(), lit = 0;   // 底板保持暗：白底版靠白色光圈把界面"照亮"，反差更像开灯（想让底板也一起变白就把 0 换成 theme === 'light' ? ease(R / .6) : 0）
      if (tr > 0) { const c = [lerp(20, 247, lit), lerp(22, 248, lit), lerp(28, 250, lit)].map(Math.round); cx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${tr})`; cx.fillRect(0, 0, W, H); }
      rootEl.classList.toggle('lit', lit > .5);
      // 3 小胖鱼的光：以它为中心往外衰减，稍微偏向她；她的脸亮，只是因为离得近
      const k = ease((T - 2.6) / 1.8), faceX = lerp(P.face0.x, P.face1.x, k) * W, faceY = lerp(P.face0.y, P.face1.y, k) * H;
      const bx = fp.x * d, by = (fp.y - 34 * fp.s * (w / 1920)) * d, onScene = 1 - tr * .5;
      if (G > 0) {
        cx.save(); cx.globalCompositeOperation = 'screen';
        glow(cx, lerp(bx, faceX, .3 * (1 - tr)), lerp(by, faceY, .3 * (1 - tr)), .5 * W, P.lightColor, .55 * P.light * G * onScene, FALL);
        glow(cx, bx, by, .06 * W, P.lightColor, .35 * G, FALL);
        cx.restore();
      }
      // 4 ON
      if (bright > 0 && tr < 1) {
        const a = bright * (1 - tr), ox = P.on.x * W, oy = P.on.y * H, fs = P.on.size * H;
        cx.save(); cx.globalCompositeOperation = 'screen'; glow(cx, ox, oy, fs * 1.6, P.on.glow, .28 * a); cx.restore();
        cx.save(); cx.globalAlpha = a; cx.font = `700 ${fs * (.9 + .1 * bright)}px ${P.font}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.shadowColor = `rgb(${P.on.glow})`; cx.shadowBlur = fs * .35; cx.fillStyle = P.on.color; cx.fillText('ON', ox, oy); cx.restore();
      }
      // 5 面板
      const t0 = P.transT + PANEL_IN;
      hold.classList.toggle('show', T >= t0 - .05);
      thinkEls.forEach((el, i) => el.classList.toggle('in', T >= t0 + i * ROW));
      const r0 = t0 + thinkEls.length * ROW;
      $('.run').classList.toggle('in', T >= r0); $('.t1').classList.toggle('in', T >= r0 + .07); $('.t2').classList.toggle('in', T >= r0 + .14);
      $('.knock').classList.toggle('in', T >= t0 + KNOCK); faceEl.classList.toggle('in', T >= t0 + KNOCK && !!faceEl.getAttribute('src'));
      // 6 照出界面：光圈从小胖鱼身上扩开，圈里的启动层变透明；圈的边缘画一道暖光（白底版偏白）
      const corner = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - fp.x, y - fp.y))), soft = .14 * w;
      const rr = ease(R / SPREAD) * (corner + soft);
      if (rr <= 0) { rootEl.style.maskImage = rootEl.style.webkitMaskImage = ''; rootEl.classList.remove('gone'); }
      else if (rr >= corner + soft * .999) { rootEl.classList.add('gone'); }
      else { const m = `radial-gradient(circle at ${fp.x.toFixed(1)}px ${(fp.y - 30 * fp.s * (w / 1920)).toFixed(1)}px, transparent ${Math.max(0, rr - soft).toFixed(1)}px, #000 ${rr.toFixed(1)}px)`; rootEl.style.maskImage = rootEl.style.webkitMaskImage = m; rootEl.classList.remove('gone'); }
      if (rr > 0) { const fade = 1 - ease((R - SPREAD * .7) / .6), col = theme === 'light' ? '255,246,228' : P.lightColor;
        fx.save(); fx.globalCompositeOperation = theme === 'light' ? 'source-over' : 'screen';
        glow(fx, bx, by, (rr + soft * .2) * d, col, .45 * fade, [[0, 0], [Math.max(0, (rr - soft) / (rr + soft * .2)), 0], [Math.min(.999, rr / (rr + soft * .2)), 1], [1, 0]]); fx.restore(); }
      // 7 小胖鱼：位置、大小、肚子光
      if (fish && home) safe(() => { fish.offset(fp.x - home.x, fp.y - home.y, fp.s); fish.glow(G); });
    }

    // 小胖鱼：出场、说话只在播放经过时间点时触发
    function events() {
      const ev = [[P.pingT, () => { fish.rest(); later(() => safe(() => fish.anim('swell puff')), 260); }],
        [P.onT, () => fish.anim('plop')],
        [P.transT, () => { fish.rest(); fish.anim('drift'); }],
        [revealT() + .2, () => fish.setTheme(theme)]];
      if (P.secondPing) ev.push([P.replyT - .7, () => fish.anim('swell puff')]);
      ev.push([P.replyT, () => fish.say('nightBack', { line: pickW(P.secondPing ? URGE : REPLY) })]);
      if (P.handoffLine) ev.push([revealT() + .9, () => safe(() => {
        if (handoffSaid) return; handoffSaid = true;
        const line = Math.random() < .6 ? (HELLO_BY_GROUP[groupIndex] || HELLO_BY_GROUP[0]) : pickWeighted(HELLO);
        fish.say('back', { line });
      })]);
      return ev;
    }
    function fishState(T) {   // 拖时间线时：只摆到静止状态
      if (!fish) return; clearT(); if (T < total()) mount();
      safe(() => { fish.setTheme(T >= revealT() + .2 ? theme : 'dark'); if (T < P.pingT) fish.hide({ instant: true }); else fish.rest({ instant: true }); });
    }

    function tick(now) {
      raf = 0; const dt = last ? Math.min((now - last) / 1000, .1) : 0; last = now;
      if (!playing) return;
      if (t < D - .05 && !vid.paused && !vid.ended) t = vid.currentTime; else t += dt;
      // 0.61.1：照出界面（revealT）一开始就让壁纸切空场，不能等 onEnd——否则用户会先看到待机角色再看到它消失。
      if (prevT < revealT() && t >= revealT() && typeof opt.onReveal === 'function') safe(opt.onReveal);
      if (fish && home) for (const [at, f] of events()) if (prevT < at && t >= at) safe(f);
      prevT = t;
      if (t >= total()) { finish(); return; }
      render(); raf = requestAnimationFrame(tick);
    }
    function finish() {
      playing = false; vid.pause(); clearT(); t = prevT = total(); render(); unmount();
      if (!done) { done = true; opt.onEnd && opt.onEnd(); }
    }

    const api = {
      play() {
        if (t >= total()) api.seek(0);
        if (t < .05) { done = false; handoffSaid = false; newGroup(); mount(); safe(() => fish && fish.hide({ instant: true })); }
        playing = true; last = 0;
        if (t < D - .05) { vid.currentTime = t; const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
        if (!raf) raf = requestAnimationFrame(tick); return api;
      },
      pause() { playing = false; vid.pause(); return api; },
      seek(x) {
        t = prevT = clamp(+x || 0, 0, total());
        try { vid.currentTime = Math.min(t, Math.max(0, D - .04)); } catch (e) { /* 还没加载好 */ }
        if (playing && t < D - .05) { const p = vid.play(); if (p && p.catch) p.catch(() => {}); } else vid.pause();
        if (t < .05) done = false;
        fishState(t); render(); if (t >= total()) unmount(); return api;
      },
      skip() { if (fish && home && t < revealT()) safe(() => { fish.rest({ instant: true }); }); finish(); return api; },
      setTheme(v) { theme = v === 'light' ? 'light' : 'dark'; render(); return api; },
      setParams(p) { P = merge(P, p || {}); render(); return api; },
      setGroup(i) { opt.group = i; newGroup(); render(); return api; },
      render() { render(); return api; },
      get time() { return t; }, get total() { return total(); }, get duration() { return D; },
      get params() { return JSON.parse(JSON.stringify(P)); },
      get marks() { return { ping: P.pingT, on: P.onT, reply: P.replyT, trans: P.transT, reveal: revealT(), end: total(), video: D }; },
      destroy() { playing = false; cancelAnimationFrame(raf); clearT(); unmount(); ro.disconnect(); if (fitTimer) { clearInterval(fitTimer); fitTimer = 0; } try { window.removeEventListener('resize', fitHold); } catch (e) { /* ignore */ } vid.pause(); vid.removeAttribute('src'); host.remove(); },
    };
    size();
    return api;
  }
  createPillowStartup.DEFAULTS = DEF;
  createPillowStartup.GROUPS = GROUPS;
      return createPillowStartup;
    })();

    // ── 串台启动动画 crosstalk.js（用户提供；原样内嵌）──
    const Crosstalk = (function () {
      const module = { exports: {} };
/* 串台 · 稀有启动动画 crosstalk
 * 打开软件时，鱼缸里坐着的不是大肥鱼，是来串门的客串角色。
 * 流程：雪花一闪 + CH 03 → 客串片子 → 雪花一闪 + CH 01 → 启动层透明，交给界面（你的进场动画）→ 余韵（小胖鱼台词 + 玻璃上的字）。
 * 不能跳过：播放期间点击，小胖鱼会冒一句"这次不能跳哦～"。
 * 无依赖、无网络请求，样式在 Shadow DOM 里。启动层要盖在界面上面。
 *
 *   // 1. 启动时先问规则：要不要串台、串哪一集（null = 不串，照常播本该播的那一档）
 *   const pick = Crosstalk.shouldPlay({ launches: 第几次启动 });
 *   if (pick) {
 *     const ct = Crosstalk.create({
 *       parent: 启动层容器（铺满，16:9）,
 *       episode: pick.episode,                 // 或者直接写 'qunzhu'
 *       src: { qunzhu: 'crosstalk/qunzhu.mp4' }, // 每集的片子
 *       fish: 界面里那条真的小胖鱼（fat-fish-bubble v3.1，用来回应点击；不传就只是点了没反应）,
 *       onEnd: (info) => { 收掉启动层；播你的进场动画 },
 *       onAftermath: (info) => { 进场演完后：fish.say(..., { line: info.line })；哈气写字写 info.fog（不镜像） },
 *       afterDelay: 2600,                      // 交接后多久调 onAftermath（毫秒），按你进场动画的长度调
 *     });
 *     ct.play();
 *   }
 *
 * 以后加客串：在 EPISODES 里加一项（频道号、玻璃上的字、余韵台词），再给 src 加一条片子就行。 */
(function (root) {
  'use strict';

  // 客串角色。weight = 抽中的权重；fog = 留在玻璃上的字（null = 不留）；after = 余韵台词（小胖鱼替大肥鱼说，每列最多 7 字）
  const EPISODES = {
    qunzhu: {
      id: 'qunzhu', name: '群主', channel: '03', label: '群主插播', status: '占用：大肥鱼的鱼缸', weak: true, weight: 1,
      ph: '#d8ffe6', gl: 'rgba(110,255,165,.6)',   // 频道色 = 角色色：小绿龙的绿
      fog: '从前有一条大肥鱼，她每天',   // GPT-3 是补全模型，只会续写，写一半就被拖走了
      after: [{ r: '刚才那是群主……', l: '别说出去', gap: 500 }, { t: '……掌机被顺走了' }, { t: '存档是本鱼的！' }],
    },
  };
  const HOME = { channel: '01', label: '大肥鱼', status: '信号恢复', weak: false, ph: '#dbe8ff', gl: 'rgba(96,150,255,.68)' };   // 大肥鱼的蓝
  // 播放期间被点击：一次比一次急
  const NOSKIP = [{ t: '这次不能跳哦～' }, { r: '嘘——', l: '在看戏呢', gap: 400 }, { t: '再点也没用！' }, { r: '……好吧，', l: '快演完了', gap: 500 }];

  // 触发规则：p = 平时概率；minLaunches = 前几次启动不出现；cooldownDays = 两次之间至少隔几天；boost = 特殊日子的概率（不受冷却限制，但一天最多一次）
  const RULE = { p: .01, minLaunches: 5, cooldownDays: 7, boost: { '01-04': .25, '04-01': .25 }, pity: { start: 30, step: .01, cap: .25 }, key: 'fish-crosstalk:v1' };
  const BOOST_NOTE = { '01-04': '群主退休纪念日（2024-01-04 旧 GPT-3 停用）', '04-01': '愚人节' };

  const SNOW_IN = .45, SNOW_OUT = .6, OSD_HOLD = 1.6;

  const CSS = `
  :host{all:initial;position:absolute;inset:0;display:block}
  .root{position:absolute;inset:0;overflow:hidden;background:#05070d;container-type:size;cursor:default}
  .root.clear{background:transparent;pointer-events:none}
  video,canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  video{object-fit:cover}
  canvas{pointer-events:none}
  .root.gl video,.root.gl .flat{opacity:0}.root:not(.gl) .crt{display:none}   /* 有 WebGL：视频只当贴图，画面全由老电视着色器画 */
  /* 屏显：七段数码管 + 信号格，磷光绿，带扫描线；出场像 CRT 开机，退场缩成一条线 */
  .osd{--ph:#d8ffe6;--gl:rgba(110,255,165,.6);position:absolute;left:3.6cqw;top:4.6cqh;color:var(--ph);pointer-events:none;opacity:0;transform-origin:0 50%;
    font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif;filter:drop-shadow(0 0 .35cqw var(--gl)) drop-shadow(0 0 .5cqw rgba(0,0,0,.85)) drop-shadow(0 .12cqw .08cqw rgba(0,0,0,.8));   /* 磷光辉光，外面再包一圈贴着字形的暗晕，压在亮画面上也看得清 */
    -webkit-mask-image:repeating-linear-gradient(#000 0 2px,rgba(0,0,0,.62) 2px 3px);mask-image:repeating-linear-gradient(#000 0 2px,rgba(0,0,0,.62) 2px 3px)}
  .osd.on{animation:crtIn .32s cubic-bezier(.2,.9,.3,1) forwards}
  .osd.off{animation:crtOut .26s ease-in forwards}
  @keyframes crtIn{0%{opacity:1;transform:scale(.25,.04);filter:brightness(3) drop-shadow(0 0 .6cqw var(--gl))}45%{opacity:1;transform:scale(1.04,.06)}100%{opacity:1;transform:none}}
  @keyframes crtOut{0%{opacity:1;transform:none}55%{opacity:1;transform:scale(1.02,.05);filter:brightness(2.4)}100%{opacity:0;transform:scale(.2,.02)}}
  .osd .r1{display:flex;align-items:center;gap:1.1cqw}
  .osd .tag{font:800 1.05cqw/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.18em;padding:.42cqw .5cqw .42cqw .68cqw;border:.14cqw solid currentColor;border-radius:.4cqw}
  .osd .dg{position:relative;height:4.6cqw;width:auto;overflow:visible}
  .osd .dg svg{display:block;height:4.6cqw;width:auto;overflow:visible}
  .osd .dg .ab{position:absolute;inset:0;opacity:0}
  .osd.on .dg .ab.rd{animation:abR .34s steps(2) .08s}.osd.on .dg .ab.cy{animation:abC .34s steps(2) .08s}
  @keyframes abR{0%,100%{opacity:0}20%{opacity:.75;transform:translate(-.35cqw,.1cqw)}60%{opacity:.5;transform:translate(.2cqw,0)}}
  @keyframes abC{0%,100%{opacity:0}20%{opacity:.75;transform:translate(.35cqw,-.1cqw)}60%{opacity:.5;transform:translate(-.2cqw,0)}}
  .osd .bars{display:flex;align-items:flex-end;gap:.28cqw;height:2.4cqw;margin-left:.3cqw}
  .osd .bars i{width:.42cqw;background:currentColor;border-radius:.08cqw;opacity:.12}
  .osd .bars i:nth-child(1){height:20%}.osd .bars i:nth-child(2){height:40%}.osd .bars i:nth-child(3){height:60%}.osd .bars i:nth-child(4){height:80%}.osd .bars i:nth-child(5){height:100%}
  .osd.on .bars i{animation:barOn .01s forwards}
  .osd.on .bars i:nth-child(1){animation-delay:.22s}.osd.on .bars i:nth-child(2){animation-delay:.3s}.osd.on .bars i:nth-child(3){animation-delay:.38s}.osd.on .bars i:nth-child(4){animation-delay:.46s}.osd.on .bars i:nth-child(5){animation-delay:.54s}
  @keyframes barOn{to{opacity:1}}
  .osd.weak.on .bars i:nth-child(4){animation:barOn .01s .46s forwards,weak 1.1s steps(1) .7s infinite}.osd.weak.on .bars i:nth-child(5){animation:barOn .01s .54s forwards,weak .7s steps(1) .62s infinite}
  @keyframes weak{0%{opacity:1}35%{opacity:.12}55%{opacity:1}80%{opacity:.12}}
  .osd .r2{display:flex;align-items:center;gap:.7cqw;margin-top:.75cqw;white-space:nowrap}
  .osd .lb{font-weight:700;font-size:1.22cqw;letter-spacing:.32em}
  .osd .sep{width:1.6cqw;height:.12cqw;background:currentColor;opacity:.6}
  .osd .st{font:600 .92cqw/1 ui-monospace,Menlo,Consolas,"PingFang SC",monospace;letter-spacing:.12em;opacity:.78}
  @media (prefers-reduced-motion:reduce){.osd.on{animation:none;opacity:1}.osd.off{animation:none;opacity:0}.osd .dg .ab{display:none}.osd.weak.on .bars i{animation:barOn .01s forwards}}
  .fl{position:absolute;inset:0;pointer-events:none;overflow:visible}`;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = (n) => String(n).padStart(2, '0');
  const md = (d) => pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dayKey = (d) => d.getFullYear() + '-' + md(d);
  const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
  const has = (o, ...m) => !!o && m.every((k) => typeof o[k] === 'function');

  // ── 触发规则 ─────────────────────────────────────────────
  function load(store, key) { return safe(() => JSON.parse(store.getItem(key) || 'null')) || {}; }
  function save(store, key, v) { safe(() => store.setItem(key, JSON.stringify(v))); }
  function pickEpisode(pool) {
    const list = Object.values(pool).filter((e) => e.weight > 0); let r = Math.random() * list.reduce((a, e) => a + e.weight, 0);
    for (const e of list) if ((r -= e.weight) < 0) return e; return list[0];
  }
  // 这一次启动串台的概率（不掷骰子），以及原因
  function chance(o) {
    o = o || {}; const rule = Object.assign({}, RULE, o.rule), now = o.now || new Date(), store = o.store === undefined ? safe(() => root.localStorage) : o.store;
    const st = store ? load(store, rule.key) : {}, last = o.last !== undefined ? o.last : st.last, k = md(now);
    if ((o.launches || 0) < rule.minLaunches) return { p: 0, why: `前 ${rule.minLaunches} 次启动不出现（现在第 ${o.launches || 0} 次）` };
    // 保底：还没遇见过时，从第 30 次启动起每次多 1%，最多 25%；遇见过（st.n > 0）恢复基础概率
    const pity = rule.pity ? (Number(st.n) > 0 ? rule.p : (o.launches >= rule.pity.start ? Math.min(rule.pity.cap, rule.p + (o.launches - rule.pity.start + 1) * rule.pity.step) : rule.p)) : rule.p;
    if (rule.boost[k] != null) {
      if (last && dayKey(new Date(last)) === dayKey(now)) return { p: 0, why: '今天已经串过一次了' };
      return { p: Math.max(rule.boost[k], pity), why: '特殊日子：' + (BOOST_NOTE[k] || k) };
    }
    if (last && now - last < rule.cooldownDays * 864e5) return { p: 0, why: `距离上次不到 ${rule.cooldownDays} 天` };
    return { p: pity, why: pity > rule.p ? '平时（保底）' : '平时' };
  }
  // 掷骰子：返回 { episode, p } 或 null。真正开播时 create().play() 会记下这次
  function shouldPlay(o) {
    o = o || {}; if (o.force) return { episode: typeof o.force === 'string' ? EPISODES[o.force] : pickEpisode(o.episodes || EPISODES), p: 1 };
    const c = chance(o); return Math.random() < c.p ? { episode: pickEpisode(o.episodes || EPISODES), p: c.p } : null;
  }

  // ── 播放 ─────────────────────────────────────────────────
  function create(opt) {
    opt = Object.assign({ parent: document.body, episode: 'qunzhu', src: {}, fish: null, onEnd: null, onAftermath: null, afterDelay: 2600, store: undefined, record: true }, opt);
    const ep = typeof opt.episode === 'string' ? EPISODES[opt.episode] : opt.episode;
    if (!ep) throw new Error('crosstalk: 没有这一集 ' + opt.episode);
    const store = opt.store === undefined ? safe(() => root.localStorage) : opt.store;
    const host = document.createElement('div'), sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="root"><video muted playsinline preload="auto"></video><canvas class="crt"></canvas><canvas class="flat"></canvas>
      <div class="osd" aria-hidden="true"><div class="r1"><span class="tag">CH</span><span class="dg"></span><span class="bars"><i></i><i></i><i></i><i></i><i></i></span></div>
      <div class="r2"><span class="lb"></span><span class="sep"></span><span class="st"></span></div></div><div class="fl"></div></div>`;
    opt.parent.appendChild(host);
    const $ = (s) => sh.querySelector(s), rootEl = $('.root'), vid = $('video'), crt = $('.crt'), cv = $('.flat'), cx = cv.getContext('2d'), osd = $('.osd'), fl = $('.fl');
    const srcUrl = typeof opt.src === 'string' ? opt.src : (opt.src || {})[ep.id];
    if (opt.crossOrigin) vid.crossOrigin = opt.crossOrigin;   // 视频和页面不同源时：给 'anonymous'，服务器要带 CORS 头，否则着色器拿不到画面
    if (srcUrl) vid.src = srcUrl;
    const RM = safe(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    const fish = has(opt.fish, 'mount', 'unmount', 'say') ? opt.fish : null;
    let phase = 'idle', t0 = 0, raf = 0, outAt = 0, clicks = 0, lastClick = 0, home = null, done = false, timers = [];
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    const info = () => ({ episode: ep.id, name: ep.name, fog: ep.fog, line: ep.after[Math.floor(Math.random() * ep.after.length)] });

    // ── 老电视：WebGL 着色器做凸透、圆角、扫描线、荧光栅格、暗角、边缘色差；雪花也画在同一个着色器里，跟画面一起鼓起来 ──
    const snow = document.createElement('canvas'); snow.width = 192; snow.height = 108; const sx = snow.getContext('2d'), img = sx.createImageData(192, 108);
    function noise() {   // 低分辨率雪花 + 几道横向撕裂
      const px = img.data; for (let i = 0; i < px.length; i += 4) { const v = Math.random() * 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
      sx.putImageData(img, 0, 0);
      for (let i = 0; i < 3; i++) { sx.globalAlpha = .25 + Math.random() * .4; sx.fillStyle = Math.random() < .5 ? '#fff' : '#000'; sx.fillRect(0, Math.random() * 108, 192, 1 + Math.random() * 4); }
      sx.globalAlpha = 1;
    }
    const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
    const FS = `precision mediump float;varying vec2 uv;uniform sampler2D v,n;uniform vec2 res,sc,jit;uniform float s,k,t,br,hv,va;
      void main(){
        // 插件改动（0.57.2）：彻底去掉几何畸变（凸透/桶形）——q 直接取 uv；保留扫描线/色差/暗角；去掉圆角/四边遮罩，四角不留黑边。
        float sa=res.x/max(1.,res.y);vec2 fit=vec2(min(1.,sa/va),min(1.,va/sa));
        vec2 c=uv*2.-1.;float r2=dot(c,c);vec2 q=c*.5+.5;
        q=(q-.5)/sc+.5;
        q=clamp((q-.5)*fit+.5,0.,1.);
        float m=1.;   // 不切圆角、不遮四角
        vec2 qv=q+jit,d=(qv-.5)*.006*s;vec3 col;
        col.r=texture2D(v,qv+d).r;col.g=texture2D(v,qv).g;col.b=texture2D(v,qv-d).b;
        col*=hv;col=mix(col,texture2D(n,q).rgb,k);
        float scan=.5+.5*sin(q.y*320.*3.14159);col*=mix(1.,.8+.2*scan,s);
        float g=.93+.07*sin(q.x*res.x*2.0944);col*=mix(1.,g,s*.55);
        col*=mix(1.,1.-.30*r2,s);
        col*=(1.+.018*s*sin(t*52.))*br;col+=vec3(max(br-1.,0.)*.25);
        gl_FragColor=vec4(col*m,1.);
      }`;   // 依次：凸透 / 开机缩放 / 圆角 / 色差 / 雪花 / 扫描线 / 荧光栅格 / 暗角 / 闪烁与开机亮度
    let gl = null, texV = null, texN = null; const U = {};
    function initGL() {
      gl = safe(() => crt.getContext('webgl', { antialias: false, premultipliedAlpha: false })); if (!gl) return false;
      const mk = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
      const vs = mk(gl.VERTEX_SHADER, VS), fs = mk(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return false;
      const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tex = (unit, filter) => { const o = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, o);
        for (const [pn, pv] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter]]) gl.texParameteri(gl.TEXTURE_2D, pn, pv);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); return o; };
      texV = tex(0, gl.LINEAR); texN = tex(1, gl.NEAREST);
      for (const k of ['v', 'n', 'res', 'sc', 'jit', 's', 'k', 't', 'br', 'hv', 'va']) U[k] = gl.getUniformLocation(pr, k);
      gl.uniform1i(U.v, 0); gl.uniform1i(U.n, 1); return true;
    }
    let useGL = opt.crt !== false && initGL(), why = opt.crt === false ? 'crt:false' : useGL ? '' : '这个环境不支持 WebGL';
    if (!useGL && opt.crt !== false) console.warn('[crosstalk] 老电视效果关闭：' + why);   // 不支持 WebGL 就退回平面版
    if (useGL) rootEl.classList.add('gl');
    function size() {
      const r = rootEl.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), w = Math.min(r.width * d, 2560);
      crt.width = Math.max(1, Math.round(w)); crt.height = Math.max(1, Math.round(w * r.height / Math.max(1, r.width)));
      cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d)); if (gl) gl.viewport(0, 0, crt.width, crt.height);
    }
    const ro = new ResizeObserver(size); ro.observe(rootEl); size();
    // 一帧：k = 雪花多少；s = 老电视效果多强（切回大肥鱼时退到 0）；sc / br = 开机的缩放和亮度；a = 画布不透明度
    function frame(f, now) {
      const jit = f.k > 0 && !RM ? [(Math.random() - .5) * .012 * f.k, (Math.random() - .5) * .008 * f.k] : [0, 0];
      if (!useGL) { drawSnow2D(f.k, jit); return; }
      if (f.k > 0) noise();
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texN); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snow);
      const hv = vid.readyState >= 2 && vid.style.visibility !== 'hidden' ? 1 : 0;
      if (hv) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texV);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid); }
        catch (e) { useGL = false; why = '视频跨源，着色器读不到画面（同源放视频，或 crossOrigin:\'anonymous\' + 服务器 CORS 头）'; console.warn('[crosstalk] 老电视效果关闭：' + why, e); rootEl.classList.remove('gl'); crt.style.opacity = 0; drawSnow2D(f.k, jit); return; }   // 跨源视频读不到（file:// 或没 CORS）：退回平面版，不黑屏
      }
      gl.uniform2f(U.res, crt.width, crt.height); gl.uniform2f(U.sc, f.sc[0], f.sc[1]); gl.uniform2f(U.jit, jit[0], jit[1]);
      gl.uniform1f(U.va, vid.videoWidth && vid.videoHeight ? vid.videoWidth / vid.videoHeight : 16 / 9);
      gl.uniform1f(U.s, RM ? f.s * .6 : f.s); gl.uniform1f(U.k, f.k); gl.uniform1f(U.t, RM ? 0 : now / 1000); gl.uniform1f(U.br, f.br); gl.uniform1f(U.hv, hv);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); crt.style.opacity = f.a;
    }
    function drawSnow2D(k, jit) {   // 平面版（没有 WebGL 时）
      const W = cv.width, H = cv.height; cx.clearRect(0, 0, W, H); vid.style.transform = k > 0 ? `translate(${(jit[0] * W).toFixed(1)}px,${(jit[1] * H).toFixed(1)}px)` : ''; if (k <= 0) return;
      if (RM) { cx.fillStyle = `rgba(5,7,13,${k})`; cx.fillRect(0, 0, W, H); return; }
      noise(); cx.save(); cx.globalAlpha = k; cx.imageSmoothingEnabled = false; cx.drawImage(snow, 0, 0, W, H);
      cx.globalAlpha = k * .35; cx.fillStyle = '#000'; for (let y = 0; y < H; y += 4) cx.fillRect(0, y, W, 1.5); cx.restore();
    }
    // 七段数码管：没亮的段留一层淡淡的残影（真实 LCD 就是这样）
    const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
    const H = (x1, x2, y, t) => `${x1 + t / 2},${y - t / 2} ${x2 - t / 2},${y - t / 2} ${x2},${y} ${x2 - t / 2},${y + t / 2} ${x1 + t / 2},${y + t / 2} ${x1},${y}`;
    const V = (x, y1, y2, t) => `${x},${y1} ${x + t / 2},${y1 + t / 2} ${x + t / 2},${y2 - t / 2} ${x},${y2} ${x - t / 2},${y2 - t / 2} ${x - t / 2},${y1 + t / 2}`;
    function digit(n, ox, fill) {
      const t = 11, g = 3, L = 6 + ox, R = 54 + ox, P = { a: H(L + g, R - g, 6, t), g: H(L + g, R - g, 50, t), d: H(L + g, R - g, 94, t), f: V(L, 6 + g, 50 - g, t), b: V(R, 6 + g, 50 - g, t), e: V(L, 50 + g, 94 - g, t), c: V(R, 50 + g, 94 - g, t) };
      const on = SEG[n] || '';
      return Object.keys(P).map((k) => `<polygon points="${P[k]}" fill="${fill}" opacity="${on.includes(k) ? 1 : .08}"/>`).join('');
    }
    function digits(str, fill) { return `<svg viewBox="-4 0 136 100"><g transform="skewX(-7)">${[...str].map((c, i) => digit(+c, i * 68, fill)).join('')}</g></svg>`; }
    function showOsd(o, ms) {
      const n = String(o.channel).replace(/\D/g, '').padStart(2, '0').slice(-2);
      $('.dg').innerHTML = `<span class="ab rd">${digits(n, '#ff4d6a')}</span><span class="ab cy">${digits(n, '#38e1ff')}</span>${digits(n, 'currentColor')}`;
      $('.lb').textContent = o.label || ''; $('.st').textContent = o.status || '';
      if (o.ph) osd.style.setProperty('--ph', o.ph); if (o.gl) osd.style.setProperty('--gl', o.gl);
      osd.classList.toggle('weak', !!o.weak); osd.classList.remove('on', 'off'); void osd.offsetWidth; osd.classList.add('on');
      later(() => { osd.classList.remove('on'); osd.classList.add('off'); }, ms);
    }

    const P1 = .1, P2 = .24;   // 开机：0–P1 一条亮线横向拉开，P1–P2 上下展开
    function tick(now) {
      raf = 0; const t = (now - t0) / 1000, f = { k: 0, s: 1, sc: [1, 1], br: 1, a: 1 };
      if (phase === 'in') {
        f.sc = [t < P1 ? Math.max(.02, t / P1) : 1, t < P1 ? .012 : Math.min(1, .012 + (t - P1) / (P2 - P1))];
        f.br = t < P2 ? 2.6 - 1.6 * clamp((t - P1) / (P2 - P1), 0, 1) : 1;
        const s0 = P2 + SNOW_IN * .3; f.k = t < s0 ? 1 : 1 - clamp((t - s0) / (SNOW_IN * .7), 0, 1);
        if (t >= s0 + SNOW_IN * .7) phase = 'video';
      } else if (phase === 'video') { if (vid.ended || (vid.duration && vid.currentTime >= vid.duration - .03)) startOut(now); }
      else if (phase === 'out') {
        const u = (now - outAt) / 1000, rise = SNOW_OUT * .3, rest = clamp((u - rise) / (SNOW_OUT - rise), 0, 1);
        if (u < rise) f.k = u / rise;
        else { if (!rootEl.classList.contains('clear')) handoff(); f.k = 1 - rest; f.s = 1 - rest; f.a = 1 - rest; }   // 信号恢复：雪花退、老电视效果退，画面变平
        if (u >= SNOW_OUT) { f.k = 0; f.a = 0; frame(f, now); phase = 'done'; return; }
      }
      frame(f, now);
      if (phase !== 'done' && phase !== 'idle') raf = requestAnimationFrame(tick);
    }
    function startOut(now) { phase = 'out'; outAt = now; showOsd(HOME, 1500); }
    // 雪花最满的那一帧：启动层变透明、还回小胖鱼、交给界面
    function handoff() {
      rootEl.classList.add('clear'); vid.pause(); vid.style.visibility = 'hidden';
      if (fish && home) { safe(() => { fish.unmount(); fish.rest({ instant: true }); }); home = null; }   // 回到界面里平时趴着的位置
      if (!done) { done = true; const i = info(); opt.onEnd && safe(() => opt.onEnd(i)); if (opt.onAftermath) later(() => safe(() => opt.onAftermath(i)), opt.afterDelay); }
    }
    // 不能跳过：点一下，小胖鱼冒一句
    rootEl.addEventListener('pointerdown', (e) => {
      if (phase !== 'in' && phase !== 'video') return; e.preventDefault(); e.stopPropagation();
      const now = performance.now(); if (now - lastClick < 1200) return; lastClick = now;
      if (!fish || !home) return; const L = NOSKIP[Math.min(clicks, NOSKIP.length - 1)]; clicks++;
      safe(() => fish.say('caught', { line: L }));   // 借"偷吃被抓"的心虚眼神
    });

    const api = {
      play() {
        if (phase !== 'idle') return api;
        if (opt.record && store) { const st = load(store, RULE.key); st.last = Date.now(); st.n = (st.n || 0) + 1; st.lastEp = ep.id; save(store, RULE.key, st); }
        if (fish) { safe(() => { home = fish.mount(fl); fish.hide({ instant: true }); }); }
        phase = 'in'; t0 = performance.now(); showOsd(ep, OSD_HOLD * 1000);
        later(() => { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }, (P2 + SNOW_IN * .3) * 1000 - 60);
        raf = requestAnimationFrame(tick); return api;
      },
      get phase() { return phase; }, get renderer() { return useGL ? 'crt' : 'flat'; }, get why() { return why; }, get episode() { return ep; }, get time() { return vid.currentTime; },
      destroy() { cancelAnimationFrame(raf); timers.forEach(clearTimeout); ro.disconnect(); if (fish && home) safe(() => fish.unmount()); vid.pause(); vid.removeAttribute('src'); host.remove(); },
    };
    vid.addEventListener('error', () => { if (phase === 'video' || phase === 'in') startOut(performance.now()); });   // 片子坏了就直接交接，不卡在黑屏
    return api;
  }

  root.Crosstalk = { create, shouldPlay, chance, EPISODES, RULE, NOSKIP, HOME };
  if (typeof module === 'object' && module.exports) module.exports = root.Crosstalk;
})(typeof window === 'object' ? window : globalThis);

      return (typeof window === 'object' ? window : globalThis).Crosstalk;
    })();

    const HOUR_MS = 60 * 60 * 1000;
    const MIN_GAP_MS = 3 * 60 * 1000;      // 3 分钟内刷新不重播
    // 开屏文件可用性预检：素材包没下载时直接跳过，避免 V5 黑屏 10 秒、也避免白白消耗小绿龙保底/冷却。
    const SPLASH_AVAIL = {};
    let splashProbe = null, splashProbeAt = 0;
    function probeSplashFiles(force = false) {
      if (splashProbe && !force && Date.now() - splashProbeAt < 15000) return splashProbe;
      splashProbeAt = Date.now();
      const checks = {
        v1: '/api/splash/video?v=v1', a: '/api/splash/video?v=a', b: '/api/splash/video?v=b',
        knock: '/api/splash/video?v=knock', knock4: '/api/splash/video?v=knock4', pillow: '/api/splash/video?v=pillow',
        poster: '/api/splash/poster', crosstalk: '/api/splash/video?v=crosstalk',
      };
      splashProbe = (async () => {
        await Promise.all(Object.entries(checks).map(async ([k, url]) => {
          try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); SPLASH_AVAIL[k] = !!r.ok; }
          catch { SPLASH_AVAIL[k] = false; }
        }));
        return SPLASH_AVAIL;
      })();
      return splashProbe;
    }
    const PILLOW_OVERLAY_ID = 'dsh-splash-pillow';
    const PILLOW_NIGHT_START = 23;   // 深夜版自动触发：23:00–05:00；只作为 V1 档的夜间变体，五五开
    const PILLOW_NIGHT_END = 5;
    const PILLOW_FACES = {};
    for (const f of ['cat', 'wink', 'talk', 'half', 'happy', 'cheer', 'sulk', 'doubt', 'joy', 'heart']) PILLOW_FACES[f] = `/api/wallpaper/asset/idle-crawler/notify_${f}.png`;
    const CROSSTALK_OVERLAY_ID = 'dsh-splash-crosstalk';
    const CROSSTALK_LAUNCH_KEY = 'dsh-splash:launches';
    function crosstalkLaunches() { try { return Math.max(0, Number(localStorage.getItem(CROSSTALK_LAUNCH_KEY)) || 0); } catch { return 0; } }
    function bumpCrosstalkLaunches(freshBoot) {
      try {
        const n = crosstalkLaunches() + (freshBoot ? 1 : 0);
        if (freshBoot) localStorage.setItem(CROSSTALK_LAUNCH_KEY, String(n));
        return n;
      } catch { return crosstalkLaunches(); }
    }
    /** 现在是不是「深夜版」时段（23:00–05:00） */
    function isNightStart(d) {
      try { const h = (d || new Date()).getHours(); return h >= PILLOW_NIGHT_START || h < PILLOW_NIGHT_END; } catch { return false; }
    }

    /** 上次播开屏的时间戳。旧版存的是日期字符串，一律当"很久以前"。 */
    function lastShownAt() {
      const raw = lsGet(STORE_LAST);
      const n = Number(raw);
      return Number.isFinite(n) && n > 1e12 ? n : 0;
    }

    /** 1 = 叫醒屏幕（太久没开）；3 = 敲玻璃（日常）；0 = 这次不播 */
    // 「离开多久」= 距最后一次真实操作多久，而不是距上次开屏多久。
    // 旧算法（距上次开屏）有两个错：连续用 5 小时后重启会误放 v1 叫醒；
    // 开屏播完一直挂着、人出门 3 小时，回来反而落进不对的档位。
    const ACTIVE_KEY = 'dsh-aquarium:last-active';
    let lastActiveWrite = 0;

    /** 记一次活动。30 秒节流——崩溃最多差半分钟，开销可忽略。 */
    function stampActive(force) {
      const t = Date.now();
      if (!force && t - lastActiveWrite < 30000) return;
      lastActiveWrite = t;
      try { lsSet(ACTIVE_KEY, String(t)); } catch { /* 存不了就算了 */ }
    }

    /** 最后一次操作的时间；没有记录（首次安装 / 清过数据）= 很久没来 */
    function lastActiveAt() {
      const n = Number(lsGet(ACTIVE_KEY));
      return Number.isFinite(n) && n > 1e12 ? n : 0;
    }

    function pickVersion() {
      // 判据是「距最后一次真实操作」多久，不是「距上次开屏」多久（见 lastActiveAt 注释）
      const away = Date.now() - lastActiveAt();
      if (away < MIN_GAP_MS) return 0;          // 3 分钟内：刚走开，不播
      if (away > HOUR_MS) return 1;             // 超过 1 小时：叫醒版
      if (away > 15 * 60 * 1000) return 2;      // 15–60 分钟：偷吃被抓
      return 3;                                 // 3–15 分钟：敲玻璃（V3/V4 随机）
    }
    /** 敲玻璃档内部随机：V3 一次敲击 / V4 三下敲击 */
    function randomKnockVersion() { return Math.random() < 0.5 ? 3 : 4; }

    // 真实输入才刷新时间戳（切回窗口不算——那正是"我离开了多久"要量的东西）
    try {
      for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
        window.addEventListener(type, () => stampActive(false), { capture: true, passive: true });
      }
      // ⚠️ 不要在这里给 pagehide / visibilitychange 打时间戳。
      // 刷新、关窗口、切到 DevTools 都会触发它们，等于把时间戳写成"刚刚"，
      // 下次启动 away 只有几秒 → 开屏永远不播。只认真实输入才符合"你离开了多久"。
    } catch { /* ignore */ }

    // 开屏诊断钩子：直接看这次启动会播哪一版、为什么
    try {
      window.__dshSplash = {
        pick: () => pickVersion(),
        lastActive: () => lastActiveAt(),
        lastShown: () => lastShownAt(),
        awayMs: () => Date.now() - lastActiveAt(),
        gapMs: () => MIN_GAP_MS,
        hourMs: () => HOUR_MS,
        playing: () => playing,
        boot: () => bootTrace,
        storage: () => ({ active: lsGet(ACTIVE_KEY), shown: lsGet(STORE_LAST) }),
        // replay(1|2|3|4|5)：直接播指定版本；不传就按当前判定。5 = 枕头深夜版
        replay: (v) => { const k = v == null ? pickVersion() : v; runSplash(k); return k; },
        // 敲玻璃档内部会随机取 V3 或 V4；想单独确认就 replay(3) / replay(4)
        pickKnock: () => randomKnockVersion(),
        previewPillow: () => playSplashPillow({ force: true }),
        previewCrosstalk: () => playSplashCrosstalk({ force: true, preview: true, episode: 'qunzhu' }),
        launches: () => crosstalkLaunches(),
        crosstalkChance: () => { try { return Crosstalk && Crosstalk.chance ? Crosstalk.chance({ launches: crosstalkLaunches() }) : null; } catch { return null; } },
        randomOn: () => isRandomBoot(),
        pickRandom: () => 1 + Math.floor(Math.random() * (isNightStart() ? 5 : 4)),
        night: () => isNightStart(),
        // 清掉活动时间戳（等价于"很久没来"），下次启动就会播
        // 清两样：最后一次操作时间 + 上次播出时间。
        // 只清前者的话，距上次播出不足 3 分钟仍会被 playSplash 的重播闸挡住 → 什么都不播。
        clearActive: () => { try { localStorage.removeItem(ACTIVE_KEY); localStorage.removeItem(STORE_LAST); } catch { /* ignore */ } return true; },
        // 一次性强制下一版：forceNext(1|2|3|4|5)，重启后必播那一版，用完自清
        forceNext: (v) => { try { localStorage.setItem('dsh-aquarium:force-version', String(v)); localStorage.removeItem(STORE_LAST); } catch { /* ignore */ } return v; },
        // 假装上一次操作是 ms 毫秒之前，用来在不等待的情况下验证档位
        pretendAway: (ms) => { try { localStorage.setItem(ACTIVE_KEY, String(Date.now() - ms)); } catch { /* ignore */ } return pickVersion(); },
      };
    } catch { /* ignore */ }

    /** 版本号 → 播哪一版；没接上的版本回退到能播的那一版 */
    function runSplash(version, opts) {
      if (version === 5 && playSplashPillow(opts)) return true;
      if (version === 4 && playSplashV4(opts)) return true;
      if (version === 3 && playSplashV3(opts)) return true;
      if (version === 2 && playSplashV2(opts)) return true;
      return playSplash(opts);
    }
    let playing = false;
    let bootTrace = null;   // 上一次开机判定（诊断用）

    function playSplash({ force = false, onFinish } = {}) {
      if (playing) {
        // 自愈：上一次没收尾干净，playing 卡在 true 会把之后的开屏全挡掉。
        // 页面上没有任何开屏残留层 → 这个 true 是陈的。
        if (document.getElementById(OVERLAY_ID) || document.getElementById('dsh-splash-under')) return false;
        playing = false;
      }
      if (!force) {
        if (!isEnabled()) return false;
        if (Date.now() - lastShownAt() < MIN_GAP_MS) return false;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced && !force) return false;
      if (!document.body) return false;
      if (SPLASH_AVAIL.v1 === false) return false;

      playing = true;
      const layer = document.createElement('div');
      layer.id = OVERLAY_ID;
      layer.innerHTML = `
        <div class="s-stage"><video src="${VIDEO}" muted playsinline preload="auto"></video></div>
        <div class="s-rays"></div>
        <div class="s-ring"></div>
        <div class="s-dimple"></div>
        <div class="s-ui"></div>
        <div class="s-plane"></div>
        <div class="s-ruler"></div>
        <div class="s-plus" style="left:8vw;top:9.6vh">+</div>
        <div class="s-plus" style="right:8vw;top:9.6vh">+</div>
        <div class="s-brand">
          <div class="s-brand-row"><img class="s-whale" alt="" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAANkAAACgCAYAAACBk8l/AAAACXBIWXMAAAsTAAALEwEAmpwYAAAgAElEQVR42u1dCZgcVbWe7ukETSbTS3VVz0y67u0JUZ9Rn0tEEZfI8qGoz30DREVBRQ2iqLwHCA+eK+IaFgVEcUGRKA+iQNxYRFGCSAg7KAGiBEKCRIHJTHfFc27dW3W70j3TXV3Vdbv71vddJszSW91zzzn/+c9/hob0pa/orjT+p1Agy3ImuTRv0j/lLfoB/rOU/nj0pfqVkpaqr29odLRcKFj0ruLYkp1GqTJjwNd8kRzGf2dY30Z9qbBR03wzZvgabmJYKen3VNi87DXkLHqKMTa5s2CRKTC2HWBoO8Gb3QI/mq89mr6SDLFaMRTZqFJNHiedZJiYLZFJMKhHwbjAyKjDv9bQ0AyD7Ku9mb666a2aGcu8UbO8NFckr4HNenTeImfkTXIJbNRrwDPcCP++DVfBJOvhZ1fD1x8VivRY+N5e/PGS8hTMcOD1nGqUmBeb4QbG/s2+Bz/jv5vRW0BfcW7E4CmeLhTo08FgDiuY9PtgLHfAYiEWhly4Of1VabAm8fecAoZkpv2nUcN+vuxZupmLjYyMF/NW5e8FqyJ7Mc+T4cGgQ0V9xRkK+puL0ifliuUVOcs+BYzrz7AJq7IhiY0Ja0ZaVf49sap8iZ9PFzEPKk3+PZuluS57NHZwwHt5n+vF2OvaKS3P4LLmxHMSOAT0lSBC12xF8RyZuo20YkUGPM1LwEt9BTzWX7gXcrhROZKx1AJeYK7luEZaYY+VL9oXwpN1O2x0YXuLXN7EyLyQEcLg43XI2H/InAAU0m1uunYfJ9UoHMRQsFAkJ4Jx3eqFd65h1SQP1Y5RBQ2MbV54/D/AenFSgEd+fJxADvnPoOcKhozwO7ePj48v0Chj74EHw23cMNfLLFs2H8M2vOEUvg4tXbrb0NDyeW0+zjD3Guld6kRm+VDY9FeIE7yBYe3scAkPhgb2Gek1pLu8eXmoSA9s7sW8xcJiOHSOFCCP3sbq5jcN43nMRQxj4mlZi+wHIdmhgLodB+HTKki4fwz5wlq4yb+DDXkTbIi74Xv3wNdNsP4OP9sE/78Rvw8shQ3w79/D7/0yb9kXwvdWwaY4Ho0GIehFxYmn5vNLssHnLhQKo3mz/Ar4u28By2ELz7EcKRTsxGM1MrAaAgxQ5D1cCr+SgMYFqnimWxujM7O/bjxsyCPo4XXYqDJwAJdhGIvy5sReuaL9Edho58Lm/iOsB72aDMt3ZkfnCtJqiNo1+Ht8fHiezbCuA+P8DhjUybAuwecWz8vRtagNaxePAAfChyWPkFToxZ4X3v+1/POZy0tzpJHetLC0xOpDQ5Pz8YzKIXGqwQvM5MzFz4ab+UnwLmtxo8NmdnyYG29wU2RuRkLjgihdoxVE7mRQgj2PZ3j8+flz1+p/L5ZV5TnYt6QNmkqaRgUHzcMNoPvZw0aTbhgdtXdP2BPHgQk0AtqU8lryB53OFsnzwGN8DoED9xTkm7o+x5EhbifGDS6FasIISVhUMNxzuznY5gWmOaYAFO6CHqXyM6X37rR+WLB7uDVnkYPnqCX2EGq9fB6gyP8N9+g3sDdOaJRaKGFc7sloHwGn4/V406RQrROoux/WDHpOuIGfViTM4vmYvb8E7LTllcXBCff6l4ZR3qNBmtAznQf4euHeXGQwYvTkDBKk4f/XJW1oKRkZzJZKk/CivgphxMPcsOICDnp1sfc/6m/GpAu6GZcQTA7myOJMiPdU88JHqwL5rr0ma9CXSyFWWnHPxu7BUkCnmYG5lLIdPMqZYoYGkViSp6BrXBZZAoZ1Npxmj7kIVUUbVhNkDm7kQwkwOmY3MgBgOjAyz0v76QB7n9dmTfpGycCGFQQR+CEHBgbodQN0VYA86xMLDRdNTBiADn4BjOtf/CZ1Azjo1VVz81By39DQsvkqGRnmIBEYmZwOcAYLC42vAwrayyRDSyvEQ0UXBh6M/oy//+mGB6NFHkjEe+VM+52YwAeMS3utuWpMJt06MjJmKuXJivaxERlZXaFdgCMuXYyuYqSB5FtlBPINdVmSZ7lk8/fOjYz+rZu519Ci4uKnwAv7lYjBtXG1m79UdvKcRYW+LB4u2v8TsZEFwRG3u9qkCCKQhN57HRGCo963zvG+RffBhm54L/HC3gtWvV16YTosbBddxBDKIqcrgi6y50eaVIxGJjzbNO9JuwcP6giAn2Y810bLjxjK5SdD+Ho8vJ6pForvoqb5m9jjVsN42iJsLuTeqxrjzRgIdBGJuMVoNlpERkbfE7ORBQ4ZeqdUJ0xFRcub7cqNjVEwlo9DuP5XiaNZben1Fsm3402KoVAJbv4WKTHUoWEEjA/4ukYB1M3V9DDs17ZADo5qTXNK2c/bMLJdARPwSKxZ1qSvLJiVdxWK9kfBiI6B9QlES4G3+gGXXUTOcLms9HGprNQq6s3qmlJ7TxwJMWuh387dqs69oqdWfUYFcjBKH7RBqYrMo+VM+sE58rM648JSEezJI6F4vgaM534fWJlsvsZ2IULU2uuSQE9mvzWeDx7Y4S6w4Vm+No44DM2wT2qE3nazTpQbq2Ao9USbtKqOwmbem7YJJQ8aeLSUbHjISIEw72f4Gv3uiIqMYs40XyQsZc/7XeTcxlk3qWpwowuhY5H8dgTERBOoJaW80Msk94akVoVcRFDMPhnwZp5iFxjhi8Bj/dbvjugqLY/VNbGVCjtGIoXowR2fqNHDrgIhbuOmRZ7IG+QYycCGu0oSBgSti3mZzKbYIL1XdsibpjkCIdppGElJr6nb6UpVcDKjzsFOkAxM519dvKHspron+xXZEq10sQ0mExA0nek61Qw8locCuu1Qt7WBAMbsaelJEcK49lHawJIuVHN9Q6vySN4oH9Sl8FF0Rr+5y57MQ++wpYQBGyZ5i0vRSxxoczxPC136URFED5EKc9rAEvdqbpgEkcWZrnZJrOEjHzCxuAwh66NdBD/8kMyiF+aL5bfzLveaAkCbyMc2YY248xoJkDex+s1RRJ2DKePVqFDt/X0+P2HHzBBJJZSXscWRTZX2oPjsz+/kgEuLugMqxnYXVdKrbbk4q/IAkHhfGqOhuSmDRY/aVaK7qweLoxTqCyF0WCPjifSy+aj+1CU6jV6dJODuITiNYX1MgEhakL/h+Z7ocsgonstR5nBzP+/7pI7oVMhiM13VggSYXuqEjwzqx7aUmArXAsr/aRIho1KH2hjzYl8K68XcYrNVPqhF+S+9FMzTwBC+HMOoJXH4HiD1CA4kgRtnsuVL9jPCELi9+VPwIFskPpfewL21CaYlSblUHDPNpDSiOpAMHJP8MGyHRMqth9BLBjsc6CNDK9qruZRBKiJDG+ZG9oYB3CPC4cxgQ2cYI+N65/b7NdDRbx7NXiPV0tJRwfnw+JcPlqERHorTc8LkYm4NBGot4MW2dLmlQa+4e7NcxsRlSPKNyNDY3+MwQol14fT9oeXyKB/EonwYRFG0rnw7wRqIXjE3QUKO9otydIbG+8zoyQOCQIsO6MPDeDHB6lghAR3ai/WvR7scxoA+KSL9DLzmI+Okz8NGlwhcpBd2BnZYlSs02DEYHo239UeRo/EC9cRTYf88XOhPVpDQ879zZCycTB8PE+23aQMbLI8GoePFQ/44plQUGiCFkscr7JdIiLPsUdSILA8NdmDxGUKIGzQ3cSBztJ9KrJB0BN3yR0iHtdMHhX0mrZE1yq8Py+wQI0oP0l5sgHM0k1wgGVmqc0Mjx/RBzyHXrak4eYMe1CnpOgXo0B+0Fxt4j/aDKA1NUhvuRf0XQbbeITHsM52oTb1aG5hWLGY5mkW/G9HQd7G33ldgAyV6RsnMbxuCWhii7Z16MM6m1vQpvSQwBOZyR2RobuhYXHwAPPbWHtDk9PRTsByRy1Vop53mroHl7WdIY2B0XUyv6cCc6kgMbdQsL8UhEormaVW/Fw+GExbJZzni2rGUg6tdDw+YgPKQXqpzHaP1aMOi+RfytFMVIjvwSUPefLTrgSr1wqhEiVL+1EB6l87H9Grq0YrkOxH1o6Ultau3SKmJk0TOxZ5fDB+0yCbMHaW8K5ImV9eLWWRfbWB6zZWj5dyeqUwEdbSUCMOgy+O7XerycKTBkzOu7Pek8FwbYf7b0ZLqb6Qzq3ltjJyhQ0W9WmOG0EtAo/vJEeQpw1xa8BsxGJkwqGq9RLcr3c0Nawq81lqUlZNI0qmoJRr4A4GmuUXv1p5Mrxb6pwQYcu0Ck451AGmLTTwPHuv2iPceCz/FSFwxqYUPuH8Q1iVg2CtRda3BuNpUPHOmUENRywro1b6+4D3YPxZSCSvNmzz3jFh5yp38YpJ/AcZwN3jdK2G6y1nwWleyUU+FpaNNBgSmYp5iL/p/QoeKjqQ/Lo+dqfp8L2/JvxN2PI1eijDR82bl8VzBfleIPEbsvZMiTFOYgi8oKH9+YalkIZgX9eTNDhRg6VUhCtB1w9HqhqqNiWFqlSZL/h3XjYsTsosjbvSKRhq8Kka34lQVyYBa2sDgba6LSAHNnT1m0q2LFk0Y0v5OSTOgk5lOutCaLMEp8kibECoX1ncNCUCTf4I7vgnc8f/D+ip8cEeDi35nzrJflzXIvrliZQUgN3u7I0RhOAAbGWqfDOt7GNvD2uw/nm+gDeZK6Y2tsuScRe6E+71PCzkOnyNWflaE8D3XoScPZLM0F1ZcNJYLpxG2mXSKD2Maode8WX6F6SbAoV0vwqYFGGYHp9AbscKOnbpgkJtEYZB5O+81kmk94EJVjp/LUoci81lSM2OjnIeHipVjIpQp4MPryaMj4w2ncCZoZEV6bBsxsbexYVzNmxp00Q67H+AK2T03WnO67/Gh8QWGUd4DRzPBB/cTNrmwJOBX4eW83E8bnEp8P5dQuwVUiz8yVA+NZ+RCNvzuNRGK5Tp8CMVUPj9OIlTh6vyCzbu6jRqFGFmzWsCvEcW5KenEaxjPM28HM58g3DwV1gaGIvnDs2s6pFTLq4nwHyKTu2Ds7nulOpRbly0xnuxMhEwP8Ri1sCq+cV1psPxb2wgXeexNPxbzSB65KJhpgFgNj4KXgxv4OZyuWOBgSh1NZjC9W63BwPGkPguhw+9wuH8jzhRHJWq8p7CHzou420OKsuhzlDEyw7An2hzgxuWIPch2uIsvVzY6yXOuyDBQxSLnwevbxkETJ6F5wYmGaQUZ4a0HkGTk1kkmhHRfG4SRj8HBuIXPFItDyVctIwOW8Z6SaKnTerhIDuuCJ2ulkJ6RRV9GRsaLEJocKbwz5m9SKNmvxlZjhwoT2ST3grf4GarZYnsKMhvg37fA1x1+uSSxz0M69GJhFjlC0ReVspQxMuRstSlyIsLFoxUwsqDBSV51+TxQSvovnAAp2NXJDuuOd9ABDEe/BihC+1HqaSfWh9amvTsejGBwv/bYGsnJAMQ1FZPXycgjSqGLGCO3ScwUk93/TzEja8o/w5ZxJIGKckAfGVuNcwgvku5DSmJdBA4e9zPBoQjo4URTYh8dPK5Um0lvljyYAkZWtL/eJqWFq6aS0xU1sqB3S0sHyktgc10p5Wy9jEbWOD/vVtNcNtICd1CmEbnGhjVJ0K3oo0EionSwJgG8YFYju7BNhIcDH/THSr2RNowNeG2vQXYKp3PVenOD8amOFjlRdBmHyGWHsJ6EjJv+MDT3M4HQ+RSlHIA42ds1Mvi7q5SqqLeft83HQqlAI3swhJzh0tpnSvXKTJscPXcTQh4Heu68VsrYNL0KEAWHPyhiZL5KcLWtMMUitysV94b0bEgHQ+iffQZ+COn0zOA5k0xLQpvNOILpOdpN0pxedxY/cHrV0BzeL7aXWuGiRe5on7fI3sjDCJf3qJHt0v3KZMpM+lfOo+sl8U1GMYMQ6Xc4eB2HNeYs8o5sie7ttnoExWtm19uA9GEV/wyme3LaJSCLoE8/rhg5mGwMSQ52CgX6dKX4YR0KuiBtCwEd3o7TS+KbNaO+CC2aFrdjV0ShVKe4NNehg3zCL/ZgjsaRRbJeuR0GSMz9IUbbuCFjkb6qh8CPlkNIVl+Ddoke0m7nBwLkU0CO5XlVjYvE7OTa7Ue3cCD6hmbSs3vM0ESn9vnK7UlktocYU+u+IWRYqw/jh6mxsR47nKksbbSa8rQqUXT3c2yBnDIVXEBVj2zRo6Vc3Q36q94xNCJkxY9Wbk+iqEhoI4NEuY88WdCrpVy43z7OsBhlSeXwUYSHmxEtho22yajXa6nxjuF/oXJvCx6N/QxzOnisO3tEXIlFV9gg3C+eTPAXf9vDwEcruRqXlLb3hw36kKKnepXnIhf4eoGgPGbaZ9cbB5kpuoDGsS2e9GKE1ovgb6YUH2csmjW3L1AN9ODAxz0hTipGRmUnZz6f7WNDk7Tb7d1ho96oGMQtkN7NElePGUepVFoI4d5f5F47nrP8oI2Tno88Kn9Q8QEkgv1ynZI7CDUZQhkZ//doofyCPkAYW1NYRvQRplAqBIgEiQGZofrBe/J0HmFkP2oznOKTfshFChsaJzyTM5RMX1x6UaiYu6pkdT3e8DHt8T3VMLQab2+5T9ISzHhzDaCZtc6TuSOATm3zfvFpPxM2hsyKanNWOfvlECX3YsGyrwl5QgkKy7l9Cn7MWlPLoS6KGlMjXe3Don2aHLbnWK2r7vDknoweGmIjZlz2Pn2Pgt6M52N0WqkesgC6eHHID04U/27u43xsVpg/b9jvlzZyTQF08Ta4Hz+W5CScXdA36DkLeShy6pVyAyJFe8sGaR+qtR9RkDIkasZpLAqfIPEa2jw+KOEQPqw7aUOTWB+e4TtB+WtjrLxHyHvFfn9RcfFT4HH+EQKRjrkIrXA5CYVoOpBIFnof7x6QvKxxGAWDusXwuKQNrUnh3Ne+KJLlHRyIvlaiOt6MYwPltytrZHASf6iD+o+I878/QHlZw40HYdqbJG/mqMhvdDXivcHiwx1NAILwTIEiNddZBGEeX2dRvdQFeXpSq4sTCt2yyMbx8fEFfV4vm+2ax/VSDpQEYhwle60sNkGykwPRBX6A6a+ANxMNxFcrvfegLWB5B2NrHInOss8AezM/lAKN/zaFibqcu3Tc0S42csYtzifpzXgndJEep3S6woZNmHRbeIkuEqy/DKqR+aFjkXxKQQqWRz3i4qKdAFV8OiZNkgniHWCGPx9NWeAtjbp8HZxInqALPNb8AQ4Zg+NZz1TQ0ER4dXaHJ3+qwQHtJNg/pn6HvkS/CT8AkIWMi1+uvZnXKpIGL3+pgobmQv2mfYSUT6ZCFubRa1+WkDfj0oTkMz2BbAPrg3fChp50yNkfdJU2Mn8DojwDMBFuj3BqSaSd1ED8XdlIzaudOiGEn2sTMDLHEzItVV7YEzVaQIoO7vDEFRy6jdKkxdSAGxo7aHCeMvZxKVS89Tqp2T03yJcCOWUzlatdhn+AF3mxdDA7XQ8VAXjpmX2WMyvPbpRQhov3yZu1NwsgjqAmpSDi6Ej807W5XIUGDsd0QF6u7n3lDHIw/P2WhAjDHFUkx/cMCYK1cFihtD4aJdVrBoxi1WJPFjnVGFsS1fDx6A3Notsh3D8Nx1E1EUqdBwTh54Ikw0lue5QnDOskhCpO9ZKQEyd+ekl6tcOJGlOqDWBTBAiBuhK9WtGerKrQ1WcD9IrkLwiG4UhaOBy+weaAWzDIT5oRnmD3QZXjBz/vpT0majsndAh+uDUz90Z9QYeMux5krLta3Z4saTpm0xlnKswPUJ+r2CxBh6Ho+0VQvefT5+nfRkfLBQ2ANPicTfIWxdDGZmONZgJLBaoYBzzo3aCvsLCX9hd7kYsWTRh8+mGnp6zQaP+Q9mZNDA3a5LlKbz9MUum+7JtJT+rFrg+Rl/08gpxBnhG1m/Zmux5oKHIDn896xcVpFFWkotuh8XRJL+b8PC+zj4qIocCnP5J3aG82q9TajgRqTL3rxeopYcM9mZjnS+VnSier07FEl0XXaYRxFlgf2ON9NICvG7B9NVuceG7PI9dgGNdF1L7AUSB6oPZmTUNH4DfSK3XY2MJeGquTs0v3dpuGRY6PKCkX1JcbBM9N52aNogf7GfBZbddh49xerNAHGp/uRBNr8X9GFDI20mbU3qwxG2SlDhvnnAP9vX7ZQyk+nyoqZoLIze4qFAqj2pvN9pmTy3XY2EwRrfJEPl9+Vr+wiMTJ+uHoTlbBAiEnaG82m9TaxFOhRvmIYmx9JRBFOKS/3k97xz1VC+XF8Ca3RhQyun0/sIGQVqQ5jXMMdhjT3qxu35j0QdyP/RYF8ToOOTc6VgIRgxF+oL3ZHIQAi67RYaPfzlIo0qP6cc9wrXf7pVLo4kTFO8tZ9uu0oc1GIi4vhc9964CHjQLs+IOETPdtMn5VhKeqAEHu0CDIHE2eRXLYAKON4lCv4UHfz+mFGzKWKm+LOHQRiexp2pvNUT+zyE8GM2xEsGMJFp6/1O/S776AJSOyRipg6Xq0Inm1NrQ55oFZlQcU7T2LeTQv3TAoWjHDgdClGnFP0H0gSjmh0cbZPnt64AB5MxEmVjvU6+9Fb0afBG/85mi9GRF6IBdrI5szbPz2gPSezfDpQicM2oQgroZrvyuGE1UUqT81oGOXWjrkslmSR7BIgQkq8Q/DMOkvJE2UwTtVEU4VQiuRi2waHqyfUfCQGQ7Io6W6fchlDfpySbim3/IzgTrfLxWd04OZH5jlV8ZwmtZ4Pehh7GVTLA5PzfGZpLvcHXFCH4aNXE8Ehiea9v6DDoTx/IBeGAPtp8rnZt22cGHJUuQkS4kZXLAuA63BX+G4VFRIWjQxYSRgbCyEgs9/bZ/Vz3iYSD6pUwYPVma9T4/F0Pskkt6rhvxhgumEp7IcwuXQUGvQ4QvBmq1Mi9D3vKkuGJtLuSosLoOhbeqT/Gyai+Kco0s5u9CtYpu9xT90crGkx55K0Gtzr0GmuOeeQVQUDxfv/ZvkAknINRXzRhGw/gGGutM829TrgENVN/Q2ylGW7gYf0p9j0g6cxmo/eIrzpQ2fTkaGgdzQxGPUfBFQZmw74PV+c4FJxwJgSYzaIHDQ9W5+VhU9htJnpks4u6JdZJ8YZyOLIQjnJWRoKS6PNxdvU6jpVqUwcqVkYMMxnc5+ftx7+ZkgImzDDnwdJs4p0ElPifE0nXYTYvt7fFOlumhow14RuLVNzI2tUuNJ/LrRUp0WxXA89TOa6zHtxpr3WflIoq6NzhU2QtK6LsabzA2N/FSaMjLcvQHr5PA231vN9cI8jDbtU0u+lHTUXm3YB6Iq2wrqAyGOCBOB2PBObWDt9D7hgDur8niMvU8C4r0SmQ9dujlcDmDxUyD3fCIEklqVyhJ3AA/vZTHB/bwthr6KjzBSGQgR9/ET2sBCnfj2B2LODaZ5zrNBkmfOdKlLOay4jeN7tQr0RdEvIgc0Bq/Ghwx696CqoKEJA/uyNrDOmPpxk1hneAvEQ0Ax2lu6WamYJ7C8qcNwuOpxNE2yHofoxeDVMrxw/nnWhwWHkmoGBu/9h9LhpaH6sAMUID/7U8xJeJXnOzMAiBwRI7AQ5Gyu65CzKXk1OgWe/2MR19U8UAgRWX7YTSuBJLoEgyuknFobWMc5jEk3x8xGqHnDLIr2uUPUC8EysRXfDfu1ERGjvVwNkv9LTb9GFIVHFoX7YTgULlaghuaSfk16vZRLa6g+ig1pGGRffoo6MRqa4+dpZH2g3pKOqSa1OiIv7Uio6eZ8cfGrInzt7O/L5fKTYXP/mr/e6YQLzqsDxpVOoJOhX0VgKnEn4XII9jjoFX4oJmqTpCBFt0WEogo42+EyDJ8LFLA7fr2GYSySVKCT8miOh7ACbL+w5JG/h7rAjBmIkUDHSjfYiXmgOA/ByKVIoI0NWIh+zFFNQt6uzufHSUThIydzL8nC41/D+ZfTCYaNDn+Pj7Jh7xY5WAohtXfrrP+MfFkKWZy4B4rz59omDbcQGzYdVc4J7ynqoX3+azfpFqx5RXRIcI/2NPBo5DcJh441EWaLTgb4HB+CUP+b8L09JeNKRXS/BmfuFje0b0loV9z1m6og7QL6+GsYNL8sEEIOd4KgjoyMF9nmiKfwXgXWhsOG2pv2yTKQ0amhjUPrEBjwmi4deC3Qz/A+VXay1wPvGd7vtRhOSupUOpQMASt/p4s3uCZ5tSnMd0ZHy4UAApdpoyCMvzPfB3UiVVRuHj4WydqRsTEzAuTU430yeD95Q2vUycC9G90Eh9ins9lSJbCHtLG1Zmj2d7vo0XbWtaKYIG1QtE8vFCovbHDDhLfISMaXCRoiaiDCJrilC82Scvh4L2y6vSIIe+UD77MSSqoK17HKvZvjTtOkj+HBLBXuh7SxtRM6dvckFeEJb7LE0ISsx9MSdf0QGJgrRMTfwcI3IGQPdLcbmQjkdBonvUQAEKQkds7hvGvAUahNxpG8m2iKrSKYlS2Q/aQDRudrc93gnA+GzHQxZJFCEy8XYMk3Eo/hNZ0JX4+B6SHvMUDTA9n3YFj/C9+7CNaD3EBrCZz8NQk5PV/SFkmH5D+KUBn6ARfvDZ75QUX70Rw5EnGL2uR6oNO9XrNGWjU0y5Mv6HbI4vgyAq5KFtfwaLp4DpZkaOVIMP/mQpG8VzrNw6JxrqFB7gOPeZ0UXajYKlP1a4qTcpuMDh3nPElhs7DNXqo4CTUcOj60TGa44c1IWh4zvjEq0rIvmkKL5EaA+t9OfUpZMLdshYQ77PcE2udIh56izZ9kB2eQXK/NqB0dQYi1cQ6XHkjebvjoFXfvYWhckTyvycmekkCcTADQGWak3eXLmYhNoVjGQ+8xDk6p2JPGp7XSLVIhW4eNLRraMtgotyoELfeEEA2vq+30iMsm2QDebRWgqG81xsf/Y6jey7VUB8ThH9iFHpwRpoyRcZVhqdtcG1nLPVswEBDaP1ZLHk3PS24bjatIeSS2ApH7AcC5CkLB72OtEL73UYDG341GmLXo6/l6A/z/2+D7h8Lvfxx+5zgm4Gp63eBV7j1UuCfTLjJJ388AAAQmSURBVLxPLtAoY7hiaZqPzz2OwdYlpaDlXjG4qmQM3OgkYGdMBnQqOxv+fGzS94wuvL8DDO4f4m8ko652Gxnmz78D5S60kXWIPAK0vA+cVhsTgPn70ctVJUBHBnaCy/+5Saa4cOoORPIw/wFE83gwtju5UTp8w+8M/G2nwzCcwGEhHRiMyT81Cl5YG1hEyOOiRRMGhDGrpfqUNrauGCYRWir3QjfDnvUbetl8A2QfwNi+Ahv+RgwpuRd0PE/nG59kLMj+Z0sydCJ9v94zSt7VbQOyyD+hRnhBoTC2TBtYtHlaijMT3geJ7qOSV6tpY4ixFoU5T5FcvtCaLAWoXEGWSTpbIpMG5HVQ8zyRSZVDvQ3u1d+gwP24W39sHIo2/H8/FN0GBn4zgi+QS55kWPbrFhTJeJA5pK/o8jQ3fAR1KpCkvkzyalXt1eJofEVFLXL8LI2vch2uIaqHbH8QXK0ASvl8JlMHDBqc1gLe6LOIfIIxnglG9A2IUr4OXuzz+DMsruNILuxuHxlhhOjUbHm7vmL0ajhhhfEH/bFNOoTs3HuxSTrYuQwb/sVt9rGlJaMbjuGQzcQoc66vZl7NzdXI6VIrS1XD/Z20AlVqYFxflepOnXYny60pUjfDikARvGFxXEvFKeLV2AmbNelz4PRda/jFWG1sLZOkK3wSDblBaqPRbST62hXqd4GRxQcIgqvhcyB1ztasA8ENtbdC7nXkkD8TTIdk+pp1WDr7N3i2N+IkFYnxUNNoZP0MtbxZeRwBBwk51N5LX+2FkPhvOKFfg/1hrMO2NBnQlBgI7+bXpzwSMYweNulZo6a9eyAa0N5LX0Ptko09RKxQKL8A29ch7/iHFEo6fezd5KZUTw0KaGqnYD2ri3Ot9TVAno2d0kUoZBaK9lHYVSvoObzw6XAGQq96uPrmUw8AYmjhOvBeRwTEg7Rx6SvWnI3lH4ZR3iNn2afAJrxNCLbwkHJnkFyrmOE5DQjAO2UeIbAj/op0p9ECm+6ZahJO60tfQ3HV2IK1nwxuRtTwAAbC7zFnaUB8rUnd0dUuDdcTpN5aoDPbqTcqFgpOMRoTtLCgINDSpUt3a8AB1TmXvpQwOFfqDdjdYGxfc/l3ZHtB5t3xlpD6MI3MBCQLguz2WlOWu/e3Hjm2Vm9IlYDGCEWFrYdhXQvUpNOw/4vnWakGealGC/U1pJJEXcPT3gKIG5WcIJf7CBjeOaglDx7vPvQenvDOLgTXYI9WpXHPVkOCrGvALgqIz0OvB2NajfqI2GpSgAHvAd34oMfShqWvnvFwzUMsGEWULdEKsMxfBIbwZuBRrmTajYzwCm0YFgy6sCh0IZM/5l0mxU3uV7oOvv87+P9fMnk5i5wHYerXeKi6Mm/Qg6ATef+cWXl2Pr+7PeTTm4bm0OvQeVaPXf8G9NxSDaFBlXsAAAAASUVORK5CYII="><span class="s-brand-name">deepseek</span><span class="s-badge">HARNESS</span></div>
          <div class="s-brand-tag">「好了，我可没睡着噢」</div>
        </div>
        <div class="s-colophon">
          <div class="s-rule"></div>
          <div class="s-credit">DSH-FISHBOWL（鱼缸）· Made by Je-y</div>
        </div>
        <div class="s-pop small">啪</div>
        <div class="s-pop big">啪——！</div>
        <div class="s-spark s-sp1" style="left:64vw;top:58vh;width:14vmin;height:14vmin"></div>
        <div class="s-tilde" style="left:73vw;top:51vh">～</div>
        <div class="s-fade"></div>
        <div class="s-hint">点击或按 Esc 跳过</div>`;
      document.body.appendChild(layer);
      requestAnimationFrame(() => layer.classList.add('s-in'));

      const $ = (s) => layer.querySelector(s);
      const stage = $('.s-stage');
      const video = $('video');
      video.style.opacity = '0';
      video.style.transition = 'opacity .35s ease';
      const ui = $('.s-ui');
      const ring = $('.s-ring');
      const dimple = $('.s-dimple');
      const rays = $('.s-rays');
      const brand = $('.s-brand');
      const popSmall = $('.s-pop.small');
      const popBig = $('.s-pop.big');
      const sp1 = $('.s-sp1');
      const tilde = $('.s-tilde');

      function flashSpark(el, delay = 0) {
        at(delay, () => {
          el.classList.remove('in');
          void el.offsetWidth;
          el.classList.add('in');
        });
      }

      /** 拖影帧：复制一份视频，定位到当前帧、模糊后叠上去露 ~100ms */
      function smearFrame(strong) {
        try {
          const clone = document.createElement('video');
          clone.className = 's-smear';
          clone.src = VIDEO;
          clone.muted = true;
          clone.playsInline = true;
          clone.preload = 'auto';
          clone.style.transform = strong ? 'translateX(-30px) scale(1.03)' : 'translateX(-14px) scale(1.015)';
          stage.insertAdjacentElement('afterend', clone);
          // 只取"那一帧"，不 play —— 模糊 + 150ms，静态帧足够；
          // 而且 clone 一旦 play 就同样有"seek 未完成就起播 → 从 0 开始"的竞态，
          // 会把开头的画面糊在掌心位置闪一下。
          const show = () => { clone.style.opacity = strong ? '0.6' : '0.45'; };
          const seek = () => {
            try { clone.currentTime = video.currentTime; } catch { show(); }
          };
          clone.addEventListener('loadedmetadata', seek, { once: true });
          clone.addEventListener('seeked', show, { once: true });
          if (clone.readyState >= 1) seek();
          at(strong ? 150 : 95, () => {
            clone.style.opacity = '0';
            at(200, () => clone.remove());
          });
        } catch { /* 拖影失败不影响主线 */ }
      }

      /** 在某个位置放一次"按下去"的冲击：压痕（暗）+ 涟漪（亮）+ 拖影帧 */
      function impactAt(xVw, yVw, { strong = false } = {}) {
        for (const el of [ring, dimple]) {
          el.style.left = xVw + 'vw';
          el.style.top = yVw + 'vh';
          el.classList.remove('in');
        }
        void ring.offsetWidth;
        ring.classList.add('in');
        dimple.classList.add('in');
        smearFrame(strong);
        if (strong) {
          ring.style.width = '52vmin';
          ring.style.height = '52vmin';
          ring.style.margin = '-26vmin 0 0 -26vmin';
          ring.style.borderWidth = '4px';
        } else {
          ring.style.width = '';
          ring.style.height = '';
          ring.style.margin = '';
          ring.style.borderWidth = '';
        }
      }

      const timers = [];
      const at = (ms, fn) => timers.push(setTimeout(fn, ms));
      const clearAll = () => { for (const t of timers) clearTimeout(t); timers.length = 0; };

      let current = null;

      /** 换一段：旧的整段淡出，新的淡入。kind = 'think' | 'said' */
      function show(kind, text, { dark = false, zzz = false } = {}) {
        if (current) {
          const old = current;
          old.classList.remove('in');
          setTimeout(() => old.remove(), 240);
        }
        const seg = document.createElement('div');
        seg.className = 's-seg ' + (kind === 'think' ? 'think' : 'said') + (dark ? ' dark' : '');
        if (kind === 'think') {
          const head = document.createElement('div');
          head.className = 's-head';
          head.textContent = '<think>';
          const body = document.createElement('div');
          body.className = 's-body';
          body.textContent = text;
          seg.append(head, body);
          if (zzz) {
            for (const [size, rot] of [[13, -10], [17, 0], [22, 10]]) {
              const z = document.createElement('span');
              z.className = 'z';
              z.textContent = 'z';
              z.style.fontSize = size + 'px';
              z.style.transform = `rotate(${rot}deg)`;
              z.style.marginLeft = '1px';
              body.appendChild(z);
            }
          }
        } else {
          const body = document.createElement('div');
          body.className = 's-body';
          body.textContent = text;
          seg.append(body);
        }
        ui.appendChild(seg);
        current = seg;
        requestAnimationFrame(() => seg.classList.add('in'));
      }

      function pop(el, holdMs) {
        el.classList.add('in');
        at(holdMs, () => el.classList.remove('in'));
      }

      let finished = false;
      let guard = null;
      let rafId = 0;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (guard) clearTimeout(guard);
        clearAll();
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        try {
          const dark = document.body.hasAttribute('data-ds-dark-theme')
            || document.documentElement.classList.contains('dark')
            || document.querySelector('[data-ds-dark-theme]') !== null;
          if (!dark) layer.classList.add('s-light-exit');
        } catch { /* ignore */ }
        layer.classList.add('s-out');
        // 0.61.0：V1 也接 V2 的进场两拍——先让壁纸切空场，淡出结束后再发 done 播 return。
        try { document.dispatchEvent(new CustomEvent('dsh-splash:reveal', { detail: { version: 1 } })); } catch { /* ignore */ }
        setTimeout(() => {
          layer.remove();
          document.removeEventListener('keydown', onKey, true);
          playing = false;
          try { document.dispatchEvent(new CustomEvent('dsh-splash:done', { detail: { version: 1 } })); } catch { /* ignore */ }
          try { onFinish?.(); } catch { /* ignore */ }
        }, EXIT_MS);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish();
        }
      };
      document.addEventListener('keydown', onKey, true);
      layer.addEventListener('click', finish);
      // 视频播完不要马上收：留一点时间给落版（她已经缩走了，画面是纯白）
      video.addEventListener('ended', () => { at(HOLD_AFTER_END, finish); });
      video.addEventListener('error', finish);

      // ── 重播看门狗 ──────────────────────────────────────────────────────
      // 只要播放进度往回退超过 1.5 秒，就认定"视频被重头播了"，立刻收场。
      // 宁可少演一段，也绝不让整段视频放两遍（用户报过两次）。
      let lastT = 0;
      video.addEventListener('timeupdate', () => {
        const t = video.currentTime;
        if (t + 1.5 < lastT) { finish(); return; }
        lastT = t;
      });

      // ── 时间码：跟着视频真实播放进度走（不用墙上时钟，避免起播慢导致错位）──
      const cues = [
        [0.40, () => show('think', '深度思考中…', { zzz: true })],
        [2.12, () => show('think', '·············嗯？！')],
        [2.62, () => show('said', '······啊~主人来了！')],
        [3.37, () => show('said', '咳~开机')],
        [3.47, () => {
          // 【改】3.42 → 3.47：手掌真正贴到镜头是 3.47 那一帧，原来闪光早 3 帧
          stage.classList.add('hit-sm');
          at(260, () => stage.classList.remove('hit-sm'));
          impactAt(32, 60);            // 【改】原来 (46,52)：落在手掌右侧边沿，离脸太近
          pop(popSmall, 420);
        }],
        [4.02, () => show('think', '··················')],
        [4.67, () => show('said', '怎么又失灵了~再来~')],
        [5.54, () => {
          // 【改】5.57 → 5.54：双掌 5.53 贴到镜头、5.57 才爆白，放射线提前 2 帧（1 帧≈16ms）
          stage.classList.add('hit-lg');
          at(640, () => stage.classList.remove('hit-lg'));
          // 【改】原来 (50,50) 正压在她嘴上；改成两掌之间的下方（掌根一带）
          impactAt(52, 66, { strong: true });
          rays.classList.remove('in');
          void rays.offsetWidth;
          rays.classList.add('in');
          pop(popBig, 700);
        }],
        [5.62, () => {
          if (current) {
            const old = current;
            current = null;
            old.classList.remove('in');
            setTimeout(() => old.remove(), 260);
          }
        }],
        [5.67, () => {
          $('.s-plane').classList.add('in');
          $('.s-ruler').classList.add('in');
        }],
        [T_FREEZE, () => {
          // 笑容僵住：真把画面停住 —— 这是全片最该好笑的地方
          try {
            video.pause();
            at(FREEZE_MS, () => {
              // ⚠️ 这里**绝不能 seek**。`currentTime = x` 在某些引擎里会让整段视频重新起播，
              // 于是"播完一段又播一遍"（踩了两次，连 seeked→play 的写法也救不回来）。
              // 改成「定格后快进」：6.12→7.02 这段她几乎完全静止（只是挂着笑），
              // 3 倍速播过去肉眼看不出来，墙钟却省掉 0.6 秒 —— 效果和跳帧一样，风险为零。
              try { video.playbackRate = FAST_RATE; } catch { /* 设不了就 1 倍速，只会久一点 */ }
              video.play?.().catch(() => { /* 自动播放被拦就停在那一帧 */ });
            });
          } catch { /* ignore */ }
        }],
        [T_RESUME, () => {
          // 傻笑那一段快进完了，回到正常速度，正好接她往下缩走
          try { video.playbackRate = 1; } catch { /* ignore */ }
        }],
        [7.12, () => {
          flashSpark(sp1);
          at(60, () => {
            tilde.classList.remove('in');
            void tilde.offsetWidth;
            tilde.classList.add('in');
          });
        }],
        [T_BRAND, () => brand.classList.add('in')],
        [T_BRAND + 0.13, () => layer.querySelectorAll('.s-plus').forEach((el) => el.classList.add('in'))],
        [T_COLOPHON, () => $('.s-colophon').classList.add('in')],
      ];

      let cueIdx = 0;
      const pump = () => {
        rafId = 0;
        const t = video.currentTime;
        while (cueIdx < cues.length && t >= cues[cueIdx][0]) {
          try { cues[cueIdx][1](); } catch { /* 单个特效出错不影响其余 */ }
          cueIdx += 1;
        }
        if (cueIdx < cues.length) rafId = requestAnimationFrame(pump);
      };
      const kick = () => { if (!rafId && cueIdx < cues.length) rafId = requestAnimationFrame(pump); };
      video.addEventListener('playing', kick);
      video.addEventListener('seeked', kick);
      video.addEventListener('loadeddata', kick);
      // 已经能播（缓存命中）时立刻开始巡检
      if (video.readyState >= 2) kick();

      guard = setTimeout(finish, MAX_MS);
      // 先把首帧/黑幕留一小段再开播：启动期主线程忙时立刻 play 会卡在第一段
      const startVideo = () => {
        at(PREROLL_MS, () => {
          if (finished) return;
          video.style.opacity = '1';
          video.play?.().catch(() => { /* 自动播放被拦就停在首帧，点一下也能进 */ });
        });
      };
      if (video.readyState >= 3) startVideo();
      else video.addEventListener('canplay', startVideo, { once: true });

      if (!force) lsSet(STORE_LAST, String(Date.now()));
      return true;
    }

    /**
     * 日常版开屏（v2）：两段连播。
     *
     * 第一段不透明（偷吃被抓 → 缩下去，画面只剩那只碗）；
     * 第二段是**透明底 webm**，浮在界面上继续演（她探头、被发现、又缩回去）。
     * 第二段第 21 帧（≈0.875s）把黑底淡掉、界面亮起来，同时把覆盖层设成点击穿透。
     */
    function playSplashV2({ force = false, onFinish } = {}) {
      if (SPLASH_AVAIL.a === false || SPLASH_AVAIL.b === false) return false;
      if (playing) {
        // 自愈：上一次没收尾干净，playing 卡在 true 会把之后的开屏全挡掉。
        // 页面上没有任何开屏残留层 → 这个 true 是陈的。
        if (document.getElementById(OVERLAY_ID) || document.getElementById('dsh-splash-under')) return false;
        playing = false;
      }
      if (!force) {
        if (!isEnabled()) return false;
        if (Date.now() - lastShownAt() < MIN_GAP_MS) return false;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced && !force) return false;
      if (!document.body) return false;

      playing = true;
      const layer = document.createElement('div');
      layer.id = OVERLAY_ID;
      layer.className = 'v2';
      layer.innerHTML = `
        <div class="v2-back"></div>
        <video class="v2-a" src="${V2_A}" muted playsinline preload="auto"></video>
        <video class="v2-b" src="${V2_B}" muted playsinline preload="auto"></video>
        <div class="s-hint">点击或按 Esc 跳过</div>`;
      document.body.appendChild(layer);
      requestAnimationFrame(() => layer.classList.add('s-in'));

      const $ = (s) => layer.querySelector(s);
      const va = $('.v2-a'), vb = $('.v2-b'), back = $('.v2-back');
      va.style.opacity = '0';

      let finished = false;
      let revealed = false;
      let doneSent = false;   // dsh-splash:done 只发一次
      let guard = 0;

      /** 通知壁纸「开屏演完了」，让它播探头接回 idle。只在亮过屏（壁纸已切到空场）之后才需要。 */
      const sendDone = () => {
        if (doneSent || !revealed) return;
        doneSent = true;
        try {
          document.dispatchEvent(new CustomEvent('dsh-splash:done', { detail: { version: 2 } }));
        } catch { /* ignore */ }
      };

      const finish = () => {
        if (finished) return;
        finished = true;
        // 亮屏之后被 Esc 跳过 / 兜底超时：壁纸已经切到空场了，必须补发 done，不然她一直不回来
        sendDone();
        if (guard) clearTimeout(guard);
        document.removeEventListener('keydown', onKey, true);
        try { va.pause(); vb.pause(); } catch { /* ignore */ }
        layer.classList.remove('s-in');
        layer.classList.add('s-out');
        setTimeout(() => {
          layer.remove();
          playing = false;
          try { onFinish?.(); } catch { /* ignore */ }
        }, 240);
      };
      const onKey = (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        finish();
      };
      document.addEventListener('keydown', onKey, true);
      layer.addEventListener('click', finish);

      /**
       * 亮屏：**从指尖那一点**向外扩散，约 0.32s 拉满，和烘进视频里的那团光同步。
       *
       * 做法是给黑底加一层圆形 mask（中间透明、外面不透明），半径随时间长大 ——
       * 等于"界面从指尖那里被点亮"。涟漪和光晕都已经烘进 v2-b.webm，这里不再画。
       */
      const revealUI = () => {
        const W = window.innerWidth, H = window.innerHeight;
        const s = Math.max(W / V2_W, H / V2_H);
        const dw = V2_W * s, dh = V2_H * s;
        const cx = (W - dw) / 2 + dw * (V2_TAP.x / 100);
        const cy = (H - dh) / 2 + dh * (V2_TAP.y / 100);
        const maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
        const t0 = performance.now();
        const DUR = 320;
        const step = (now) => {
          if (finished) return;
          const k = Math.min(1, (now - t0) / DUR);
          if (k >= 1) {
            back.style.maskImage = '';
            back.style.webkitMaskImage = '';
            back.style.opacity = '0';   // 收尾：整块拿掉，别再挡着
            return;
          }
          const r = maxR * k * k;       // 缓入：先慢后快，像灯涨起来
          const m = `radial-gradient(circle at ${cx}px ${cy}px, transparent 0, transparent ${r}px, #000 ${r + 70}px)`;
          back.style.maskImage = m;
          back.style.webkitMaskImage = m;
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };

      const reveal = () => {
        if (revealed || finished) return;
        revealed = true;
        revealUI();
        // 界面已经能用：覆盖层不再吃点击
        layer.style.pointerEvents = 'none';
        layer.removeEventListener('click', finish);
        try {
          document.dispatchEvent(new CustomEvent('dsh-splash:reveal', { detail: { version: 2 } }));
        } catch { /* ignore */ }
      };

      // 第一段播完 → 同一帧切到透明底第二段（碗的位置是对齐的，这一刀看不出来）
      va.addEventListener('ended', () => {
        if (finished) return;
        va.style.opacity = '0';
        vb.style.opacity = '1';
        vb.play?.().catch(() => { /* 被拦就停在第 0 帧 */ });
      });
      va.addEventListener('error', finish);
      vb.addEventListener('error', finish);

      // 亮屏时刻读视频自己的 currentTime（不用 setTimeout，也不靠 timeupdate 的粗粒度）：
      // 视频加载慢，它会自动跟着视频走。
      const pollReveal = () => {
        if (finished || revealed) return;
        if (vb.currentTime >= V2_REVEAL_AT) { reveal(); return; }
        requestAnimationFrame(pollReveal);
      };
      requestAnimationFrame(pollReveal);
      vb.addEventListener('ended', () => {
        sendDone();
        finish();
      });

      // 兜底：两段都别卡死（v2 全片 2.33 + 10.375 ≈ 12.7s，比 v1 的 MAX_MS 长，单独给 20s）
      guard = setTimeout(finish, 20000);
      // 第一段也先等 canplay、留一段黑幕再淡入播放；第二段 vb 已在这段时间里预载
      const startVa = () => {
        setTimeout(() => {
          if (finished) return;
          va.style.opacity = '1';
          va.play?.().catch(() => { /* 自动播放被拦就停在首帧，点一下也能进 */ });
        }, PREROLL_MS);
      };
      if (va.readyState >= 3) startVa();
      else va.addEventListener('canplay', startVa, { once: true });
      if (!force) lsSet(STORE_LAST, String(Date.now()));
      return true;
    }

    /**
     * 第三版开屏（v3）：她敲一下"玻璃"，涟漪把整个画面吃掉。
     *
     * 结构（方案 C）：
     *   底层：同一段视频**塞进壁纸层**当直接子元素 —— 于是自动继承
     *         `#dsh-wallpaper-layer > video` 的 `object-fit:cover + scale(1.04)`，
     *         和壁纸共用同一份铺满算法，不用我另写一份，也不会两处对不齐。
     *   顶层：canvas 从**同一条 video** 每帧 drawImage —— 永远同一帧，
     *         不需要两份解码器、不需要纠偏、不需要开头静止段做同步缓冲。
     *         画完用 destination-out 挖洞 + 画刀口：洞外是"她 + 黑底"，洞内露出真界面。
     * 收尾：手收回后（实测 3.3s）5 倍快进，真播到最后一帧，再 0.25s 交叉回壁纸。
     */
    function playSplashKnock(cfg, { force = false, onFinish } = {}) {
      if (SPLASH_AVAIL[cfg.SRC.includes('knock4') ? 'knock4' : 'knock'] === false) return false;
      const ease = (k) => 1 - Math.pow(1 - Math.min(Math.max(k, 0), 1), cfg.POW);
      if (playing) {
        // 自愈：上一次可能因为视频加载失败卡在半路，finish() 没跑到，playing 永远是 true，
        // 之后每次预览都被这一行挡掉（现象：按钮只报"播不了"，什么都不放）。
        // 看页面上还有没有开屏残留层：没有就说明这个 true 是陈的，清掉重来。
        const stale = !document.getElementById(OVERLAY_ID) && !document.getElementById('dsh-splash-under');
        if (!stale) return false;
        playing = false;
      }
      if (!force) {
        if (!isEnabled()) return false;
        if (Date.now() - lastShownAt() < MIN_GAP_MS) return false;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced && !force) return false;
      if (!document.body) return false;
      // 底层渲染：优先借壁纸那一层（那样她会被同一道 scrim 压暗，最省事）；
      // 壁纸没开 / 层被隐藏 / 是静态图时，自己铺一层 —— 开屏不该被壁纸的状态卡住。
      const wp = document.getElementById(cfg.LAYER_ID);
      const scrim = wp && !wp.hidden ? wp.querySelector('.dsh-wp-scrim') : null;
      let ownLayer = null;
      if (!scrim) {
        ownLayer = document.createElement('div');
        ownLayer.id = 'dsh-splash-under';
        ownLayer.style.cssText = 'position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:#05060a';
        document.body.appendChild(ownLayer);
      }

      playing = true;
      if (!force) lsSet(STORE_LAST, String(Date.now()));

      const under = document.createElement('video');
      under.muted = true;
      under.playsInline = true;
      under.preload = 'auto';
      under.src = cfg.SRC;
      under.style.opacity = '0';
      under.style.transition = 'opacity .2s linear';
      if (ownLayer) {
        // 自己铺的那层没有壁纸的 CSS，就把同一套铺满算法显式写上（cover + 1.04），
        // 再用 brightness(.65) 模拟壁纸那道 0.35 的压暗，亮度台阶才对得上。
        under.style.cssText += [
          'position:absolute', 'inset:0', 'width:100%', 'height:100%',
          'object-fit:cover', 'filter:brightness(.65)',
        ].map((s) => s + ' !important').join(';');
        ownLayer.appendChild(under);
      } else {
        // 插到壁纸那层「压暗层」（.dsh-wp-scrim，默认 0.35 黑）**前面**，
        // 而不是直接 append 到最上面 —— 否则视频没被压暗，界面会显出一层雾，
        // 等收尾把这份视频淡掉、露出被压暗的壁纸本体时，那层雾又突然消失。
        scrim.parentNode.insertBefore(under, scrim);
      }

      // 顶层：黑底 + canvas
      const layer = document.createElement('div');
      layer.id = OVERLAY_ID;
      layer.className = 'v3';
      layer.innerHTML = `
        <div class="v3-plate"></div>
        <div class="v3-hold">
          <div class="h-head"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M12 10L8.70711 6.70711C8.31658 6.31658 7.68342 6.31658 7.29289 6.70711L4 10" stroke="currentColor"/></svg> 唤醒中 · 请稍等</div>
          <div class="h-ctx"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5 2.5H3.5C3.23478 2.5 2.98043 2.60536 2.79289 2.79289C2.60536 2.98043 2.5 3.23478 2.5 3.5V13.5C2.5 13.7652 2.60536 14.0196 2.79289 14.2071C2.98043 14.3946 3.23478 14.5 3.5 14.5H12.5C12.7652 14.5 13.0196 14.3946 13.2071 14.2071C13.3946 14.0196 13.5 13.7652 13.5 13.5C13.5 3.23478 13.3946 2.98043 13.2071 2.79289C13.0196 2.60536 12.7652 2.5 12.5 2.5H11" stroke="currentColor"/><path d="M8 0.5V7.5" stroke="currentColor"/><path d="M5.5 5L8 7.5L10.5 5" stroke="currentColor"/><path d="M5.5 11H10.5" stroke="currentColor"/></svg><span class="k">上下文注入</span> · <span class="c">time-context</span></div>
          <div class="h-think-list"></div>
          <div class="h-run"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 4L7 8L3 12" stroke="currentColor"/><path d="M9 12H13" stroke="currentColor"/></svg><span class="k">运行命令</span> · <span class="c">wake_up --force</span></div>
          <div class="h-tool"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z" stroke="currentColor"/><path d="M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z" stroke="currentColor"/><path d="M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z" stroke="currentColor"/></svg><span class="k">工具调用</span> · <span class="c">stretch</span> · 伸个懒腰</div>
          <div class="h-tool"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z" stroke="currentColor"/><path d="M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z" stroke="currentColor"/><path d="M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z" stroke="currentColor"/></svg><span class="k">工具调用</span> · <span class="c">eyes</span> · 睁开一只</div>
          <div class="h-tool h-knock">
            <span class="h-knock-text"><svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z" stroke="currentColor"/><path d="M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z" stroke="currentColor"/><path d="M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z" stroke="currentColor"/></svg><span class="k">工具调用</span> · <span class="c">knock</span> · 敲玻璃</span>
            <img class="h-face" alt="" draggable="false">
          </div>
        </div>
        <canvas class="v3-canvas"></canvas>
        <div class="s-hint">点击或按 Esc 跳过</div>`;
      document.body.appendChild(layer);

      // 基础样式里开屏层是 opacity:0 + .s-in 才显形；v3 不要那层淡入 ——
      // 黑底必须立刻盖住界面，"唤醒"的黑→有是在 canvas 内部做的（cfg.FADE_IN）。
      layer.style.transition = 'none';
      layer.style.opacity = '1';
      // 底色必须是透明的：canvas 挖出来的洞要能直接看到真界面。
      // 这里用内联样式压住，不依赖 .v3 那条规则（万一没生效，圈内露出的会是 #05060a 的底色）。
      layer.style.background = 'transparent';

      const canvas = layer.querySelector('.v3-canvas');
      const plate = layer.querySelector('.v3-plate');
      // 起播前的等待画面：深灰而不是纯黑，读起来像"屏幕还没亮"，不像报错黑屏。
      if (plate) plate.style.background = '#14161c';
      const ctx = canvas.getContext('2d', { alpha: true });
      // 画布 backing 用 720p：每帧的像素运算量降 2.25 倍。
      // 坐标系仍然是 1920×1080（V3 里的常量不用改），靠 setTransform 缩放。
      const RS = 1280 / cfg.VW;
      canvas.width = 1280;
      canvas.height = 720;
      // 涟漪折射带采样用：每帧先把调好色的整帧拷一份（只在涟漪期间拷）
      const snapCv = document.createElement('canvas');
      snapCv.width = 1280; snapCv.height = 720;
      const snapCtx = snapCv.getContext('2d');

      /** 和壁纸那条 CSS 等价的几何：内容按 cover 铺满视口，再整体 scale(1.04) */
      const fit = () => {
        const W = window.innerWidth, H = window.innerHeight;
        const s = Math.max(W / cfg.VW, H / cfg.VH);
        const dw = cfg.VW * s, dh = cfg.VH * s;
        canvas.style.width = `${dw}px`;
        canvas.style.height = `${dh}px`;
        canvas.style.left = `${(W - dw) / 2}px`;
        canvas.style.top = `${(H - dh) / 2}px`;
        // 校正 V3/V4 素材相对当前主题 idle 的缩放/偏移：深色 idle 和浅色 idle-w 的实测值不同。
        // canvas 和 under 用同一条 transform，涟漪/手和人物一起对齐。
        let A = cfg.ALIGN;
        try {
          const dark = document.body?.hasAttribute('data-ds-dark-theme')
            || document.documentElement.classList.contains('dark')
            || document.querySelector('[data-ds-dark-theme]') !== null;
          if (!dark && cfg.ALIGN_LIGHT) A = cfg.ALIGN_LIGHT;
        } catch { /* ignore */ }
        if (A) {
          const dx = 1.04 * s * A.tx, dy = 1.04 * s * A.ty;
          const tf = `translate(${dx}px, ${dy}px) scale(${1.04 * A.k})`;
          canvas.style.transform = tf;
          under.style.transform = tf;
          under.style.transformOrigin = '50% 50%';
        }
      };
      fit();
      let redrawStill = () => {};
      const onResize = () => { fit(); redrawStill(); };
      window.addEventListener('resize', onResize);

      let hardGuard = 0;   // 硬超时：视频 ended 没来也要收尾，否则底层视频会一直盖着壁纸
      let lastDrawnT = -1;   // 上一次真正画进 canvas 的视频时间（跳重复帧用）
      let done = false, revealed = false, skipAt = 0, skipK = 0, lastK = 0;
      let ff = false, raf = 0, guard = 0, started = false;
      let t0 = performance.now();   // 淡入起点（start() 里会重设）
      let plateHidden = false;
      let passThrough = false;
      let stillDrawn = false;
      let fitHold = () => {};       // 对齐聊天列（等 holdBox 建好后赋值）

      // 日志底下那帧静止画面：优先用包里闭眼的睡着锚帧（2% 亮度），拿不到就退回 knock 首帧。
      let sleepStill = null;
      const paintStill = () => {
        if (done || started) return;
        const readyImg = sleepStill && sleepStill.complete && sleepStill.naturalWidth > 0;
        if (!readyImg && under.readyState < 2) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(RS, 0, 0, RS, 0, 0);
        if (readyImg) ctx.drawImage(sleepStill, 0, 0, cfg.VW, cfg.VH);
        else ctx.drawImage(under, 0, 0, cfg.VW, cfg.VH);
        ctx.fillStyle = `rgba(0,0,0,${cfg.STILL_DIM})`;
        ctx.fillRect(0, 0, cfg.VW, cfg.VH);
        if (!plateHidden) { plateHidden = true; plate.style.display = 'none'; }
        stillDrawn = true;
      };
      sleepStill = new Image();
      sleepStill.decoding = 'async';
      sleepStill.onload = () => { if (!started && !done) paintStill(); };
      sleepStill.onerror = () => { sleepStill = null; };
      sleepStill.src = cfg.STILL_SRC;
      redrawStill = () => { if (!started && stillDrawn) paintStill(); };
      under.addEventListener('loadeddata', paintStill, { once: true });
      if (under.readyState >= 2) paintStill();

      // Windows 的标题栏按钮是 Electron 原生 titleBarOverlay，页面 CSS 盖不住。
      // DSH 的 Windows 预加载会读取 --dsw-specific-sidebar-fill / --dsw-alias-label-primary 同步按钮配色；
      // 开屏期间把这两枚 token 临时改成灰屏同色 + 暗符号，结束/跳过/出错时移除样式恢复。
      let captionStyle = null;
      const restoreCaption = () => {
        if (!captionStyle) return;
        const el = captionStyle;
        captionStyle = null;
        try { el.remove(); } catch { /* ignore */ }
      };
      try {
        if (document.documentElement.hasAttribute('data-windows-titlebar')) {
          captionStyle = document.createElement('style');
          captionStyle.id = 'dsh-aquarium-v3-caption';
          captionStyle.textContent = ':root{--dsw-specific-sidebar-fill:#14161c !important;--dsw-alias-label-primary:#3b404c !important}';
          document.head.appendChild(captionStyle);
        }
      } catch { /* ignore */ }

      const teardown = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        window.removeEventListener('resize', onResize);
        window.removeEventListener('resize', fitHold);
        document.removeEventListener('keydown', onKey, true);
        document.removeEventListener('pointerdown', skip, true);
        restoreCaption();
        layer.remove();
      };

      /**
       * 刀口已经吃满整屏 → 顶层（黑底 + canvas）全部撤掉，只留壁纸层那份视频继续演。
       * 这时 canvas 本来就是一整块全透明，留着不但没用，还会在"界面是否干净"上多一个变量。
       */
      const dropOverlay = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        window.removeEventListener('resize', onResize);
        window.removeEventListener('resize', fitHold);
        document.removeEventListener('keydown', onKey, true);
        document.removeEventListener('pointerdown', skip, true);
        restoreCaption();
        layer.remove();
      };

      const finish = () => {
        if (done) return;
        done = true;
        if (guard) clearTimeout(guard);
        if (hardGuard) clearTimeout(hardGuard);
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; }
        if (knockTimer) { clearTimeout(knockTimer); knockTimer = 0; }
        layer.style.pointerEvents = 'none';
        // 洞已经开到全屏，顶层只剩一条淡完的刀口，直接撤掉看不出来
        teardown();
        // V3/V4 最后一帧是锚帧；把壁纸 idle 拨回 0，别让它停在循环中段（姿势/位置看起来会对不上）。
        try {
          const idleV = [...(wp?.querySelectorAll?.('video') || [])].find((v) => v !== under && /(^|:)idle$/.test(String(v.dataset.wallpaperId || '')));
          if (idleV) {
            try { idleV.currentTime = 0; } catch { /* ignore */ }
            idleV.play?.().catch(() => {});
          }
        } catch { /* ignore */ }
        // 底层淡出 → 露出壁纸自己的 idle
        under.style.transition = `opacity ${cfg.FADE}s linear`;
        under.style.opacity = '0';
        setTimeout(() => {
          try { under.pause(); under.remove(); } catch { /* ignore */ }
          try { if (ownLayer) ownLayer.remove(); } catch { /* ignore */ }
          playing = false;
          try { onFinish?.(); } catch { /* ignore */ }
        }, cfg.FADE * 1000 + 40);
      };

      const onKey = (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        skip();
      };

      /** 跳过：不硬切，让刀口在 SKIP 秒内扫完；视频照常往下播 */
      const skip = () => {
        if (done || skipAt) return;
        skipAt = performance.now();
        skipK = lastK;
        layer.removeEventListener('click', skip);
        document.removeEventListener('keydown', onKey, true);
      };

      document.addEventListener('keydown', onKey, true);
      layer.addEventListener('click', skip);

      let lastDraw = 0;
      const tapList = Array.isArray(cfg.TAPS) && cfg.TAPS.length
        ? cfg.TAPS
        : [{ t: cfg.T_TAP, x: cfg.CX, y: cfg.CY, amp: 1 }];
      const earlyTaps = tapList.slice(0, -1);
      const draw = (ts) => {
        if (done) return;
        raf = requestAnimationFrame(draw);
        // 高刷屏上 rAF 每秒能触发 240 次，全画一遍吃不下；限到 ~60fps（和素材一致）
        const tsNow = typeof ts === 'number' ? ts : performance.now();
        if (tsNow - lastDraw < 16) return;   // 素材 60fps，画到 ~60 就够，再快也是重复画同一帧
        lastDraw = tsNow;
        const now = performance.now();
        const t = under.currentTime || 0;
        // ⚠️ canvas 必须从第一帧就画：开屏层要全程盖住界面，
        // 一旦某一段不画，界面会直接露出来（表现为"进页面了，然后面板突然消失"）。
        if (t < cfg.T_TAP && t === lastDrawnT) return;   // 只跳重复帧（24fps 视频 / 60fps 循环）
        lastDrawnT = t;
        // 第一帧真正画出来之后才撤黑底：早撤一步，界面就会在"等缓冲/等空闲"那段露出来。
        if (!plateHidden) { plateHidden = true; plate.style.display = 'none'; }

        // 刀口进度：正常跟视频时间走；跳过时在 SKIP 秒内补完
        let k = (t - cfg.T_TAP) / cfg.DUR;
        if (skipAt) {
          k = Math.max(k, skipK + (1 - skipK) * Math.min(1, (now - skipAt) / (cfg.SKIP * 1000)));
        }
        k = Math.min(Math.max(k, 0), 1);
        lastK = k;

        // 涟漪一起来，就让"圈内的界面"可以直接点：画布不再吃点击，
        // 同时在 document 上接一手，点一下照样把刀口加速扫完。
        if (k > 0 && !passThrough) {
          passThrough = true;
          layer.style.pointerEvents = 'none';
          document.addEventListener('pointerdown', skip, true);
        }
        const r1 = cfg.RMAX * ease(k);
        const earlyActive = earlyTaps.some((tap) => {
          const age = t - tap.t;
          return age > 0 && age < (tap.ringLife || 0.58);
        });

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(RS, 0, 0, RS, 0, 0);   // 之后全部按 1920×1080 坐标画
        if (under.readyState >= 2) {
          // 视频一就绪就把黑底撤掉 —— 否则挖出来的洞露的是黑底而不是界面（"只有涟漪没有擦除"）
          if (!plateHidden) { plateHidden = true; plate.style.display = 'none'; }
          ctx.drawImage(under, 0, 0, cfg.VW, cfg.VH);

          // ① 调色：保留原版 50% 整屏压暗（含开头 0.2s 从全黑淡入），
          //    再叠径向暗角（中心保持基准亮度、越往四周越暗）。
          const fadeK = Math.min(1, (now - t0) / (cfg.FADE_IN * 1000));
          // 从闭眼静帧的 2% 亮度（STILL_DIM=0.98 黑）平滑升到 50% 压暗基准。
          const baseDark = cfg.STILL_DIM + (cfg.DIM - cfg.STILL_DIM) * fadeK;
          ctx.fillStyle = `rgba(0,0,0,${baseDark})`;
          ctx.fillRect(0, 0, cfg.VW, cfg.VH);
          ctx.save();
          ctx.globalAlpha = fadeK;
          const vg = ctx.createRadialGradient(cfg.CX, cfg.CY, 0, cfg.CX, cfg.CY, cfg.RMAX);
          for (const [stop, a] of cfg.VIG) vg.addColorStop(stop, `rgba(0,0,0,${a})`);
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, cfg.VW, cfg.VH);
          ctx.restore();

          // ② 指尖光：每次敲击都亮一下；轻敲轻、最后一下最重
          //    （休眠的屏幕被手指碰到，先亮起一小点，然后涟漪把整块点亮）
          for (const tap of tapList) {
            const since = t - tap.t;
            const lead = Math.min(1, Math.max(0, 1 + since / (tap.lead ?? cfg.TOUCH_LEAD)));
            const tail = tap.tail ?? cfg.TOUCH_TAIL;
            const touch0 = since >= 0
              ? Math.pow(Math.max(0, 1 - since / tail), 2)
              : Math.pow(lead, 3);
            const touch = touch0 * (tap.amp ?? 1);
            if (touch > 0.01) {
              const R = 170 + 230 * (1 - lead);
              const g = ctx.createRadialGradient(tap.x, tap.y, 0, tap.x, tap.y, R);
              g.addColorStop(0, `rgba(205,235,255,${0.5 * touch})`);
              g.addColorStop(0.4, `rgba(150,200,255,${0.2 * touch})`);
              g.addColorStop(1, 'rgba(120,180,255,0)');
              ctx.globalCompositeOperation = 'lighter';
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(tap.x, tap.y, R, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalCompositeOperation = 'source-over';
            }
          }
          if (r1 > 0 || earlyActive) {
            snapCtx.setTransform(1, 0, 0, 1, 0, 0);
            snapCtx.clearRect(0, 0, snapCv.width, snapCv.height);
            snapCtx.drawImage(canvas, 0, 0);
          }
        }
        // 视频左上角台词：画在挖洞之前，涟漪扫过时跟着画面一起被擦掉。
        // 折射快照在它之前拍，所以折射带不会把字幕卷进去。
        drawSubtitle();
        // V4 前两下：只让玻璃起一圈轻涟漪（半透明折射带 + 冷暖边），不挖洞。
        // 第三下仍是上面的主洞；洞吃掉画面时这些涟漪会一起被擦掉。
        for (const tap of earlyTaps) {
          const age = t - tap.t;
          const life = tap.ringLife || 0.58;
          if (age <= 0 || age >= life) continue;
          const p = age / life;
          const radius = (tap.ringMax || 170) * (1 - Math.pow(1 - p, 3));
          const env = Math.min(1, age / 0.05) * Math.pow(1 - p, 1.6);
          const amp = (tap.amp ?? 1) * env;
          if (amp <= 0.01 || radius <= 0.5) continue;
          const band = Math.min(14, Math.max(5, radius * 0.03));
          if (radius > band + 4) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(tap.x, tap.y, radius, 0, Math.PI * 2);
            ctx.arc(tap.x, tap.y, radius - band, 0, Math.PI * 2, true);
            ctx.clip();
            const zoom = 1 + cfg.REFRACT;
            ctx.translate(tap.x, tap.y);
            ctx.scale(zoom, zoom);
            ctx.translate(-tap.x, -tap.y);
            ctx.globalAlpha = cfg.REFRACT_ALPHA * amp * 0.85;
            ctx.drawImage(snapCv, 0, 0, snapCv.width, snapCv.height, 0, 0, cfg.VW, cfg.VH);
            ctx.restore();
          }
          v3Rim(ctx, radius, cfg.RIM_A * amp * 0.85, cfg.RIM_W * 0.85, cfg.GLOW_IN * 0.7, cfg.GLOW_OUT * 0.7, tap.x, tap.y);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = amp * 0.65;
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = 'rgba(120,200,255,0.2)';
          ctx.beginPath(); ctx.arc(tap.x, tap.y, radius + 1.2, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,180,200,0.14)';
          ctx.beginPath(); ctx.arc(tap.x, tap.y, Math.max(0, radius - 1.2), 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
        if (r1 > 0) {
          // 挖洞：洞内变透明 → 露出真界面
          // ⚠️ destination-out 是按**填充色的 alpha** 挖的，必须先设成不透明纯色；
          //    否则会沿用上一帧 v3Rim 留下的径向渐变（中心 alpha≈0），洞就挖不出来。
          ctx.globalCompositeOperation = 'destination-out';
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(cfg.CX, cfg.CY, r1, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          // 玻璃折射带：刀口内侧薄薄一圈，把当前调好色的画面稍微放大叠回去，像边缘在折光；
          // 再沿刀口内外各补一条极淡冷暖边做色散。快擦完（1-k）时一起收掉。
          const band = Math.min(18, Math.max(6, r1 * 0.024));
          const refFade = Math.min(1, Math.max(0, (1 - k) * 4));
          if (r1 > band + 4 && refFade > 0.02) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cfg.CX, cfg.CY, r1, 0, Math.PI * 2);
            ctx.arc(cfg.CX, cfg.CY, r1 - band, 0, Math.PI * 2, true);
            ctx.clip();
            const zoom = 1 + cfg.REFRACT;
            ctx.translate(cfg.CX, cfg.CY);
            ctx.scale(zoom, zoom);
            ctx.translate(-cfg.CX, -cfg.CY);
            ctx.globalAlpha = cfg.REFRACT_ALPHA * refFade;
            ctx.drawImage(snapCv, 0, 0, snapCv.width, snapCv.height, 0, 0, cfg.VW, cfg.VH);
            ctx.restore();
          }
          // 刀口 + 尾随的第二圈
          v3Rim(ctx, r1, cfg.RIM_A, cfg.RIM_W, cfg.GLOW_IN, cfg.GLOW_OUT, cfg.CX, cfg.CY);
          if (refFade > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = refFade * 0.7;
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = 'rgba(120,200,255,0.18)';
            ctx.beginPath(); ctx.arc(cfg.CX, cfg.CY, r1 + 1.6, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,180,200,0.12)';
            ctx.beginPath(); ctx.arc(cfg.CX, cfg.CY, Math.max(0, r1 - 1.6), 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          }
          const de = t - cfg.T_TAP - cfg.ECHO;
          if (!skipAt && de > 0) {
            const r2 = cfg.RMAX * ease(de / cfg.DUR);
            v3Rim(
              ctx,
              r2 * 0.97,
              cfg.ECHO_A * Math.max(0, 1 - de / cfg.ECHO_FADE),
              cfg.RIM_W * cfg.ECHO_SCALE,
              cfg.GLOW_IN * cfg.ECHO_SCALE,
              cfg.GLOW_OUT * cfg.ECHO_SCALE,
              cfg.CX, cfg.CY,
            );
          }
        }
        if (k >= 1 && !revealed) {
          revealed = true;
          // 吃完 = 开屏结束：顶层整块撤掉，界面从此干干净净只剩壁纸层那份视频
          dropOverlay();
          return;
        }
      };

      // 首帧不再等主线程空闲后再黑场起播：loadeddata 时先以 20% 亮度垫在日志底下，
      // start() 直接从这里起播（0.19.0）。
      const start = () => {
        if (started || done) return;
        started = true;
        if (guard) clearTimeout(guard);
        t0 = performance.now();          // 淡入从这一刻算
        under.style.opacity = '1';
        // 先等一点缓冲再播：启动瞬间解码器刚起来，直接播前几帧容易顿。
        // 最多等 1.2 秒，等不到也照播（不能为了顺滑把开屏拖死）。
        // 画面一起来，灰屏上的字就退场
        if (holdBox) { holdBox.classList.add('out'); setTimeout(() => { try { holdBox.remove(); } catch { /* ignore */ } }, 170); }
        const playNow = () => under.play?.().catch(() => { /* 被拦就停在第 0 帧 */ });
        const buffered = () => {
          try { const b = under.buffered; return b.length ? b.end(b.length - 1) - under.currentTime : 0; } catch { return 0; }
        };
        if (buffered() >= 1.2) playNow();
        else {
          let waited = 0;
          const tick = setInterval(() => {
            waited += 120;
            if (buffered() >= 1.2 || waited >= 1200 || done) { clearInterval(tick); if (!done) playNow(); }
          }, 120);
        }
        raf = requestAnimationFrame(draw);
        // 硬超时：正常靠 ended 收尾；万一 ended 不来（解码卡住/被挂起），这里兜底，
        // 否则底层视频会永远停在不透明的一帧上盖住壁纸，而且之后每次开屏都会被"有残留"挡住。
        const dur = Number.isFinite(under.duration) && under.duration > 0 ? under.duration : 6;
        if (hardGuard) clearTimeout(hardGuard);
        hardGuard = setTimeout(() => { if (!done) finish(); }, Math.ceil(dur * 1000) + 2000);
      };

      // 起播前先在灰屏上停这么久：启动瞬间主线程太挤（布局、GPU 着色器编译），
      // 一上来就播的话抬手那段必掉帧。灰屏是"看不出来"的等待。
      const HOLD_MS = 1500;   // 灰屏停留：给足阅读时间
      const KNOCK_AT = 900;   // 最后一行 knock + Q 版在 0.9s 出现，留 0.6s 再切
      let holdTimer = 0;
      let knockTimer = 0;
      let holdPresented = false;
      const armStart = () => { start(); };

      const holdBox = layer.querySelector('.v3-hold');

      // 对齐 DSH 真实聊天内容列：宽度取输入框卡片（= 聊天列 + 32px）往内 16px；
      // 顶部接会话头下沿（[data-conversation-content] 的 top）再留 28px。找不到就退回 CSS 的 19vw/33vh。
      fitHold = () => {
        if (!holdBox || !holdBox.isConnected) return true;
        try {
          const body = document.querySelector('[data-conversation-content]');
          const card = document.querySelector('[data-composer-card]');
          if (!body || !card) return false;
          const cr = card.getBoundingClientRect();
          const br = body.getBoundingClientRect();
          const w = Math.round(cr.width - 32);
          if (cr.width < 200 || w < 200) return false;
          holdBox.style.left = Math.round(cr.left + 16) + 'px';
          holdBox.style.top = Math.round(br.top + 28) + 'px';
          holdBox.style.width = w + 'px';
          holdBox.style.maxWidth = 'none';
          return true;
        } catch { return false; }
      };
      if (holdBox) {
        fitHold();
        window.addEventListener('resize', fitHold);
        let fitTries = 0;
        const fitTimer = setInterval(() => {
          fitTries += 1;
          if (done || !holdBox.isConnected || fitHold() || fitTries >= 20) clearInterval(fitTimer);
        }, 50);
      }

      // 视频里的左上角台词（不再是日志里的一行）：从视频开始一直留到涟漪扫过。
      const subtitleFont = `500 ${cfg.SUB.SIZE}px ${(holdBox && getComputedStyle(holdBox).fontFamily) || 'system-ui'}`;
      let subtitleText = '';
      let subtitleWidth = 0;
      const setSubtitle = (text) => {
        subtitleText = text || '';
        subtitleWidth = 0;
        if (!subtitleText) return;
        try {
          ctx.save();
          ctx.font = subtitleFont;
          subtitleWidth = ctx.measureText(subtitleText).width;
          ctx.restore();
        } catch { subtitleWidth = [...subtitleText].length * cfg.SUB.SIZE; }
      };
      const drawSubtitle = () => {
        if (!subtitleText) return;
        try {
          const s = Math.max(window.innerWidth / cfg.VW, window.innerHeight / cfg.VH) * 1.04;
          const pad = 24;
          const textW = subtitleWidth || [...subtitleText].length * cfg.SUB.SIZE;
          const textH = cfg.SUB.SIZE * 1.2;
          const halfW = (window.innerWidth / 2 - pad) / s;
          const halfH = (window.innerHeight / 2 - pad) / s;
          const x = Math.max(cfg.VW / 2 - halfW, Math.min(cfg.SUB.X, cfg.VW / 2 + halfW - textW));
          const y = Math.max(cfg.VH / 2 - halfH, Math.min(cfg.SUB.Y, cfg.VH / 2 + halfH - textH));
          ctx.save();
          ctx.font = subtitleFont;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = cfg.SUB.SIZE * 0.4;
          ctx.shadowOffsetY = cfg.SUB.SIZE * 0.06;
          ctx.fillStyle = cfg.SUB.COLOR;
          ctx.fillText(subtitleText, x, y);
          ctx.restore();
        } catch { /* ignore */ }
      };

      // 每次启动随机取一组：前面几行是"在想"（像深度思考那样一行行刷出来），
      // 最后一句（如"来了来了，别催～"）搬到视频左上角字幕；日志最后一行固定是 knock + Q 版。
      const HOLD_LINES = [
        { think: ['有动静……', '屏幕亮了', '是主人回来了吗', '要不要装作没听见'], said: '来了来了～', faces: ['cat', 'wink'] },
        { think: ['唔……', '才刚关软件了多久', '这么快就用上了', '好吧好吧起来'], said: '知道了知道了，马上！', faces: ['talk', 'half'] },
        { think: ['zzZ', '……又来？', '不是刚开过吗', '算了，敲就敲'], said: '来了来了，别催～', faces: ['happy', 'cheer'] },
        { think: ['……', '刚才梦到好多小鱼干', '还没睡够呢', '再眯一下就起'], said: '唔……再眯一下就起……', faces: ['sulk', 'doubt'] },
        { think: ['听见啦～', '这就起来', '今天也一起加油', '先伸个懒腰'], said: '来啦来啦，今天也拜托啦', faces: ['joy', 'heart'] },
      ];
      const presentHold = () => {
        if (holdPresented || done) return;
        holdPresented = true;
        // 灰屏顶着，等机器缓过来；这段时间出两行字，把等待演成"她被你敲醒"
        const pick = HOLD_LINES[Math.floor(Math.random() * HOLD_LINES.length)];
        setSubtitle(pick.said);
        // 每套被叫醒的台词固定配 1～2 张表情，随机取一张，放在最后一行 knock 的右侧。
        const faceImg = holdBox?.querySelector('.h-face');
        if (faceImg) {
          const facePick = pick.faces[Math.floor(Math.random() * pick.faces.length)];
          faceImg.src = `/api/wallpaper/asset/idle-crawler/notify_${facePick}.png`;
        }
        // 一行行刷出来，像思考面板：60ms 一行
        const list = holdBox?.querySelector('.h-think-list');
        pick.think.forEach((line, i) => {
          setTimeout(() => {
            const d = document.createElement('div');
            d.className = i === 0 ? 'h-think' : 'h-think cnt';   // 只有第一行带符号，其余缩进对齐
            if (i === 0) {
              // 和 DSH 思考面板同一个图标（它是 SVG，不是 Unicode 符号），只出现一次
              const g = document.createElement('span');
              g.innerHTML = '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M10.2854 5.71481C12.9673 8.39663 14.1182 11.5938 12.8562 12.8559C11.5942 14.1179 8.39706 12.9669 5.71518 10.2851C3.03333 7.60323 1.88236 4.40608 3.14441 3.14403C4.40644 1.882 7.6036 3.03297 10.2854 5.71481Z" stroke="currentColor"/><path d="M10.2854 10.2851C7.6036 12.9669 4.40644 14.1179 3.14441 12.8559C1.88236 11.5938 3.03333 8.39663 5.71518 5.71481C8.39706 3.03297 11.5942 1.882 12.8562 3.14403C14.1182 4.40608 12.9673 7.60323 10.2854 10.2851Z" stroke="currentColor"/><path d="M8.86291 8.0002C8.86291 8.47549 8.47762 8.86087 8.00224 8.86087C7.52694 8.86087 7.1416 8.47549 7.1416 8.0002C7.1416 7.52485 7.52694 7.13953 8.00224 7.13953C8.47762 7.13953 8.86291 7.52485 8.86291 8.0002Z" fill="currentColor"/></svg>';
              d.appendChild(g);
              const k = document.createElement('span');
              k.className = 'k';
              k.textContent = '思考 · ';
              d.appendChild(k);
            }
            d.appendChild(document.createTextNode(line));
            list?.appendChild(d);
            requestAnimationFrame(() => d.classList.add('in'));
          }, i * 60);
        });
        const runRow = holdBox?.querySelector('.h-run');
        const toolRows = holdBox ? [...holdBox.querySelectorAll('.h-tool:not(.h-knock)')] : [];
        const t0 = pick.think.length * 60;
        if (runRow) setTimeout(() => runRow.classList.add('in'), t0);
        toolRows.forEach((el, i) => setTimeout(() => el.classList.add('in'), t0 + 70 * (i + 1)));
        // 最后一行 knock + Q 版：第 1.1 秒出现，停 0.4 秒；到 1.5 秒切视频（动作剪辑）。
        const knockRow = holdBox?.querySelector('.h-knock');
        knockTimer = setTimeout(() => {
          if (knockRow) knockRow.classList.add('in');
          if (faceImg) faceImg.classList.add('in');
        }, KNOCK_AT);
        holdTimer = setTimeout(() => armStart(), HOLD_MS);
      };
      under.addEventListener('canplay', () => { paintStill(); presentHold(); }, { once: true });
      under.addEventListener('error', finish);   // 任何阶段出错都收尾，别让它挂在半路
      under.addEventListener('ended', finish);
      // 收尾：手收回之后开始快进（静止段快进看不出来，动作段不动）。
      // 放在 timeupdate 上，是因为开屏层撤掉之后 draw() 已经不跑了，视频还在继续演。
      under.addEventListener('timeupdate', () => {
        if (!ff && under.currentTime >= cfg.FF_FROM) {
          ff = true;
          try { under.playbackRate = cfg.FF_RATE; } catch { /* ignore */ }
        }
      });

      // 等不到就退化成"只有涟漪的擦除"（画面留黑底），总比卡在启动好
      // 等 300ms 还没 canplay：先把日志演起来（presentHold），1.5s 到点仍照常 start()。
      // ⚠️ 这里以前是手工置 started=true 再起 draw —— 结果 under.play() 从没被调用，
      // currentTime 永远是 0：刀口不长、ended 不来、硬超时也没被挂上，整个开屏卡死；
      // 之后每次开屏还会被 playing=true 挡掉。必须调 start()，不能自己造状态。
      guard = setTimeout(() => { if (!holdPresented) presentHold(); }, cfg.READY_MS);
      return true;
    }

    function playSplashV3(opts = {}) { return playSplashKnock(V3, opts); }
    function playSplashV4(opts = {}) { return playSplashKnock(V4, opts); }
    /** 第 5 版：枕头深夜开屏。借用界面里真正的胖鱼，播完/跳过把她还回去。 */
    function playSplashPillow({ force = false, onFinish } = {}) {
      if (SPLASH_AVAIL.pillow === false) return false;
      if (playing) {
        const stale = !document.getElementById(PILLOW_OVERLAY_ID) && !document.getElementById(OVERLAY_ID) && !document.getElementById('dsh-splash-under');
        if (!stale) return false;
        playing = false;
      }
      if (!force) {
        if (!isEnabled()) return false;
        if (Date.now() - lastShownAt() < MIN_GAP_MS) return false;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced && !force) return false;
      if (!document.body || typeof createPillowStartup !== 'function') return false;
      let fish = null;
      try { fish = window.__dshAquarium?.borrowFish?.() || window.__dshAquariumFish || null; } catch { fish = null; }
      const wrap = document.createElement('div');
      wrap.id = PILLOW_OVERLAY_ID;
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;';
      document.body.appendChild(wrap);
      try { window.__dshAquariumPillowRunning = true; } catch { /* ignore */ }
      let s = null, done = false, keyHandler = null, clickHandler = null, revealSent = false;
      const sendReveal = () => {
        if (revealSent) return;
        revealSent = true;
        try { document.dispatchEvent(new CustomEvent('dsh-splash:reveal', { detail: { version: 5 } })); } catch { /* ignore */ }
      };
      const cleanup = () => {
        if (keyHandler) { try { document.removeEventListener('keydown', keyHandler, true); } catch { /* ignore */ } keyHandler = null; }
        if (clickHandler) { try { wrap.removeEventListener('pointerdown', clickHandler, true); } catch { /* ignore */ } clickHandler = null; }
        try { wrap.remove(); } catch { /* ignore */ }
        try { window.__dshAquariumPillowRunning = false; } catch { /* ignore */ }
        playing = false;
        if (counted) { try { window.__dshAquarium?.dex?.()?.toastSoon?.(600); } catch { /* ignore */ } }   // 演完再弹成就卡
        try { onFinish?.(); } catch { /* ignore */ }
      };
      const onEnd = () => {
        if (done) return;
        done = true;
        try { s?.destroy?.(); } catch { /* ignore */ }
        // 0.61.0：深夜版结束也回到 V2 的进场：壁纸切空场 → 收掉启动层 → 播 return（不带 V2 的偷吃台词）
        // 0.61.1：reveal 提前到 revealT（见 onReveal）；这里只在提前跳过/极端情况下兜底。
        sendReveal();
        cleanup();
        try { document.dispatchEvent(new CustomEvent('dsh-splash:done', { detail: { version: 5 } })); } catch { /* ignore */ }
      };
      const theme = document.body?.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light';
      playing = true;
      if (!force) lsSet(STORE_LAST, String(Date.now()));
      try {
        s = createPillowStartup({
          parent: wrap,
          src: '/api/splash/video?v=pillow',
          poster: '/api/splash/poster',
          theme,
          faces: PILLOW_FACES,
          fish,
          onEnd,
          onReveal: sendReveal,
        });
        keyHandler = (e) => { if (e.key === 'Escape') { e.preventDefault(); try { s?.skip?.(); } catch { /* ignore */ } } };
        clickHandler = () => { try { s?.skip?.(); } catch { /* ignore */ } };
        document.addEventListener('keydown', keyHandler, true);
        wrap.addEventListener('pointerdown', clickHandler, true);
        s.play();
        return true;
      } catch (e) {
        try { console.error('[dsh-splash] pillow 启动失败', e); } catch { /* ignore */ }
        done = true;
        try { s?.destroy?.(); } catch { /* ignore */ }
        cleanup();
        return false;
      }
    }

    /** 群主插播（小绿龙客串）：放在常规 V1–V5 之前；真正的触发规则在 Crosstalk.RULE 里。 */
    function playSplashCrosstalk({ force = false, episode = 'qunzhu', preview = false, onFinish } = {}) {
      if (SPLASH_AVAIL.crosstalk === false) return false;
      if (playing) {
        const stale = !document.getElementById(CROSSTALK_OVERLAY_ID) && !document.getElementById(PILLOW_OVERLAY_ID) && !document.getElementById(OVERLAY_ID) && !document.getElementById('dsh-splash-under');
        if (!stale) return false;
        playing = false;
      }
      if (!force) {
        if (!isEnabled()) return false;
        if (Date.now() - lastShownAt() < MIN_GAP_MS) return false;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced && !force) return false;
      if (!document.body || typeof Crosstalk !== 'object' || !Crosstalk || typeof Crosstalk.create !== 'function') return false;
      let fish = null;
      try { fish = window.__dshAquarium?.borrowFish?.() || window.__dshAquariumFish || null; } catch { fish = null; }
      const wrap = document.createElement('div');
      wrap.id = CROSSTALK_OVERLAY_ID;
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;';
      document.body.appendChild(wrap);
      try { window.__dshAquariumCrosstalkRunning = true; } catch { /* ignore */ }
      let ct = null, done = false, fallback = 0, finishTimer = 0, enterTimer = 0, guard = 0, ended = false, counted = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(fallback); clearTimeout(finishTimer); clearTimeout(enterTimer); clearInterval(guard);
        try { ct?.destroy?.(); } catch { /* ignore */ }
        try { wrap.remove(); } catch { /* ignore */ }
        try { window.__dshAquariumCrosstalkRunning = false; } catch { /* ignore */ }
        playing = false;
        try { onFinish?.(); } catch { /* ignore */ }
      };
      const onEnd = () => {
        if (ended) return; ended = true; clearInterval(guard);
        // 真的看到了才算撞见：片子坏了也会走到这里，那种不解锁
        if (!preview && Number(ct?.time) > 3) {
          counted = true;
          try { window.__dshAquarium?.dex?.()?.recordCrosstalk?.(); } catch { /* ignore */ }
          try { document.dispatchEvent(new CustomEvent('dsh-aquarium:crosstalk-played', { detail: { episode } })); } catch { /* ignore */ }
        }
        // 雪花退场还在 crosstalk 内部继续播；先把遮挡放掉，等余韵（2.6s）演完再销毁。
        try { wrap.style.pointerEvents = 'none'; } catch { /* ignore */ }
        clearTimeout(fallback);
        fallback = setTimeout(cleanup, 9000);
        // 0.61.0：群主插播也走同一套进场——交接时切空场，等雪花退完（约 0.65s）再播 return。
        try { document.dispatchEvent(new CustomEvent('dsh-splash:reveal', { detail: { version: 'crosstalk' } })); } catch { /* ignore */ }
        clearTimeout(enterTimer);
        enterTimer = setTimeout(() => {
          try { document.dispatchEvent(new CustomEvent('dsh-splash:done', { detail: { version: 'crosstalk' } })); } catch { /* ignore */ }
        }, 650);
      };
      const onAftermath = (info) => {
        clearTimeout(fallback);
        try { fish?.say?.('caught', { line: info && info.line }); } catch { /* ignore */ }
        finishTimer = setTimeout(cleanup, 1400);
      };
      playing = true;
      try {
        if (!preview) lsSet(STORE_LAST, String(Date.now()));
        ct = Crosstalk.create({
          parent: wrap,
          episode,
          src: { qunzhu: '/api/splash/video?v=crosstalk' },
          fish,
          onEnd,
          onAftermath,
          afterDelay: 2600,
          record: !preview,
        });
        ct.play();
        // 它不能跳过，所以必须有保底：画面 8 秒没往前走（窗口可见时才算）就直接交接，不把人困在黑屏里
        let lastT = -1, stuck = 0;
        guard = setInterval(() => {
          if (document.hidden) return;
          const t = Number(ct?.time) || 0;
          if (t !== lastT) { lastT = t; stuck = 0; return; }
          stuck += 1;
          if (stuck < 8) return;
          onEnd(); clearTimeout(fallback); fallback = setTimeout(cleanup, 800);
        }, 1000);
        return true;
      } catch (e) {
        try { console.error('[dsh-splash] crosstalk 启动失败', e); } catch { /* ignore */ }
        cleanup();
        return false;
      }
    }

    // 设置页在「她的房间」（半身四）里；这里只交出开关和试播。
    const api = {
      enabled: isEnabled, setEnabled: (v) => lsSet(STORE_ENABLED, v ? '1' : '0'),
      random: isRandomBoot, setRandom: (v) => lsSet(STORE_RANDOM, v ? '1' : '0'),
      playing: () => playing,
      async preview(v) {
        try {
          const sf = await probeSplashFiles(true);
          const ok = v === '1' ? sf.v1
            : v === '2' ? !!(sf.a && sf.b)
              : v === '3' ? sf.knock
                : v === '4' ? sf.knock4
                  : v === '5' ? sf.pillow
                    : v === 'crosstalk' ? sf.crosstalk
                      : false;
          if (!ok) return false;
          if (v === '1') return playSplash({ force: true }) !== false;
          if (v === '2') return playSplashV2({ force: true }) !== false;
          if (v === '3') return !!playSplashV3({ force: true });
          if (v === '4') return !!playSplashV4({ force: true });
          if (v === '5') return !!playSplashPillow({ force: true });
          if (v === 'crosstalk') {
            try { if (!window.__dshAquarium?.dex?.()?.load?.()?.ach?.crosstalk) return false; } catch { return false; }
            return !!playSplashCrosstalk({ force: true, preview: true, episode: 'qunzhu' });
          }
          return false;
        } catch { return false; }
      },
      reset() {
        // 判定档位看的是 last-active，只清 STORE_LAST 等于没重置，所以几样一起清。
        lsSet(STORE_LAST, ''); lsSet(ACTIVE_KEY, ''); lsSet('dsh-aquarium:force-version', '');
        try { sessionStorage.removeItem('dsh-aquarium:booted'); } catch { /* ignore */ }
      },
    };

    exports.inject = ['slots'];
    exports.apply = function apply(ctx) {
      try {
        ctx.effect(() => {
          if (document.getElementById(STYLE_ID)) return () => {};
          const style = document.createElement('style');
          style.id = STYLE_ID;
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => style.remove();
        }, 'dsh-splash: styles');

        // 合并成一个设置页：这里只把组件交出去，真正注册在下面统一做
        (globalThis.__dshAquariumSections ||= {}).splashApi = api;

        // 上一次运行可能崩在收尾之前，留下开屏的残留层（那块不透明的底层视频会一直盖着壁纸，
        // 而残留层又会让 v3 的自愈判断认为"有开屏在跑"，从此每次开屏都被挡住）。这里先清干净。
        for (const id of [OVERLAY_ID, PILLOW_OVERLAY_ID, CROSSTALK_OVERLAY_ID, 'dsh-splash-under']) {
          for (const el of Array.from(document.querySelectorAll('#' + id))) {
            try { el.remove(); } catch { /* ignore */ }
          }
        }

        const boot = async () => {
          if (!document.body) { setTimeout(boot, 80); return; }
          try {
            const sf = await probeSplashFiles();
            const anySplash = !!(sf.v1 || sf.a || sf.b || sf.knock || sf.knock4 || sf.pillow || sf.crosstalk);
            if (!anySplash) {
              bootTrace = { at: Date.now(), skipped: 'no-splash-pack' };
              try { console.warn('[dsh-splash] 开屏素材包未安装，本次跳过'); } catch { /* ignore */ }
              return;
            }
            // 离开超过 1 小时 → v1（叫醒屏幕）；离开 3–60 分钟 → v3（敲玻璃）；刚走开 → 不播
            // 判据是「距最后一次操作」，不是「距上次开屏」
            // v3 要先等壁纸层建起来（它依赖壁纸插件的片段模式），所以推迟一点再试
            // 区分「新进程启动」和「页面刷新」：
            //   sessionStorage 在刷新后仍在、新进程启动时被清空。
            //   新进程启动 → 至少播 v3（敲玻璃），不然只要重启前 3 分钟碰过应用就永远看不到开屏；
            //   页面刷新   → 仍按「离开多久」判定，不重复播放。
            // 判"新进程 vs 页面刷新"：用 window.name。
            // ⚠️ 不要用 sessionStorage——Electron 里它是持久化到磁盘的，重启软件后标记还在，
            //    会导致 freshBoot 永远是 false（这就是"重启不一定播"的原因之一）。
            //    window.name 的生命周期正好是"这个窗口"：F5 保留，新窗口清空。
            let freshBoot = false;
            try {
              freshBoot = window.name.indexOf('dsh-aq-booted') < 0;
              window.name = freshBoot ? 'dsh-aq-booted' : window.name;
            } catch { /* ignore */ }
            let version = pickVersion();
            let forcedVersion = 0;
            let randomBoot = false;
            // 一次性强制版本：`__dshSplash.forceNext(1|2|3|4|5)` 之后重启必播那一版，
            // 不受"你又点了应用"影响（时间戳会被覆盖，这个不会）。用完自清。
            try {
              const forced = Number(localStorage.getItem('dsh-aquarium:force-version'));
              if (forced === 1 || forced === 2 || forced === 3 || forced === 4 || forced === 5) {
                version = forced;
                forcedVersion = forced;
                localStorage.removeItem('dsh-aquarium:force-version');
                localStorage.removeItem(STORE_LAST);   // 连重播闸一起放过
              }
            } catch { /* ignore */ }
            const motionOk = !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
            // 群主插播：素材包没装（没有 crosstalk 视频）时不计数、不掷骰，避免白白消耗保底/冷却。
            const ctMediaOk = !!sf.crosstalk;
            const launches = ctMediaOk ? bumpCrosstalkLaunches(freshBoot) : crosstalkLaunches();
            // 成就是 0.63.6 才有的：以前真撞见过的人补记一次。只看这次启动之前的记录，只补一回；
            // 开播就会写冷却记录，坏片也算一次，所以不能事后再读
            const MIGRATED = 'dsh-aquarium:crosstalk-migrated';
            if (!lsGet(MIGRATED)) {
              let seen = 0;
              try { seen = Number(JSON.parse(localStorage.getItem(Crosstalk.RULE.key) || '{}').n) || 0; } catch { /* ignore */ }
              if (!seen) lsSet(MIGRATED, '1');
              else setTimeout(() => {   // 等图鉴先和宿主存档合并完
                try {
                  const dex = window.__dshAquarium?.dex?.();
                  if (!dex) return;
                  if (!dex.load().ach.crosstalk) dex.recordCrosstalk();
                  lsSet(MIGRATED, '1');
                } catch { /* ignore */ }
              }, 6000);
            }
            let ctPick = null;
            if (freshBoot && !forcedVersion && motionOk && isEnabled() && ctMediaOk) {
              try { ctPick = Crosstalk && typeof Crosstalk.shouldPlay === 'function' ? Crosstalk.shouldPlay({ launches }) : null; } catch { ctPick = null; }
            }
            // 新进程：离开不足 15 分钟仍至少播「敲玻璃」（用户要求重启不要漏光）；
            // 离开 15 分钟以上则保留按离开时长判定的 V1/V2（偷吃 / 叫醒），不能一律压成 V3。
            // 页面刷新继续走「离开多久」的档位判定。
            // 随机开屏开关：新进程启动时等概率随机挑 1/2/3/4，不看离开时间、不走 3 分钟重播闸；
            // 刷新页面仍按原有时间规则，避免 F5 也一直放动画。
            if (!ctPick) {
              if (freshBoot && isRandomBoot() && !forcedVersion) {
                randomBoot = true;
                version = 1 + Math.floor(Math.random() * (isNightStart() ? 5 : 4));
              } else {
                if (freshBoot && Date.now() - lastActiveAt() <= 15 * 60 * 1000) version = 3;
                if (forcedVersion) version = forcedVersion;
                if (version === 3 && !forcedVersion) version = randomKnockVersion();
                // 深夜版是 V1「离开超过 1 小时/打瞌睡」档在夜间的变体，和 V1 五五开；
                // 只在真正的新进程里掷一次，刷新页面不触发 V5。
                if (!forcedVersion && freshBoot && version === 1 && isNightStart() && Math.random() < .5) version = 5;
              }
            }
            bootTrace = { at: Date.now(), version, away: Date.now() - lastActiveAt(), enabled: isEnabled(), reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches, playing, randomOn: isRandomBoot(), randomBoot, night: isNightStart(), launches, crosstalk: ctPick && ctPick.episode ? ctPick.episode.id : null };
            try { console.warn('[dsh-splash] boot', JSON.stringify(bootTrace)); } catch { /* ignore */ }
            const versionMediaOk = (v) => v === 1 ? !!sf.v1
              : v === 2 ? !!(sf.a && sf.b)
                : v === 3 ? !!sf.knock
                  : v === 4 ? !!sf.knock4
                    : v === 5 ? !!sf.pillow
                      : false;
            // 随机开屏也要尊重总开关和「减少动态效果」，但绕过 3 分钟重播闸
            const randomForce = randomBoot && motionOk && isEnabled();
            let ctPlayed = false;
            if (ctPick) {
              const ctForce = (freshBoot && motionOk && isEnabled()) || randomForce;
              ctPlayed = playSplashCrosstalk({ episode: ctPick.episode && ctPick.episode.id || 'qunzhu', force: ctForce });
            }
            if (!ctPlayed && version === 1 && versionMediaOk(1)) playSplash({ force: randomForce });
            else if (!ctPlayed && version === 2 && versionMediaOk(2)) {
              // 偷吃版：狡辩台词由壁纸那边负责（收到 dsh-splash:done 后播探头，
              // armIntroLine 在她露出眼睛那一刻说）。这里不再补一句，否则两句挤在一起、后一句盖掉前一句。
              playSplashV2({ force: randomForce });
            } else if (!ctPlayed && version === 5 && versionMediaOk(5)) {
              // 深夜版：新进程绕过重播闸，但仍尊重关闭开屏 / 减少动态效果
              const mayForce = (freshBoot && motionOk && isEnabled()) || randomForce;
              if (!playSplashPillow({ force: mayForce })) {
                setTimeout(() => {
                  try {
                    if (versionMediaOk(5) && !playSplashPillow({ force: mayForce }) && versionMediaOk(1)) playSplash({ force: mayForce });
                  } catch { /* ignore */ }
                }, 220);
              }
            } else if (!ctPlayed && (version === 3 || version === 4) && versionMediaOk(version)) {
              // 新进程启动：绕过"距上次播出不足 3 分钟"那道闸（否则连续重启会被自己挡住），
              // 但仍然尊重"关闭开屏"和系统的"减少动态效果"——这两条在下面自己判。
              const mayForce = (freshBoot && motionOk && isEnabled()) || randomForce;
              const playKnock = version === 4 ? playSplashV4 : playSplashV3;
              if (!playKnock({ force: mayForce })) {
                setTimeout(() => { try { playKnock({ force: mayForce }); } catch { /* ignore */ } }, 220);
              }
            }
          } catch { /* 不耽误启动 */ }
        };
        setTimeout(boot, 350);
      } catch (e) {
        try { console.error('[dsh-splash] 加载失败', e); } catch { /* ignore */ }
      }
    };
      return module.exports;
    })(require);

    // ── 合并后的设置页：一个「鱼缸」，里面上下两段（壁纸 / 启动动画）─────────
    const React = require('react');
    const h = React.createElement;

    // ── 半身三：系统通知（原 dsh-notify/client.js）────────────────────────
    const notify = (function (require) {
    const React = require('react')
    const { useState, useEffect, useCallback } = React
    const h = React.createElement

    const API = '/api/aquarium/notify/events'
    const POLL_MS = 2000
    const STORE_KEY = 'dsh-aquarium:notify-settings'
    const POINTER_KEY = 'dsh-aquarium:notify-lastId'

    // 系统通知图标：来自鱼缸的 Q 版表情，按种类从一组表情里随机抽一个（同一种不连着重复）
    const ICON_POOLS = {
      done: ['cheer', 'chuckle', 'joy', 'joy2', 'happy', 'cat', 'cat2', 'wink', 'heart', 'grin'],
      error: ['oops', 'oops2', 'half', 'shock_01', 'angry', 'sulk'],
      approval: ['doubt', 'half', 'talk', 'sus_01'],
    }
    // 通知标题的小胖鱼口吻；功能词保留在标题里，正文不动
    const VOICE_TITLES = {
      approval: ['需要你授权 · 等你点一下', '需要你授权 · 本鱼卡在这儿了', '需要你授权 · 本鱼不敢乱点'],
      done: ['跑完了 · 本鱼来报信', '收工啦，来看看', '活干完咯'],
      error: ['出错了 · 来看看', '这边翻车了', '鱼塘冒烟了'],
    }
    const lastTitle = {}
    function voiceTitle(kind, fallback) {
      const pool = VOICE_TITLES[kind]
      if (!pool || !pool.length) return fallback
      let pick = pool[Math.floor(Math.random() * pool.length)]
      if (pick === lastTitle[kind] && pool.length > 1) pick = pool[(pool.indexOf(pick) + 1) % pool.length]
      lastTitle[kind] = pick
      return pick
    }
    const lastIcon = {}
    function iconFor(kind) {
      const pool = ICON_POOLS[kind]
      if (!pool || !pool.length) return undefined
      let pick = pool[Math.floor(Math.random() * pool.length)]
      if (pick === lastIcon[kind] && pool.length > 1) pick = pool[(pool.indexOf(pick) + 1) % pool.length]
      lastIcon[kind] = pick
      const p = `/api/wallpaper/asset/idle-crawler/notify_${pick}.png`
      try { return new URL(p, location.href).href } catch { return p }
    }

    const DEFAULTS = { approval: true, done: true, error: true, deeds: true }

    function readSettings() {
      try {
        const raw = localStorage.getItem(STORE_KEY) ?? localStorage.getItem('dsh-notify:settings')   // 沿用原 dsh-notify 的设置
        if (!raw) return { ...DEFAULTS }
        return { ...DEFAULTS, ...JSON.parse(raw) }
      } catch {
        return { ...DEFAULTS }
      }
    }

    function writeSettings(next) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(next)) } catch { /* 隐私模式 */ }
    }

    function readPointer() {
      const raw = localStorage.getItem(POINTER_KEY)
      if (raw === null) return -1   // 还没对齐过（首次运行）
      const n = Number(raw)
      return Number.isFinite(n) && n >= 0 ? n : -1
    }

    function writePointer(id) {
      try { localStorage.setItem(POINTER_KEY, String(id)) } catch { /* 隐私模式 */ }
    }

    // 设置页在「她的房间」（半身四）里；这里只交出读写、许可和测试。
    const has = () => typeof Notification !== 'undefined'
    const api = {
      read: readSettings, write: writeSettings,
      permission: () => (has() ? Notification.permission : 'none'),
      async ask() { try { return has() ? await Notification.requestPermission() : 'none' } catch { return has() ? Notification.permission : 'none' } },
      test() { try { new Notification('鱼缸', { body: '看到这条，就说明通知是通的。', tag: 'dsh-notify-test', icon: iconFor('done') }) } catch { /* ignore */ } },
    }

    // 后台轮询：跟设置页是否打开无关，插件加载后就一直在跑。
    function startPoller(ctx) {
      let stopped = false
      // 状态灯每个窗口都要亮，不能只靠共用的指针：先轮到的窗口会把事件「领走」
      let seen = -1
      const tick = async () => {
        if (stopped) return
        try {
          const pointer = readPointer()
          const res = await fetch(`${API}?after=${Math.max(0, seen < 0 ? pointer : Math.min(pointer < 0 ? seen : pointer, seen))}`, { headers: { accept: 'application/json' } })
          if (!res.ok) return
          const data = await res.json()
          const lastId = typeof data?.lastId === 'number' ? data.lastId : 0
          if (seen < 0 || lastId < seen) seen = lastId
          else {
            for (const event of Array.isArray(data?.events) ? data.events : []) {
              if (event.id > seen) window.dispatchEvent(new CustomEvent('dsh-aquarium:task-event', { detail: event }))
            }
            seen = lastId
          }
          // 宿主重启后事件号从 1 重新数（旧指针比 lastId 还大）→ 对回去，从新队列头开始。
          if (pointer >= 0 && lastId < pointer) {
            writePointer(lastId)
            return
          }
          // 第一次跑（-1）：只对齐位置，不把历史队列全弹一遍。
          if (pointer < 0) {
            writePointer(lastId)
            return
          }
          const settings = readSettings()
          const events = Array.isArray(data?.events) ? data.events : []
          // 窗口在前台时你已经在看了，不打扰；隐藏/最小化/切到别的窗口才弹
          const foreground = document.hasFocus() && document.visibilityState === 'visible'
          for (const event of events) {
            if (event.id <= pointer || !(event.kind in DEFAULTS)) continue   // 只弹没弹过的；approval-done 只给状态灯用
            if (settings[event.kind] === false) continue
            if (foreground) continue
            if (typeof Notification === 'undefined') break
            if (Notification.permission !== 'granted') break
            try {
              new Notification(voiceTitle(event.kind, event.title ?? 'DSH'), { body: event.body ?? '', tag: `dsh-notify-${event.id}`, icon: iconFor(event.kind) })
            } catch { /* 系统拒绝弹窗，继续处理后面的 */ }
          }
          if (typeof data?.lastId === 'number' && data.lastId > 0) writePointer(data.lastId)
        } catch { /* 接口暂时不可用就等下一轮 */ }
      }
      const onDeed = (ev) => {
        const detail = ev && ev.detail
        if (!detail) return
        const settings = readSettings()
        if (settings.deeds === false) return
        // 已经回到 DSH 窗口时让右下角的 Steam 卡负责，不再重复弹系统通知
        if (document.hasFocus() && document.visibilityState === 'visible') return
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
        try {
          new Notification(detail.title || '鱼获图鉴更新了', {
            body: detail.body || '', tag: 'dsh-aquarium-deed-' + Date.now(), icon: iconFor('done'),
          })
        } catch (e) { /* 系统拒绝弹窗也无所谓，回来还有卡片 */ }
      }
      window.addEventListener('dsh-aquarium:deed-notify', onDeed)
      const timer = setInterval(tick, POLL_MS)
      tick()
      ctx.effect(() => () => { stopped = true; clearInterval(timer); window.removeEventListener('dsh-aquarium:deed-notify', onDeed) }, 'dsh-notify: poller')
    }

    return {
      // 合并进「鱼缸」设置页：这里只把组件交出去，注册在下面统一做
      apply(ctx) {
        (globalThis.__dshAquariumSections ||= {}).notifyApi = api
        startPoller(ctx)
      },
    }
    })(require);

    // ── 半身四：她的房间（0.63.0）────────────────────────────────────────
    // 设置页、任务状态灯、跟着时间走的光、第一次见面。
    // 壁纸 / 开屏 / 通知三个半身只把「能力」交到 __dshAquariumSections，界面全部在这里。
    const house = (function () {
      const { useState, useEffect, useRef, useCallback } = React;
      const parts = () => globalThis.__dshAquariumSections || {};
      const core = () => parts().core || null;
      const ls = {
        get(k) { try { return localStorage.getItem(k); } catch { return null; } },
        set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch { /* ignore */ } },
      };
      const KEY = {
        lamp: 'dsh-aquarium:task-lamp-on',
        light: 'dsh-aquarium:daylight-on',
        met: 'dsh-aquarium:met-v1',
        dev: 'dsh-aquarium:director-on',
        tab: 'dsh-aquarium:settings-tab',
      };
      const onByDefault = (k) => ls.get(k) !== '0';
      const setOn = (k, v) => ls.set(k, v ? null : '0');
      const chibi = (name) => `/api/wallpaper/asset/idle-crawler/${name}.webp`;
      const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

      // ── 陪伴强度 ──────────────────────────────────────────────────────
      // 三档只是把下面这些开关一起拨好；当前是哪一档由开关反推，不另存一份，免得两边对不上。
      const LEVELS = [
        { id: 'quiet', name: '安静', art: 'sleep_01', text: '只在壁纸里待着，不主动找你。',
          set: { peek: false, crawler: false, phoneIdle: false, proactive: false, note: 0, cooldown: 30, randomSplash: false } },
        { id: 'company', name: '陪伴', art: 'happy_01', text: '闲时玩手机、写留言，打字时凑过来看。',
          set: { peek: true, crawler: true, phoneIdle: true, proactive: true, note: 0.06, cooldown: 10, randomSplash: false } },
        { id: 'lively', name: '热闹', art: 'cheer_01', text: '留言更勤，互动最多；开屏仍按时间触发。',
          set: { peek: true, crawler: true, phoneIdle: true, proactive: true, note: 0.2, cooldown: 5, randomSplash: false } },
      ];
      function readPrefs() {
        const p = core()?.prefs, s = parts().splashApi;
        const out = {};
        if (p) for (const k of Object.keys(p)) out[k] = p[k].get();
        if (s) { out.splash = s.enabled(); out.randomSplash = s.random(); }
        out.lamp = onByDefault(KEY.lamp); out.light = onByDefault(KEY.light);
        return out;
      }
      function writePref(k, v) {
        const p = core()?.prefs, s = parts().splashApi;
        if (k === 'splash') s?.setEnabled(v);
        else if (k === 'randomSplash') s?.setRandom(v);
        else if (k === 'lamp') { setOn(KEY.lamp, v); if (!v) lamp.clear(); }
        else if (k === 'light') { setOn(KEY.light, v); daylight.paint(); }
        else p?.[k]?.set(v);
      }
      const same = (a, b) => (typeof a === 'number' ? Math.abs(a - b) < 1e-6 : a === b);
      const levelOf = (prefs) => LEVELS.find((l) => Object.keys(l.set).every((k) => same(prefs[k], l.set[k])))?.id || '';

      // ── 跟着时间走的光 ────────────────────────────────────────────────
      const daylight = (() => {
        const PERIODS = [
          { from: 5, id: 'dawn', name: '清晨', dark: 'linear-gradient(200deg, rgba(150,190,255,.16), rgba(255,196,170,.07) 60%, transparent)', light: 'linear-gradient(200deg, rgba(150,190,255,.20), rgba(255,206,186,.14) 60%, transparent)' },
          { from: 8, id: 'day', name: '白天', dark: 'none', light: 'none' },
          { from: 17, id: 'dusk', name: '傍晚', dark: 'linear-gradient(250deg, rgba(255,150,80,.20), rgba(255,110,120,.08) 55%, transparent)', light: 'linear-gradient(250deg, rgba(255,176,104,.26), rgba(255,150,150,.10) 55%, transparent)' },
          { from: 20, id: 'night', name: '夜里', dark: 'linear-gradient(180deg, rgba(30,44,110,.16), rgba(12,18,54,.20))', light: 'linear-gradient(180deg, rgba(96,116,190,.12), rgba(96,116,190,.16))' },
          { from: 23, id: 'late', name: '深夜', dark: 'radial-gradient(60% 70% at 88% 92%, rgba(255,190,110,.16), transparent 70%), linear-gradient(180deg, rgba(6,10,34,.30), rgba(6,10,34,.34))', light: 'radial-gradient(60% 70% at 88% 92%, rgba(255,206,140,.26), transparent 70%), linear-gradient(180deg, rgba(78,94,164,.18), rgba(78,94,164,.20))' },
        ];
        let forced = '';
        const at = (d = new Date()) => {
          if (forced) return PERIODS.find((p) => p.id === forced) || PERIODS[1];
          const hh = d.getHours();
          if (hh < 5) return PERIODS[4];
          let cur = PERIODS[0];
          for (const p of PERIODS) if (hh >= p.from) cur = p;
          return cur;
        };
        function paint() {
          try {
            const layer = document.getElementById('dsh-wallpaper-layer');
            if (!layer) return;
            let el = layer.querySelector('.dsh-aq-light');
            if (!onByDefault(KEY.light)) { el?.remove(); return; }
            if (!el) {
              el = document.createElement('div');
              el.className = 'dsh-aq-light';
              el.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;';
              layer.appendChild(el);
            }
            const isLightTheme = !!core()?.isLight();
            const bg = at()[isLightTheme ? 'light' : 'dark'];
            const dimNow = Number(core()?.wallpaperDim?.());
            const k = Math.min(1, Math.max(0, (Number.isFinite(dimNow) ? dimNow : 0.35) / 0.35));
            el.style.opacity = String((isLightTheme ? 0.5 : 1) * k);
            if (el.dataset.bg !== bg) { el.dataset.bg = bg; el.style.background = bg; }
          } catch { /* 光线失败不影响壁纸 */ }
        }
        return { paint, at, force(id) { forced = id || ''; paint(); }, PERIODS, forced: () => forced };
      })();

      // ── 任务状态小票：贴在输入框上沿，只有纸，没有人物（Q 版和看板娘不同时出现）──────────────────────────
      const lamp = (() => {
        const ID = 'dsh-aq-lamp';
        const LOOK = {
          approval: { title: '等你点头', fallback: '有个操作要你批准' },
          error: { title: '这边翻车了', fallback: '回去看看报错' },
          done: { title: '收工啦', fallback: '活干完了' },
        };
        const waiting = new Map();
        let cur = '', shownMs = 0, timer = 0, el = null, front = false;
        function place() {
          const box = core()?.composer?.();
          const r = box?.getBoundingClientRect();
          if (!el) return;
          const top = !front && r ? document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(12, r.height / 2)) : null;
          const under = !!top && !box.contains(top) && !!(document.querySelector('.aq') || top.closest('[role=dialog],[aria-modal=true],dialog'));
          if (!r || r.width < 120 || under) { el.style.visibility = 'hidden'; return; }
          el.style.visibility = '';
          el.style.left = Math.round(r.left + 18) + 'px';
          el.style.top = Math.round(r.top) + 'px';
        }
        function clear() { clearInterval(timer); timer = 0; cur = ''; el?.remove(); el = null; }
        function show(kind, body, demo) {
          if (!onByDefault(KEY.lamp) || !document.body) return;
          const look = LOOK[kind]; if (!look) return;
          if (cur === 'approval' && waiting.size && kind !== 'approval') return;
          clear();
          cur = kind; shownMs = 0; front = !!demo;
          el = document.createElement('div');
          el.id = ID; el.className = 'k-' + kind;
          el.setAttribute('role', kind === 'done' ? 'status' : 'alert');
          const slip = document.createElement('button'); slip.type = 'button'; slip.title = '点一下收起';
          const b = document.createElement('b'); b.textContent = look.title;
          const sp = document.createElement('span'); sp.textContent = body || look.fallback;
          slip.append(b, sp); slip.addEventListener('click', clear);
          el.append(slip); document.body.appendChild(el);
          place();
          timer = setInterval(() => {
            place();
            if (!document.hidden && el?.style.visibility !== 'hidden') shownMs += 500;
            if ((cur === 'done' && shownMs > 12000) || (cur === 'error' && shownMs > 45000)) clear();
          }, 500);
        }
        function onEvent(e) {
          const ev = e?.detail; if (!ev) return;
          if (ev.kind === 'approval') { waiting.set(ev.id, ev.body); show('approval', ev.body); return; }
          if (ev.kind === 'approval-done') {
            waiting.delete(ev.ref);
            if (waiting.size) show('approval', [...waiting.values()].pop());
            else if (cur === 'approval') clear();
            return;
          }
          show(ev.kind, ev.body);
        }
        return { show, clear, onEvent, current: () => cur };
      })();

      // ── 第一次见面 ────────────────────────────────────────────────────
      const meet = (() => {
        const ID = 'dsh-aq-meet';
        let keyHandler = null;
        function close(done) {
          document.getElementById(ID)?.remove();
          if (keyHandler) { document.removeEventListener('keydown', keyHandler, true); keyHandler = null; }
          if (done) {
            ls.set(KEY.met, '1');
            void fetch('/api/aquarium/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"met":true}' }).catch(() => {});
          }
        }
        function open(demo) {
          close(false);
          const back = document.activeElement;
          const box = document.createElement('div');
          box.id = ID; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '第一次见面');
          const mk = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
          const img = mk('img', 'who'); img.alt = ''; img.draggable = false;
          const say = mk('p', 'say'), body = mk('div', 'body'), foot = mk('div', 'foot');
          const later = mk('button', 'ghost', '以后再说'); later.type = 'button';
          const go = mk('button', 'main', '下一步'); go.type = 'button';
          foot.append(later, go); box.append(img, say, body, foot);
          for (const t of ['keydown', 'keyup', 'pointerdown', 'paste']) box.addEventListener(t, (e) => e.stopPropagation());
          let step = 0, level = 'lively';
          const finish = () => { close(!demo); try { back?.focus?.(); } catch { /* ignore */ } };
          const render = () => {
            body.textContent = '';
            if (step === 0) {
              img.src = chibi('talk_01'); say.textContent = '咚咚。我住进来啦，该怎么叫你？';
              const input = mk('input'); input.type = 'text'; input.maxLength = 7; input.placeholder = '主人'; input.setAttribute('aria-label', '她怎么叫你');
              input.value = readPrefs().userName || '';
              input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) go.click(); });
              body.append(input); go.textContent = '就这么叫'; go.onclick = () => { if (!demo) writePref('userName', input.value); step = 1; render(); };
              setTimeout(() => { try { input.focus({ preventScroll: true }); } catch { /* ignore */ } }, 60);
            } else if (step === 1) {
              img.src = chibi('doubt_01'); say.textContent = '那，要我多热闹？';
              const g = mk('div', 'lv'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', '陪伴强度');
              for (const l of LEVELS) {
                const b = mk('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(level === l.id));
                b.append(mk('b', '', l.name), mk('span', '', l.text));
                b.onclick = () => { level = l.id; for (const x of g.children) x.setAttribute('aria-checked', String(x === b)); };
                g.append(b);
              }
              body.append(g); go.textContent = '就这样'; go.onclick = () => { if (!demo) applyLevel(level); step = 2; render(); };
            } else {
              img.src = chibi('heart_01'); say.textContent = `好，那我去托腮了${demo ? '（预览，没有改动设置）' : ''}`;
              body.append(mk('p', 'tip', '想改随时来，在设置里的「鱼缸」。'));
              later.remove(); go.textContent = '去吧'; go.onclick = finish;
              setTimeout(() => { try { go.focus({ preventScroll: true }); } catch { /* ignore */ } }, 30);
            }
          };
          later.onclick = () => { if (!demo) applyLevel('lively'); finish(); };
          keyHandler = (e) => { if (e.key === 'Escape' && document.getElementById(ID)) { e.stopPropagation(); if (step < 2) later.click(); else finish(); } };
          document.addEventListener('keydown', keyHandler, true);
          render(); document.body.appendChild(box);
        }
        /** 只有全新安装才自动出现；老用户升级、换端口后宿主记过「见过」的都不打扰。 */
        async function maybe(isFresh) {
          if (ls.get(KEY.met) === '1') return;
          if (!isFresh && ls.get(KEY.met) !== 'pending') { ls.set(KEY.met, '1'); return; }
          ls.set(KEY.met, 'pending');
          try { const j = await (await fetch('/api/aquarium/settings', { cache: 'no-store' })).json(); if (j?.settings?.met) { ls.set(KEY.met, '1'); return; } } catch { return; }
          let calm = 0;
          const t = setInterval(() => {
            if (ls.get(KEY.met) === '1') { clearInterval(t); return; }
            if (document.hidden || parts().splashApi?.playing() || !core()?.composerClear?.()) { calm = 0; return; }
            calm += 1; if (calm < 4) return;
            // 首次运行要先拷素材：等她真的出现在壁纸里再打招呼，最多等 40 秒
            const seen = [...document.querySelectorAll('#dsh-wallpaper-layer video')].some((v) => v.readyState >= 2 && Number(getComputedStyle(v).opacity) > .3);
            if (!seen && calm < 80) return;
            clearInterval(t); open(false);
          }, 500);
        }
        return { open, close, maybe };
      })();
      function applyLevel(id) {
        const l = LEVELS.find((x) => x.id === id); if (!l) return;
        for (const [k, v] of Object.entries(l.set)) writePref(k, v);
        // 安静档默认把整个「手欠」彩蛋（吱/放屁/爆炸）和声音都关掉；之后仍可在互动里单独手动打开
        writePref('poke', l.id !== 'quiet');
        writePref('pokeSound', l.id !== 'quiet');
      }

      // ── 样式 ──────────────────────────────────────────────────────────
      const HAND = "'Aquarium Xiaolai','Xiaolai SC','Xiaolai','PingFang SC','Microsoft YaHei',sans-serif";
      const CSS = `
.aq{--ink:var(--dsw-alias-label-primary,#1c2333);--soft:var(--dsw-alias-label-secondary,#596176);--line:color-mix(in srgb,var(--ink) 14%,transparent);--fill:color-mix(in srgb,var(--ink) 5%,transparent);--fill2:color-mix(in srgb,var(--ink) 9%,transparent);--blue:#3d5be0;--link:#3d5be0;--paper:#fffdf8;--pen:#2a3352;--stamp:#b8383e;
  container-type:inline-size;color-scheme:light;color:var(--ink);font-size:14px;line-height:1.55;max-width:860px;
  /* 设置面板固定不透明底色：不跟随壁纸遮罩/外壳透明度，浅色主题也不会和背景融在一起 */
  background:#f5f7fb;border-radius:18px;padding:18px 22px 24px;box-shadow:0 10px 34px rgba(22,34,64,.10)}
body[data-ds-dark-theme] .aq{color-scheme:dark;--ink:var(--dsw-alias-label-primary,#e9edf8);--soft:var(--dsw-alias-label-secondary,#a4adc2);--link:#9db2ff;background:#15171f;box-shadow:0 10px 34px rgba(0,0,0,.34)}
.aq *{box-sizing:border-box}.aq h3{font-size:15px;line-height:1.4;font-weight:700;margin:0}.aq p{margin:0}
.aq-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;max-width:100%;padding:7px 14px;border-radius:10px;border:1px solid var(--line);background:var(--fill);color:inherit;font:inherit;font-size:13px;line-height:1.4;font-weight:500;text-align:center;cursor:pointer}
.aq-btn:hover{background:var(--fill2)}.aq-btn:disabled{opacity:.5;cursor:default}.aq-btn.main{background:var(--blue);border-color:var(--blue);color:#fff}.aq-btn.main:hover{background:#334fcb}.aq-btn.bad{color:var(--stamp)}body[data-ds-dark-theme] .aq-btn.bad{color:#ff9a9d}
.aq :is(button,input,select,a,summary,[tabindex]):focus-visible,#dsh-aq-meet :is(button,input):focus-visible,#dsh-aq-lamp button:focus-visible{outline:2px solid #6c88ff;outline-offset:2px}
.aq-in{height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:var(--fill);color:inherit;font:inherit;font-size:14px;min-width:0}
.aq-in::placeholder{color:var(--soft);opacity:.8}select.aq-in{padding-right:8px}select.aq-in option{color:#1c2333;background:#fff}
.aq-stage{position:relative;height:clamp(200px,37cqw,310px);border-radius:16px;overflow:hidden;background:#05060a;isolation:isolate}
.aq-stage.light{background:#f3f6fa}.aq-stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% 28%;transition:opacity .3s}.aq-stage .still{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:8% 10%;pointer-events:none}
.aq-stage .veil,.aq-stage .tone{position:absolute;inset:0;pointer-events:none}.aq-stage .foot{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:flex-end;gap:12px;padding:44px 18px 14px;background:linear-gradient(0deg,rgba(6,10,30,.72),transparent);color:#fff}
.aq-stage .line{font-family:${HAND};font-size:22px;line-height:1.3;flex:1;min-width:0;text-shadow:0 1px 6px rgba(0,0,0,.45)}.aq-stage .line small{display:block;font:500 12px/1.5 "PingFang SC","Microsoft YaHei",sans-serif;opacity:.88}
.aq-stage .aq-btn{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.34);color:#fff;backdrop-filter:blur(8px);flex:none}.aq-stage .aq-btn:hover{background:rgba(255,255,255,.28)}
.aq-slip{position:absolute;top:-3px;left:20px;width:176px;padding:14px 14px 18px;background:var(--paper);color:var(--pen);font-size:13px;transform:rotate(-1.6deg);transform-origin:50% 0;clip-path:polygon(0 0,100% 0,100% calc(100% - 7px),93.75% 100%,87.5% calc(100% - 7px),81.25% 100%,75% calc(100% - 7px),68.75% 100%,62.5% calc(100% - 7px),56.25% 100%,50% calc(100% - 7px),43.75% 100%,37.5% calc(100% - 7px),31.25% 100%,25% calc(100% - 7px),18.75% 100%,12.5% calc(100% - 7px),6.25% 100%,0 calc(100% - 7px))}
.aq-slip b{display:block;font-size:14px}.aq-slip i{display:block;font-style:normal;font-size:12px;color:#5d6580;margin-bottom:4px}.aq-slip button{display:flex;width:100%;justify-content:space-between;gap:8px;min-height:27px;align-items:center;border:0;border-top:1px dashed #cfc8ba;background:none;color:inherit;font:inherit;padding:3px 0;cursor:pointer}.aq-slip button:hover{color:var(--blue)}.aq-slip button span:last-child{font-weight:700;font-variant-numeric:tabular-nums}
.aq-tabs{display:flex;gap:2px;margin:14px 0 18px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}.aq-tabs::-webkit-scrollbar{display:none}
.aq-tabs button{flex:none;min-height:42px;padding:8px 14px;border:0;background:none;color:var(--soft);font:inherit;font-size:14px;cursor:pointer;box-shadow:none;border-radius:8px 8px 0 0}.aq-tabs button:hover{color:var(--ink);background:var(--fill)}.aq-tabs button:focus-visible{outline-offset:-2px}.aq-tabs button[aria-selected=true]{color:var(--ink);font-weight:700;box-shadow:inset 0 -3px var(--blue)}
.aq-page{display:flex;flex-direction:column;gap:26px}.aq-sec{display:flex;flex-direction:column}.aq-sec>h3{margin-bottom:6px}
.aq-packs{display:flex;flex-direction:column;gap:10px;margin-top:6px}
.aq-pack-one{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:8px 0 4px}.aq-pack-one small{flex:1;min-width:220px;color:var(--soft);font-size:12px;line-height:1.5}.aq-pack-lite{display:inline-flex;align-items:center;gap:6px;color:var(--soft);font-size:13px;cursor:pointer}
.aq-pack{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--fill)}
.aq-pack-main{flex:1;min-width:0}.aq-pack-main b{display:block;font-size:14px}.aq-pack-main small{display:block;margin-top:2px;color:var(--soft);font-size:12px;line-height:1.5}
.aq-pack-meta{flex:none;text-align:right;color:var(--soft);font-size:12px;line-height:1.5}
.aq-pack-progress{height:4px;margin-top:6px;border-radius:2px;overflow:hidden;background:var(--line)}.aq-pack-progress i{display:block;height:100%;background:var(--blue);transition:width .25s ease}
@media (max-width:560px){.aq-pack{flex-wrap:wrap}.aq-pack-meta{text-align:left}}
.aq-row{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:52px;padding:9px 0;border-top:1px solid var(--line)}.aq-row>div:first-child{flex:1;min-width:0}.aq-row .t{font-weight:500}.aq-hint{font-size:13px;line-height:1.5;color:var(--soft)}.aq-row.off .t{color:var(--soft)}
.aq-sw{flex:none;width:46px;height:27px;padding:3px;border:0;border-radius:99px;background:color-mix(in srgb,var(--ink) 30%,transparent);cursor:pointer;transition:background .15s}.aq-sw i{display:block;width:21px;height:21px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}.aq-sw[aria-checked=true]{background:var(--blue)}.aq-sw[aria-checked=true] i{transform:translateX(19px)}.aq-sw:disabled{opacity:.45;cursor:default}
.aq-lv{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:8px}.aq-lv button{position:relative;display:flex;flex-direction:column;gap:3px;min-height:112px;padding:14px 82px 14px 14px;overflow:hidden;text-align:left;border-radius:14px;border:1px solid var(--line);background:var(--fill);color:inherit;font:inherit;cursor:pointer}.aq-lv button:hover{background:var(--fill2)}.aq-lv b{font-size:17px}.aq-lv span{font-size:13px;line-height:1.5;color:var(--soft)}.aq-lv img{position:absolute;right:4px;bottom:-6px;width:80px;pointer-events:none}.aq-lv button[aria-checked=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue);background:color-mix(in srgb,var(--blue) 12%,transparent)}
.aq-author-card{position:relative;display:flex;flex-direction:column;gap:3px;min-height:124px;margin-top:10px;padding:14px 138px 14px 14px;overflow:hidden;border-radius:14px;border:1px solid var(--line);background:var(--fill);color:inherit}.aq-author-card b{font-size:17px}.aq-author-links{font-size:13px;line-height:1.6;color:var(--soft)}.aq-author-card img{position:absolute;right:2px;bottom:-8px;width:114px;pointer-events:none}
.aq-seg{display:inline-flex;flex:none;max-width:100%;padding:3px;border-radius:11px;background:var(--fill2)}.aq-seg button{min-height:32px;padding:4px 13px;border:0;border-radius:8px;background:none;color:var(--soft);font:inherit;font-size:13px;white-space:nowrap;cursor:pointer}.aq-seg button[aria-checked=true]{background:var(--blue);color:#fff;font-weight:600}
.aq-range{padding:12px 0;border-top:1px solid var(--line)}.aq-range .top,.aq-range .ends{display:flex;justify-content:space-between;gap:12px}.aq-range .top b{font-weight:500}.aq-range .ends{font-size:12px;color:var(--soft)}.aq-range input{appearance:none;-webkit-appearance:none;width:100%;margin:6px 0 2px;height:24px;display:block;border-radius:99px;cursor:pointer;background:linear-gradient(90deg,var(--blue) var(--p,50%),color-mix(in srgb,var(--ink) 20%,transparent) 0) center/100% 5px no-repeat}.aq-range input::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:#fff;border:5px solid var(--blue);box-shadow:0 1px 4px rgba(0,0,0,.35)}.aq-range input::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:#fff;border:5px solid var(--blue)}
.aq-lib{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;margin-top:8px}.aq-wall{border-radius:13px;overflow:hidden;border:1px solid var(--line);background:var(--fill)}.aq-wall.on{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue)}.aq-wall .th{position:relative;aspect-ratio:16/9;background:var(--fill2)}.aq-wall .th>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.aq-wall .in{padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px}.aq-wall .nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.aq-wall .ac{display:flex;gap:8px;flex-wrap:wrap}.aq-wall .ac .aq-btn{padding:6px 12px}
.aq-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:150px;border-radius:13px;border:1.5px dashed var(--line);background:none;color:var(--soft);font:inherit;font-size:13px;cursor:pointer;padding:12px}.aq-add b{color:var(--ink);font-size:14px}.aq-add:hover{border-color:var(--blue)}
.aq-fold>summary{display:flex;align-items:center;gap:8px;min-height:24px}.aq-fold>summary::-webkit-details-marker{display:none}.aq-more{border-top:1px solid var(--line)}.aq-more>summary{min-height:48px;display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:500;list-style:none}.aq-more>summary::-webkit-details-marker{display:none}.aq-more>summary:before,.aq-fold>summary:before{content:"";width:7px;height:7px;border:solid currentColor;border-width:0 1.8px 1.8px 0;transform:rotate(-45deg);transition:transform .15s;margin:0 4px}.aq-more[open]>summary:before,.aq-fold[open]>summary:before{transform:rotate(45deg)}
.aq-show{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}.aq-show button{display:flex;align-items:center;gap:8px;min-height:62px;padding:6px 12px 6px 6px;border-radius:13px;border:1px solid var(--line);background:var(--fill);color:inherit;font:inherit;text-align:left;cursor:pointer;line-height:1.4}.aq-show button:hover{background:var(--fill2)}.aq-show button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}.aq-show img{width:52px;height:46px;object-fit:contain;flex:none}
.aq-note{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:color-mix(in srgb,var(--blue) 12%,transparent)}.aq-note.bad{background:color-mix(in srgb,#d6453d 14%,transparent)}.aq-note>span{flex:1 1 220px}
.aq-flow{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.aq-pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.6 ui-monospace,Consolas,monospace;background:var(--fill);border-radius:10px;padding:12px;margin:0 0 10px}
.aq-drop{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(8,12,34,.62);color:#fff;font-size:20px;font-weight:700;pointer-events:none}
#dsh-aq-lamp{position:fixed;z-index:295;transform:translateY(-100%);pointer-events:none;filter:drop-shadow(0 3px 8px rgba(5,10,40,.32));animation:aqup .45s cubic-bezier(.2,.9,.3,1.2)}
#dsh-aq-lamp button{--c:#3d5be0;pointer-events:auto;display:flex;align-items:baseline;gap:10px;max-width:min(420px,70vw);margin:0;padding:13px 16px 8px 14px;border:0;border-left:5px solid var(--c);border-radius:0;background:#fffdf8;color:#2a3352;font:13px/1.5 "PingFang SC","Microsoft YaHei",sans-serif;text-align:left;cursor:pointer;-webkit-mask:conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) 50% 0/12px 6px repeat-x,linear-gradient(#000 0 0) 0 6px/100% 100% no-repeat;mask:conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) 50% 0/12px 6px repeat-x,linear-gradient(#000 0 0) 0 6px/100% 100% no-repeat}
#dsh-aq-lamp b{flex:none;font-size:14px}#dsh-aq-lamp span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#59617c}#dsh-aq-lamp.k-approval button{--c:#e09a1f}#dsh-aq-lamp.k-error button{--c:#c8434a}
html.dsh-phone-hide #dsh-aq-lamp.k-done{opacity:0;pointer-events:none}
.aq a{color:var(--link)}.aq-ver{border:0;background:none;color:inherit;font:inherit;padding:4px 0;cursor:default}
@container (max-width:640px){.aq-lv{grid-template-columns:minmax(0,1fr)}.aq-lv button{min-height:78px}.aq-stage{height:230px}.aq-slip{width:150px;left:12px;font-size:12px;padding:10px 10px 14px}.aq-slip i{display:none}.aq-stage .line{font-size:18px}.aq-tabs button{padding:8px 11px}.aq-row.wide{flex-direction:column;align-items:stretch;gap:8px}.aq-row.wide .aq-in{width:100%!important}}
@keyframes aqup{from{opacity:0;translate:0 26px}}
#dsh-aq-meet{position:fixed;right:max(24px,5vw);bottom:max(24px,8vh);z-index:2147482000;width:min(400px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:22px 22px 18px;border-radius:20px;background:#fffdf8;color:#2a3352;font:14px/1.55 "PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 24px 70px rgba(5,10,40,.42);animation:aqup .5s cubic-bezier(.2,.9,.3,1.1)}#dsh-aq-meet *{box-sizing:border-box}
#dsh-aq-meet .who{width:104px;display:block;margin:0 0 2px -6px}#dsh-aq-meet .say{font-family:${HAND};font-size:25px;line-height:1.35;margin:0 0 14px}#dsh-aq-meet .tip{margin:0;font-size:14px;color:#59617c}#dsh-aq-meet input{width:100%;height:44px;border-radius:12px;border:1.5px solid #c9cfe0;background:#fff;color:#2a3352;padding:0 14px;font:inherit;font-size:16px}
#dsh-aq-meet .lv{display:flex;flex-direction:column;gap:8px}#dsh-aq-meet .lv button{display:flex;gap:12px;align-items:baseline;text-align:left;border-radius:12px;border:1.5px solid #d5daea;background:#fff;color:inherit;font:inherit;padding:11px 14px;cursor:pointer}#dsh-aq-meet .lv b{flex:none;font-size:15px}#dsh-aq-meet .lv span{font-size:13px;color:#59617c}#dsh-aq-meet .lv button[aria-checked=true]{border-color:#3d5be0;background:#eef2ff}
#dsh-aq-meet .foot{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}#dsh-aq-meet .foot button{min-height:40px;padding:8px 18px;border-radius:11px;border:0;font:inherit;font-weight:600;cursor:pointer}#dsh-aq-meet .ghost{background:none;color:#59617c}#dsh-aq-meet .main{background:#3d5be0;color:#fff}
@media (prefers-reduced-motion:reduce){#dsh-aq-lamp,#dsh-aq-meet{animation:none}.aq *{transition:none!important}}
`;

      // ── 小零件 ────────────────────────────────────────────────────────
      const Switch = ({ on, onChange, label, disabled }) => h('button', { type: 'button', role: 'switch', className: 'aq-sw', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, disabled, onClick: () => onChange(!on) }, h('i'));
      const Row = ({ t, hint, children, wide }) => h('div', { className: 'aq-row' + (wide ? ' wide' : '') },
        h('div', null, h('div', { className: 't' }, t), hint ? h('div', { className: 'aq-hint' }, hint) : null), children);
      const Seg = ({ value, options, onChange, label }) => h('div', { className: 'aq-seg', role: 'radiogroup', 'aria-label': label },
        options.map(([v, name]) => h('button', { key: String(v), type: 'button', role: 'radio', 'aria-checked': same(value, v) ? 'true' : 'false', onClick: () => onChange(v) }, name)));
      const Btn = ({ kind, ...p }) => h('button', { type: 'button', className: 'aq-btn' + (kind ? ' ' + kind : ''), ...p });
      const Sec = ({ t, children }) => h('section', { className: 'aq-sec' }, t ? h('h3', null, t) : null, children);
      const More = ({ t, children }) => h('details', { className: 'aq-more' }, h('summary', null, t), h('div', { style: { paddingBottom: '10px' } }, children));
      const Range = ({ t, value, min, max, step, fmt, ends, onChange }) => h('div', { className: 'aq-range' },
        h('div', { className: 'top' }, h('b', null, t), h('span', { className: 'aq-hint' }, fmt(value))),
        h('input', { type: 'range', min, max, step, value, style: { '--p': `${Math.round((value - min) / (max - min) * 1000) / 10}%` }, 'aria-label': t, 'aria-valuetext': fmt(value), onChange: (e) => onChange(Number(e.target.value)) }),
        ends ? h('div', { className: 'ends' }, h('span', null, ends[0]), h('span', null, ends[1])) : null);
      const pct = (v) => `${Math.round(v * 100)}%`;

      // ── 小剧场 ────────────────────────────────────────────────────────
      // clips 在设置页的舞台里直接演；desk 是完整版（带台词、手机画面、玻璃水痕），等设置页让开后在桌面上演。
      const SHOWS = [
        { id: 'peek', name: '凑近偷看', art: 'sus_01', line: '在写什么，给本鱼看看', clips: ['peek-in', 'peek-hold', 'peek-back'], desk: 'peek', when: '你连续打字时' },
        { id: 'tease', name: '摇草捣乱', art: 'chuckle_01', line: '晃一晃，你还写得下去吗', clips: ['tease-in', 'tease-loop', 'tease-out'], desk: 'tease', when: '打字时偶尔出现' },
        { id: 'snack', name: '偷吃', art: 'chew_01', line: '我刚刚什么也没吃', clips: ['snack'], desk: 'snack', when: '你闲下来时' },
        { id: 'phone', name: '玩手机', art: 'grin_01', line: '再刷一条就放下', clips: ['phone-enter', 'phone-loop1', 'phone-react-giggle', 'phone-exit'], desk: 'phone', when: '你闲下来时' },
        { id: 'book', name: '看书', art: 'happy_01', line: '你看你的，我看会儿书', clips: ['book-enter', 'book-loop', 'book-loop', 'book-loop', 'book-loop', 'book-exit'], desk: 'book', when: '你闲下来时' },
        { id: 'game', name: '玩掌机', art: 'cheer_01', line: '再玩一局就收起来', clips: ['game-enter', 'game-loop', 'game-loop', 'game-react', 'game-loop', 'game-loop', 'game-exit'], desk: 'game', when: '你闲下来时' },
        { id: 'news', name: '看新闻', art: 'talk_01', line: '有件有意思的事，想指给你看', clips: null, still: 'talk_01', desk: 'phone:news', when: '你闲着的时候' },
        { id: 'moments', name: '刷朋友圈', art: 'heart_01', line: '看看大家都在干嘛', clips: null, still: 'heart_01', desk: 'phone:moments', when: '你闲着的时候' },
        { id: 'caught', name: '被撞见', art: 'oops_01', line: '……被发现了', clips: null, still: 'oops_01', desk: 'phone:caught', when: '你突然动鼠标/碰键盘时' },
        { id: 'ilu', name: '玻璃留言', art: 'heart_01', line: '趁你不在，写给你的', clips: ['note-write'], desk: 'ilu', when: '你离开一会儿后' },
        { id: 'fish', name: '画小鱼', art: 'joy_01', line: '画得像吧', clips: ['note-write-fish'], desk: 'fish', when: '你离开一会儿后' },
        { id: 'pull', name: '隔玻璃拉鱼', art: 'cheer_01', line: '过来，别躲', clips: ['pull'], desk: 'pull', when: '你夸她时' },
        { id: 'bored', name: '整理头发', art: 'sulk_01', line: '没人理我，那就玩会儿头发', clips: ['bored-b'], desk: 'bored', when: '好久没人理她时' },
        { id: 'pout', name: '生气', art: 'pout_01', line: '哼', clips: ['pout'], when: '你逗她时' },
        { id: 'yawn', name: '打哈欠', art: 'half_01', line: '有点困了', clips: ['yawn'], desk: 'yawn', when: '很久没人理她时' },
        { id: 'sleep', name: '睡着又被叫醒', art: 'sleep_01', line: '我没睡，我在想事情', clips: ['sleep', 'wake'], when: '你离开很久再回来' },
        { id: 'paper', name: '翻完资料回来', art: 'oops_01', line: '找到了，都在这儿', clips: ['leave', 'return-paper'], when: '她帮你干活时' },
        { id: 'crawl', name: '绕着输入框钓鱼', art: 'cat_01', line: '你不回来，我就钓一条', clips: null, still: 'cat_01', desk: 'crawl', when: '她睡着后（午休/夜里约 10 分钟，平时约 30 分钟）' },
      ];
      const OPENINGS = [['1', '叫醒她', 'sleep_01'], ['2', '偷吃被抓', 'chew_03'], ['3', '敲玻璃', 'talk_01'], ['4', '连敲三下', 'joy2_01'], ['5', '深夜抱枕', 'half_01'], ['crosstalk', '？？？', 'shock_01']];
      const crosstalkUnlocked = () => { try { return !!(core()?.dex?.load?.()?.ach?.crosstalk); } catch { return false; } };

      const stageScrim = (light, dim) => {
        const e = Math.min(1, Math.max(0, Number.isFinite(Number(dim)) ? Number(dim) : 0.35));
        if (!light) return e;
        return e <= 0.35 ? e * 0.35 : 0.1225 + (e - 0.35) / 0.65 * (1 - 0.1225);
      };
      function Stage({ st, show, onEnd, foot, slip }) {
        const refs = [useRef(null), useRef(null)];
        const front = useRef(0), seq = useRef(0);
        const light = !!core()?.isLight(st);
        const suffix = light ? '-w' : '';
        const list = show?.clips;
        const still = show?.still || '';
        const endRef = useRef(onEnd); endRef.current = onEnd;
        useEffect(() => {
          if (still) return undefined;
          const my = ++seq.current; let i = 0, retry = 0, timer = 0, playSeq = 0;
          const names = list && list.length ? list : null;
          const play = (name, loop) => {
            const back = refs[1 - front.current].current, cur = refs[front.current].current;
            if (!back || my !== seq.current) return;
            const token = ++playSeq;
            back.loop = loop; back.muted = true;
            back.playbackRate = /^(book|game)-/.test(name) ? (name === 'book-loop' ? 0.6 : 0.8) : 1;
            back.onplaying = () => {
              if (my !== seq.current) return; retry = 0;
              // 和桌面壁纸一样只渐变上面那层，避免两层同时半透明透出深底闪一下。
              // refs[1] 在 DOM 里排在 refs[0] 后面，是上面那层。
              if (refs[1].current === back) {
                back.style.opacity = '1';
                if (cur) {
                  cur.pause(); cur.onended = null;
                  setTimeout(() => { if (my === seq.current && token === playSeq) cur.style.opacity = '0'; }, 350);
                }
              } else {
                back.style.transition = 'none';
                back.style.opacity = '1';
                void back.offsetWidth;
                back.style.transition = '';
                if (cur) { cur.style.opacity = '0'; cur.pause(); cur.onended = null; }
              }
              front.current = refs[0].current === back ? 0 : 1; back.onplaying = null;
            };
            back.onended = () => { if (my === seq.current && !loop) next(); };
            back.onerror = () => { if (my !== seq.current) return; if (!loop) next(); else if (retry < 3) { retry += 1; timer = setTimeout(() => play(name, loop), 1500 * retry); } };
            back.src = `/api/wallpaper/segment/${name}${suffix}`;
            back.play().catch(() => {});
          };
          const next = () => { if (names && i < names.length) play(names[i++], false); else { if (names) endRef.current?.(); else play('idle', !reduced()); } };
          next();
          return () => { seq.current += 1; clearTimeout(timer); };
        }, [show?.token || '', suffix, still]);
        useEffect(() => () => { for (const r of refs) { const v = r.current; if (v) { v.onplaying = v.onended = v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); } } }, []);
        const vs = { filter: st.blur > 0 ? `blur(${st.blur / 3}px)` : 'none' };
        return h('div', { className: 'aq-stage' + (light ? ' light' : '') },
          still
            ? h('img', { className: 'still', src: chibi(still), alt: '', draggable: false })
            : h('div', { style: { position: 'absolute', inset: 0, opacity: st.opacity ?? 1 } },
              h('video', { ref: refs[0], muted: true, playsInline: true, preload: 'auto', style: vs, 'aria-hidden': 'true' }),
              h('video', { ref: refs[1], muted: true, playsInline: true, preload: 'auto', style: vs, 'aria-hidden': 'true' })),
          h('div', { className: 'veil', style: { background: light ? '#F3F6FA' : '#000', opacity: stageScrim(light, st.dim) } }),
          onByDefault(KEY.light) ? h('div', { className: 'tone', style: { background: daylight.at()[light ? 'light' : 'dark'] } }) : null,
          slip, h('div', { className: 'foot' }, foot));
      }

      function Slip({ go }) {
        const [n, setN] = useState({});
        const dex = core()?.dex;
        useEffect(() => {
          let live = true;
          const pull = async () => {
            const get = async (u) => { try { const j = await (await fetch(u, { cache: 'no-store' })).json(); return Array.isArray(j.items) ? j : null; } catch { return null; } };
            const [t, i] = await Promise.all([get('/api/aquarium/todos'), get('/api/aquarium/ideas')]);
            if (live) setN({ no: t?.receipt?.no, todo: t ? t.items.filter((x) => !x.done).length : '—', idea: i ? i.items.filter((x) => !(x.realizedAt || x.done)).length : '—' });
          };
          void pull(); return () => { live = false; };
        }, []);
        const s = dex?.summary?.() || {};
        const now = new Date();
        const line = (k, v, tab) => h('button', { type: 'button', onClick: () => go(tab) }, h('span', null, k), h('span', null, v));
        return h('div', { className: 'aq-slip' },
          h('b', null, '今日小票'),
          h('i', null, `${n.no ? `NO.${String(n.no).padStart(4, '0')} · ` : ''}${now.getMonth() + 1} 月 ${now.getDate()} 日`),
          line('待办', n.todo ?? '…', 'todo'), line('灵感', n.idea ?? '…', 'todo'),
          line('图鉴', `${s.got || 0} / ${s.total || 0}`, 'dex'), line('等过你', s.waited || '0 分钟', 'dex'));
      }

      // ── 素材包（按需下载的重素材）────────────────────────────────────
      async function packsRequest(path, body) {
        const res = await fetch('/api/aquarium/packs' + path, body ? {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        } : undefined);
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j.ok === false) throw new Error(j.error || (Array.isArray(j.rejected) ? j.rejected.join('；') : '') || `HTTP ${res.status}`);
        return j;
      }
      function PacksPage({ c, onInstalled }) {
        const [data, setData] = useState(null);
        const [err, setErr] = useState('');
        const [notice, setNotice] = useState('');
        const [busy, setBusy] = useState('');
        const [lite, setLite] = useState(() => { try { return localStorage.getItem('dsh-aquarium:packs-lite') === '1'; } catch { return false; } });
        const seen = useRef(null);
        const load = useCallback(async () => {
          try { setData(await packsRequest('')); setErr(''); }
          catch (e) { setErr(`读不到素材包清单：${e?.message || e}`); }
        }, []);
        useEffect(() => { void load(); }, [load]);
        const anyActive = !!data?.packs?.some((p) => p.job && (p.job.status === 'downloading' || p.job.status === 'extracting'));
        useEffect(() => {
          if (!anyActive) return undefined;
          const t = setInterval(() => { void load(); }, 700);
          return () => clearInterval(t);
        }, [anyActive, load]);
        const themeIsLight = () => { try { return !document.body?.hasAttribute('data-ds-dark-theme'); } catch { return false; } };
        const applyAfterInstall = useCallback(async (newlyIds) => {
          if (!c) return false;
          try {
            const [stRes, pkRes] = await Promise.all([c.api('/state'), packsRequest('')]);
            const state = stRes?.state || {};
            const installed = new Set((pkRes?.packs || []).filter((p) => p.installed).map((p) => p.id));
            const light = themeIsLight();
            const segBase = light ? 'segments-light' : 'segments-dark';
            const segIds = [segBase, segBase + '-lite'];
            const galleryIds = ['gallery', 'gallery-lite'];
            const targetId = light ? 'bb380d3c4f2349909a4c354eccf79258' : '95f0b72b2f684d3a849551f014534b94';
            const ids = new Set(newlyIds || []);
            const items = state.items || [];
            const active = items.find((it) => it.id === state.activeId);
            const activeBuiltin = active && (active.id === '95f0b72b2f684d3a849551f014534b94' || active.id === 'bb380d3c4f2349909a4c354eccf79258');
            let changed = false;
            const wantPick = galleryIds.some((id) => ids.has(id)) || segIds.some((id) => ids.has(id));
            const hasGallery = galleryIds.some((id) => installed.has(id));
            if (hasGallery && wantPick && items.some((it) => it.id === targetId)) {
              const isOtherTheme = activeBuiltin && state.activeId !== targetId;
              if (!state.activeId || isOtherTheme) {
                try { await c.api('/apply', { id: targetId }); changed = true; } catch { /* ignore */ }
              }
            }
            if (wantPick && segIds.some((id) => installed.has(id))) {   // 只装字体 / 开屏时不碰用户自己关掉的状态
              const hasActive = changed ? items.some((it) => it.id === targetId) : !!activeBuiltin;   // 用自己视频的人不自动打开，否则会被片段盖住
              if (hasActive && state.states !== true) {
                try { await c.api('/config', { patch: { states: true } }); changed = true; } catch { /* ignore */ }
              }
            }
            return changed;
          } catch { return false; }
        }, [c]);
        useEffect(() => {
          if (!data || !Array.isArray(data.packs)) return;
          const prev = seen.current;
          const next = {};
          const newly = [];
          for (const p of data.packs) {
            next[p.id] = !!p.installed;
            if (prev && !prev[p.id] && p.installed) newly.push(p.id);
          }
          seen.current = next;
          if (!newly.length) return;
          const backed = newly.reduce((sum, id) => sum + Number(((data.packs.find((x) => x.id === id) || {}).job || {}).backedUp || 0), 0);
          const backupNote = backed > 0 ? `你换过的 ${backed} 个文件已留底（文件名带 .user-…）；` : '';
          setNotice(`${backupNote}素材已安装好，正在按当前主题处理壁纸和状态…`);
          void (async () => {
            const changed = await applyAfterInstall(newly);
            try { onInstalled?.(); } catch { /* ignore */ }
            setNotice(backupNote + (changed
              ? '素材已安装好，已按当前主题选中壁纸并打开「跟随对话状态」；刷新页面后生效。'
              : '素材已安装好，刷新页面后生效。'));
          })();
        }, [data, onInstalled, applyAfterInstall]);
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const runSequence = async (ids) => {
          setBusy('sequence'); setErr(''); setNotice('');
          try {
            for (const id of ids) {
              let j = await packsRequest(''); setData(j);
              let p = (j.packs || []).find((x) => x.id === id);
              if (!p || p.installed) continue;
              await packsRequest('/install', { id });
              for (;;) {
                await sleep(700);
                j = await packsRequest(''); setData(j);
                p = (j.packs || []).find((x) => x.id === id);
                const working = p?.job?.status === 'downloading' || p?.job?.status === 'extracting';
                if (!p || (p.installed && !working)) break;   // 等收尾做完，不然下一个包会收到 409
                if (p.job?.status === 'error') throw new Error(p.job.error || `「${p.name}」安装失败`);
              }
            }
            return true;
          } catch (e) { setErr(`下载失败：${e?.message || e}`); return false; }
          finally { setBusy(''); }
        };
        const install = async (id) => {
          const hasGallery = (data?.packs || []).some((p) => (p.id === 'gallery' || p.id === 'gallery-lite') && p.installed);
          const galleryId = id.endsWith('-lite') ? 'gallery-lite' : 'gallery';
          const ids = id.startsWith('segments-') && !hasGallery ? [galleryId, id] : [id];
          const ok = await runSequence(ids);
          if (!ok) return;
          const latest = await packsRequest(''); setData(latest);
          const backed = ids.reduce((sum, id) => sum + Number((((latest.packs || []).find((x) => x.id === id) || {}).job || {}).backedUp || 0), 0);
          const changed = await applyAfterInstall(ids);
          try { onInstalled?.(); } catch { /* ignore */ }
          setNotice(`${backed > 0 ? `你换过的 ${backed} 个文件已留底（文件名带 .user-…）；` : ''}${changed ? '安装完成，已按当前主题处理壁纸和状态；刷新页面后生效。' : '安装完成，刷新页面后生效。'}`);
        };
        const oneClick = async () => {
          const light = themeIsLight();
          const suffix = lite ? '-lite' : '';
          const ids = ['gallery' + suffix, (light ? 'segments-light' : 'segments-dark') + suffix, 'splash' + suffix, 'fonts'];
          const ok = await runSequence(ids);
          if (!ok) return;
          const latest = await packsRequest(''); setData(latest);
          const backed = ids.reduce((sum, id) => sum + Number((((latest.packs || []).find((x) => x.id === id) || {}).job || {}).backedUp || 0), 0);
          const changed = await applyAfterInstall(ids);
          try { onInstalled?.(); } catch { /* ignore */ }
          if (!document.querySelector('.aq-pack-one')) return;   // 已经离开这一页，可能正在打字，不替他刷新
          setNotice(`${backed > 0 ? `你换过的 ${backed} 个文件已留底（文件名带 .user-…）；` : ''}${changed ? '一键装好了，已按当前主题选中壁纸并打开「跟随对话状态」，正在刷新页面…' : '一键装好了，正在刷新页面…'}`);
          setTimeout(() => { try { location.reload(); } catch { /* ignore */ } }, 900);
        };
        const remove = async (id, name) => {
          if (typeof window !== 'undefined' && typeof window.confirm === 'function'
            && !window.confirm(`确定删除「${name || id}」吗？删除后对应素材需要重新下载。`)) return;
          setBusy(id); setErr(''); setNotice('');
          try {
            const j = await packsRequest('/remove', { id });
            await load();
            if (j.kept) setNotice(`有 ${j.kept} 个文件不是官方版本，已保留没删。`);
          } catch (e) { setErr(`删除失败：${e?.message || e}`); }
          finally { setBusy(''); }
        };
        const packs = data?.packs || [];
        const busyAny = !!busy || anyActive;
        const light = themeIsLight();
        const suffix = lite ? '-lite' : '';
        const themePack = (light ? 'segments-light' : 'segments-dark') + suffix;
        const needIds = ['gallery' + suffix, themePack, 'splash' + suffix, 'fonts'];
        const missingBytes = needIds.reduce((sum, id) => {
          const p = packs.find((x) => x.id === id);
          return sum + (p && !p.installed ? Number(p.size || 0) : 0);
        }, 0);
        const hasTwin = (id) => { const twin = id.endsWith('-lite') ? id.slice(0, -5) : `${id}-lite`; return packs.some((x) => x.id === twin && x.installed); };
        const hasGallery = packs.some((p) => (p.id === 'gallery' || p.id === 'gallery-lite') && p.installed);
        const hasSeg = packs.some((p) => p.id.startsWith('segments-') && p.installed);
        return h('div', { className: 'aq-page' },
          h(Sec, { t: '素材包' },
            h('p', { className: 'aq-hint' }, '安装包只带核心；壁纸、开屏、字体这些重素材按需下载，装在本机 ~/.dsh/wallpaper，不会上传。'),
            packs.length ? h('div', { className: 'aq-pack-one' },
              h(Btn, { kind: 'main', onClick: oneClick, disabled: busyAny }, busy === 'sequence' ? '正在安装…' : `一键装好（${light ? '浅色' : '深色'}${lite ? ' · 轻量' : ''}）`),
              h('label', { className: 'aq-pack-lite' }, h(Switch, { on: lite, label: '轻量素材', onChange: (v) => { setLite(v); try { localStorage.setItem('dsh-aquarium:packs-lite', v ? '1' : '0'); } catch { /* ignore */ } } }), h('span', null, '轻量素材（4 Mbps，省空间）')),
              h('small', null, missingBytes > 0
                ? `按当前主题装好图库、壁纸片段、开屏和字体，还需约 ${(missingBytes / 1048576).toFixed(0)} MB。`
                : '当前主题需要的素材都齐了。')) : null,
            !hasGallery && hasSeg ? h('div', { className: 'aq-note' }, h('span', null, '壁纸片段包要配合「内置图库包」才会显示画面。'), h(Btn, { onClick: () => install('gallery') }, '安装内置图库包')) : null,
            notice ? h('div', { className: 'aq-note', role: 'status' }, h('span', null, notice), h(Btn, { onClick: () => location.reload() }, '刷新页面')) : null,
            err ? h('div', { className: 'aq-note bad', role: 'alert' }, h('span', null, err), h(Btn, { onClick: () => { setErr(''); void load(); } }, '重新读取')) : null,
            !data && !err ? h('p', { className: 'aq-hint' }, '正在读取素材包清单…') : null,
            packs.length ? h('div', { className: 'aq-packs' }, packs.map((p) => {
              const job = p.job || {};
              const active = job.status === 'downloading' || job.status === 'extracting';
              const pct = job.total > 0 ? Math.min(100, Math.round((job.received / job.total) * 100)) : 0;
              return h('div', { className: 'aq-pack', key: p.id },
                h('div', { className: 'aq-pack-main' },
                  h('b', null, p.name),
                  h('small', null, p.desc),
                  active ? h('div', { className: 'aq-pack-progress' }, h('i', { style: { width: (job.status === 'extracting' ? 100 : pct) + '%' } })) : null,
                  job.status === 'error' ? h('small', { style: { color: 'var(--stamp)' } }, `上次失败：${job.error || '未知错误'}`) : null),
                h('div', { className: 'aq-pack-meta' },
                  h('div', null, `${(Number(p.size || 0) / 1048576).toFixed(0)} MB`),
                  p.installed ? h('div', null, '已安装')
                    : active ? h('div', null, job.status === 'downloading' ? `下载中 ${pct}%` : '解压中…')
                      : hasTwin(p.id) ? h('div', null, '已装另一版')
                      : p.partial ? h('div', null, `可更新 · 已有 ${p.present || 0}/${p.fileCount || 0}（不下也能用）`)
                        : h('div', null, '未安装')),
                p.installed
                  ? h(Btn, { onClick: () => remove(p.id, p.name), disabled: busyAny }, '删除')
                  : h(Btn, { kind: 'main', onClick: () => install(p.id), disabled: busyAny || active }, active ? '安装中…' : (hasTwin(p.id) ? '换成这版' : p.partial ? '更新' : '下载')));
            })) : null,
            h('p', { className: 'aq-hint' }, '「一键装好」会下载当前主题需要的素材并自动选中对应壁纸、打开「跟随对话状态」；单独下载也可以，装完刷新页面生效。旧版已存在的片段会显示「可更新」，不下也能继续用；更新会按整包补齐新片段。')));
      }

      // ── 设置页 ────────────────────────────────────────────────────────
      const TABS = [['home', '她'], ['look', '外观'], ['act', '互动'], ['show', '小剧场'], ['packs', '素材包'], ['todo', '待办与灵感'], ['dex', '图鉴'], ['more', '更多']];
      function AquariumSettings() {
        const c = core();
        const [tab, setTabRaw] = useState(() => { const t = ls.get(KEY.tab); return TABS.some((x) => x[0] === t) ? t : 'home'; });
        const [st, setSt] = useState(null);
        const [err, setErr] = useState('');
        const [prefs, setPrefs] = useState(readPrefs);
        const [undo, setUndo] = useState(null);
        const [show, setShow] = useState(null);
        const [wait, setWait] = useState('');
        const [dev, setDev] = useState(() => ls.get(KEY.dev) === '1');
        const [askStates, setAskStates] = useState(() => ls.get('dsh-aquarium:states-prompt-v1') !== '1');
        const root = useRef(null);
        const setTab = (t) => { setTabRaw(t); ls.set(KEY.tab, t); setShow(null); };

        const load = useCallback(async () => {
          try { const j = await c.api('/state'); setSt(j.state); c.applyState(j.state); setErr(''); }
          catch (e) { setErr(`读不到设置：${e?.message || e}`); }
        }, []);
        useEffect(() => { if (c) void load(); }, [load]);
        useEffect(() => {
          const f = (e) => setWait(e.detail?.text || '');
          window.addEventListener('dsh-aquarium:desk', f);
          return () => window.removeEventListener('dsh-aquarium:desk', f);
        }, []);

        // 拖滑杆时先只改画面，停手 220ms 才存一次；关页面前没存完的也补存。
        const pend = useRef({}), saveT = useRef(0);
        const flush = useCallback(async () => {
          clearTimeout(saveT.current); saveT.current = 0;
          const patch = pend.current; pend.current = {};
          if (!Object.keys(patch).length) return;
          try {
            const j = await c.api('/config', { patch });
            const merged = { ...j.state, ...pend.current };
            setSt(merged); c.applyState(merged); c.changed(); setErr('');
          } catch (e) { setErr(`没存上：${e?.message || e}`); void load(); }
        }, [load]);
        useEffect(() => () => { void flush(); }, [flush]);
        const save = (patch, now) => {
          Object.assign(pend.current, patch);
          setSt((old) => { const next = { ...old, ...patch }; c.applyState(next); return next; });
          clearTimeout(saveT.current); saveT.current = setTimeout(flush, now ? 0 : 220);
        };
        const pref = (k, v) => { writePref(k, v); setPrefs(readPrefs()); setUndo(null); };
        const pickLevel = (id) => {
          const before = readPrefs();
          applyLevel(id); setPrefs(readPrefs());
          setUndo(levelOf(before) === '' ? before : null);
        };

        if (!c) return h('div', { className: 'aq' }, h('style', null, CSS), h('p', null, '壁纸部分没有启动成功，请重启 DSH。还不行的话，把控制台里 [dsh-aquarium] 开头的报错发给作者。'));
        if (!st) return h('div', { className: 'aq' }, h('style', null, CSS), h('div', { className: 'aq-note' + (err ? ' bad' : '') }, h('span', null, err || '正在叫她…'), err ? h(Btn, { onClick: load }, '再试一次') : null));

        const level = levelOf(prefs);
        const sw = (k, t, hint, extra) => h(Row, { t, hint, key: k }, h(Switch, { on: !!prefs[k], label: t, disabled: extra?.disabled, onChange: (v) => pref(k, v) }));
        const needStates = st.states !== true || st.enabled === false;
        const playShow = (s) => { if (s.clips) setShow({ ...s, token: s.id + ':' + Date.now() }); else setShow({ ...s, token: '' }); try { root.current?.scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ } };
        const onDesk = (key) => { if (needStates) setWait('先在「外观 → 更多调整」里打开「跟随对话状态」。'); else c.desk(key); };

        // 舞台下沿：平时一句问候；演出时换成她的台词。
        const period = daylight.at();
        const greet = { dawn: '早，今天从哪件事开始？', day: '我在，你忙你的。', dusk: '天快黑了，歇一会儿？', night: '还在写呀，我陪着。', late: '很晚了，早点睡。' }[period.id];
        const foot = show
          ? [h('div', { className: 'line', key: 'l' }, show.line, h('small', null, `${show.name} · ${show.when}`)), show.desk ? h(Btn, { key: 'b', onClick: () => onDesk(show.desk) }, '在桌面上演完整版') : null]
          : [h('div', { className: 'line', key: 'l' }, st.enabled === false ? '我先回后台待着了。' : greet, h('small', null, `现在是${period.name}`))];

        const page = {
          home: () => h('div', { className: 'aq-page' },
            (st.items || []).length === 0 ? h('div', { className: 'aq-note' }, h('span', null, '还没有壁纸素材。先去「素材包」下载内置图库，或导入自己的视频。'), h(Btn, { kind: 'main', onClick: () => setTab('packs') }, '去素材包')) : null,
            st.states === false && askStates ? h('div', { className: 'aq-note' }, h('span', null, '她现在只会循环一段视频。打开「跟随对话状态」，她会离开、回来、睡着。'),
              h(Btn, { kind: 'main', onClick: () => { ls.set('dsh-aquarium:states-prompt-v1', '1'); setAskStates(false); save({ states: true }, true); } }, '让她动起来'),
              h(Btn, { onClick: () => { ls.set('dsh-aquarium:states-prompt-v1', '1'); setAskStates(false); } }, '先不用')) : null,
            h(Sec, { t: '要她多热闹' },
              h('div', { className: 'aq-lv', role: 'radiogroup', 'aria-label': '陪伴强度' }, LEVELS.map((l) => h('button', { key: l.id, type: 'button', role: 'radio', 'aria-checked': level === l.id ? 'true' : 'false', onClick: () => pickLevel(l.id) },
                h('b', null, l.name), h('span', null, l.text), h('img', { src: chibi(l.art), alt: '', draggable: false })))),
              level === '' ? h('p', { className: 'aq-hint', style: { marginTop: '8px' } }, '现在是你自己调过的搭配。选一档会把「互动」里的开关一起换掉。') : null,
              undo ? h('div', { className: 'aq-note', style: { marginTop: '10px' } }, h('span', null, '已经换好了。'), h(Btn, { onClick: () => { for (const k of Object.keys(LEVELS[0].set)) writePref(k, undo[k]); setPrefs(readPrefs()); setUndo(null); } }, '换回我原来的')) : null),
            h(Sec, { t: '称呼' },
              h(Row, { t: '她怎么叫你', wide: true }, h('input', { className: 'aq-in', style: { width: '200px' }, 'aria-label': '她怎么叫你', maxLength: 7, placeholder: '主人', value: prefs.userName || '', onChange: (e) => pref('userName', e.target.value) })),
              h(Row, { t: '你怎么叫她', hint: '可以写几个，用逗号隔开', wide: true }, h('input', { className: 'aq-in', style: { width: '200px' }, 'aria-label': '你怎么叫她', maxLength: 60, placeholder: '小鲸，咪咪', value: prefs.petNames || '', onChange: (e) => pref('petNames', e.target.value) }))),
            h(Sec, null, h(Row, { t: '让她待在这里', hint: '关掉就恢复 DSH 原来的样子，设置都会留着。' }, h(Switch, { on: st.enabled !== false, label: '让她待在这里', onChange: (v) => save({ enabled: v }, true) })))),

          look: () => h(LookPage, { st, save, setSt, setErr, prefs, sw, setAskStates }),

          act: () => h('div', { className: 'aq-page' },
            needStates ? h('div', { className: 'aq-note' }, h('span', null, '她现在没有跟着对话动，下面大部分互动不会出现。'), h(Btn, { kind: 'main', onClick: () => save({ enabled: true, states: true }, true) }, '让她动起来')) : null,
            h(Sec, { t: '你在的时候' }, sw('fish', '小胖鱼', '右下角会说话的那团，可以拖走。'),
              sw('poke', '戳小胖鱼', '小胖鱼会爆炸。'),
              sw('pokeSound', '小胖鱼的声音', '安静模式默认关闭。', { disabled: !prefs.poke }),
              sw('lamp', '任务状态灯', '要你批准、出错、跑完时，输入框上会贴一张小票。'), sw('peek', '打字时凑近偷看')),
            h(Sec, { t: '你闲着的时候' }, sw('phoneIdle', '自己玩手机'), sw('proactive', '举手机提醒你', '早、中、晚各最多一次，比如「该睡了」。'),
              h(Row, { t: '在玻璃上留言' }, h(Seg, { label: '玻璃留言频率', value: prefs.note, options: [[0, '不写'], [0.06, '偶尔'], [0.2, '常写']], onChange: (v) => pref('note', v) }))),
            h(Sec, { t: '你离开以后' }, sw('crawler', '绕着输入框钓鱼', '她睡着后开始（午休和夜里约 10 分钟，平时约 30 分钟），钓到的会进图鉴。')),
            h(Sec, { t: '她干活的时候' }, sw('toss', '翻资料时扔纸', '长任务里从右边扔纸、书和文件，最费显卡；关掉只停这段和它的台词，不影响角色离开/回来、待办和待办小票。')),
            h(Sec, { t: '打开 DSH 的时候（启动动画）' }, sw('splash', '每天第一次演一段开屏', '默认按离开时长 / 深夜时段触发；Windows 开启「减少动态效果」时不会自动播。'), sw('randomSplash', '每次启动都随机演一段', '默认关闭；打开后不看时间，每次启动从可用版本里随机一版。', { disabled: !prefs.splash })),
            h(Sec, { t: '聊天的时候' }, h(Row, { t: '举手机给你看的间隔', hint: '说「给我看看你和小克的聊天」试试。' },
              h('select', { className: 'aq-in', 'aria-label': '举手机给你看的间隔', value: String(prefs.cooldown), onChange: (e) => pref('cooldown', Number(e.target.value)) },
                [...new Set([0, 5, 10, 30, 60, prefs.cooldown])].sort((a, b) => a - b).map((m) => h('option', { key: m, value: String(m) }, m ? `至少隔 ${m} 分钟` : '不限制'))))),
            h(NotifyPart)),

          packs: () => h(PacksPage, { c, onInstalled: () => { void load(); } }),

          show: () => h('div', { className: 'aq-page' },
            wait ? h('div', { className: 'aq-note', role: 'status' }, h('span', null, wait), c.deskPending() ? h(Btn, { onClick: () => c.deskCancel() }, '不演了') : null) : null,
            h(Sec, { t: '她会做的事' }, h('p', { className: 'aq-hint' }, '点一个，就在上面演，不用关设置页。'),
              h('div', { className: 'aq-show' }, SHOWS.map((s) => h('button', { key: s.id, type: 'button', 'aria-pressed': show?.id === s.id ? 'true' : 'false', onClick: () => playShow(s) }, h('img', { src: chibi(s.art), alt: '', loading: 'lazy' }), h('span', null, s.name))))),
            h(Sec, { t: '开屏' }, h('p', { className: 'aq-hint' }, '会全屏播放。大多点一下就能跳过。'),
              h('div', { className: 'aq-show' }, OPENINGS.map(([v, name, art]) => {
                const locked = v === 'crosstalk' && !crosstalkUnlocked();
                return h('button', {
                  key: v, type: 'button', disabled: locked,
                  title: locked ? '先撞见她一次，解锁成就后才能回放' : (v === 'crosstalk' ? '小绿龙插播' : undefined),
                  style: locked ? { filter: 'grayscale(1)', opacity: .42, cursor: 'default' } : undefined,
                  onClick: () => {
                    if (locked) return;
                    Promise.resolve(parts().splashApi?.preview(v)).then((ok) => {
                      if (!ok) setWait('这段开屏没播出来。可能是开屏素材包没装、还没解锁，或另一段还没播完。');
                    });
                  },
                }, h('img', { src: chibi(art), alt: '', loading: 'lazy' }), h('span', null, locked ? '？？？ · 未解锁' : (v === 'crosstalk' ? '小绿龙插播' : name)));
              })))),

          todo: () => h(c.TodoIdeaSettings),
          dex: () => h(c.dex.Panel, { bare: true }),
          more: () => h(MorePage, { dev, setDev, onDesk, wait, c }),
        };
        const stageOn = tab === 'home' || tab === 'look' || tab === 'show';
        const keys = (e) => {
          const i = TABS.findIndex((t) => t[0] === tab);
          const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -9;
          if (n === -9) return;
          e.preventDefault(); const t = TABS[(n + TABS.length) % TABS.length][0]; setTab(t);
          const row = e.currentTarget; requestAnimationFrame(() => row.querySelector(`[data-t="${t}"]`)?.focus());
        };
        return h('div', { className: 'aq', ref: root },
          h('style', null, CSS),
          stageOn ? h(Stage, { st, show, onEnd: () => setShow(null), foot, slip: tab === 'home' ? h(Slip, { go: setTab }) : null }) : null,
          h('div', { className: 'aq-tabs', role: 'tablist', 'aria-label': '鱼缸设置', onKeyDown: keys }, TABS.map(([id, name]) => h('button', { key: id, 'data-t': id, id: 'aq-tab-' + id, type: 'button', role: 'tab', 'aria-selected': tab === id ? 'true' : 'false', 'aria-controls': 'aq-panel', tabIndex: tab === id ? 0 : -1, onClick: () => setTab(id) }, name))),
          err ? h('div', { className: 'aq-note bad', role: 'alert', style: { marginBottom: '16px' } }, h('span', null, err), h(Btn, { onClick: load }, '重新读取')) : null,
          h('div', { role: 'tabpanel', id: 'aq-panel', 'aria-labelledby': 'aq-tab-' + tab }, page[tab]()));
      }

      // 壁纸卡片的封面：排队截一帧就放掉视频。浏览器对同一地址只给 6 条连接，
      // 卡片要是都挂着视频，桌面上的她和设置接口就得排队。
      const BUILTIN_COVERS = {   // 内置两张直接给图，换素材时记得重截
        '95f0b72b2f684d3a849551f014534b94': 'cover_95f0b72b', 'bb380d3c4f2349909a4c354eccf79258': 'cover_bb380d3c',
      };
      const shots = new Map();
      let shotQueue = Promise.resolve();
      function takeShot(src) {
        if (shots.has(src)) return shots.get(src);
        const job = shotQueue.then(() => new Promise((done) => {
          const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
          let over = false;
          const end = (url) => { if (over) return; over = true; clearTimeout(t); v.removeAttribute('src'); v.load(); if (!url) shots.delete(src); done(url); };
          const t = setTimeout(() => end(''), 20000);
          const draw = () => {
            try {
              const c = document.createElement('canvas'); c.width = 480; c.height = Math.max(1, Math.round(480 * v.videoHeight / v.videoWidth));
              c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); end(c.toDataURL('image/jpeg', .82));
            } catch { end(''); }
          };
          v.onerror = () => end('');
          v.onloadeddata = () => { if (v.duration > 3) { v.onseeked = draw; v.currentTime = 2; } else draw(); };
          v.src = src;
        }));
        shotQueue = job; shots.set(src, job);
        return job;
      }
      function Thumb({ src, cover }) {
        const [url, setUrl] = useState(cover ? chibi(cover) : '');
        const [live, setLive] = useState(false);
        useEffect(() => { if (cover) return undefined; let on = true; takeShot(src).then((u) => { if (on) setUrl(u); }); return () => { on = false; }; }, [src, cover]);
        return h('div', { className: 'th', onPointerEnter: () => setLive(true), onPointerLeave: () => setLive(false) },
          url ? h('img', { src: url, alt: '', draggable: false }) : null,
          live ? h('video', { src, muted: true, autoPlay: true, playsInline: true, loop: true, 'aria-hidden': 'true', ref: (v) => { if (v) v.muted = true; } }) : null);
      }

      function LookPage({ st, save, setSt, setErr, sw }) {
        const c = core();
        const input = useRef(null);
        const [drag, setDrag] = useState(false);
        const [busy, setBusy] = useState('');
        const [sure, setSure] = useState('');
        const take = (j) => { setSt(j.state); c.applyState(j.state); c.changed(); setErr(''); };
        const act = async (path, id) => { setBusy(id); try { take(await c.api(path, { id })); } catch (e) { setErr(`没换成：${e?.message || e}`); } finally { setBusy(''); setSure(''); } };
        const add = useCallback(async (files) => {
          const list = Array.from(files || []).filter((f) => f && f.size > 0);
          for (let i = 0; i < list.length; i += 1) {
            const f = list[i];
            if (!/\.(mp4|webm|mov|m4v)$/i.test(f.name)) { setErr(`「${f.name}」不是视频。可以用 mp4、webm 或 mov。`); continue; }
            if (f.size > 512 * 1048576) { setErr(`「${f.name}」超过 512 MB，换一段小点的。`); continue; }
            setBusy('import'); 
            try { take(await c.upload(f)); } catch (e) { setErr(`「${f.name}」没导进来：${e?.message || e}`); }
          }
          setBusy('');
        }, []);
        useEffect(() => { if (!sure) return undefined; const t = setTimeout(() => setSure(''), 4000); return () => clearTimeout(t); }, [sure]);
        useEffect(() => {
          const has = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
          const over = (e) => { if (has(e)) { e.preventDefault(); e.stopPropagation(); setDrag(true); } };
          const leave = (e) => { if (e.relatedTarget === null) setDrag(false); };
          const drop = (e) => { if (has(e)) { e.preventDefault(); e.stopPropagation(); setDrag(false); void add(e.dataTransfer.files); } };
          window.addEventListener('dragover', over, true); window.addEventListener('dragleave', leave, true); window.addEventListener('drop', drop, true);
          return () => { window.removeEventListener('dragover', over, true); window.removeEventListener('dragleave', leave, true); window.removeEventListener('drop', drop, true); };
        }, [add]);
        const items = Array.isArray(st.items) ? st.items : [];
        return h('div', { className: 'aq-page' },
          drag ? h('div', { className: 'aq-drop' }, '松手，放进鱼缸') : null,
          h(Sec, { t: '壁纸' }, h('div', { className: 'aq-lib' },
            items.map((it) => h('div', { key: it.id, className: 'aq-wall' + (it.id === st.activeId ? ' on' : '') },
              h(Thumb, { cover: BUILTIN_COVERS[it.id], src: `/api/wallpaper/media/${it.id}?v=${it.sha256 ? it.sha256.slice(0, 10) : it.size}&card=1` }),   // 和桌面用不同地址：同一地址会被缓存锁住，正在播的那张就截不出来
              h('div', { className: 'in' }, h('div', { className: 'nm', title: it.name }, it.name), h('div', { className: 'ac' },
                h(Btn, { kind: it.id === st.activeId ? '' : 'main', disabled: !!busy || it.id === st.activeId, onClick: () => act('/apply', it.id) }, it.id === st.activeId ? '正在用' : '换上'),
                h(Btn, { kind: 'bad', disabled: !!busy, 'aria-label': `删除${it.name}`, onClick: () => { if (sure === it.id) void act('/delete', it.id); else setSure(it.id); } }, sure === it.id ? '确定删除？' : '删除'))))),
            h('button', { type: 'button', className: 'aq-add', disabled: !!busy, onClick: () => input.current?.click() }, h('b', null, busy === 'import' ? '正在放进来…' : '添加自己的视频'), h('span', null, '也可以直接拖进来')),
            h('input', { ref: input, type: 'file', accept: 'video/mp4,video/webm,video/quicktime', multiple: true, style: { display: 'none' }, onChange: (e) => { void add(e.target.files); e.target.value = ''; } }))),
          h(Sec, { t: '画面' },
            h(Range, { t: '遮罩强度', value: st.dim ?? .35, min: 0, max: 1, step: .05, fmt: pct, ends: ['原片', '全遮住'], onChange: (v) => save({ dim: v }) }),
            sw('assistantBubble', '助手消息气泡底', '壁纸开启时给助手消息也加一层半透明气泡底，和用户气泡对应，提高可读性。'),
            sw('light', '光线跟着时间走', '清晨偏冷，傍晚偏暖，深夜只留一盏小灯。'),
            h(Row, { t: '画面铺法' }, h(Seg, { label: '画面铺法', value: st.fit === 'contain' ? 'contain' : 'cover', options: [['cover', '铺满'], ['contain', '完整显示']], onChange: (v) => save({ fit: v }, true) })),
            h(More, { t: '更多调整' },
              h(Row, { t: '跟随对话状态', hint: '关掉后只循环一段视频，互动也会停。' }, h(Switch, { on: st.states === true, label: '跟随对话状态', onChange: (v) => { ls.set('dsh-aquarium:states-prompt-v1', '1'); save({ states: v }, true); } })),
              h(Row, { t: '界面底色透明', hint: '关掉后，壁纸会被 DSH 的底色挡住。' }, h(Switch, { on: st.chrome !== false, label: '界面底色透明', onChange: (v) => save({ chrome: v }, true) })),
              h(Range, { t: '壁纸不透明度', value: st.opacity ?? 1, min: .05, max: 1, step: .05, fmt: pct, onChange: (v) => save({ opacity: v }) }),
              h(Range, { t: '模糊', value: st.blur ?? 0, min: 0, max: 24, step: 1, fmt: (v) => (v ? `${v} px` : '不模糊'), onChange: (v) => save({ blur: v }) }),
              st.states === true ? null : h(Range, { t: '播放速度', value: st.rate ?? 1, min: .25, max: 2, step: .05, fmt: (v) => `${v.toFixed(2)} 倍`, onChange: (v) => save({ rate: v }) }),
              h('div', { style: { paddingTop: '12px' } }, h(Btn, { onClick: () => save({ opacity: .8, dim: .35, blur: 0, fit: 'cover', rate: 1, chrome: true }, true) }, '恢复默认画面')))));
      }

      function NotifyPart() {
        const n = parts().notifyApi;
        const [cfg, setCfg] = useState(() => n?.read() || {});
        const [perm, setPerm] = useState(() => n?.permission());
        const [msg, setMsg] = useState('');
        if (!n) return null;
        const set = (k, v) => { const next = { ...cfg, [k]: v }; setCfg(next); n.write(next); };
        const row = (k, t, hint) => h(Row, { t, hint, key: k }, h(Switch, { on: cfg[k] !== false, label: t, onChange: (v) => set(k, v) }));
        return h(Sec, { t: '窗口不在前面时，用系统通知叫你' },
          perm === 'granted'
            ? [row('approval', '需要你批准'), row('done', '任务跑完', '超过 20 秒的才提醒'), row('error', '出错了'), row('deeds', '钓到新鱼、解锁成就'),
              h('div', { key: 't', style: { paddingTop: '10px' } }, h(Btn, { onClick: () => { n.test(); setMsg('发出去了。没看到的话，检查系统的通知设置或勿扰模式。'); } }, '发一条试试'))]
            : h(Row, { t: perm === 'denied' ? '通知被拒绝了' : perm === 'none' ? '这里不支持系统通知' : '还没开启', hint: perm === 'denied' ? '到系统或浏览器的站点设置里允许通知，再回来。' : perm === 'none' ? '不影响窗口里的任务状态灯。' : '开启时系统会问你一次。' },
              perm === 'default' ? h(Btn, { kind: 'main', onClick: async () => { setPerm(await n.ask()); } }, '开启通知') : null),
          msg ? h('p', { className: 'aq-hint', style: { marginTop: '8px' } }, msg) : null);
      }

      function MorePage({ dev, setDev, onDesk, wait, c }) {
        const [diag, setDiag] = useState('');
        const [taps, setTaps] = useState(0);
        const [per, setPer] = useState(() => daylight.forced());
        const toggleDev = (v) => { setDev(v); ls.set(KEY.dev, v ? '1' : null); if (!v) daylight.force(''); setTaps(0); };
        const tap = () => { const n = taps + 1; if (n >= 5) toggleDev(!dev); else setTaps(n); };
        const bank = (t, list, run) => h(Sec, { t }, h('div', { className: 'aq-flow' }, list.map(([k, name]) => h(Btn, { key: k, onClick: () => run(k) }, name))));
        const splash = parts().splashApi;
        return h('div', { className: 'aq-page' },
          h(Sec, { t: '壁纸没出现？' }, h(Row, { t: '自检', hint: '检查接口、视频和图层，结果可以直接发给作者。' }, h(Btn, { onClick: async () => setDiag(await c.diagnose()) }, diag ? '再查一次' : '开始检查')),
            diag ? h('pre', { className: 'aq-pre' }, diag) : null,
            diag ? h('div', null, h(Btn, { onClick: () => { try { navigator.clipboard.writeText(diag).catch(() => {}); } catch { /* ignore */ } } }, '复制结果')) : null),
          h(Sec, { t: '第一次见面' }, h(Row, { t: '再认识一次', hint: '重新走一遍称呼和热闹程度，会改动现在的设置。' }, h(Btn, { onClick: () => meet.open(false) }, '重新开始'))),
          h(Sec, { t: '你的视频和数据' }, h('p', { className: 'aq-hint' }, '都存在这台电脑的 ~/.dsh/wallpaper 里，不会上传。卸载插件不会删掉它们，想清空就删除这个文件夹。')),
          h(Sec, { t: '二创与致谢' },
            h('p', { className: 'aq-hint' }, '小胖鱼形象基于「溟月」（上善无形）与女仆鲸鱼娘（ZipZipPipe），CC BY-NC-SA 4.0：署名、非商用、衍生作品同协议。'),
            h('p', { className: 'aq-hint' }, '最早插件的灵感来自 ', h('a', { href: 'https://www.bilibili.com/video/BV1z2JQ6hE38', target: '_blank', rel: 'noopener noreferrer' }, 'BV1z2JQ6hE38'), '；小赖字体（Xiaolai）感谢作者大大，SIL Open Font License 1.1。'),
            h('p', { className: 'aq-hint' }, '转载、改包或再分发请保留作者、GitHub 来源和本页署名；未经许可，请勿去掉作者与来源后以自己名义推广，也不要暗示官方背书。')),
          h(Sec, { t: '关于' },
            h('p', { className: 'aq-hint' }, h('button', { type: 'button', className: 'aq-ver', onClick: tap }, `鱼缸 ${window.__dshAquarium?.version || ''}${!dev && taps >= 2 ? ` · 再点 ${5 - taps} 下打开导演台` : ''}`)),
            h('div', { className: 'aq-author-card' },
              h('b', null, '作者 Je-y'),
              h('div', { className: 'aq-author-links' }, h('a', { href: 'https://github.com/Je-y/dsh-fishbowl', target: '_blank', rel: 'noopener noreferrer' }, 'github.com/Je-y/dsh-fishbowl'), ' · ', h('a', { href: 'https://space.bilibili.com/128788698', target: '_blank', rel: 'noopener noreferrer' }, 'B 站主页')),
              h('img', { src: '/api/wallpaper/asset/idle-crawler/g_gpt3_happy.webp', alt: '小绿龙的爱', title: '小绿龙的爱' }))),
          dev ? h('div', { className: 'aq-page', style: { borderTop: '2px solid var(--blue)', paddingTop: '18px' } },
            h(Row, { t: '导演台', hint: wait || '测试用。点了以后关掉设置页，她就开始演。' }, h(Btn, { onClick: () => toggleDev(false) }, '收起导演台')),
            h(Sec, { t: '时间光线' }, h('div', { className: 'aq-flow' }, [['', '跟随现在'], ...daylight.PERIODS.map((p) => [p.id, p.name])].map(([id, name]) => h(Btn, { key: id, kind: per === id ? 'main' : '', onClick: () => { daylight.force(id); setPer(id); } }, name)))),
            bank('第一次见面', [['demo', '只看不改']], () => meet.open(true)),
            bank('任务状态灯', [['approval', '等你点头'], ['error', '翻车'], ['done', '收工'], ['', '收起']], (k) => (k ? lamp.show(k, k === 'approval' ? 'bash · npm test' : '示例会话 · 用时 42 秒', true) : lamp.clear())),
            c.devBanks.map((b) => h('div', { key: b.t }, bank(b.t, b.list, (k) => onDesk(k)))),
            splash ? bank('开屏记录', [['reset', '重置，下次按很久没来算']], () => splash.reset()) : null,
            h(c.PhoneUIPreviewCard)) : null);
      }

      return {
        AquariumSettings,
        apply(ctx, isFresh) {
          try {
            const q = levelOf(readPrefs()) === 'quiet' ? '0' : '1';
            if (ls.get('dsh-aquarium:poke-sound') == null) ls.set('dsh-aquarium:poke-sound', q);
            if (ls.get('dsh-aquarium:poke-on') == null) ls.set('dsh-aquarium:poke-on', q);
          } catch { /* ignore */ }
          ctx.effect(() => {
            const st = document.createElement('style'); st.id = 'dsh-aq-house-css'; st.textContent = CSS;
            document.getElementById(st.id)?.remove(); document.head.appendChild(st);
            const ev = lamp.onEvent; window.addEventListener('dsh-aquarium:task-event', ev);
            const paint = () => daylight.paint(); window.addEventListener('dsh-wallpaper:changed', paint);
            const t = setInterval(paint, 15000); const t2 = setTimeout(paint, 1200);
            void meet.maybe(isFresh);
            return () => { window.removeEventListener('dsh-aquarium:task-event', ev); window.removeEventListener('dsh-wallpaper:changed', paint); clearInterval(t); clearTimeout(t2); lamp.clear(); meet.close(false); st.remove(); document.querySelector('.dsh-aq-light')?.remove(); };
          }, 'dsh-aquarium: house');
          globalThis.__dshAquariumHouse = { lamp, daylight, meet, readPrefs, applyLevel, levelOf: () => levelOf(readPrefs()) };
        },
      };
    })();
    const AquariumSettings = house.AquariumSettings;

    // ── 合并导出：一个 apply 里依次调两个半身 ──────────────────────────
    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          wallpaper.apply(ctx);
        } catch (e) {
          try { console.error('[dsh-aquarium] 壁纸半身启动失败', e); } catch { /* ignore */ }
        }
        try {
          splash.apply(ctx);
        } catch (e) {
          try { console.error('[dsh-aquarium] 开屏半身启动失败', e); } catch { /* ignore */ }
        }
        try {
          notify.apply(ctx);
        } catch (e) {
          try { console.error('[dsh-aquarium] 通知半身启动失败', e); } catch { /* ignore */ }
        }
        try {
          house.apply(ctx, freshInstall);
        } catch (e) {
          try { console.error('[dsh-aquarium] 房间半身启动失败', e); } catch { /* ignore */ }
        }
        // 都跑完（能力已经交出来）之后，注册**一个**设置页
        try {
          ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: 'aquarium',
            order: 41,
            label: () => '鱼缸',
          }, AquariumSettings));
        } catch (e) {
          try { console.error('[dsh-aquarium] 设置页注册失败', e); } catch { /* ignore */ }
        }
        // dsh-show 代码块是给手机用的隐藏标记：聊天流里整个块不画出来，
        // 正文照常显示；原文本仍会通过 /api/phone/stream 给壁纸半身去解析。
        // 用一个 wildcard fence 层（而不是只注册 key='dsh-show'）：
        //   · 完整语言名 dsh-show → 永远隐藏；
        //   · 流式输出到一半、语言名还是 dsh-show 的前缀（d / ds / dsh…）且还没有内容 → 暂时隐藏，盖住闪的一下；
        //   · 语言名为空、内容为空、正在流式 → 暂时隐藏；
        //   · 真正的 D 语言代码块等它出现内容 / 写完就原样返回，不会永久消失。
        try {
          const DshShowFence = function DshShowFence(props) {
            const lang = String(props?.lang || '');
            const code = String(props?.code || '');
            if (lang === 'dsh-show') return null;
            if (props?.streaming && !code.trim() && (lang === '' || 'dsh-show'.startsWith(lang))) return null;
            return props?.children ?? null;
          };
          ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
            name: 'conversation.chat.markdown.fence',
            id: 'aquarium/dsh-show',
            order: 10,
          }, DshShowFence));
        } catch (e) {
          try { console.error('[dsh-aquarium] dsh-show 隐藏块注册失败', e); } catch { /* ignore */ }
        }
      },
    };
  },
});
