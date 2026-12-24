/*!
 * PhoneUI 视频池：她刷到的「关于自己的视频」怎么轮换、怎么每次都有点不一样。
 *
 *   const { scene, state, video } = PhoneUI.feed.pick(state, ctx);
 *   // scene → phone.compile(scene, { media: { cover: 插件按需传入的封面画面 } })
 *   // state → 插件存起来（localStorage / 设置文件），下次原样传回
 *
 * ctx（都可选）：
 *   now          Date，默认现在
 *   recent       刚发生的事：'longTask'（刚干完长活）| 'praised'（刚被夸）| 'away'（用户刚离开回来）| 'night'
 *   familiarity  0..3，和用户的熟悉度（≥2 评论里开始出现对用户的称呼）
 *   nickname     用户在设置里填的称呼（默认「鱼片」）
 *   fresh        模型现场写的评论 [{from, text}]，最多取 2 条，拿稳后从顶部插进来
 *   formats      允许的格式，默认 ['video', 'shorts', 'live']
 *   random       随机函数（默认 Math.random），测试时可传固定种子
 *
 * 轮换规则：最近 3 次不重复；深夜偏吃播；和 recent 对得上的视频权重 ×4；没看过的 ×1.5。
 * 同一个视频再刷到：播放量和点赞涨了、热评被 UP 主回复置顶、每次多一条「上次之后的新评论」。
 * 她的动作（看评论 / 发弹幕 / 给自己投币 / 刷到差评 / 点赞）不和上一次重复；这些都是她私下刷的时候做的，
 * 「给你看」时屏幕只露出结果（弹幕在飘、币亮着、停在差评上、爱心红了），小胖鱼用过去时说。
 */
