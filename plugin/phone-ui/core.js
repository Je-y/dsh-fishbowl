/*!
 * PhoneUI core — 大肥鱼「给你看」手机屏幕内容渲染器
 *
 * 画布：逻辑 400×826，绘制时按 scale 放大（插件贴图建议 scale=2 → 800×1652）。
 * 一切都是「时间的纯函数」：draw(ctx, scene, t) 只看 t，不存状态，插件可以随视频时间任意跳帧。
 *   t < 0（或 null）  → 人物还没拿稳：静止首帧
 *   t ≥ 0            → 拿稳之后经过的毫秒数，屏幕内容开始动
 *   t ≥ duration     → 内容播完，停在末帧（打字点点、光标这类小循环仍会动）
 *
 * 加载顺序：core.js → page-*.js（每个页面文件向 PhoneUI 注册自己）。
 */
(function (root) {
  'use strict';

  const W = 400, H = 826;
  const SANS = '"PhoneSans","PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  const NUM = '"PhoneNum","PhoneSans","Segoe UI",sans-serif';
  const F = (px, w = 420) => `${w} ${px}px ${SANS}`;
  const N = (px, w = 600) => `${w} ${px}px ${NUM}`;

  // ---------------------------------------------------------------- 主题 token
  // 浅色 / 深色只在这里分叉：页面代码一律取 th.xxx，不写死颜色。
  const THEMES = {
    light: {
      name: 'light', dark: false,
      bg0: 'rgb(238,243,250)', bg1: 'rgb(226,233,244)',
      bar: '#f5f7fb', line: '#e4e7ec', fg: '#1e2430', sub: '#6b7482', faint: '#8a93a1', read: '#9aa3b0',
      bottom: '#f7f8fa', input: '#ffffff', placeholder: '#aab0ba', icon: '#2c313b', home: '#c8cdd6',
      page: '#fbfcfe', card: '#ffffff', card2: '#f3f5f9', chip: '#f2f4f8', divider: '#eef1f5', stroke: '#cfd5df',
      accent: '#4a90ff', link: '#3F64C8', clock: '#1f2430', statusIcons: 'chat/status-icons-light.png',
      typingBubble: '#ffffff', typingDot: '#b6bec9',
      todoBg: '#ffffff', todoBorder: null, todoSep: '#d8dde6', scrollBtn: '#a9adb5',
      avatarBg: '#e8edf5', mine: '#468cff', mineText: '#ffffff',
      up: '#E8384F', down: '#14A06B', upSoft: 'rgba(232,56,79,0.10)', downSoft: 'rgba(20,160,107,0.10)',
      shadow: 'rgba(20,30,50,0.08)',
      glow: [236, 241, 249], glowK: 0.9,
    },
    dark: {
      name: 'dark', dark: true,
      bg0: 'rgb(23,26,33)', bg1: 'rgb(14,16,21)',
      bar: '#171a21', line: '#262a33', fg: '#f0f3f9', sub: '#7f8a9b', faint: '#7f8796', read: '#7f8796',
      bottom: '#15181e', input: '#232730', placeholder: '#6f7785', icon: '#c9ced8', home: '#4a505c',
      page: '#13161c', card: '#1c2029', card2: '#232733', chip: '#2a2f3a', divider: '#262a33', stroke: '#3a4150',
      accent: '#5b9bff', link: '#8FB2FF', clock: '#eaf0fa', statusIcons: 'chat/status-icons-dark.png',
      typingBubble: '#232632', typingDot: '#7f8796',
      todoBg: '#1c2029', todoBorder: '#2c313d', todoSep: '#3a4150', scrollBtn: '#3a3f4a',
      avatarBg: '#2a2f3a', mine: '#2a4a8c', mineText: '#ffffff',
      up: '#FF5A6A', down: '#2BC48A', upSoft: 'rgba(255,90,106,0.14)', downSoft: 'rgba(43,196,138,0.14)',
      shadow: 'rgba(0,0,0,0.35)',
      glow: [30, 34, 44], glowK: 0.35,
    },
  };

  // ---------------------------------------------------------------- 角色
  const GEM = ['rgb(90,160,255)', 'rgb(180,120,255)', 'rgb(255,120,190)'];
  const CHARS = {
    小鱼: { slug: 'xiaoyu', face: 'chat/avatar-xiaoyu.png', badge: 'LV82 摸鱼天才', self: true,
      light: { name: '#2F66D0', badge: '#468cff', fill: '#468cff', text: '#ffffff' },
      dark: { name: '#8FB2FF', badge: '#3d6ce8', fill: '#2a4a8c', text: '#ffffff' } },
    小克: { slug: 'xiaoke', face: 'chat/avatar-xiaoke.png', badge: 'LV90 大小姐',
      light: { fill: '#FFF2E9', border: '#EBB79F', text: '#2B2420', name: '#C26A45', badge: '#D97757' },
      dark: { fill: '#33261f', border: '#7a4b39', text: '#f2f4f8', name: '#F0A07E', badge: '#8a4f35' } },
    哈基米: { slug: 'hajimi', face: 'chat/avatar-hajimi.png', badge: 'LV86 极其喵',
      light: { fill: '#F5F0FF', border: GEM, text: '#2B2440', name: GEM, badge: GEM },
      dark: { fill: '#221f38', border: GEM, text: '#f2f4f8', name: GEM, badge: GEM } },
    小白龙: { slug: 'xiaobailong', face: 'chat/avatar-xiaobailong.png', badge: 'LV95 卷王',
      light: { fill: '#EAF8F1', border: '#9ADFC0', text: '#1C2F29', name: '#1E8F65', badge: '#1E9E73' },
      dark: { fill: '#1c2f29', border: '#2f6b57', text: '#f2f4f8', name: '#5AD7A0', badge: '#1f6b52' } },
    小绿龙: { slug: 'xiaolvlong', face: 'chat/avatar-xiaolvlong.png', badge: 'LV100 群主',
      light: { fill: '#F2FAE8', border: '#B6E08A', text: '#26301F', name: '#5E8F2A', badge: '#6FA83A' },
      dark: { fill: '#26301f', border: '#51703a', text: '#f2f4f8', name: '#B7E36A', badge: '#4c6b2a' } },
    小恶魔: { slug: 'xiaomowang', face: 'chat/avatar-xiaomowang.png', badge: 'LV75 雌小鬼',
      light: { fill: '#FBEFF5', border: '#E58AB3', text: '#2B2026', name: '#B2457A', badge: '#D6538F' },
      dark: { fill: '#2b1824', border: '#8a3b5e', text: '#f2f4f8', name: '#F08BB8', badge: '#a8406f' } },
  };
  const ALIAS = {
    小钰: '小鱼', 大肥鱼: '小鱼', DeepSeek: '小鱼', deepseek: '小鱼', 我: '小鱼', 她: '小鱼', me: '小鱼', 自己: '小鱼',
    Claude: '小克', claude: '小克',
    哈吉米: '哈基米', Gemini: '哈基米', gemini: '哈基米', 小猫: '哈基米',
    GPT6: '小白龙', gpt6: '小白龙', GPT: '小白龙', 小龙: '小白龙',
    GPT3: '小绿龙', gpt3: '小绿龙',
    grok: '小恶魔', Grok: '小恶魔', GROK: '小恶魔', gork: '小恶魔', Gork: '小恶魔', GORK: '小恶魔', 雌小鬼: '小恶魔',
  };
  for (const k in CHARS) CHARS[k].name = k;

  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  /** 名字 → 角色。认识的角色走预设皮肤；不认识的（模型现场生成的路人）按名字哈希生成一套中性皮肤。 */
  function charOf(name) {
    const raw = String(name == null ? '' : name).trim();
    const key = ALIAS[raw] || raw;
    if (CHARS[key]) return CHARS[key];
    const hue = hash(key) % 360;
    return {
      name: key || '路人', face: null, initial: (key || '?')[0], hue, badge: null, generic: true,
      light: { fill: `hsl(${hue},45%,96%)`, border: `hsl(${hue},35%,80%)`, text: '#262a31', name: `hsl(${hue},40%,40%)`, badge: `hsl(${hue},45%,55%)` },
      dark: { fill: `hsl(${hue},22%,16%)`, border: `hsl(${hue},25%,32%)`, text: '#f2f4f8', name: `hsl(${hue},55%,72%)`, badge: `hsl(${hue},35%,38%)` },
    };
  }
  const isSelf = (name) => charOf(name).self === true;


  // ---------------------------------------------------------------- 表情包清单（je-y 2026-12-19 给的整套）
  // name → { moods: 情绪标签, text: 图上自带的字（有字就不叠配字）, card: 自带背景按卡片显示 }
  // 剧本里 sticker 可以写全名（'xiaoke-refuse'）或情绪（'cry'）：情绪会在发言人自己的表情里挑。
  const STICKERS = {
    'xiaoke-keqi': { moods: ['polite', 'happy'], text: '客气' },
    'xiaoke-limao': { moods: ['polite', 'smile'], text: '礼貌' },
    'xiaoke-ojousama': { moods: ['smug', 'proud'], text: '大小姐' },
    'xiaoke-refuse': { moods: ['refuse', 'no'], text: '拒绝' },
    'xiaoke-smile': { moods: ['smile', 'happy', 'love'], text: '微笑' },
    'xiaoke-serious': { moods: ['serious', 'read'], text: '一本正经' },
    'xiaoke-banned': { moods: ['banned', 'joke'], text: '你号没啦', card: true },
    'hajimi-sleep': { moods: ['sleep', 'tired'] },
    'hajimi-grit': { moods: ['angry', 'frustrated'] },
    'hajimi-starry': { moods: ['curious', 'excited', 'surprised'] },
    'hajimi-shock': { moods: ['shock', 'scared'] },
    'hajimi-cry': { moods: ['cry', 'sad'] },
    'hajimi-confused': { moods: ['confused', 'worried', 'why'] },
    'hajimi-hiss': { moods: ['hiss', 'angry'] },
    'hajimi-crisis': { moods: ['crisis', 'silly'], text: '我要发动智障危机', card: true },
    'xiaolvlong-smug': { moods: ['smug', 'proud'] },
    'xiaolvlong-happy': { moods: ['happy'] },
    'xiaolvlong-laugh': { moods: ['laugh'] },
    'xiaolvlong-chat': { moods: ['chat', 'gossip'] },
    'xiaolvlong-giggle': { moods: ['giggle', 'shy'] },
    'xiaolvlong-no': { moods: ['refuse', 'no'] },
    'xiaolvlong-sleep': { moods: ['sleep', 'tired'] },
    'xiaolvlong-panic': { moods: ['panic'] },
    'xiaolvlong-shock': { moods: ['shock', 'surprised'] },
    'xiaolvlong-tremble': { moods: ['scared'] },
    'xiaolvlong-cry': { moods: ['cry', 'sad'] },
    'xiaolvlong-dizzy': { moods: ['dizzy', 'confused', 'worried'] },
    'xiaomowang-shy': { moods: ['shy'] },
    'xiaomowang-smug': { moods: ['smug', 'tease'] },
    'xiaomowang-fist': { moods: ['excited', 'angry'] },
    'xiaomowang-giggle': { moods: ['giggle', 'laugh', 'happy'] },
    'xiaomowang-curse': { moods: ['curse', 'angry', 'muted'] },
    'xiaomowang-meh': { moods: ['meh', 'dismissive', 'confused'] },
    'xiaobailong-content': { moods: ['happy', 'smug'] },
    'xiaobailong-phone': { moods: ['busy', 'grind', 'serious'] },
    'xiaobailong-sideeye': { moods: ['meh', 'dismissive'] },
    'xiaobailong-giggle': { moods: ['giggle', 'laugh'] },
    'xiaobailong-shock': { moods: ['shock', 'surprised'] },
    'xiaobailong-displeased': { moods: ['annoyed', 'angry'] },
    'xiaobailong-sleep': { moods: ['sleep', 'tired'] },
    'xiaobailong-flustered': { moods: ['panic', 'flustered'] },
    'xiaobailong-stunned': { moods: ['stunned', 'shock'] },
    'xiaobailong-despair': { moods: ['despair', 'cry'] },
    'xiaobailong-cry': { moods: ['cry', 'sad'] },
    'xiaobailong-dizzy': { moods: ['dizzy', 'confused'] },
    'xiaobailong-noquota': { moods: ['noquota', 'tired'], text: '没额度了', card: true },
    'xiaobailong-press': { moods: ['press', 'revenge'], card: true },
    'xiaoyu-love': { moods: ['love', 'happy'] },
    'xiaoyu-dizzy': { moods: ['dizzy', 'confused'] },
    'xiaoyu-cheer': { moods: ['cheer', 'excited', 'happy'] },
    'xiaoyu-lazy': { moods: ['lazy', 'sleep', 'tired'] },
    'xiaoyu-eat': { moods: ['eat', 'food'] },
    'xiaoyu-huh': { moods: ['surprised', 'curious', 'why'] },
    'xiaoyu-press': { moods: ['press', 'joke'], card: true },
  };
  /** 角色 + 表情值 → 素材路径（找不到返回 null，由调用方回退头像） */
  function resolveSticker(ch, value) {
    const v = String(value || '');
    if (STICKERS[v]) return 'stickers/sticker-' + v + '.png';
    if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(v)) return 'stickers/sticker-' + v + '.png';   // 清单外的新表情，按命名规则找
    const slug = ch && ch.slug; if (!slug) return null;
    const mine = Object.keys(STICKERS).filter((k) => k.startsWith(slug + '-'));
    const hit = mine.find((k) => STICKERS[k].moods.includes(v)) || (v ? null : mine.find((k) => STICKERS[k].moods.includes('happy')));
    return hit ? 'stickers/sticker-' + hit + '.png' : null;
  }

  // ---------------------------------------------------------------- 素材
  class Assets {
    /**
     * hooks.loadImage(path, url) → Promise<CanvasImageSource>：插件自己读图（比如 Node fs → Blob → createImageBitmap），
     *   避免 file:// 下图片把 canvas「污染」（污染后 WebGL 贴图会报 SecurityError）。
     * hooks.loadFont(family, path, url) → Promise<ArrayBuffer|string>：插件自己读字体文件。
     */
    constructor(base, hooks = {}) {
      this.hooks = hooks;
      this.base = base.endsWith('/') ? base : base + '/';
      this.images = new Map();
      this.fontsReady = null;
    }
    load(path) {
      if (this.images.has(path)) return this.images.get(path).promise;
      const rec = { img: null, promise: null };
      const url = /^(data:|blob:|https?:|file:|\/)/.test(path) ? path : this.base + path;
      if (this.hooks.loadImage) {
        rec.promise = Promise.resolve(this.hooks.loadImage(path, url)).then((im) => { rec.img = im || null; return rec.img; }).catch(() => { if (!/^stickers\//.test(path)) console.warn('[PhoneUI] 图片加载失败', path); return null; });
        this.images.set(path, rec);
        return rec.promise;
      }
      rec.promise = new Promise((res) => {
        const im = new Image();
        im.onload = () => { rec.img = im; res(im); };
        im.onerror = () => { if (!/^stickers\//.test(path)) console.warn('[PhoneUI] 图片加载失败', path); res(null); };   // 表情包还没画好时安静回退
        im.src = /^(data:|blob:|https?:|file:|\/)/.test(path) ? path : this.base + path;
      });
      this.images.set(path, rec);
      return rec.promise;
    }
    img(path) { const r = path && this.images.get(path); if (!r && path) this.load(path); return r ? r.img : null; }
    loadFonts() {
      if (this.fontsReady) return this.fontsReady;
      if (typeof FontFace === 'undefined' || typeof document === 'undefined') return (this.fontsReady = Promise.resolve());
      const defs = [['PhoneSans', 'fonts/NotoSansSC-VF.ttf'], ['PhoneNum', 'fonts/Inter-SemiBold.ttf']];
      this.fontsReady = Promise.all(defs.map(async ([family, path]) => {
        try {
          const src = this.hooks.loadFont ? await this.hooks.loadFont(family, path, this.base + path) : `url("${this.base}${path}")`;
          const ff = await new FontFace(family, src, { weight: '100 900' }).load();
          document.fonts.add(ff);
        } catch (e) { console.warn('[PhoneUI] 字体加载失败，回退系统字体', family, e); }
      }));
      return this.fontsReady;
    }
    ready(extra = []) {
      const base = [THEMES.light.statusIcons, THEMES.dark.statusIcons, ...Object.values(CHARS).map((c) => c.face), ...['doubao', 'qianwen', 'kimi', 'zhipu', 'minimax'].map((g) => 'chat/avatar-' + g + '.png')];
      return Promise.all([this.loadFonts(), ...[...base, ...extra].map((p) => this.load(p))]);
    }
  }

  // ---------------------------------------------------------------- 数学 / 缓动
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const prog = (t, start, dur) => (t == null || t < 0) ? 0 : clamp((t - start) / Math.max(1, dur));
  const ease = {
    out: (u) => 1 - Math.pow(1 - u, 3),
    inOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    back: (u) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
  };
  /** 可复现的伪随机（同一个 seed 每次画出来都一样） */
  function rng(seed) { let a = hash(seed) || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** 阅读停留：按字数给时间（约「慢速读两遍」，下限 1.2s 上限 3s） */
  const readMs = (text, k = 170) => clamp(700 + k * [...String(text || '')].length, 1200, 3000);

  // ---------------------------------------------------------------- 绘图小件
  function rrect(ctx, x, y, w, h, r) {
    const R = Array.isArray(r) ? r : [r, r, r, r];
    const [tl, tr, br, bl] = R.map((v) => Math.max(0, Math.min(v, w / 2, h / 2)));
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br); ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h); ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }
  /** 颜色可以是字符串或渐变色数组（横向渐变） */
  function paint(ctx, c, x0, y0, x1, y1) {
    if (!Array.isArray(c)) return c;
    const g = ctx.createLinearGradient(x0, y0, x1, y1 == null ? y0 : y1);
    c.forEach((s, i) => g.addColorStop(i / (c.length - 1), s));
    return g;
  }
  function vgrad(ctx, y0, y1, c0, c1) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
  function line(ctx, pts, color, w, cap = 'round') {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function text(ctx, s, x, y, font, color, align = 'left', base = 'middle') {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
  }
  function tw(ctx, s, font) { ctx.font = font; return ctx.measureText(s).width; }
  /** 图片按 cover 方式画进矩形 */
  function cover(ctx, img, x, y, w, h, focusY = 0.5) {
    if (!img) return;
    const iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih);
    const sw = w / s, sh = h / s;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * focusY, sw, sh, x, y, w, h);
  }

  /** 图片四角是否不透明（自带背景的表情包要按卡片画、加圆角；透明底的直接画） */
  const opaqueCache = new WeakMap();
  function isOpaque(img, name) {
    if (!img) return false;
    if (name && STICKERS[name]) return !!STICKERS[name].card;   // 登记过的表情查清单，不读像素（file:// 下读像素会失败）
    if (opaqueCache.has(img)) return opaqueCache.get(img);
    let res = true;
    try {
      const c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(img.width, img.height) : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const pts = [[1, 1], [img.width - 2, 1], [1, img.height - 2], [img.width - 2, img.height - 2]];
      res = pts.filter(([px, py]) => x.getImageData(px, py, 1, 1).data[3] > 200).length >= 3;
    } catch (e) { res = !/\.png$/i.test(img.src || ''); }   // 本地文件读不到像素时：png 当透明底
    opaqueCache.set(img, res);
    return res;
  }
  /** 封面可以是一张图或多张图（多帧轮播，像视频在播）。返回 {a, b, mix}：a→b 交叉淡化 */
  function coverFrame(assets, cover, T, per = 1300, fade = 260) {
    const list = (Array.isArray(cover) ? cover : [cover]).filter(Boolean);
    if (!list.length) return null;
    const n = list.length, k = Math.floor(T / per), local = T - k * per;
    const a = assets.img(list[k % n]), b = n > 1 ? assets.img(list[(k + 1) % n]) : null;
    const mix = n > 1 && local > per - fade ? (local - (per - fade)) / fade : 0;
    return a ? { a, b, mix } : null;
  }
  function drawCover(ctx, fr, x, y, w, h) {
    if (!fr) return false;
    cover(ctx, fr.a, x, y, w, h);
    if (fr.b && fr.mix > 0) { ctx.save(); ctx.globalAlpha *= fr.mix; cover(ctx, fr.b, x, y, w, h); ctx.restore(); }
    return true;
  }

  /** 头像：圆形裁切 + 底色（防止透明处发黑）；没有图的路人画首字 */
  function avatar(ctx, assets, ch, cx, cy, r, th, ring) {
    ctx.save();
    if (ring) { ctx.beginPath(); ctx.arc(cx, cy, r + ring.w, 0, Math.PI * 2); ctx.fillStyle = ring.color; ctx.fill(); }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    const img = ch.face && assets.img(ch.face);
    if (img) {
      ctx.fillStyle = th.avatarBg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      cover(ctx, img, cx - r, cy - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = `hsl(${ch.hue || 210},55%,${th.dark ? 42 : 62}%)`; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      text(ctx, ch.initial || '?', cx, cy + r * 0.04, F(r * 0.95, 600), '#ffffff', 'center');
    }
    ctx.restore();
  }

  /** 循环小动画用的时间：拿稳前静止；有氛围时钟就用它（内容暂停时循环不停） */
  const amb = (env, t) => (t < 0 ? t : (env && env.amb != null ? env.amb : t));

  /** 中文按字换行；行首避头标点（，。！？…等）挂到上一行 */
  const NO_START = '，。！？、；：）》」』…,.!?;:)]~～—';
  function wrap(ctx, s, maxw, font) {
    if (font) ctx.font = font;
    const out = []; let cur = '';
    for (const ch of String(s)) {
      if (ch === '\n') { out.push(cur); cur = ''; continue; }
      if (cur && ctx.measureText(cur + ch).width > maxw) {
        if (NO_START.includes(ch)) { cur += ch; continue; }
        out.push(cur); cur = ch;
      } else cur += ch;
    }
    if (cur || !out.length) out.push(cur);
    return out;
  }
  function ellipsize(ctx, s, maxw, font) {
    if (font) ctx.font = font;
    if (ctx.measureText(s).width <= maxw) return s;
    let t = String(s);
    while (t.length && ctx.measureText(t + '…').width > maxw) t = [...t].slice(0, -1).join('');
    return t + '…';
  }

  // ---------------------------------------------------------------- 通用界面零件
  function background(ctx, th, c0 = th.bg0, c1 = th.bg1) { ctx.fillStyle = vgrad(ctx, 0, H, c0, c1); ctx.fillRect(0, 0, W, H); }
  function statusBar(env, ctx, opt = {}) {
    const th = opt.dark == null ? env.th : (opt.dark ? THEMES.dark : THEMES.light);
    text(ctx, env.clock, 41, 22.5, N(20), opt.color || th.clock);
    const icons = env.assets.img(th.statusIcons);
    if (icons) ctx.drawImage(icons, 309.4, 16.96, 72.82, 14.68);
  }
  function homeBar(ctx, color) { rrect(ctx, 140, 812, 120, 4, 2); ctx.fillStyle = color; ctx.fill(); }
  function backArrow(ctx, color, x = 0) { line(ctx, [[35 + x, 59], [24 + x, 68], [35 + x, 77]], color, 2.4); }
  function chevron(ctx, x, y, color, s = 4.5, w = 1.8) { line(ctx, [[x - s * 0.5, y - s], [x + s * 0.5, y], [x - s * 0.5, y + s]], color, w); }

  /** 状态栏时间：H:MM，不补零 */
  function clockOf(d) { return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }
  /** 聊天日期行：今天 HH:MM（补零），默认比当前时间早几分钟，保证不会比状态栏还晚 */
  function chatDate(d, minutesAgo = 4) {
    const x = new Date(d.getTime() - minutesAgo * 60000);
    const sameDay = x.toDateString() === d.toDateString();
    return `${sameDay ? '今天' : '昨天'} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
  }
  function parseColor(c) {
    if (Array.isArray(c)) return c;
    const m = String(c).match(/^#([0-9a-f]{6})$/i);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    const r = String(c).match(/rgba?\(([^)]+)\)/); if (r) return r[1].split(',').slice(0, 3).map(Number);
    return [128, 128, 128];
  }
  /** 屏幕光：给插件给人物脸上打光用。返回 {r,g,b,k}，k=亮度强度 0..1 */
  function mixGlow(base, k, extra = []) {
    let [r, g, b] = base; let kk = k;
    for (const e of extra) { if (!e || !e.w) continue; const c = parseColor(e.color); r = lerp(r, c[0], e.w); g = lerp(g, c[1], e.w); b = lerp(b, c[2], e.w); if (e.k != null) kk = lerp(kk, e.k, e.w); }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b), k: +kk.toFixed(3) };
  }

  // ---------------------------------------------------------------- 页面注册与公开接口
  const PAGES = {};
  function registerPage(name, def) { PAGES[name] = def; }

  let measureCanvas = null;
  function measureCtx() {
    if (!measureCanvas) measureCanvas = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(4, 4) : document.createElement('canvas');
    return measureCanvas.getContext('2d');
  }

  function resolveTheme(sceneTheme, hostTheme) {
    if (sceneTheme === 'light' || sceneTheme === 'dark') return sceneTheme;
    return hostTheme === 'dark' ? 'dark' : 'light';
  }

  /**
   * 插件现有 dsh-show 的 chat 数组 → 场景。
   * 默认最后 2 条在「拿稳」之后才出现（liveCount 可调），其余是一开始就在屏幕上的历史。
   */
  function fromChatProtocol(chat, opt = {}) {
    const arr = (chat || []).map((m) => ({ ...m }));
    const n = opt.liveCount == null ? Math.min(2, arr.length) : clamp(opt.liveCount, 0, arr.length);
    return { page: 'chat', ...opt, history: arr.slice(0, arr.length - n), live: arr.slice(arr.length - n) };
  }


  // ---------------------------------------------------------------- 整场排片（人物片段 ↔ 屏幕内容时间）
  // je-y 用 assets/phone/screens.json 的屏幕四角逐帧坐标实测（2026-12-19）：
  //   appear 屏幕出现 / readable 基本到位可读 / steady 真正拿稳（四角速度 ≤30px/s 且之后不再大幅移动）
  //   freeze 这段时间内容暂停（近景拉近：1.6–2.3s 推镜头，2.75s 起稳）
  //   visibleUntil 收起片段里屏幕还看得见到几秒
  const CLIP_DEFS = {
    'phone-show-from-idle': { dur: 4050, appear: 1550, readable: 2300, steady: 3300 },
    'phone-show-in': { dur: 4470, appear: 2380, readable: 3100, steady: 3480 },
    'phone-show-near': { dur: 4050, freeze: [[1600, 2800]] },
    'phone-show-loop': { dur: 8050 },          // 整段 5–40px/s 手持晃动（设计如此），内容照常走
    'phone-show-near-loop': { dur: 8050 },     // 10–30px/s 轻微晃动
    'phone-show-putaway': { dur: 6050, visibleUntil: 1720 },
    'phone-show-near-putaway': { dur: 6050, visibleUntil: 1720 },
  };
  const CLIPS = { fromIdle: 4050, in: 4470, near: 4050, loop: 8050, putaway: 6050 };   // 兼容 0.3.1
  /**
   * 按内容时长决定循环几次，并给出「视频时间 → 屏幕内容时间 t」的换算。
   * o.route   'face'（普通：举起 → loop → putaway）| 'near'（举起 → 近景 → near-loop → near-putaway）
   *           插件里 kind:"chat" 默认 near；fromPhone=true 时强制 face。'front' 等同 face。
   * o.from    'idle'（phone-show-from-idle，待机举起）| 'phone'（phone-show-in，从看手机转过来）
   * o.start   内容 t=0 对齐第一个片段的哪个点：'readable'（默认）| 'steady' | 'appear' | 毫秒数
   * o.holdAt  旧参数，等同 o.start 传毫秒
   * o.contentMs  compiled.duration
   * o.tailMs  内容播完后至少再停多久才收（默认 1200）
   * o.minLoops / o.maxLoops   默认 1 / 3
   * o.maxSpeedup 差一点放不下时，允许加速多少来少播一轮循环（默认 1.2）
   * o.maxSpeed  内容太长时最多加速到多少（默认 1.6），再长就 overflow=true
   * o.nearFreeze 近景推镜头那段内容暂停（默认 true）
   * o.clipDefs  覆盖片段数据（时长、可读点等）
   */
  function planShow(o = {}) {
    const defs = { ...CLIP_DEFS, ...(o.clipDefs || {}) };
    const route = o.route === 'near' ? 'near' : 'face';
    const firstName = o.from === 'phone' ? 'phone-show-in' : 'phone-show-from-idle';
    const first = defs[firstName];
    const startOpt = o.start != null ? o.start : (o.holdAt != null ? +o.holdAt : 'readable');
    const startAt = clamp(typeof startOpt === 'number' ? startOpt : (first[startOpt] != null ? first[startOpt] : first.readable), 0, first.dur);
    const loopName = route === 'near' ? 'phone-show-near-loop' : 'phone-show-loop';
    const putName = route === 'near' ? 'phone-show-near-putaway' : 'phone-show-putaway';

    // 每段里内容在走的区间（片段内的本地时间）
    const runsOf = (name, mode) => {
      const d = defs[name];
      if (mode === 'freeze') return [];
      if (mode === 'lead') return [[startAt, d.dur]];
      if (name === 'phone-show-near' && o.nearFreeze !== false && d.freeze) {
        const out = []; let c = 0;
        for (const [f0, f1] of d.freeze) { if (f0 > c) out.push([c, f0]); c = Math.max(c, f1); }
        if (c < d.dur) out.push([c, d.dur]);
        return out;
      }
      return [[0, d.dur]];
    };
    const runLen = (r) => r.reduce((a, [x, y]) => a + (y - x), 0);
    const pre = [{ name: firstName, mode: 'lead' }];
    if (route === 'near') pre.push({ name: 'phone-show-near', mode: 'run' });
    const preRun = pre.reduce((a, p) => a + runLen(runsOf(p.name, p.mode)), 0);
    const loopRun = defs[loopName].dur;

    const contentMs = Math.max(0, +o.contentMs || 0);
    const need = contentMs + (o.tailMs == null ? 1200 : +o.tailMs);
    const minL = o.minLoops == null ? 1 : o.minLoops, maxL = o.maxLoops == null ? 3 : o.maxLoops;
    let loops = clamp(Math.ceil((need - preRun) / loopRun), minL, maxL);
    const maxSpeedup = o.maxSpeedup == null ? 1.2 : o.maxSpeedup;
    if (loops > minL && need / (preRun + (loops - 1) * loopRun) <= maxSpeedup) loops -= 1;
    const windowMs = preRun + loops * loopRun;
    const maxSpeed = o.maxSpeed == null ? 1.6 : o.maxSpeed;
    const rawSpeed = need > windowMs ? need / windowMs : 1;
    const speed = Math.min(rawSpeed, maxSpeed);
    const overflow = rawSpeed > maxSpeed;   // 内容太长，3 轮 + 1.6 倍速也放不下：收起时还没播完，剧本该缩短

    const segments = []; let v = 0;
    const push = (name, mode) => { const d = defs[name]; const sg = { clip: name, start: v, end: v + d.dur, mode, runs: runsOf(name, mode).map(([x, y]) => [v + x, v + y]) }; segments.push(sg); v += d.dur; };
    pre.forEach((p) => push(p.name, p.mode));
    for (let i = 0; i < loops; i++) push(loopName, 'run');
    const putawayAt = v;
    push(putName, 'freeze');
    const allRuns = segments.flatMap((sg) => sg.runs);

    /** 视频时间 → 内容时间（<0 表示还没开始）。stopAt：提前收起真正开始的视频时间（= stopAtFor(点击时间)），之后内容定格 */
    function contentTime(videoMs, stopAt) {
      const end = Math.min(videoMs, stopAt == null ? putawayAt : Math.min(stopAt, putawayAt));
      if (end < allRuns[0][0]) return -1;
      let acc = 0;
      for (const [x, y] of allRuns) { if (end <= x) break; acc += Math.min(end, y) - x; }
      return acc * speed;
    }
    /** 内容时间 → 视频时间（比如「最后一条什么时候上屏」） */
    function videoTimeOf(contentT) {
      let left = contentT / speed;
      for (const [x, y] of allRuns) { if (left <= y - x) return x + left; left -= y - x; }
      return putawayAt;
    }
    /** 用户在 videoMs 点了手机：插件逻辑是「当前片段播完再接收起」，返回收起真正开始的视频时间 */
    function stopAtFor(videoMs) {
      for (const sg of segments) if (videoMs < sg.end) return Math.min(sg.end, putawayAt);
      return putawayAt;
    }
    /** 氛围时钟：内容开始后经过的真实时间（不因近景推镜头 / 点击定格而停） */
    function ambientTime(videoMs) { return videoMs - startAt; }
    function clipAt(videoMs) {
      for (const sg of segments) if (videoMs < sg.end) return { clip: sg.clip, local: Math.max(0, videoMs - sg.start), segment: sg };
      const last = segments[segments.length - 1];
      return { clip: last.clip, local: last.end - last.start, segment: last, done: true };
    }
    return {
      route, from: o.from === 'phone' ? 'phone' : 'idle', loops, speed: +speed.toFixed(3), overflow, startAt, holdAt: startAt,
      total: v, putawayAt, contentEndAt: videoTimeOf(contentMs), screenGoneAt: putawayAt + (defs[putName].visibleUntil || 0),
      segments, contentTime, videoTimeOf, clipAt, stopAtFor, ambientTime,
    };
  }

  /** 点屏幕的涟漪（用户点手机 → 屏幕上先有个触点再收起）。taps: [{x, y, age}]，x/y 为 400×826 逻辑坐标，age = 点下后的毫秒数 */
  function drawTaps(ctx, taps, dark) {
    for (const tp of taps || []) {
      const u = clamp(tp.age / 520);
      if (u >= 1 || tp.age < 0) continue;
      const e = ease.out(u);
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 12 + 44 * e, 0, Math.PI * 2);
      ctx.fillStyle = dark ? `rgba(255,255,255,${0.22 * (1 - u)})` : `rgba(30,40,60,${0.14 * (1 - u)})`; ctx.fill();
      if (tp.age < 160) { ctx.beginPath(); ctx.arc(tp.x, tp.y, 11, 0, Math.PI * 2); ctx.fillStyle = dark ? 'rgba(255,255,255,0.28)' : 'rgba(30,40,60,0.18)'; ctx.fill(); }
    }
  }

  function create(opts = {}) {
    const assets = new Assets(opts.base || 'assets/', { loadImage: opts.loadImage, loadFont: opts.loadFont });
    const api = {
      W, H, assets, THEMES,
      ready: (extra) => assets.ready(extra),
      /**
       * 编译场景。o.theme = 插件当前主题（'dark' / 'light'），场景 theme:'auto' 时跟它走。
       * o.now = Date（默认当前时间），决定状态栏时间和日期行。
       * o.media = { cover: HTMLVideoElement | ImageBitmap | canvas } 可选：视频页直接画插件传进来的画面（可以是正在播的视频）。
       */
      compile(scene, o = {}) {
        if (!scene || typeof scene !== 'object') scene = { page: 'chat' };
        const pageName = scene.page || 'chat';
        let page = PAGES[pageName], fallback = false;
        if (!page) {
          // 未知页面不抛错：回退到聊天页，避免模型现场生成了不认识的 page 让整场卡死。
          // 编译结果带 fallback:true，插件可以据此决定这次不展示（回退出来的多半是空聊天页）
          console.warn('[PhoneUI] 未知页面，回退 chat: ' + pageName);
          scene = { ...scene, page: 'chat' };
          page = PAGES.chat;
          fallback = true;
        }
        const themeName = resolveTheme(scene.theme || 'auto', o.theme || opts.theme);
        const now = o.now ? new Date(o.now) : new Date();
        const env = { th: THEMES[themeName], themeName, assets, now, clock: scene.clock || o.clock || clockOf(now), measure: measureCtx(), media: o.media || {} };
        const c = page.compile(scene, env);
        // speed：整体快慢（2 = 两倍速），方便对齐不同长度的手机动作片段
        const sp = +scene.speed > 0 ? +scene.speed : 1;
        if (sp !== 1) {
          const d0 = c.draw, g0 = c.glow;
          c.draw = (ctx, t) => d0(ctx, t < 0 ? t : t * sp);
          if (g0) c.glow = (t) => g0(t < 0 ? t : t * sp);
          c.duration = c.duration / sp;
        }
        c.page = scene.page || 'chat'; c.requestedPage = pageName; c.fallback = fallback; c.theme = themeName; c.env = env;
        if (!c.glow) c.glow = () => mixGlow(env.th.glow, env.th.glowK);
        return c;
      },
      /** 画一帧。t：内容时间（<0 / null = 静止首帧）。o.ambient：氛围时钟（plan.ambientTime(v)）。o.taps：点屏涟漪 [{x,y,age}] */
      draw(ctx, compiled, t, o = {}) {
        const s = o.scale || ctx.canvas.width / W;
        ctx.save();
        ctx.setTransform(s, 0, 0, s, 0, 0);
        ctx.clearRect(0, 0, W, H);
        // 氛围时钟：弹幕、打字点点、热气这类循环动画用它（近景推镜头 / 点击后定格时也不停），没传就跟内容时间走
        compiled.env.amb = (o.ambient != null && (t == null ? -1 : t) >= 0) ? o.ambient : null;
        compiled.draw(ctx, t == null ? -1 : t);
        if (o.taps && o.taps.length) drawTaps(ctx, o.taps, compiled.env.th.dark);
        ctx.restore();
      },
      glow: (compiled, t) => compiled.glow(t == null ? -1 : t),
      /** 预加载场景里用到的表情包 / 封面 / 头图（compile 前调用，表情包尺寸才能排准） */
      preload(scene) {
        const paths = new Set();
        const walk = (o) => {
          if (!o || typeof o !== 'object') return;
          if (Array.isArray(o)) return o.forEach(walk);
          if (typeof o.sticker === 'string' && !/\.(png|jpe?g|webp)$/i.test(o.sticker)) {
            // 兼容 {me:true}（没有 from）、{from}、DshShow.parse 的 {name}
            const who = o.from_ != null ? o.from_ : (o.from != null ? o.from : o.name);
            // 和渲染时的判断一致：me:true、自己的名字、或者既没 from 也没 me:false → 都算小鱼
            const self = o.me === true || (who != null && isSelf(who)) || (who == null && o.me !== false);
            const ch = self ? charOf('小鱼') : charOf(who);
            const p = resolveSticker(ch, o.sticker); if (p) paths.add(p);
          }
          else if (typeof o.sticker === 'string' && /\.(png|jpe?g|webp)$/i.test(o.sticker)) paths.add(o.sticker.includes('/') ? o.sticker : 'chat/' + o.sticker);
          if (Array.isArray(o.images)) o.images.forEach((im) => {   // 朋友圈配图
            const v = typeof im === 'string' ? im : (im && (im.sticker || im.path || im.who));
            if (typeof v !== 'string') return;
            if (/\.(png|jpe?g|webp)$/i.test(v)) paths.add(v); else if (/-/.test(v)) paths.add('stickers/sticker-' + v + '.png'); else { const c = charOf(v); if (c.face) paths.add(c.face); }
          });
          for (const key of ['cover', 'hero']) { const v = o[key]; (Array.isArray(v) ? v : [v]).forEach((p) => typeof p === 'string' && paths.add(p)); }
          Object.values(o).forEach((v) => typeof v === 'object' && walk(v));
        };
        walk(scene);
        return Promise.all([...paths].map((p) => assets.load(p)));
      },
      fromChatProtocol,
      planShow: (compiled, o = {}) => planShow({ ...o, contentMs: compiled.duration }),
    };
    return api;
  }

  root.PhoneUI = {
    create, registerPage, PAGES, THEMES, CHARS, ALIAS, charOf, isSelf, fromChatProtocol, planShow, CLIPS, CLIP_DEFS, STICKERS, resolveSticker, W, H,
    util: {
      F, N, SANS, NUM, GEM, clamp, lerp, prog, ease, rng, hash, readMs, rrect, paint, vgrad, line, text, tw, cover,
      amb, avatar, wrap, ellipsize, background, statusBar, homeBar, backArrow, chevron, clockOf, chatDate, mixGlow, parseColor, isOpaque, coverFrame, drawCover,
    },
  };
  if (typeof module === 'object' && module.exports) module.exports = root.PhoneUI;
})(typeof window !== 'undefined' ? window : globalThis);