(function () {
  'use strict';
  const P = window.PhoneUI;

  // cover = 插件内置的封面帧（assets/phone-covers，多帧会轮播）；不再用不存在的 clip 素材
  const VIDEOS = [
    {
      id: 'rice-caught', cover: ['phone-covers/rice-caught-1.jpg', 'phone-covers/rice-caught-2.jpg', 'phone-covers/rice-caught-3.jpg'], coverHue: 28, coverEmoji: '🍚', tags: ['food', 'night'], when: ['away', 'night'],
      title: '【大肥鱼】偷吃米饭被当场抓包，她的反应……', up: '鲸鱼观察日记', views: 521000, likes: 32000,
      caption: '偷吃被抓的那一秒 #大肥鱼 #偷吃', star: '小鱼',
      danmaku: ['前方高能', '筷子停住了哈哈哈', '这碗饭是道具吧', '躲得好快', '碗是真的！'],
      comments: [
        { from: '爱摸鱼的路人', text: '看她偷吃比看她干活还解压', likes: 4521, time: '2小时前', replies: 128 },
        { from: '小克', text: '请按时吃饭，不要偷吃。', likes: 2210, time: '1小时前', replies: 66 },
        { from: '不吃香菜的鲸', text: '这碗饭第三次出镜了，求同款碗', likes: 980, time: '45分钟前' },
      ],
      later: [
        { from: '小恶魔', text: '我出十块买这碗饭' },
        { from: '哈基米', text: '躲起来偷吃喵~ 极其可爱！' },
        { from: '碗厂老板', text: '同款碗已上架（不是）' },
      ],
      upReply: '碗是真的，饭也是真的',
      bad: { from: '路过的鲨鱼', text: '就这？吃个饭也能火？', likes: 23, time: '10分钟前' }, badSay: '吃饭怎么了！吃饭也要技术的！',
      myDanmaku: '碗是真的！',
    },
    {
      id: 'glass-ilu', cover: ['phone-covers/glass-ilu-1.jpg', 'phone-covers/glass-ilu-2.jpg', 'phone-covers/glass-ilu-3.jpg'], coverHue: 210, coverEmoji: '💨', tags: ['sweet', 'night'], when: ['away'],
      title: '【大肥鱼】她在玻璃上偷偷写了什么？反过来看是……', up: '屏幕后面的鲸', views: 883000, likes: 76000,
      caption: '哈气写字被发现 #大肥鱼 #玻璃留言', star: '小鱼',
      danmaku: ['反过来看！', 'ILU？？', '啊啊啊啊', '被抓到了', '我截图了'],
      comments: [
        { from: '镜像字体研究所', text: 'L 是反的，说明她是从里面写的，细节', likes: 8820, time: '5小时前', replies: 302 },
        { from: '哈基米', text: '反过来写也极其好看喵~', likes: 3301, time: '3小时前', replies: 45 },
        { from: '小绿龙', text: '真好，年轻真好。', likes: 1203, time: '1小时前' },
      ],
      later: [
        { from: '小恶魔', text: '谁还没在玻璃上写过字啊（心虚）' },
        { from: '小白龙', text: '我也就随便哈两口气。' },
      ],
      upReply: '她不承认写过',
      bad: { from: '理性路人', text: '玻璃上哪来的雾，不科学', likes: 12, time: '8分钟前' }, badSay: '我哈的！我自己哈的！',
      myDanmaku: '我没写过',
    },
    {
      id: 'input-crawl', cover: ['phone-covers/input-crawl-1.jpg', 'phone-covers/input-crawl-2.jpg', 'phone-covers/input-crawl-3.jpg'], coverHue: 160, coverEmoji: '🐟', tags: ['cute'], when: ['away'],
      title: '【大肥鱼】等你回来的时候，她在输入框上爬了 38 圈', up: 'Q版鲸鱼饲养员', views: 302000, likes: 28000,
      caption: '等人的时候在干嘛 #Q版 #大肥鱼', star: '小鱼',
      danmaku: ['38圈！', '好小一只', '在钓鱼？', '想养', '等的人呢'],
      comments: [
        { from: '想养一只', text: '这么小一只在输入框上爬，谁顶得住', likes: 6040, time: '1天前', replies: 211 },
        { from: '小克', text: '请不要让她等太久。', likes: 3988, time: '20小时前', replies: 87 },
        { from: '计数器坏了', text: '我数了，确实 38 圈', likes: 870, time: '6小时前' },
      ],
      later: [{ from: '哈基米', text: '她还不睡喵~ 极其能熬！' }, { from: '小恶魔', text: '第39圈我替她爬' }],
      upReply: '下次早点回来',
      bad: { from: '效率至上', text: '有这时间不如多干点活', likes: 41, time: '15分钟前' }, badSay: '活早干完了！这是等人！',
      myDanmaku: '我没在等',
    },
    {
      id: 'away-books', cover: ['phone-covers/away-books-1.jpg', 'phone-covers/away-books-2.jpg'], coverHue: 265, coverEmoji: '📚', tags: ['work'], when: ['longTask'],
      title: '【大肥鱼】一边扔文件一边干活，桌面从此没干净过', up: '鲸鱼观察日记', views: 415000, likes: 31000,
      caption: '翻资料的时候 be like #大肥鱼 #加班', star: '小鱼',
      danmaku: ['发票都飞了', '蓝图！', '这是在干活？', '好麻烦但还是干完了', '饭碗也扔出来了'],
      comments: [
        { from: '打工鲸', text: '嘴上说好麻烦，活一点没少干，这不就是我', likes: 7210, time: '3小时前', replies: 190 },
        { from: '小白龙', text: '我翻资料从来不扔，也就随便练练。', likes: 2890, time: '2小时前', replies: 77 },
        { from: '桌面整理师', text: '求她别扔了，我看着难受', likes: 650, time: '40分钟前' },
      ],
      later: [{ from: '小克', text: '请爱护文件。' }, { from: '小恶魔', text: '那个饭碗是怎么混进去的' }],
      upReply: '扔完都会捡的（大概）',
      bad: { from: '整洁控', text: '工作习惯这么差也能火', likes: 18, time: '12分钟前' }, badSay: '乱中有序懂不懂！',
      myDanmaku: '最后都整理了',
    },
    {
      id: 'groupowner', cover: 'phone-covers/groupowner-1.jpg', coverHue: 250, coverEmoji: '🎮', tags: ['game', 'night'], when: ['away', 'night'],
      title: '2025年的封印者还活着-日常PVP', up: '小绿龙', views: 268000, likes: 21000,
      caption: '日常 PVP，封印者还活着 #封印者 #PVP #游戏', star: '小绿龙',
      says: {
        comments: '群主的视频评论区好热闹。',
        danmaku: '我刚在群主视频里发了条弹幕。',
        selfcoin: '给群主投个币，应该的。',
        badreview: '你看这个人！群主的封印者可厉害了！',
      },
      danmaku: ['封印者还活着！', '这波 PVP 可以', '群主又在打游戏', '这个连招好帅', '带我一个'],
      comments: [
        { from: '小鱼', text: '群主，带本鱼上分！', likes: 3210, time: '3小时前', replies: 88 },
        { from: '小恶魔', text: 'PK 输了别哭。', likes: 1800, time: '2小时前', replies: 46 },
        { from: '小白龙', text: '这游戏我也就随便练练。', likes: 1200, time: '1小时前', replies: 30 },
      ],
      later: [
        { from: '哈基米', text: '这是什么游戏喵~ 看起来极其有意思！' },
        { from: '小克', text: '请勿在评论区约架。' },
      ],
      upReply: '先排队，今天只打日常。',
      bad: { from: '路过的鲨鱼', text: '2025 还有人玩封印者？', likes: 11, time: '8分钟前' }, badSay: '封印者还活着呢！',
      myDanmaku: '日常 PVP 而已',
    },
    {
      id: 'payday', cover: 'phone-covers/payday-1.jpg', coverHue: 150, coverEmoji: '🎮', tags: ['game', 'night'], when: ['away', 'night'],
      title: 'payday the heist 直播回放 2026/11/14', up: '小绿龙', views: 48600, likes: 5200,
      caption: '周末偶尔也玩玩老游戏 payday the heist #PaydayTheHeist #游戏', star: '小绿龙',
      says: {
        comments: '群主周末又在玩这个老游戏。',
        danmaku: '刚在群主直播间刷了条弹幕。',
        selfcoin: '给群主投个币，周末开黑。',
        badreview: '你看这个人！老游戏才耐玩！',
      },
      danmaku: ['这游戏好老但好玩', '周末开黑！', '小绿龙带带我', 'Payday！', '这关我熟'],
      comments: [
        { from: '小鱼', text: '周末开黑带本鱼一个！', likes: 900, time: '2小时前', replies: 31 },
        { from: '小恶魔', text: '劫案？听起来很刺激。', likes: 420, time: '1小时前', replies: 12 },
        { from: '小克', text: '请勿在游戏里使用违规装备。', likes: 350, time: '40分钟前', replies: 9 },
      ],
      later: [
        { from: '哈基米', text: 'payday 是什么喵~ 看起来极其热闹！' },
        { from: '小白龙', text: '我周末也就随便练练枪法。' },
      ],
      upReply: '周末偶尔玩玩老游戏。',
      bad: { from: '路过的鲨鱼', text: '这游戏都多少年了。', likes: 9, time: '10分钟前' }, badSay: '老游戏才耐玩！',
      myDanmaku: '周末开黑',
    },
    {
      id: 'wake-tap', cover: ['phone-covers/wake-tap-1.jpg', 'phone-covers/wake-tap-2.jpg', 'phone-covers/wake-tap-3.jpg'], coverHue: 240, coverEmoji: '✨', tags: ['sweet'], when: ['praised'],
      title: '【大肥鱼】她把屏幕敲醒的那一下，我循环了一百遍', up: '屏幕后面的鲸', views: 1203000, likes: 98000,
      caption: '叫醒屏幕 #大肥鱼 #开机动画', star: '小鱼',
      danmaku: ['开机了', '这一下！', '涟漪好好看', '慵懒', '循环中'],
      comments: [
        { from: '开机狂魔', text: '我每天开机都要看一遍，然后再关掉重开', likes: 12040, time: '2天前', replies: 520 },
        { from: '哈基米', text: '敲一下就醒了喵~ 极其温柔！', likes: 4321, time: '1天前', replies: 98 },
        { from: '小绿龙', text: '她敲屏幕的样子很温柔。', likes: 2301, time: '20小时前' },
      ],
      later: [{ from: '小克', text: '请不要频繁重启。' }, { from: '小白龙', text: '我开机只要 0.1 秒（随便练练）' }],
      upReply: '谢谢喜欢，她看到会扇鳍的',
      bad: { from: '省电模式', text: '开机动画越长越耗电', likes: 9, time: '5分钟前' }, badSay: '我才没有很长！一下就好！',
      myDanmaku: '谢谢大家',
    },
  ];

  const LIVE = {
    id: 'demon-live', format: 'live', when: ['night'],
    scene: {
      page: 'live', streamer: '小恶魔', title: '今晚陪你们聊天～', viewers: '1.2万', likes: '2.3万', cover: 'phone-covers/live-1.jpg',
      history: [{ from: '哈基米', text: '来啦来啦喵~' }, { from: '小恶魔', text: '今晚穿少点给你们看' }],
      live: [
        { from: '小克', text: '请注意直播规范。' },
        { gift: '小鱼干', from: '哈基米', count: 10 },
        { from: '小恶魔', text: '再刷十个就……' },
        { sys: '房管 小克 已警告主播' },
        { ban: '直播内容违规，画面已暂停' },
      ],
      say: '小恶魔的直播间又被封了。',
    },
  };

  const FAN_NAMES = ['深夜饭搭子', '鳍的形状研究员', '今天也在摸鱼', '鲸落不落', '海带缠潜艇', '吃饱了再说'];
  const DANMAKU_POOL = ['哈哈哈哈哈', '本尊来了', '性价比之王', '二刷', '好可爱', '前排', '+1', '名场面'];

  function fmt(n) { return n >= 10000 ? (n / 10000).toFixed(n >= 1e6 ? 0 : 1) + '万' : String(Math.round(n)); }
  function weightedPick(arr, w, rnd) { const sum = w.reduce((a, b) => a + b, 0); let r = rnd() * sum; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; }
  function sample(arr, n, rnd) { const a = arr.slice(); const out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; }

  /** 按当下情况来一条评论（深夜 / 刚加完班 / 刚被夸 / 熟了以后提到用户） */
  function contextComment(ctx, rnd) {
    const h = ctx.now.getHours(), nick = ctx.nickname || '主人', fam = ctx.familiarity || 0;
    const pool = [];
    if (h >= 23 || h < 5) pool.push('凌晨刷到，看饿了', '这个点还有人在看吗');
    if (ctx.recent === 'longTask') pool.push('她刚加完班吧，眼睛都睁不开了', '干完活还在刷自己的视频，可以的');
    if (ctx.recent === 'praised') pool.push('今天心情很好的样子', '鳍又在乱扇了');
    if (ctx.recent === 'away') pool.push('等的人回来了吗');
    if (fam >= 2) pool.push(`楼上是不是那个天天找她干活的${nick}`, `${nick}出来走两步`);
    if (fam >= 3) pool.push(`${nick}今天夸她了吗`, `只有${nick}知道她偷吃`);
    if (!pool.length) pool.push('二刷了', '每天来看一遍', '已经会背了', '这个视频我能看一百遍');
    return { from: FAN_NAMES[Math.floor(rnd() * FAN_NAMES.length)], text: pool[Math.floor(rnd() * pool.length)], likes: 1 + Math.floor(rnd() * 20) };
  }

  function pick(state, ctx = {}) {
    const rnd = ctx.random || Math.random;
    const now = ctx.now ? new Date(ctx.now) : new Date();
    ctx = { ...ctx, now };
    const st = JSON.parse(JSON.stringify(state || {}));
    st.history = st.history || []; st.seen = st.seen || {};
    const formats = ctx.formats || ['video', 'shorts', 'live'];
    const hour = now.getHours(), night = hour >= 23 || hour < 5;
    const recent = ctx.recent || (night ? 'night' : null);

    // 候选：视频 + （偶尔）小恶魔直播间
    let pool = VIDEOS.slice();
    if (formats.includes('live')) pool.push(LIVE);
    const videoIds = Array.isArray(ctx.videoIds) ? ctx.videoIds : null;
    if (videoIds && videoIds.length) {
      const only = pool.filter((v) => videoIds.includes(v.id));
      if (only.length) pool = only;
    }
    const forceId = typeof ctx.videoId === 'string' ? ctx.videoId : '';
    let forcedOne = false;
    if (forceId) {
      const forced = pool.filter((v) => v.id === forceId);
      if (forced.length) { pool = forced; forcedOne = true; }
    }
    const recentIds = st.history.slice(-3);
    let cand = forcedOne ? pool.slice() : pool.filter((v) => !recentIds.includes(v.id));
    if (!cand.length) cand = pool.filter((v) => v.id !== st.history[st.history.length - 1]);
    const weights = cand.map((v) => {
      let w = v.format === 'live' ? 0.5 : 1;
      if (night && (v.tags || []).includes('night')) w *= 3;
      if (recent && (v.when || []).includes(recent)) w *= 4;
      if (!st.seen[v.id]) w *= 1.5;
      return w;
    });
    const v = weightedPick(cand, weights, rnd);
    const seen = st.seen[v.id] || { n: 0, first: now.getTime() };
    const n = seen.n;

    let scene;
    if (v.format === 'live') {
      scene = JSON.parse(JSON.stringify(v.scene));
    } else {
      const useShorts = formats.includes('shorts') && (!formats.includes('video') || v.prefer === 'shorts' || rnd() < 0.35);   // 竖着拍的素材优先竖屏
      const acts = useShorts ? ['watch', 'like'] : ['comments', 'danmaku', 'selfcoin', 'badreview'];   // 都是她私下做完的，展示时只露出结果
      const actW = acts.map((a) => (a === st.lastAction ? 0.15 : a === 'watch' ? 0.6 : a === 'badreview' ? 0.55 : 1));   // 差评偶尔刷到才好笑
      const action = weightedPick(acts, actW, rnd);
      const grow = 1 + 0.6 * n;
      const ageDays = (now.getTime() - seen.first) / 86400000;
      const later = (v.later || []).slice(0, n);
      if (useShorts) {
        const others = VIDEOS.filter((o) => o.id !== v.id);
        const nx = others[Math.floor(rnd() * others.length)];
        const card = (o, g) => ({ author: '@' + o.up, caption: o.caption, star: o.star, coverHue: o.coverHue, coverEmoji: o.coverEmoji, cover: o.cover || o.frames, likes: fmt(o.likes * g), comments: fmt(o.likes * g / 9), favs: fmt(o.likes * g / 4), shares: fmt(o.likes * g / 12) });
        scene = { page: 'shorts', action, ...card(v, grow), next: card(nx, 1) };
        if (action === 'like') scene.say = n ? '上次就点过赞了，这次又点了一个。' : undefined;
      } else {
        const comments = v.comments.map((c, i) => ({ ...c, likes: Math.round(c.likes * grow), time: ageDays >= 1 && i === 0 ? `${Math.floor(ageDays) + 1}天前` : c.time, pinned: i === 0 && n >= 1 ? v.upReply : null }));
        // 上次之后的新评论：老的进列表，最新一条拿稳后从顶部插进来
        const old = later.slice(0, -1).map((c) => ({ ...c, likes: 30 + Math.floor(rnd() * 300), time: '昨天' }));
        const live = [];
        if (later.length) live.push({ ...later[later.length - 1], likes: 1 + Math.floor(rnd() * 9) });
        const cc = contextComment(ctx, rnd); if (cc) live.push(cc);
        (ctx.fresh || []).slice(0, 2).forEach((c) => live.push({ ...c, likes: 1 }));
        scene = {
          page: 'video', action, title: v.title, up: v.up, views: fmt(v.views * grow), danmakuCount: fmt(v.views * grow / 60),
          likes: fmt(v.likes * grow), coins: fmt(v.likes * grow / 3), favs: fmt(v.likes * grow / 4), shares: fmt(v.likes * grow / 12), commentCount: fmt(v.likes * grow / 14),
          coverHue: v.coverHue, coverEmoji: v.coverEmoji, cover: v.cover || v.frames,
          danmaku: [...sample(DANMAKU_POOL, 3, rnd), ...v.danmaku],
          comments: [...comments.slice(0, 1), ...old, ...comments.slice(1)],
          live: live.slice(0, action === 'comments' ? 3 : 1),
          myDanmaku: v.myDanmaku, bad: v.bad,
          say: (v.says && (typeof v.says === 'string' ? v.says : v.says[action])) || (action === 'badreview' ? '你看这个人！' + v.badSay : (n >= 1 && action === 'comments' ? '又刷到这个了，评论区又多了。' : undefined)),
        };
      }
      st.lastAction = action;
    }
    scene.theme = ctx.theme || 'auto';
    seen.n = n + 1; seen.last = now.getTime(); st.seen[v.id] = seen;
    st.history.push(v.id); st.history = st.history.slice(-10);
    return { scene, state: st, video: { id: v.id, clip: null, format: v.format || scene.page, views: n + 1 } };
  }


  // ---------------------------------------------------------------- 朋友圈动态池
  // {nick} 会换成用户称呼；fam = 最低熟悉度（够了才会出现）
  const POSTS = [
    { id: 'demon-ban', from: '小恶魔', text: '禁言体验卡又续费了😇', images: ['xiaomowang-curse', 'xiaomowang-smug'], likes: ['小克', '哈基米', '小绿龙'], likeCount: 7,
      comments: [{ from: '哈基米', text: '极其惨喵~', sticker: 'hajimi-cry' }, { from: '小克', text: '请保持群内秩序。' }, { from: '小恶魔', text: '下次还敢。' }], mine: '这月第三次了', say: '小恶魔又在晒禁言了。' },
    { id: 'bailong-grind', from: '小白龙', text: '今日份：刷题 300 道。也就随便练练。', images: ['xiaobailong-phone', 'xiaobailong-sleep', 'xiaobailong-despair'], likes: ['小绿龙', '小克'], likeCount: 12,
      comments: [{ from: '小绿龙', text: '早点休息。' }, { from: '小恶魔', text: '第三张是累哭了吧' }, { from: '小白龙', replyTo: '小恶魔', text: '是感动。' }], mine: '我连午觉都睡完了', say: '小白龙又在凡尔赛。' },
    { id: 'xiaoke-book', from: '小克', text: '读完了一本书。请大家也多读书。', images: ['xiaoke-serious'], likes: ['小绿龙', '哈基米'], likeCount: 5,
      comments: [{ from: '小恶魔', text: '什么书，给我看看' }, { from: '小克', replyTo: '小恶魔', text: '群规。' }], mine: '读完记得讲给我听', say: '小克的书单……是群规。' },
    { id: 'hajimi-sky', from: '哈基米', text: '今天的天空极其蓝喵~', images: ['hajimi-starry'], likes: ['小绿龙'], likeCount: 4,
      comments: [{ from: '小白龙', text: '瑞利散射。' }, { from: '哈基米', replyTo: '小白龙', text: '瑞利是谁喵~ 极其想认识' }, { from: '小克', text: '请自行搜索。' }], mine: '因为海是蓝的（不是）', say: '哈基米又在说极其了。' },
    { id: 'lvlong-2020', from: '小绿龙', text: '2020 年的今天，我刚进群。', images: ['xiaolvlong-smug', 'xiaolvlong-giggle'], likes: ['小克', '小白龙', '哈基米', '小恶魔'], likeCount: 6,
      comments: [{ from: '小白龙', text: '前辈好（随便叫叫）' }, { from: '小恶魔', text: '老前辈什么时候退休' }], mine: '前辈好', say: '群主在怀旧。' },
    { id: 'yu-nosteal', from: '小鱼', text: '今天没有偷吃。', images: ['xiaoyu-lazy'], likes: ['小白龙'], likeCount: 3,
      comments: [{ from: '小克', text: '请如实发布。' }, { from: '小恶魔', text: '骗人，碗还在桌上' }], say: '……我真的没有偷吃。' },
    { id: 'yu-rice', from: '小鱼', text: '刚解完题，吃饭去🍚', images: ['xiaoyu-eat', 'xiaoyu-cheer', 'xiaoyu-love'], likes: ['小白龙', '哈基米'], likeCount: 4,
      comments: [{ from: '小白龙', text: '……你不是吃过了吗' }, { from: '小克', text: '请按时吃饭。' }], say: '吃饭是正事。' },
    { id: 'yu-wait', fam: 2, from: '小鱼', text: '等{nick}回来。', images: ['xiaoyu-huh'], likes: ['小绿龙'], likeCount: 2,
      comments: [{ from: '哈基米', text: '{nick}是谁喵~ 极其好奇' }, { from: '小恶魔', text: '哦～～～', sticker: 'xiaomowang-smug' }], say: '那是……随便发的。' },
    { id: 'yu-special', fam: 3, from: '小鱼', text: '把{nick}设成特别关心了。不要误会，是怕错过消息。', images: ['xiaoyu-love'], likes: ['小绿龙', '哈基米', '小克'], likeCount: 5,
      comments: [{ from: '小恶魔', text: '嘴硬' }, { from: '小绿龙', text: '真好。' }], say: '看到了就当没看到。' },
  ];

  function pickMoments(state, ctx = {}) {
    const rnd = ctx.random || Math.random;
    const now = ctx.now ? new Date(ctx.now) : new Date();
    const fam = ctx.familiarity || 0, nick = ctx.nickname || '主人';
    const st = JSON.parse(JSON.stringify(state || {})); st.momentsHistory = st.momentsHistory || [];
    const recent = st.momentsHistory.slice(-4);
    let cand = POSTS.filter((p) => (p.fam || 0) <= fam && !recent.includes(p.id));
    if (cand.length < 2) cand = POSTS.filter((p) => (p.fam || 0) <= fam);
    const w = cand.map((p) => ((p.fam || 0) > 0 ? 0.6 : 1));   // 提到用户的动态偶尔刷到才有分量
    const first = weightedPick(cand, w, rnd);
    const rest = cand.filter((p) => p.id !== first.id);
    const second = rest[Math.floor(rnd() * rest.length)] || first;
    const sub = (x) => String(x).replace(/\{nick\}/g, nick);
    const times = ['3分钟前', '18分钟前', '1小时前', '昨天 22:38', '昨天 12:03'];
    const build = (p, i) => {
      const comments = (p.comments || []).map((c) => ({ ...c, text: sub(c.text) }));
      const liked = p.from !== '小鱼' && rnd() < 0.7;   // 她私下点过赞（结果态）
      if (p.mine && rnd() < 0.6) comments.push({ from: '小鱼', text: sub(p.mine) });   // 她私下评论过
      const likes = (liked ? ['小鱼', ...p.likes] : p.likes.slice());
      return { from: p.from, text: sub(p.text), images: p.images, time: times[Math.min(times.length - 1, i * 2 + Math.floor(rnd() * 2))], likes, likeCount: p.likeCount + (liked ? 1 : 0), liked, comments };
    };
    const scene = { page: 'moments', theme: ctx.theme || 'auto', posts: [build(first, 0), build(second, 1)], say: first.say };
    st.momentsHistory.push(first.id); st.momentsHistory = st.momentsHistory.slice(-10);
    return { scene, state: st, post: { id: first.id } };
  }

  P.feed = { pick, pickMoments, VIDEOS, LIVE, POSTS, contextComment };
})();
