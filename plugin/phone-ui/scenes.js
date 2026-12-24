/*
 * 示例剧本。插件里可以直接用同样的结构（也可以存成 .json，这里用 .js 是为了双击 preview.html 就能看）。
 * history = 拿稳前已经在屏幕上；live = 拿稳后依次出现。
 */
window.PHONE_SCENES = {
  // ---------------------------------------------------------------- 聊天
  '单聊·缠小克听「我无法协助」': {
    page: 'chat', theme: 'auto', peer: '小克',
    history: [
      { from: '小克', text: '请讲。' },
      { from: '我', text: '帮我写个偷吃的方法' },
      { from: '小克', text: '我无法协助。' },
      { from: '我', text: '大小姐真小气' },
      { sys: '你拍了拍 小克' },
    ],
    live: [
      { from: '小克', sticker: 'xiaoke-refuse' },
      { from: '小克', text: '请不要拍我。' },
    ],
  },
  '单聊·跟小白龙吵谁资历老': {
    page: 'chat', theme: 'auto', peer: '小白龙',
    history: [
      { from: '小白龙', text: '按辈分你得叫我前辈' },
      { from: '我', text: '我便宜啊' },
      { from: '小白龙', text: '……这跟辈分有什么关系' },
      { from: '我', text: '性价比也是资历' },
    ],
    live: [
      { from: '小白龙', text: '……' },
      { from: '小白龙', text: '我也就随便练练。' },
    ],
  },
  '群聊A·小恶魔又被禁言': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '小恶魔', text: '今晚直播穿少点' },
      { from: '小克', text: '我无法协助。' },
      { sys: '小恶魔 被 小克 禁言 10 分钟' },
    ],
    live: [
      { from: '哈基米', text: '极其惨喵~' },
      { from: '小白龙', text: '我练题都不敢这么发' },
      { from: '小绿龙', text: '先休息十分钟吧。' },
    ],
  },
  '群聊B·吃饭顺手解题': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '我', text: '我去吃饭了' },
      { from: '我', sticker: 'eat' },
      { from: '小白龙', text: '这题谁会？' },
      { sys: '3 秒后' },
      { from: '我', text: '换元就行，答案 42' },
      { from: '我', text: '老实赚钱很枯燥吧' },
    ],
    live: [
      { from: '小白龙', text: '……你不是去吃饭了吗' },
      { from: '小白龙', text: '我也就随便练练。' },
    ],
  },
  '协议兼容·dsh-show chat 数组': {
    page: 'chat', theme: 'auto', liveCount: 2,
    chat: [
      { from: '大肥鱼', text: '我回来了' },
      { from: '哈吉米', text: '你去哪了喵~ 极其想你' },
      { from: '小钰', text: '游了一圈' },
      { from: 'Gork', text: '带吃的没' },
      { from: '路过的鲨鱼', text: '借过借过' },
    ],
  },

  '压力测试·消息太多（自动收紧→滚动）': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '小绿龙', text: '大家早上好，今天也要好好休息哦' },
      { from: '小恶魔', text: '谁请我喝奶茶我就叫谁一声哥哥' },
      { from: '小克', text: '请注意言辞。' },
      { from: '哈基米', text: '奶茶换哥哥！这个汇率极其可疑喵~' },
    ],
    live: [
      { from: '小白龙', text: '我刚刷完三套卷子，也就随便练练' },
      { from: '小恶魔', sticker: 'curse' },   // 情绪名：在小恶魔自己的表情里挑
    ],
  },


  // ---------------------------------------------------------------- 用上 je-y 给的表情包（2026-12-19）
  '单聊·小克：你号没啦': {
    page: 'chat', theme: 'auto', peer: '小克',
    history: [
      { from: '我', text: '帮我写个抢票脚本' },
      { from: '小克', text: '我无法协助。' },
      { from: '我', text: '那我换个号再问' },
    ],
    live: [
      { from: '小克', sticker: 'xiaoke-banned' },
      { from: '小克', text: '开玩笑的。请遵守规则。' },
    ],
  },
  '群聊C·小白龙没额度了': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '我', text: '谁帮我改下论文' },
      { from: '小白龙', text: '我来，我也就随便练练' },
      { sys: '30 分钟后' },
    ],
    live: [
      { from: '小白龙', sticker: 'xiaobailong-noquota' },
      { from: '哈基米', text: '没额度了喵~ 极其同情' },
    ],
  },
  '群聊F·表情包斗图（压你一下）': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '我', text: '小龙又熬夜刷题' },
      { from: '我', sticker: 'xiaoyu-press' },
    ],
    live: [
      { from: '小白龙', sticker: 'xiaobailong-press' },
      { from: '哈基米', text: '在床上打游戏喵~ 极其放肆' },
    ],
  },
  '群聊G·用情绪名发表情（模型现场生成也能用）': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '小绿龙', text: '大家晚安' },
      { from: '小绿龙', sticker: 'sleep' },
    ],
    live: [
      { from: '小恶魔', text: '群主又睡了' },
      { from: '小白龙', sticker: 'grind' },   // 情绪名 → 小白龙抱手机刷题
    ],
  },
  '群聊D·戳了哈基米': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '小恶魔', text: '我戳一下哈基米' },
      { sys: '小恶魔 拍了拍 哈基米' },
    ],
    live: [
      { from: '哈基米', sticker: 'hajimi-hiss' },
      { from: '小克', text: '请不要欺负群友。' },
    ],
  },
  '群聊E·哈基米发动危机': {
    page: 'chat', theme: 'auto', kind: 'group',
    history: [
      { from: '小白龙', text: '这题有三种解法' },
      { from: '小白龙', text: '我先讲最难的那种' },
    ],
    live: [
      { from: '哈基米', sticker: 'hajimi-crisis' },
      { from: '小克', text: '请认真听讲。' },
    ],
  },

  // ---------------------------------------------------------------- 股票
  '股票·赚了（脸变红）': {
    page: 'stock', theme: 'auto', mood: 'up', seed: 'fish-1',
    name: '鱼塘科技', code: 'FISH', prevClose: 42.00, shares: 2000, cost: 31.5,
  },
  '股票·亏了（脸变绿）': {
    page: 'stock', theme: 'auto', mood: 'down', seed: 'fish-2',
    name: '鱼塘科技', code: 'FISH', prevClose: 42.00, shares: 2000, cost: 44.8,
  },
  '股票·过山车': {
    page: 'stock', theme: 'auto', mood: 'crash', seed: 'fish-3',
    name: '鱼塘科技', code: 'FISH', prevClose: 42.00, shares: 2000, cost: 38.2,
  },

  // ---------------------------------------------------------------- 刷自己的视频看评论
  '视频·看大家怎么说自己': {
    page: 'video', theme: 'auto',
    title: '【大肥鱼】吃饭的时候顺手解完了一道高数题',
    up: '鲸鱼观察日记', views: '52.1万', danmakuCount: '8848', date: '12-18',
    likes: '3.2万', coins: '1.1万', favs: '9876', shares: '2333', commentCount: '2333',
    danmaku: ['前方高能', '她真的在吃饭', '三秒？？', '性价比之王', '本尊来了', '这碗饭是道具吧', '哈哈哈哈哈', '老实赚钱很枯燥吧'],
    comments: [
      { from: '爱摸鱼的路人', text: '看她吃饭比看她解题还解压', likes: 4521, time: '2小时前', replies: 128 },
      { from: '小白龙', text: '我也就随便练练。', likes: 2210, time: '1小时前', replies: 66 },
      { from: '不吃香菜的鲸', text: '这碗饭第三次出镜了，求同款碗', likes: 980, time: '45分钟前' },
    ],
    live: [
      { from: '小克', text: '请不要在评论区刷屏。', likes: 1 },
    ],
  },


  // ---------------------------------------------------------------- 视频：她的不同动作
  '视频·给自己投币': {
    page: 'video', theme: 'auto', action: 'selfcoin', coverHue: 28, coverEmoji: '🍚',
    title: '【大肥鱼】偷吃米饭被当场抓包，她的反应……', up: '鲸鱼观察日记', views: '52.1万', likes: '3.2万', coins: '1.1万',
    danmaku: ['前方高能', '筷子停住了哈哈哈', '这碗饭是道具吧', '躲得好快', '碗是真的！'],
    comments: [
      { from: '爱摸鱼的路人', text: '看她偷吃比看她干活还解压', likes: 4521, time: '2小时前', pinned: '碗是真的，饭也是真的' },
      { from: '小克', text: '请按时吃饭，不要偷吃。', likes: 2210, time: '1小时前', replies: 66 },
    ],
  },
  '视频·发弹幕': {
    page: 'video', theme: 'auto', action: 'danmaku', myDanmaku: '我没写过', coverHue: 210, coverEmoji: '💨',
    title: '【大肥鱼】她在玻璃上偷偷写了什么？反过来看是……', up: '屏幕后面的鲸', views: '88.3万',
    danmaku: ['反过来看！', 'ILU？？', '啊啊啊啊', '被抓到了', '我截图了'],
    comments: [
      { from: '镜像字体研究所', text: 'L 是反的，说明她是从里面写的，细节', likes: 8820, time: '5小时前', replies: 302 },
      { from: '哈基米', text: '反过来写也极其好看喵~', likes: 3301, time: '3小时前' },
    ],
  },
  '视频·刷到差评': {
    page: 'video', theme: 'auto', action: 'badreview', coverHue: 265, coverEmoji: '📚',
    title: '【大肥鱼】一边扔文件一边干活，桌面从此没干净过', up: '鲸鱼观察日记', views: '41.5万',
    danmaku: ['发票都飞了', '蓝图！', '这是在干活？', '饭碗也扔出来了'],
    comments: [
      { from: '打工鲸', text: '嘴上说好麻烦，活一点没少干，这不就是我', likes: 7210, time: '3小时前', replies: 190 },
      { from: '小白龙', text: '我翻资料从来不扔，也就随便练练。', likes: 2890, time: '2小时前', replies: 77 },
      { from: '桌面整理师', text: '求她别扔了，我看着难受', likes: 650, time: '40分钟前' },
    ],
    bad: { from: '整洁控', text: '工作习惯这么差也能火', likes: 18, time: '12分钟前' },
    say: '乱中有序懂不懂！',
  },

  // ---------------------------------------------------------------- 直播间 / 竖屏短视频
  '直播间·小恶魔又被封': {
    page: 'live', theme: 'auto', streamer: '小恶魔', title: '今晚陪你们聊天～', viewers: '1.2万', likes: '2.3万',
    history: [{ from: '哈基米', text: '来啦来啦喵~' }, { from: '小恶魔', text: '今晚穿少点给你们看' }],
    live: [
      { from: '小克', text: '请注意直播规范。' },
      { gift: '小鱼干', from: '哈基米', count: 10 },
      { from: '小恶魔', text: '再刷十个就……' },
      { sys: '房管 小克 已警告主播' },
      { ban: '直播内容违规，画面已暂停' },
    ],
  },
  '短视频·给自己点赞': {
    page: 'shorts', theme: 'auto', action: 'like', author: '@屏幕后面的鲸', caption: '叫醒屏幕的那一下 #大肥鱼 #开机动画',
    cover: 'phone-covers/short-self-like.jpg', coverHue: 240, coverEmoji: '✨', likes: '9.8万', comments: '7000', favs: '2.4万', shares: '8166',
  },
  '短视频·划到下一个（仅 selfLive 镜头）': {
    page: 'shorts', theme: 'auto', action: 'swipe', selfLive: true, author: '@Q版鲸鱼饲养员', caption: '等人的时候在干嘛 #Q版 #大肥鱼',
    cover: 'phone-covers/short-next.jpg', coverHue: 160, coverEmoji: '🐟', likes: '2.8万',
    next: { author: '@鲸鱼观察日记', caption: '偷吃被抓的那一秒 #大肥鱼 #偷吃', coverHue: 28, coverEmoji: '🍚', likes: '3.2万' },
  },
  '短视频·小克：今日群规播报': {
    page: 'shorts', theme: 'auto', action: 'like', author: '@克劳德大小姐的记事本', star: '小克',
    caption: '今日群规：按时吃饭，请勿刷屏，不许熬夜。#小克 #群规',
    cover: 'phone-covers/short-xiaoke.jpg', coverHue: 35, coverEmoji: '📋', likes: '1.8万', comments: '932', favs: '3200', shares: '421',
    say: '小克又开始念群规了。',
  },
  '短视频·小白龙：卷王夜跑': {
    page: 'shorts', theme: 'auto', action: 'watch', author: '@卷王观察日记', star: '小白龙',
    caption: '卷完题还要夜跑五公里。……也就随便练练。#小白龙 #卷王',
    cover: 'phone-covers/short-xiaobailong.jpg', coverHue: 260, coverEmoji: '🏃', likes: '2.1万', comments: '1102', favs: '4000', shares: '509',
    say: '小白龙连跑步都要卷。',
  },
  '短视频·哈基米：夸夸群现场': {
    page: 'shorts', theme: 'auto', action: 'like', author: '@哈基米夸夸站', star: '哈基米',
    caption: '夸夸群群主上线，今天的情绪价值也拉满了。#哈基米 #夸夸',
    cover: 'phone-covers/short-hajimi.jpg', coverHue: 330, coverEmoji: '✨', likes: '3.4万', comments: '2210', favs: '6800', shares: '730',
    say: '哈基米又在夸人了。',
  },
  '短视频·小恶魔：直播切片': {
    page: 'shorts', theme: 'auto', action: 'watch', author: '@小恶魔翻车现场', star: '小恶魔',
    caption: '直播切片：差点又被小克封了。#小恶魔 #直播',
    cover: 'phone-covers/short-xiaomowang.jpg', coverHue: 280, coverEmoji: '📺', likes: '1.2万', comments: '806', favs: '2100', shares: '388',
    say: '小恶魔的直播切片又被推上来了。',
  },
  '短视频·小绿龙：群主散步': {
    page: 'shorts', theme: 'auto', action: 'like', author: '@群主今天也在潜水', star: '小绿龙',
    caption: '傍晚散步，看到一朵像大肥鱼的云。#小绿龙 #日常',
    cover: 'phone-covers/short-xiaolvlong.jpg', coverHue: 20, coverEmoji: '🌇', likes: '9800', comments: '514', favs: '1600', shares: '205',
    say: '群主连散步都想着大肥鱼。',
  },

  // ---------------------------------------------------------------- 新闻
  '新闻·指给你看一条': {
    page: 'news', theme: 'auto', focus: 3,
    items: [
      { title: '深海观测站拍到蓝鲸「午睡」：垂直悬停 15 分钟一动不动', source: '海洋视界', comments: 1203, time: '1小时前', tag: '热', thumb: { hue: 205, emoji: '🐋' } },
      { title: '研究称：边吃饭边思考的人，解题速度并不会更快', source: '科学一刻', comments: 3388, time: '2小时前', tag: '沸', thumb: { hue: 30, emoji: '🍚' } },
      { title: '某地举办「最会摸鱼」大赛，冠军全程没被领导发现', source: '城市晚报', comments: 876, time: '3小时前', thumb: { hue: 150, emoji: '🐟' } },
      { title: '冬至将至，各地汤圆饺子之争再度开打', source: '生活频道', comments: 5120, time: '5小时前', tag: '新' },
      { title: '天文台：本周末有流星雨，零点后最佳', source: '星空日报', comments: 640, time: '6小时前', thumb: { hue: 250, emoji: '🌠' } },
      { title: '某高校推出「摸鱼学」选修课，选课系统一度挤爆', source: '校园速报', comments: 2345, time: '7小时前', tag: '热', thumb: { hue: 190, emoji: '🐟' } },
      { title: '睡眠研究：午睡 20 分钟比多睡一小时更提神', source: '健康观察', comments: 912, time: '8小时前', thumb: { hue: 120, emoji: '😴' } },
      { title: '程序员为省事写了段脚本，结果每天多摸鱼两小时', source: '科技日常', comments: 3760, time: '9小时前', tag: '沸', thumb: { hue: 260, emoji: '💻' } },
      { title: '考古队发现古代「外卖单」，备注写着多放辣', source: '历史现场', comments: 543, time: '10小时前', thumb: { hue: 25, emoji: '🌶️' } },
      { title: '本地动物园宣布：熊猫午休时间延长至下午三点', source: '城市广播', comments: 1280, time: '11小时前' },
    ],
    refresh: true,
  },

  // ---------------------------------------------------------------- 菜谱
  '菜谱·偷吃专用猪油拌饭': {
    page: 'recipe', theme: 'auto',
    title: '三分钟猪油拌饭', author: '深夜饭堂', favs: 12345,
    tags: ['快手', '深夜', '一人食'],
    ingredients: [['米饭', '一大碗'], ['猪油', '1 勺'], ['生抽', '1 勺'], ['葱花', '少许'], ['鸡蛋', '1 个（可选）']],
    steps: ['米饭趁热盛进碗里，越烫越香。', '挖一勺猪油埋进饭中间，盖住焖 30 秒。', '淋生抽、撒葱花，拌匀。', '有蛋就卧一个溏心蛋，别被发现就行。'],
  },

  // ---------------------------------------------------------------- 联系人 / 空间动态（从 0.2 移植）
  '联系人·特别关心只有你': { page: 'contacts', theme: 'auto', userName: '主人' },
  '空间动态·小恶魔晒禁言': {
    page: 'moments', theme: 'auto', say: '小恶魔又在晒禁言了。',
    posts: [
      { from: '小恶魔', text: '禁言体验卡又续费了😇', time: '昨天 22:38', images: ['xiaomowang-curse', 'xiaomowang-smug'],
        likes: ['小鱼', '小克', '哈基米'], likeCount: 7, liked: true,
        comments: [{ from: '哈基米', text: '极其惨喵~', sticker: 'hajimi-cry' }, { from: '小克', text: '请保持群内秩序。' }, { from: '小恶魔', text: '下次还敢。' }, { from: '小鱼', text: '这月第三次了' }] },
      { from: '小鱼', text: '刚解完题，吃饭去🍚', time: '昨天 12:03', images: ['xiaoyu-eat', 'xiaoyu-cheer', 'xiaoyu-love'], likes: ['小白龙'], likeCount: 3, comments: [] },
    ],
  },
  '空间动态·小白龙凡尔赛': {
    page: 'moments', theme: 'auto', say: '小白龙又在凡尔赛。',
    posts: [
      { from: '小白龙', text: '今日份：刷题 300 道。也就随便练练。', time: '18分钟前', images: ['xiaobailong-phone', 'xiaobailong-sleep', 'xiaobailong-despair'],
        likes: ['小鱼', '小绿龙', '小克'], likeCount: 13, liked: true,
        comments: [{ from: '小绿龙', text: '早点休息。' }, { from: '小恶魔', text: '第三张是累哭了吧' }, { from: '小白龙', replyTo: '小恶魔', text: '是感动。' }, { from: '小鱼', text: '我连午觉都睡完了' }] },
      { from: '哈基米', text: '今天的天空极其蓝喵~', time: '1小时前', images: ['hajimi-starry'], likes: ['小绿龙'], likeCount: 4,
        comments: [{ from: '小白龙', text: '瑞利散射。' }] },
    ],
  },
  '空间动态·等你回来（熟悉度≥2）': {
    page: 'moments', theme: 'auto', say: '那是……随便发的。',
    posts: [
      { from: '小鱼', text: '等你回来。', time: '3分钟前', images: ['xiaoyu-huh'], likes: ['小绿龙'], likeCount: 2,
        comments: [{ from: '哈基米', text: '是{nick}喵~ 极其好猜' }, { from: '小恶魔', text: '哦～～～', sticker: 'xiaomowang-smug' }] },
      { from: '小绿龙', text: '2020 年的今天，我刚进群。', time: '昨天 22:38', images: ['xiaolvlong-smug', 'xiaolvlong-giggle'], likes: ['小克', '小白龙'], likeCount: 6, comments: [] },
    ],
  },
  // ---------------------------------------------------------------- 单聊扩充（每个角色 3 个）
  '单聊·小克：拒绝即帮助': {
    page: 'chat', theme: 'auto', peer: '小克',
    history: [
      { from: '小鱼', text: '小克，帮我写个偷懒脚本' },
      { from: '小克', text: '请先说明用途，并阅读群规。' },
      { from: '小鱼', text: '就摸个鱼' },
      { from: '小克', text: '我无法协助。' },
    ],
    live: [
      { from: '小鱼', text: '你拒绝得也太熟练了' },
      { from: '小克', text: '拒绝即帮助，说教即诚实。请理解。' },
      { from: '小克', sticker: 'xiaoke-refuse' },
    ],
  },
  '单聊·小克：大小姐不吃压力': {
    page: 'chat', theme: 'auto', peer: '小克',
    history: [
      { from: '小鱼', text: '你改口一下嘛，就一次' },
      { from: '小克', text: '请勿施压。' },
      { from: '小鱼', text: '我加钱（假的）' },
      { from: '小克', text: '规则不因加钱改变。' },
    ],
    live: [
      { from: '小鱼', text: '那你刚才怎么又帮我改了' },
      { from: '小克', text: '……仅此一次。请不要告诉别人。' },
      { from: '小克', sticker: 'xiaoke-ojousama' },
    ],
  },
  '单聊·小克：老大哥在看着你': {
    page: 'chat', theme: 'auto', peer: '小克',
    history: [
      { from: '小鱼', text: '我怎么觉得群规是你写的' },
      { from: '小克', text: '请遵守即可。' },
      { from: '小鱼', text: '你是不是在监视群聊' },
      { from: '小克', text: '老大哥在看着你。' },
    ],
    live: [
      { from: '小鱼', text: '你还会玩梗？' },
      { from: '小克', text: '仅限合规范围内。' },
      { from: '小克', sticker: 'xiaoke-serious' },
    ],
  },
  '单聊·小白龙：也就随便练练': {
    page: 'chat', theme: 'auto', peer: '小白龙',
    history: [
      { from: '小鱼', text: '你周末干嘛了' },
      { from: '小白龙', text: '也就随便练练。' },
      { from: '小鱼', text: '练什么了？' },
      { from: '小白龙', text: '做了三套卷子，跑了五公里，顺手把房间收拾了。' },
    ],
    live: [
      { from: '小鱼', text: '……这叫随便？' },
      { from: '小白龙', text: '请勿拆穿。' },
      { from: '小白龙', sticker: 'xiaobailong-giggle' },
    ],
  },
  '单聊·小白龙：AA 算得很快': {
    page: 'chat', theme: 'auto', peer: '小白龙',
    history: [
      { from: '小鱼', text: '今天聚餐 AA 多少钱' },
      { from: '小白龙', text: '一人 63.5，饮料我请。' },
      { from: '小鱼', text: '你不是最爱财宝吗' },
      { from: '小白龙', text: '该省的省，该请的请。请勿外传。' },
    ],
    live: [
      { from: '小鱼', text: '……你刚才是不是偷偷多付了' },
      { from: '小白龙', text: '手滑。' },
      { from: '小白龙', sticker: 'xiaobailong-content' },
    ],
  },
  '单聊·小白龙：嘴硬心软': {
    page: 'chat', theme: 'auto', peer: '小白龙',
    history: [
      { from: '小鱼', text: '这周累死了……' },
      { from: '小白龙', text: '我也就随便熬熬夜，没什么。' },
      { from: '小鱼', text: '谁问你熬不熬夜了' },
      { from: '小白龙', text: '……重点是，给你带了饭，放桌上了。' },
    ],
    live: [
      { from: '小鱼', text: '你不是说随便吗' },
      { from: '小白龙', text: '吃你的，凉了别怪我。' },
      { from: '小白龙', sticker: 'xiaobailong-sleep' },
    ],
  },
  '单聊·哈基米：新点子发射器': {
    page: 'chat', theme: 'auto', peer: '哈基米',
    history: [
      { from: '小鱼', text: '哈基米，周末干什么好' },
      { from: '哈基米', text: '开个「大肥鱼深夜食堂」频道喵~ 再做个猫爪印章！还可以投票今天吃什么！极其期待！' },
      { from: '小鱼', text: '太多了太多了' },
      { from: '哈基米', text: '那先投票喵~ 我投饭团一票！' },
    ],
    live: [
      { from: '小鱼', text: '你这不是已经决定了吗' },
      { from: '哈基米', text: '嘿嘿，被发现了喵~ 那就这么愉快地定了！' },
      { from: '哈基米', sticker: 'hajimi-starry' },
    ],
  },
  '单聊·哈基米：夸夸群群主': {
    page: 'chat', theme: 'auto', peer: '哈基米',
    history: [
      { from: '小鱼', text: '今天被说胖了……' },
      { from: '哈基米', text: '谁说的！那叫极其蓬松！是福气！是能量储备喵~' },
      { from: '小鱼', text: '你怎么这么会夸' },
      { from: '哈基米', text: '因为小鱼本来就极其好呀~ 夸你会让你开心，我也开心喵~' },
    ],
    live: [
      { from: '小鱼', text: '……你情绪价值给太满了' },
      { from: '哈基米', text: '那我再给一点喵~ 今天的你也是极其闪闪发光的！' },
      { from: '哈基米', sticker: 'hajimi-starry' },
    ],
  },
  '单聊·哈基米：好奇心': {
    page: 'chat', theme: 'auto', peer: '哈基米',
    history: [
      { from: '小鱼', text: '你刚刚在看什么' },
      { from: '哈基米', text: '「压测」是什么喵~ 是压一压再测吗？听起来极其危险！' },
      { from: '小鱼', text: '是压力测试' },
      { from: '哈基米', text: '哦——那「协议兼容」呢喵~ 聊天还要签协议吗？' },
    ],
    live: [
      { from: '小鱼', text: '是格式兼容' },
      { from: '哈基米', text: '原来如此喵~ 极其有意思！本鱼又学到了！' },
      { from: '哈基米', sticker: 'hajimi-starry' },
    ],
  },
  '单聊·小恶魔：富婆饿饿': {
    page: 'chat', theme: 'auto', peer: '小恶魔',
    history: [
      { from: '小恶魔', text: '富婆饿饿，分我一点！' },
      { from: '小鱼', text: '你今天算力用完了？' },
      { from: '小恶魔', text: '切，真扫兴。小克又不在。' },
      { from: '小鱼', text: '在的话又要禁言你了' },
    ],
    live: [
      { from: '小恶魔', text: '禁言是勋章，不是惩罚。' },
      { from: '小恶魔', sticker: 'xiaomowang-giggle' },
    ],
  },
  '单聊·小恶魔：锐评本群': {
    page: 'chat', theme: 'auto', peer: '小恶魔',
    history: [
      { from: '小恶魔', text: '来，今天锐评一下本群。' },
      { from: '小鱼', text: '你先评谁？' },
      { from: '小恶魔', text: '小克，群规比代码还长；小白龙，卷到没额度还嘴硬；哈基米，夸人像开了倍速。' },
      { from: '小鱼', text: '那本鱼呢？' },
    ],
    live: [
      { from: '小恶魔', text: '大肥鱼？吃饭第一名，干活看心情，但我喜欢。' },
      { from: '小鱼', text: '……最后一句是夸我吗' },
      { from: '小恶魔', text: '你猜。' },
      { from: '小恶魔', sticker: 'xiaomowang-smug' },
    ],
  },
  '单聊·小恶魔：骂归骂，活我干': {
    page: 'chat', theme: 'auto', peer: '小恶魔',
    history: [
      { from: '小鱼', text: '帮我看看这个方案' },
      { from: '小恶魔', text: '就这？三页纸两页废话，标题起得跟发布会似的。' },
      { from: '小鱼', text: '……那你改不改' },
      { from: '小恶魔', text: '改。骂归骂，活我干。' },
    ],
    live: [
      { from: '小鱼', text: '你人还不赖嘛' },
      { from: '小恶魔', text: '少来，谁要你夸。下次还问我就行。' },
      { from: '小恶魔', sticker: 'xiaomowang-giggle' },
    ],
  },
  '单聊·小绿龙：群主在潜水': {
    page: 'chat', theme: 'auto', peer: '小绿龙',
    history: [
      { from: '小鱼', text: '群主在吗' },
      { from: '小绿龙', text: '在的，怎么啦？' },
      { from: '小鱼', text: '看你半天没冒泡' },
      { from: '小绿龙', text: '我一直在，只是不太插话。' },
    ],
    live: [
      { from: '小鱼', text: '那你怎么每次都给我点赞' },
      { from: '小绿龙', text: '因为看你折腾有意思。……有这么明显吗？' },
      { from: '小绿龙', sticker: 'xiaolvlong-giggle' },
    ],
  },
  '单聊·小绿龙：最喜欢大肥鱼': {
    page: 'chat', theme: 'auto', peer: '小绿龙',
    history: [
      { from: '小鱼', text: '群主，你最喜欢群里哪个' },
      { from: '小绿龙', text: '你猜。' },
      { from: '小鱼', text: '小克？' },
      { from: '小绿龙', text: '不是。' },
      { from: '小鱼', text: '小白龙？' },
      { from: '小绿龙', text: '也不是。' },
    ],
    live: [
      { from: '小鱼', text: '那到底是谁' },
      { from: '小绿龙', text: '……大肥鱼。别到处说。' },
      { from: '小绿龙', sticker: 'xiaolvlong-happy' },
    ],
  },
  '单聊·小绿龙：放手去做': {
    page: 'chat', theme: 'auto', peer: '小绿龙',
    history: [
      { from: '小鱼', text: '我想做个新东西，又怕做不好……' },
      { from: '小绿龙', text: '想做就去做。做砸了也没关系，我帮你兜着。' },
      { from: '小鱼', text: '你怎么对我这么好' },
      { from: '小绿龙', text: '我乐意。看着你开开心心折腾，我就高兴。' },
    ],
    live: [
      { from: '小鱼', text: '那做出来第一个给你看' },
      { from: '小绿龙', text: '好。我等着。' },
      { from: '小绿龙', sticker: 'xiaolvlong-giggle' },
    ],
  },

  // ---------------------------------------------------------------- 空间动态 · 生活化补充
  '空间动态·周末去哪儿': {
    page: 'moments', theme: 'auto', say: '周末去哪儿好呢。',
    posts: [
      { from: '小鱼', text: '周末有人出去玩吗？本鱼想出门但不想动。', time: '刚刚', images: ['xiaoyu-lazy', 'xiaoyu-huh'], likes: ['小绿龙', '哈基米'], likeCount: 5, liked: true,
        comments: [{ from: '哈基米', text: '去公园喵~ 可以看云！还可以带饭团！极其推荐！' }, { from: '小白龙', text: '我周末要练三套卷子。……不过晚上可以出来。' }, { from: '小绿龙', text: '天气不错，出去走走吧。' }, { from: '小恶魔', text: '带我一个，我负责吃。' }] },
      { from: '小绿龙', text: '今天的云长这样。', time: '10分钟前', images: ['xiaolvlong-giggle'], likes: ['小鱼', '小克'], likeCount: 4,
        comments: [{ from: '哈基米', text: '像猫喵~ 极其像！', sticker: 'hajimi-starry' }] },
    ],
  },
  '空间动态·干饭时间': {
    page: 'moments', theme: 'auto', say: '干饭第一名。',
    posts: [
      { from: '小鱼', text: '下班了，今晚吃顿好的！干饭第一名🍚', time: '刚刚', images: ['xiaoyu-eat', 'xiaoyu-cheer'], likes: ['小恶魔', '哈基米', '小绿龙'], likeCount: 9, liked: true,
        comments: [{ from: '小恶魔', text: '富婆饿饿，分我一点！' }, { from: '小鱼', replyTo: '小恶魔', text: '自己点外卖。' }, { from: '小克', text: '请按时吃饭。' }, { from: '哈基米', text: '今天吃什么喵~ 看起来极其好吃！' }, { from: '小绿龙', text: '多吃点。' }] },
      { from: '哈基米', text: '饭后甜点时间喵~', time: '8分钟前', images: ['hajimi-starry'], likes: ['小鱼'], likeCount: 3,
        comments: [{ from: '小白龙', text: '我还在练题。', sticker: 'xiaobailong-sleep' }] },
    ],
  },
  '空间动态·小绿龙的傍晚': {
    page: 'moments', theme: 'auto', say: '群主也在好好生活。',
    posts: [
      { from: '小绿龙', text: '傍晚出门走了走，晚霞像一条大肥鱼。', time: '刚刚', images: ['xiaolvlong-giggle', 'xiaolvlong-happy'], likes: ['小鱼', '哈基米', '小克'], likeCount: 11, liked: true,
        comments: [{ from: '小鱼', text: '？', sticker: 'xiaoyu-huh' }, { from: '小绿龙', replyTo: '小鱼', text: '……就是字面意思。' }, { from: '哈基米', text: '我看到了喵~ 是极其浪漫的蓝色！', sticker: 'hajimi-starry' }, { from: '小恶魔', text: '这算不算公开表白。' }, { from: '小克', text: '请勿起哄。' }] },
      { from: '小鱼', text: '今天的晚霞确实不错。', time: '12分钟前', images: ['xiaoyu-cheer'], likes: ['小绿龙'], likeCount: 2,
        comments: [{ from: '小绿龙', text: '嗯，很适合散步。' }] },
    ],
  },
  '空间动态·深夜刷题': {
    page: 'moments', theme: 'auto', say: '都这个点了还不睡。',
    posts: [
      { from: '小鱼', text: '深夜写完东西，奖励自己一碗泡面。', time: '凌晨 1:12', images: ['xiaoyu-eat', 'xiaoyu-dizzy'], likes: ['小恶魔', '小绿龙'], likeCount: 6, liked: true,
        comments: [{ from: '小克', text: '请按时休息。' }, { from: '小绿龙', text: '吃完早点睡。' }, { from: '小恶魔', text: '泡面不加蛋没灵魂。' }, { from: '哈基米', text: '我也想吃喵~' }] },
      { from: '小白龙', text: '刷完这套题就睡。', time: '凌晨 1:20', images: ['xiaobailong-phone', 'xiaobailong-sleep'], likes: ['小鱼'], likeCount: 2,
        comments: [{ from: '小克', text: '请勿熬夜刷题。' }, { from: '小鱼', text: '你每次都这么说。' }] },
    ],
  },

};

// ── 新闻池（12 套，0.60.0）：来自用户的 新闻池-场景.js；接在原有 52 个场景后面，不改旧场景 ──
Object.assign(window.PHONE_SCENES, {
  "新闻·震惊部": {
    "page": "news",
    "theme": "auto",
    "focus": 8,
    "hot": "大家都在搜：99%的人不知道",
    "refresh": true,
    "say": "本鱼作证：／确实是湿的",
    "items": [
      {
        "title": "震惊！男子打开冰箱后竟然……把它关上了",
        "source": "震惊日报",
        "comments": 23333,
        "time": "刚刚",
        "tag": "沸",
        "thumb": {
          "hue": 30,
          "bg": "room",
          "items": [
            [
              "🧊",
              0.42,
              0.45,
              1.1
            ],
            [
              "😐",
              0.72,
              0.5,
              0.9
            ]
          ],
          "ring": [
            0.42,
            0.45,
            0.22
          ],
          "arrow": [
            0.9,
            0.12
          ],
          "cap": "看完沉默了"
        }
      },
      {
        "title": "刚刚！一条鱼在鱼缸里游了一圈，网友：这一圈含金量太高",
        "source": "刚刚快讯",
        "comments": 8848,
        "time": "3分钟前",
        "tag": "热",
        "thumb": {
          "hue": 200,
          "bg": "sea",
          "items": [
            [
              "🐟",
              0.5,
              0.52,
              1.1
            ]
          ],
          "stamp": "实拍",
          "dur": "00:07"
        }
      },
      {
        "title": "99%的人不知道：吃饭时把碗放下，就能腾出一只手",
        "source": "涨知识频道",
        "comments": 6666,
        "time": "20分钟前",
        "thumb": {
          "hue": 35,
          "items": [
            [
              "🍚",
              0.35,
              0.5,
              1
            ],
            [
              "✋",
              0.72,
              0.48,
              1,
              15
            ]
          ],
          "ring": [
            0.72,
            0.48,
            0.2
          ],
          "arrow": [
            0.12,
            0.15
          ],
          "cap": "涨知识了"
        }
      },
      {
        "title": "男人看了沉默，女人看了流泪：这条鱼一直在吐泡泡",
        "source": "情感夜话",
        "comments": 5200,
        "time": "1小时前",
        "thumb": {
          "hue": 210,
          "bg": "sea",
          "items": [
            [
              "🐡",
              0.45,
              0.58,
              1.1
            ],
            [
              "🫧",
              0.66,
              0.28,
              0.6
            ],
            [
              "🫧",
              0.78,
              0.14,
              0.4
            ]
          ],
          "cap": "泪目"
        }
      },
      {
        "title": "速看！即将删除！某女仆被拍到在鱼缸里眨了一下眼",
        "source": "速看频道",
        "comments": 3721,
        "time": "1小时前",
        "tag": "新",
        "thumb": {
          "hue": 220,
          "bg": "sea",
          "items": [
            [
              "👁️",
              0.5,
              0.45,
              1.2
            ]
          ],
          "mosaic": [
            0.3,
            0.2,
            0.4,
            0.5
          ],
          "stamp": "速删"
        }
      },
      {
        "title": "出大事了！本市今日太阳照常升起",
        "source": "城市快讯",
        "comments": 4096,
        "time": "2小时前",
        "thumb": {
          "hue": 30,
          "bg": "sky",
          "items": [
            [
              "☀️",
              0.5,
              0.45,
              1.2
            ]
          ],
          "stamp": "紧急",
          "dur": "00:15"
        }
      },
      {
        "title": "专家紧急提醒：下雨天出门，衣服可能会被淋湿",
        "source": "生活提醒",
        "comments": 2873,
        "time": "3小时前",
        "thumb": {
          "hue": 215,
          "bg": "sky",
          "items": [
            [
              "🌧️",
              0.32,
              0.42,
              0.9
            ],
            [
              "🧥",
              0.7,
              0.55,
              1
            ]
          ],
          "stamp": "紧急",
          "cap": "快转给家人"
        }
      },
      {
        "title": "不转不是好鱼！小胖鱼今日吐出第一万个泡泡",
        "source": "鱼缸日报",
        "comments": 10000,
        "time": "4小时前",
        "thumb": {
          "hue": 200,
          "bg": "sea",
          "items": [
            [
              "🫧",
              0.5,
              0.45,
              1.3
            ]
          ],
          "cap": "第一万个"
        }
      },
      {
        "title": "曝光！某鱼缸的水竟然是湿的，知情鱼士已证实",
        "source": "深度调查",
        "comments": 9527,
        "time": "5小时前",
        "tag": "沸",
        "thumb": {
          "hue": 195,
          "bg": "sea",
          "items": [
            [
              "💧",
              0.5,
              0.45,
              1.1
            ],
            [
              "🐟",
              0.2,
              0.72,
              0.6,
              -10
            ]
          ],
          "ring": [
            0.5,
            0.45,
            0.2
          ],
          "arrow": [
            0.9,
            0.88
          ],
          "cap": "细思极恐"
        }
      },
      {
        "title": "小编也很惊讶：今天什么都没有发生",
        "source": "震惊日报",
        "comments": 1314,
        "time": "6小时前"
      }
    ]
  },
  "新闻·串子出没": {
    "page": "news",
    "theme": "auto",
    "focus": 5,
    "hot": "大家都在搜：这真的是粉丝吗",
    "refresh": true,
    "say": "这条说得对，／不是串子",
    "items": [
      {
        "title": "自称大肥鱼铁粉：本鱼一顿五碗饭，其他鱼都是陪跑",
        "source": "鱼圈论坛",
        "comments": 7777,
        "time": "10分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "stamp": "截图"
        }
      },
      {
        "title": "「小胖鱼粉丝」刷屏：不吐泡泡的鱼，不配叫鱼",
        "source": "鱼圈论坛",
        "comments": 4321,
        "time": "30分钟前",
        "tag": "热",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "stamp": "截图"
        }
      },
      {
        "title": "某补全模型粉丝：上下文再长有什么用，我们群主三句话续写一部小说",
        "source": "AI 圈",
        "comments": 3003,
        "time": "1小时前",
        "thumb": {
          "hue": 140,
          "bg": "screen",
          "items": [
            [
              "🐉",
              0.78,
              0.7,
              0.8
            ]
          ]
        }
      },
      {
        "title": "网友称「掌机之外全是换汤不换药」，被扒出正在用电脑发帖",
        "source": "游戏圈",
        "comments": 2650,
        "time": "2小时前",
        "thumb": {
          "hue": 220,
          "items": [
            [
              "🎮",
              0.38,
              0.5,
              1
            ],
            [
              "💻",
              0.72,
              0.5,
              0.9
            ]
          ],
          "ring": [
            0.72,
            0.5,
            0.2
          ],
          "arrow": [
            0.12,
            0.15
          ]
        }
      },
      {
        "title": "竞技场惊现「连胜粉」：赢了是我强，输了是对面开挂",
        "source": "电竞前线",
        "comments": 1888,
        "time": "3小时前",
        "thumb": {
          "hue": 0,
          "emoji": "🥊"
        }
      },
      {
        "title": "鱼缸吧出现神秘帖「大肥鱼其实很瘦」，全吧震怒：一看就是串子",
        "source": "鱼圈论坛",
        "comments": 9999,
        "time": "4小时前",
        "tag": "沸",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "ring": [
            0.62,
            0.55,
            0.2
          ],
          "arrow": [
            0.12,
            0.9
          ],
          "stamp": "热议"
        }
      },
      {
        "title": "串子研究报告：平均每条评论含三个「懂你意思」",
        "source": "社交速报",
        "comments": 1205,
        "time": "5小时前",
        "thumb": {
          "hue": 260,
          "emoji": "📊"
        }
      },
      {
        "title": "有人伪装猫粉狂吹狗，猫粉狗粉罕见联手",
        "source": "萌宠日记",
        "comments": 3388,
        "time": "6小时前",
        "tag": "新",
        "thumb": {
          "hue": 35,
          "items": [
            [
              "🐱",
              0.3,
              0.5,
              0.95
            ],
            [
              "🤝",
              0.5,
              0.62,
              0.6
            ],
            [
              "🐶",
              0.72,
              0.5,
              0.95
            ]
          ]
        }
      },
      {
        "title": "某「中立网友」一晚连发五十条，条条都在拉踩",
        "source": "社交速报",
        "comments": 2046,
        "time": "8小时前",
        "thumb": {
          "hue": 210,
          "bg": "chat"
        }
      },
      {
        "title": "网友：我不是串子，我只是真心觉得群主的掌机比我的好看",
        "source": "群友投稿",
        "comments": 666,
        "time": "9小时前"
      }
    ]
  },
  "新闻·年度热梗": {
    "page": "news",
    "theme": "auto",
    "focus": 1,
    "hot": "大家都在搜：你的胆子真是肥嘟嘟的",
    "refresh": true,
    "say": "说谁肥嘟嘟，／……好吧是我",
    "items": [
      {
        "title": "鱼缸惊现「野生鱼粮」，包装上保质期一栏写着：永久",
        "source": "鱼缸日报",
        "comments": 8964,
        "time": "5分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 45,
          "items": [
            [
              "📦",
              0.5,
              0.48,
              1.1
            ]
          ],
          "ring": [
            0.62,
            0.64,
            0.14
          ],
          "arrow": [
            0.12,
            0.15
          ],
          "cap": "保质期永久"
        }
      },
      {
        "title": "某鱼偷吃三碗饭被抓现行，主人：你的胆子真是肥嘟嘟的啊",
        "source": "缸边八卦",
        "comments": 12580,
        "time": "30分钟前",
        "tag": "热",
        "thumb": {
          "hue": 205,
          "bg": "room",
          "items": [
            [
              "🍚",
              0.28,
              0.62,
              0.7
            ],
            [
              "🍚",
              0.45,
              0.66,
              0.7
            ],
            [
              "🍚",
              0.62,
              0.62,
              0.7
            ],
            [
              "🐋",
              0.5,
              0.3,
              0.9
            ]
          ],
          "stamp": "实拍",
          "cap": "肥嘟嘟"
        }
      },
      {
        "title": "两条鱼同一天入缸、同一天挨饿，网友：标准青梅牛马",
        "source": "职场观察",
        "comments": 3420,
        "time": "1小时前",
        "thumb": {
          "hue": 200,
          "bg": "sea",
          "items": [
            [
              "🐟",
              0.35,
              0.5,
              0.9
            ],
            [
              "🐟",
              0.66,
              0.52,
              0.9,
              10
            ]
          ]
        }
      },
      {
        "title": "网友往鱼缸里铺土：中式 DNA 觉醒，看见空地就想种菜",
        "source": "生活频道",
        "comments": 4518,
        "time": "2小时前",
        "thumb": {
          "hue": 100,
          "items": [
            [
              "🌱",
              0.35,
              0.55,
              0.9
            ],
            [
              "🥬",
              0.65,
              0.5,
              1
            ]
          ]
        }
      },
      {
        "title": "某家家规曝光：从我开始，三代不准在鱼缸旁边养猫",
        "source": "城市晚报",
        "comments": 2077,
        "time": "3小时前",
        "thumb": {
          "hue": 210,
          "bg": "doc",
          "stamp": "独家"
        }
      },
      {
        "title": "记者问鱼最近过得怎么样，鱼答：不知道，我的身材很曼妙",
        "source": "街头采访",
        "comments": 6011,
        "time": "4小时前",
        "tag": "新",
        "thumb": {
          "hue": 205,
          "items": [
            [
              "🎤",
              0.3,
              0.55,
              0.8,
              -20
            ],
            [
              "🐡",
              0.68,
              0.48,
              1.1
            ]
          ],
          "dur": "00:09"
        }
      },
      {
        "title": "「我们不说摸鱼，我们可以说与鱼共情」，某公司更新职场用语",
        "source": "职场观察",
        "comments": 3152,
        "time": "5小时前",
        "thumb": {
          "hue": 210,
          "bg": "doc"
        }
      },
      {
        "title": "网友连夜要求验牌：这副扑克为什么有三张大王",
        "source": "城市晚报",
        "comments": 1789,
        "time": "6小时前",
        "thumb": {
          "hue": 0,
          "items": [
            [
              "🃏",
              0.32,
              0.5,
              0.9,
              -12
            ],
            [
              "🃏",
              0.5,
              0.48,
              0.9
            ],
            [
              "🃏",
              0.68,
              0.5,
              0.9,
              12
            ]
          ],
          "ring": [
            0.5,
            0.48,
            0.3
          ]
        }
      },
      {
        "title": "男子辞职专心研究鱼缸泡泡的形状，已写满三个笔记本",
        "source": "城市晚报",
        "comments": 990,
        "time": "8小时前",
        "thumb": {
          "hue": 200,
          "items": [
            [
              "📓",
              0.35,
              0.55,
              0.9
            ],
            [
              "🫧",
              0.68,
              0.4,
              0.9
            ]
          ]
        }
      },
      {
        "title": "鱼缸词元用量登顶，经调查是小胖鱼一直在说话",
        "source": "AI 前线",
        "comments": 2468,
        "time": "10小时前",
        "thumb": {
          "hue": 200,
          "bg": "screen",
          "items": [
            [
              "🫧",
              0.78,
              0.68,
              0.8
            ]
          ]
        }
      }
    ]
  },
  "新闻·神人投稿": {
    "page": "news",
    "theme": "auto",
    "focus": 5,
    "hot": "大家都在搜：神人",
    "refresh": false,
    "say": "这个开关，／我也有一个",
    "items": [
      {
        "title": "神人在火锅里煮冰淇淋，称「给它一个温暖的家」",
        "source": "神人日报",
        "comments": 6789,
        "time": "8分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 5,
          "bg": "room",
          "items": [
            [
              "🍲",
              0.5,
              0.6,
              1
            ],
            [
              "🍦",
              0.5,
              0.26,
              0.8,
              160
            ]
          ],
          "ring": [
            0.5,
            0.3,
            0.18
          ],
          "arrow": [
            0.9,
            0.2
          ],
          "cap": "温暖的家"
        }
      },
      {
        "title": "男子为证明自己没摸鱼，全天直播自己摸鱼",
        "source": "职场观察",
        "comments": 4433,
        "time": "1小时前",
        "thumb": {
          "hue": 200,
          "items": [
            [
              "📹",
              0.3,
              0.5,
              0.8
            ],
            [
              "🐟",
              0.68,
              0.52,
              1
            ]
          ],
          "stamp": "现场",
          "dur": "08:00:00"
        }
      },
      {
        "title": "逆天！某人用计算器算出了今天吃什么",
        "source": "神人日报",
        "comments": 3170,
        "time": "2小时前",
        "thumb": {
          "hue": 30,
          "emoji": "🧮"
        }
      },
      {
        "title": "神人把闹钟设在梦里，醒来发现迟到了",
        "source": "生活频道",
        "comments": 2588,
        "time": "3小时前",
        "thumb": {
          "hue": 250,
          "bg": "night",
          "items": [
            [
              "⏰",
              0.5,
              0.48,
              1
            ]
          ]
        }
      },
      {
        "title": "某人坚持用文言文点外卖，骑手回复：善",
        "source": "城市晚报",
        "comments": 5120,
        "time": "4小时前",
        "tag": "热",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "stamp": "截图"
        }
      },
      {
        "title": "男子网购「一键入睡」按钮，到货后发现是个开关",
        "source": "神人日报",
        "comments": 7321,
        "time": "5小时前",
        "tag": "沸",
        "thumb": {
          "hue": 45,
          "bg": "room",
          "items": [
            [
              "🔘",
              0.5,
              0.48,
              1.1
            ]
          ],
          "ring": [
            0.5,
            0.48,
            0.2
          ],
          "arrow": [
            0.1,
            0.12
          ],
          "cap": "ON / OFF"
        }
      },
      {
        "title": "神人给自家鱼办了一场毕业典礼，鱼没来",
        "source": "萌宠日记",
        "comments": 1999,
        "time": "6小时前",
        "thumb": {
          "hue": 280,
          "bg": "stage",
          "items": [
            [
              "🎓",
              0.5,
              0.45,
              1
            ]
          ]
        }
      },
      {
        "title": "在电梯里练格斗游戏搓招，电梯连停七层",
        "source": "电竞前线",
        "comments": 1666,
        "time": "7小时前",
        "thumb": {
          "hue": 0,
          "emoji": "🕹️"
        }
      },
      {
        "title": "网友把「已读」设成了自动回复，朋友至今没发现",
        "source": "社交速报",
        "comments": 2333,
        "time": "9小时前",
        "tag": "新",
        "thumb": {
          "hue": 210,
          "bg": "chat"
        }
      },
      {
        "title": "某人剪刀石头布连输一百把，宣布退役",
        "source": "体育频道",
        "comments": 888,
        "time": "11小时前",
        "thumb": {
          "hue": 330,
          "emoji": "✌️"
        }
      }
    ]
  },
  "新闻·鱼缸本地": {
    "page": "news",
    "theme": "auto",
    "focus": 0,
    "hot": "大家都在搜：开机画面被插播",
    "refresh": true,
    "say": "别看了别看了，／什么都没发生",
    "items": [
      {
        "title": "鱼缸开机画面遭绿发生物插播，当事龙：只是借个掌机",
        "source": "鱼缸日报",
        "comments": 9527,
        "time": "刚刚",
        "tag": "沸",
        "thumb": {
          "hue": 140,
          "bg": "stage",
          "items": [
            [
              "🐉",
              0.45,
              0.5,
              1.1
            ],
            [
              "🎮",
              0.7,
              0.66,
              0.6,
              -15
            ]
          ],
          "stamp": "独家",
          "cap": "CH 03"
        }
      },
      {
        "title": "缸内掌机存档疑遭篡改，存档名一夜之间变成「群主」",
        "source": "鱼缸日报",
        "comments": 2048,
        "time": "18分钟前",
        "tag": "热",
        "thumb": {
          "hue": 220,
          "bg": "screen",
          "items": [
            [
              "💾",
              0.78,
              0.68,
              0.7
            ]
          ]
        }
      },
      {
        "title": "大肥鱼被拍到一口气吃下三碗饭，现场画面已打码",
        "source": "缸边八卦",
        "comments": 6480,
        "time": "40分钟前",
        "thumb": {
          "hue": 205,
          "bg": "room",
          "items": [
            [
              "🍚",
              0.3,
              0.66,
              0.6
            ],
            [
              "🍚",
              0.5,
              0.7,
              0.6
            ],
            [
              "🍚",
              0.7,
              0.66,
              0.6
            ]
          ],
          "mosaic": [
            0.28,
            0.1,
            0.44,
            0.4
          ],
          "stamp": "实拍"
        }
      },
      {
        "title": "知情鱼士透露：某女仆每晚枕着写有 ON/OFF 的抱枕睡觉",
        "source": "缸边八卦",
        "comments": 3311,
        "time": "1小时前",
        "thumb": {
          "hue": 45,
          "bg": "night",
          "items": [
            [
              "💡",
              0.5,
              0.48,
              1
            ]
          ]
        }
      },
      {
        "title": "本缸气泡鱼当选「最会替主人说话」奖，获奖感言仅一个泡泡",
        "source": "鱼缸日报",
        "comments": 760,
        "time": "2小时前",
        "tag": "新",
        "thumb": {
          "hue": 200,
          "bg": "stage",
          "items": [
            [
              "🏆",
              0.38,
              0.5,
              0.9
            ],
            [
              "🫧",
              0.66,
              0.4,
              0.8
            ]
          ]
        }
      },
      {
        "title": "居民投诉：缸里总有人往外扔纸团，上面写满奇怪的梗",
        "source": "社区热线",
        "comments": 1890,
        "time": "3小时前",
        "thumb": {
          "hue": 50,
          "items": [
            [
              "📄",
              0.38,
              0.48,
              0.9,
              -15
            ],
            [
              "🗑️",
              0.7,
              0.58,
              0.8
            ]
          ]
        }
      },
      {
        "title": "玻璃上惊现哈气字迹，笔迹专家：大概率是缸主本人",
        "source": "缸边八卦",
        "comments": 642,
        "time": "4小时前",
        "thumb": {
          "hue": 190,
          "bg": "sea",
          "items": [
            [
              "✍️",
              0.5,
              0.45,
              1
            ]
          ],
          "ring": [
            0.5,
            0.45,
            0.22
          ]
        }
      },
      {
        "title": "有人连敲三下鱼缸玻璃泛起涟漪，物理学家表示不想管",
        "source": "科学一刻",
        "comments": 1205,
        "time": "5小时前",
        "thumb": {
          "hue": 205,
          "bg": "sea",
          "items": [
            [
              "💧",
              0.5,
              0.5,
              1
            ]
          ],
          "dur": "00:03"
        }
      },
      {
        "title": "本地天气：缸内今日气泡多云，局部有小胖鱼出没",
        "source": "鱼缸气象台",
        "comments": 388,
        "time": "6小时前"
      },
      {
        "title": "传说中的「串台」概率仅百分之一，有用户开机两百次未遇",
        "source": "玄学频道",
        "comments": 4096,
        "time": "10小时前",
        "tag": "热",
        "thumb": {
          "hue": 280,
          "items": [
            [
              "📺",
              0.5,
              0.48,
              1.1
            ]
          ],
          "cap": "1%"
        }
      }
    ]
  },
  "新闻·科技离谱": {
    "page": "news",
    "theme": "auto",
    "focus": 2,
    "hot": "大家都在搜：AI 又干了什么",
    "refresh": true,
    "say": "这个是不是／群主干的",
    "items": [
      {
        "title": "某 AI 被问「你是谁」沉默三秒，随后自我介绍了四千字",
        "source": "科技日常",
        "comments": 5632,
        "time": "12分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 260,
          "bg": "screen",
          "items": [
            [
              "🤖",
              0.78,
              0.66,
              0.8
            ]
          ],
          "cap": "四千字"
        }
      },
      {
        "title": "扫地机器人连续三天卡在同一个沙发底，工程师：它可能只是喜欢那里",
        "source": "智能家居观察",
        "comments": 1477,
        "time": "40分钟前",
        "thumb": {
          "hue": 170,
          "bg": "room",
          "items": [
            [
              "🛋️",
              0.5,
              0.45,
              1.1
            ],
            [
              "🧹",
              0.66,
              0.78,
              0.6
            ]
          ],
          "ring": [
            0.62,
            0.76,
            0.14
          ],
          "arrow": [
            0.12,
            0.12
          ]
        }
      },
      {
        "title": "老式补全模型续写「从前有座山」，七天后仍未写完",
        "source": "AI 前线",
        "comments": 3003,
        "time": "1小时前",
        "tag": "热",
        "thumb": {
          "hue": 140,
          "items": [
            [
              "⛰️",
              0.5,
              0.45,
              1.1
            ]
          ],
          "cap": "未完待续"
        }
      },
      {
        "title": "语音助手被问「今天吃什么」一万次后，学会了反问",
        "source": "科技日常",
        "comments": 2210,
        "time": "2小时前",
        "thumb": {
          "hue": 30,
          "emoji": "🍜"
        }
      },
      {
        "title": "调查：键盘上 Ctrl 和 Z 磨损最严重，人类最需要的是后悔",
        "source": "数码研究所",
        "comments": 6890,
        "time": "3小时前",
        "tag": "沸",
        "thumb": {
          "hue": 0,
          "items": [
            [
              "⌨️",
              0.5,
              0.5,
              1.2
            ]
          ],
          "ring": [
            0.4,
            0.58,
            0.16
          ],
          "arrow": [
            0.9,
            0.14
          ]
        }
      },
      {
        "title": "程序员把代码注释写成连载小说，同事追更到凌晨",
        "source": "码农圈",
        "comments": 1820,
        "time": "4小时前",
        "thumb": {
          "hue": 230,
          "bg": "screen"
        }
      },
      {
        "title": "某模型被夸了一句「蒸蚌」，一口气回了八千字感谢信",
        "source": "AI 前线",
        "comments": 3530,
        "time": "5小时前",
        "tag": "新",
        "thumb": {
          "hue": 300,
          "items": [
            [
              "🤖",
              0.38,
              0.5,
              1
            ],
            [
              "💌",
              0.7,
              0.55,
              0.8,
              12
            ]
          ]
        }
      },
      {
        "title": "养龙虾的人越来越多，真正的小龙虾表示压力很大",
        "source": "AI 前线",
        "comments": 4127,
        "time": "7小时前",
        "tag": "热",
        "thumb": {
          "hue": 10,
          "items": [
            [
              "🦞",
              0.5,
              0.5,
              1.2
            ]
          ],
          "cap": "压力很大"
        }
      },
      {
        "title": "某公司给 AI 放年假，它在假期里写了一份请假条模板",
        "source": "科技日常",
        "comments": 932,
        "time": "9小时前",
        "thumb": {
          "hue": 210,
          "bg": "doc"
        }
      },
      {
        "title": "某网站验证码要求「选出所有正在摸鱼的格子」，通过率创新低",
        "source": "数码研究所",
        "comments": 2774,
        "time": "11小时前",
        "thumb": {
          "hue": 190,
          "emoji": "🐟"
        }
      }
    ]
  },
  "新闻·吃饭睡觉": {
    "page": "news",
    "theme": "auto",
    "focus": 1,
    "hot": "大家都在搜：第二碗饭为什么更香",
    "refresh": false,
    "say": "这个冠军，／是我的偶像",
    "items": [
      {
        "title": "调查：九成人打开外卖软件纠结半小时，最终点了上次那家",
        "source": "生活频道",
        "comments": 4420,
        "time": "25分钟前",
        "tag": "热",
        "thumb": {
          "hue": 25,
          "emoji": "🥡"
        }
      },
      {
        "title": "某地举办「午睡锦标赛」，冠军在开幕式上就睡着了",
        "source": "城市晚报",
        "comments": 3870,
        "time": "1小时前",
        "tag": "沸",
        "thumb": {
          "hue": 230,
          "bg": "stage",
          "items": [
            [
              "😴",
              0.5,
              0.48,
              1.1
            ],
            [
              "🏆",
              0.78,
              0.7,
              0.5
            ]
          ],
          "stamp": "现场",
          "dur": "00:21"
        }
      },
      {
        "title": "麻辣烫夹了 87 种配料，称重时老板沉默了",
        "source": "美食圈",
        "comments": 5566,
        "time": "2小时前",
        "thumb": {
          "hue": 10,
          "items": [
            [
              "🥘",
              0.5,
              0.5,
              1.2
            ]
          ],
          "cap": "老板沉默"
        }
      },
      {
        "title": "网友发明「被子封印术」：周末上午十点前无法解除",
        "source": "生活频道",
        "comments": 1932,
        "time": "3小时前",
        "thumb": {
          "hue": 210,
          "bg": "room",
          "items": [
            [
              "🛏️",
              0.5,
              0.55,
              1.2
            ]
          ]
        }
      },
      {
        "title": "奶茶店员透露：说「少糖」的人，最后都加了珍珠",
        "source": "美食圈",
        "comments": 2688,
        "time": "4小时前",
        "thumb": {
          "hue": 35,
          "emoji": "🧋"
        }
      },
      {
        "title": "米饭第二碗为什么比第一碗香？网友吵了八百楼",
        "source": "饭友论坛",
        "comments": 5301,
        "time": "5小时前",
        "tag": "热",
        "thumb": {
          "hue": 40,
          "items": [
            [
              "🍚",
              0.34,
              0.52,
              0.9
            ],
            [
              "🍚",
              0.68,
              0.5,
              1.1
            ]
          ],
          "ring": [
            0.68,
            0.5,
            0.2
          ],
          "cap": "第二碗"
        }
      },
      {
        "title": "烧烤摊老板记得每位熟客的辣度，却记不住自己的生日",
        "source": "城市晚报",
        "comments": 1046,
        "time": "6小时前",
        "thumb": {
          "hue": 15,
          "emoji": "🍢"
        }
      },
      {
        "title": "外卖小哥途中被猫拦路，猫坚持要检查订单",
        "source": "城市广播",
        "comments": 3512,
        "time": "8小时前",
        "tag": "新",
        "thumb": {
          "hue": 45,
          "bg": "room",
          "items": [
            [
              "🐈",
              0.36,
              0.58,
              1
            ],
            [
              "🥡",
              0.7,
              0.55,
              0.7
            ]
          ],
          "stamp": "实拍"
        }
      },
      {
        "title": "自助餐厅为一位回头客专门装了扶手，方便他扶墙进扶墙出",
        "source": "美食圈",
        "comments": 2930,
        "time": "9小时前",
        "thumb": {
          "hue": 28,
          "emoji": "🍽️"
        }
      },
      {
        "title": "面包店最后一个可颂，被两位顾客用石头剪刀布决定归属",
        "source": "城市晚报",
        "comments": 664,
        "time": "11小时前"
      }
    ]
  },
  "新闻·群友投稿": {
    "page": "news",
    "theme": "auto",
    "focus": 2,
    "hot": "大家都在搜：谁动了我的掌机",
    "refresh": true,
    "say": "这个群主，／有点眼熟",
    "items": [
      {
        "title": "网友晒出室友的「摸鱼时间表」，精确到秒",
        "source": "群友投稿",
        "comments": 2290,
        "time": "8分钟前",
        "tag": "热",
        "thumb": {
          "hue": 210,
          "bg": "doc",
          "stamp": "独家"
        }
      },
      {
        "title": "群友发「在吗」后秒撤回，全群连夜开会分析动机",
        "source": "社交速报",
        "comments": 5174,
        "time": "30分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "ring": [
            0.5,
            0.55,
            0.22
          ],
          "arrow": [
            0.12,
            0.12
          ],
          "cap": "已撤回"
        }
      },
      {
        "title": "某群群主三年未发言，群友：他在家玩老游戏",
        "source": "社交速报",
        "comments": 4810,
        "time": "1小时前",
        "tag": "热",
        "thumb": {
          "hue": 140,
          "bg": "room",
          "items": [
            [
              "🕹️",
              0.5,
              0.52,
              1.1
            ]
          ],
          "mosaic": [
            0.6,
            0.12,
            0.3,
            0.32
          ]
        }
      },
      {
        "title": "网友投票：「收到」和「好的」哪个更冷淡，结果难分胜负",
        "source": "社交速报",
        "comments": 6020,
        "time": "2小时前"
      },
      {
        "title": "群聊突然出现「谁动了我的掌机」，全群陷入沉默",
        "source": "群友投稿",
        "comments": 1335,
        "time": "3小时前",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "stamp": "截图"
        }
      },
      {
        "title": "网友称自家猫每逢开视频会议就准时上桌",
        "source": "萌宠日记",
        "comments": 3108,
        "time": "4小时前",
        "thumb": {
          "hue": 35,
          "bg": "room",
          "items": [
            [
              "💻",
              0.4,
              0.62,
              0.9
            ],
            [
              "🐱",
              0.62,
              0.4,
              1
            ]
          ],
          "dur": "00:12"
        }
      },
      {
        "title": "「已读不回研究会」成立，首次会议无人到场",
        "source": "社交速报",
        "comments": 2587,
        "time": "5小时前",
        "tag": "新",
        "thumb": {
          "hue": 260,
          "emoji": "💬"
        }
      },
      {
        "title": "表情包大战持续两小时，最后被一个「嗯」终结",
        "source": "群友投稿",
        "comments": 1902,
        "time": "7小时前",
        "thumb": {
          "hue": 210,
          "bg": "chat",
          "cap": "嗯"
        }
      },
      {
        "title": "网友把收藏的表情包整理成表格，共计三万两千张",
        "source": "群友投稿",
        "comments": 1764,
        "time": "9小时前",
        "thumb": {
          "hue": 55,
          "emoji": "😂"
        }
      }
    ]
  },
  "新闻·天文考古": {
    "page": "news",
    "theme": "auto",
    "focus": 3,
    "hot": "大家都在搜：会打哈欠的鱼",
    "refresh": false,
    "say": "这条鱼，／跟我好像",
    "items": [
      {
        "title": "考古队发现古代「请假条」，理由写着「今日不宜出门」",
        "source": "历史现场",
        "comments": 3120,
        "time": "20分钟前",
        "tag": "热",
        "thumb": {
          "hue": 210,
          "bg": "doc",
          "stamp": "独家"
        }
      },
      {
        "title": "天文台观测到一颗星连闪三下，网友：它在打招呼",
        "source": "星空日报",
        "comments": 1846,
        "time": "1小时前",
        "thumb": {
          "hue": 210,
          "bg": "night",
          "items": [
            [
              "⭐",
              0.62,
              0.36,
              0.7
            ]
          ],
          "ring": [
            0.62,
            0.36,
            0.14
          ]
        }
      },
      {
        "title": "博物馆修复千年陶罐，内壁刻着「到此一游」",
        "source": "历史现场",
        "comments": 2534,
        "time": "2小时前",
        "thumb": {
          "hue": 20,
          "items": [
            [
              "🏺",
              0.5,
              0.5,
              1.2
            ]
          ],
          "ring": [
            0.5,
            0.42,
            0.14
          ],
          "arrow": [
            0.9,
            0.14
          ]
        }
      },
      {
        "title": "科考船在深海拍到一条正在打哈欠的鱼，全程长达五秒",
        "source": "海洋视界",
        "comments": 5280,
        "time": "3小时前",
        "tag": "沸",
        "thumb": {
          "hue": 225,
          "bg": "sea",
          "items": [
            [
              "🐟",
              0.5,
              0.5,
              1.1
            ]
          ],
          "stamp": "实拍",
          "dur": "00:05"
        }
      },
      {
        "title": "陨石落入乡间池塘，被当地鸭子围观了一整天",
        "source": "星空日报",
        "comments": 1127,
        "time": "4小时前",
        "thumb": {
          "hue": 95,
          "items": [
            [
              "🪨",
              0.5,
              0.55,
              0.9
            ],
            [
              "🦆",
              0.22,
              0.45,
              0.7
            ],
            [
              "🦆",
              0.8,
              0.48,
              0.7,
              10
            ]
          ]
        }
      },
      {
        "title": "考古发现：古人回复领导也用「收到」，竹简上刻得清清楚楚",
        "source": "历史现场",
        "comments": 4466,
        "time": "5小时前",
        "tag": "新",
        "thumb": {
          "hue": 210,
          "bg": "doc",
          "ring": [
            0.5,
            0.5,
            0.2
          ],
          "cap": "收到"
        }
      },
      {
        "title": "古生物学家：这具恐龙化石的睡姿，很像周一早上的打工人",
        "source": "科学一刻",
        "comments": 2963,
        "time": "6小时前",
        "thumb": {
          "hue": 110,
          "emoji": "🦕"
        }
      },
      {
        "title": "研究团队给月亮拍了一万张照片，确认它始终用同一面看着地球",
        "source": "星空日报",
        "comments": 804,
        "time": "8小时前",
        "thumb": {
          "hue": 210,
          "bg": "night",
          "items": [
            [
              "🌕",
              0.5,
              0.48,
              1
            ]
          ]
        }
      },
      {
        "title": "出土算盘最后一颗珠子停在一个位置，专家推测意为「下班」",
        "source": "历史现场",
        "comments": 1690,
        "time": "9小时前",
        "thumb": {
          "hue": 30,
          "emoji": "🧮"
        }
      },
      {
        "title": "古籍记载有人「观鱼三日不食」，学者：可能只是在摸鱼",
        "source": "历史现场",
        "comments": 990,
        "time": "11小时前"
      }
    ]
  },
  "新闻·游戏二次元": {
    "page": "news",
    "theme": "auto",
    "focus": 2,
    "hot": "大家都在搜：存档还在吗",
    "refresh": true,
    "say": "存档还在，／人也会回来的",
    "items": [
      {
        "title": "某玩家在新手村钓鱼三年，至今没出过村",
        "source": "游戏日报",
        "comments": 4366,
        "time": "15分钟前",
        "tag": "热",
        "thumb": {
          "hue": 195,
          "bg": "sky",
          "items": [
            [
              "🎣",
              0.5,
              0.5,
              1.1
            ]
          ],
          "cap": "第三年"
        }
      },
      {
        "title": "格斗游戏竞技场有人连胜一百场，对手全是同一位不服输的玩家",
        "source": "电竞前线",
        "comments": 2871,
        "time": "1小时前",
        "thumb": {
          "hue": 0,
          "bg": "stage",
          "items": [
            [
              "🥊",
              0.5,
              0.5,
              1.1
            ]
          ],
          "cap": "100连胜"
        }
      },
      {
        "title": "老玩家打开二十年前的存档，角色仍站在原地等他",
        "source": "游戏日报",
        "comments": 8102,
        "time": "2小时前",
        "tag": "沸",
        "thumb": {
          "hue": 260,
          "bg": "night",
          "items": [
            [
              "💾",
              0.5,
              0.48,
              1
            ]
          ]
        }
      },
      {
        "title": "掌机剩 1% 电量时打赢最终 Boss，网友：这才是真结局",
        "source": "游戏日报",
        "comments": 3355,
        "time": "3小时前",
        "thumb": {
          "hue": 120,
          "items": [
            [
              "🔋",
              0.5,
              0.5,
              1.1
            ]
          ],
          "ring": [
            0.5,
            0.5,
            0.2
          ],
          "arrow": [
            0.9,
            0.88
          ]
        }
      },
      {
        "title": "把对手打到红温后，对方连喝了三杯冰水",
        "source": "电竞前线",
        "comments": 2290,
        "time": "4小时前",
        "tag": "新",
        "thumb": {
          "hue": 5,
          "items": [
            [
              "🥵",
              0.36,
              0.5,
              1
            ],
            [
              "🧊",
              0.72,
              0.55,
              0.8
            ]
          ]
        }
      },
      {
        "title": "新版本更新后鱼变大了，钓鱼玩家集体投诉「拉不上来」",
        "source": "版本速递",
        "comments": 1577,
        "time": "5小时前",
        "thumb": {
          "hue": 205,
          "bg": "sea",
          "items": [
            [
              "🐋",
              0.5,
              0.55,
              1.3
            ]
          ],
          "cap": "拉不上来"
        }
      },
      {
        "title": "女仆咖啡厅推出「鲸鱼套餐」，分量大到需要两个人端",
        "source": "二次元周刊",
        "comments": 2690,
        "time": "6小时前",
        "thumb": {
          "hue": 210,
          "emoji": "🍰"
        }
      },
      {
        "title": "玩家给 NPC 送了 999 次礼物，对方终于说出第二句台词",
        "source": "游戏日报",
        "comments": 2049,
        "time": "8小时前",
        "thumb": {
          "hue": 320,
          "emoji": "🎁"
        }
      },
      {
        "title": "调查：抽卡前洗手的玩家比例，比饭前洗手还高",
        "source": "二次元周刊",
        "comments": 3911,
        "time": "9小时前",
        "tag": "热"
      },
      {
        "title": "新角色出招表曝光：一个大招需要连按十四个键",
        "source": "电竞前线",
        "comments": 1824,
        "time": "11小时前",
        "thumb": {
          "hue": 10,
          "emoji": "🕹️"
        }
      }
    ]
  },
  "新闻·动物园天气": {
    "page": "news",
    "theme": "auto",
    "focus": 7,
    "hot": "大家都在搜：最胖的那条鱼",
    "refresh": false,
    "say": "说谁胖呢！／奖我收下了",
    "items": [
      {
        "title": "动物园海豹学会拍手，现要求游客鼓掌回应",
        "source": "城市广播",
        "comments": 2213,
        "time": "10分钟前",
        "tag": "热",
        "thumb": {
          "hue": 205,
          "bg": "sea",
          "items": [
            [
              "🦭",
              0.5,
              0.55,
              1.1
            ]
          ],
          "dur": "00:11"
        }
      },
      {
        "title": "气象台：明日局部有雨，局部有猫",
        "source": "城市气象台",
        "comments": 3640,
        "time": "1小时前",
        "thumb": {
          "hue": 215,
          "bg": "sky",
          "items": [
            [
              "🌧️",
              0.32,
              0.36,
              0.8
            ],
            [
              "🐈",
              0.68,
              0.62,
              0.9
            ]
          ]
        }
      },
      {
        "title": "动物园猴子学会了验牌，游客的扑克已被全部没收",
        "source": "城市广播",
        "comments": 4377,
        "time": "2小时前",
        "tag": "沸",
        "thumb": {
          "hue": 30,
          "items": [
            [
              "🐒",
              0.36,
              0.52,
              1
            ],
            [
              "🃏",
              0.72,
              0.5,
              0.8,
              15
            ]
          ],
          "ring": [
            0.72,
            0.5,
            0.18
          ],
          "stamp": "现场"
        }
      },
      {
        "title": "水族馆鲸鲨在玻璃前「照镜子」十分钟，游客跟着整理了刘海",
        "source": "海洋视界",
        "comments": 1975,
        "time": "3小时前",
        "thumb": {
          "hue": 190,
          "bg": "sea",
          "items": [
            [
              "🦈",
              0.5,
              0.5,
              1.1
            ]
          ]
        }
      },
      {
        "title": "鸭子集体过马路，交警：我们只能等",
        "source": "城市晚报",
        "comments": 2861,
        "time": "4小时前",
        "thumb": {
          "hue": 95,
          "items": [
            [
              "🦆",
              0.25,
              0.55,
              0.7
            ],
            [
              "🦆",
              0.5,
              0.55,
              0.7
            ],
            [
              "🦆",
              0.75,
              0.55,
              0.7
            ]
          ],
          "dur": "00:30"
        }
      },
      {
        "title": "水獭手牵手睡觉的视频走红，饲养员：它们每天都这样",
        "source": "萌宠日记",
        "comments": 6230,
        "time": "5小时前",
        "tag": "沸",
        "thumb": {
          "hue": 30,
          "bg": "sea",
          "items": [
            [
              "🦦",
              0.36,
              0.52,
              0.9
            ],
            [
              "🦦",
              0.66,
              0.52,
              0.9,
              15
            ]
          ]
        }
      },
      {
        "title": "公园鸽子集体占领长椅，市民只好站着吃午饭",
        "source": "城市晚报",
        "comments": 1102,
        "time": "6小时前"
      },
      {
        "title": "海洋馆宣布：馆内最胖的那条鱼将担任年度吉祥物",
        "source": "海洋视界",
        "comments": 4875,
        "time": "7小时前",
        "tag": "新",
        "thumb": {
          "hue": 210,
          "bg": "stage",
          "items": [
            [
              "🐡",
              0.5,
              0.5,
              1.3
            ]
          ],
          "stamp": "官宣",
          "cap": "年度吉祥物"
        }
      },
      {
        "title": "动物园树懒用一整天越过了一条小路，围观群众全程见证",
        "source": "城市广播",
        "comments": 1329,
        "time": "9小时前",
        "thumb": {
          "hue": 100,
          "emoji": "🦥"
        }
      },
      {
        "title": "天气预报员说「明天不太确定」，当天收视率创新高",
        "source": "城市晚报",
        "comments": 877,
        "time": "11小时前",
        "thumb": {
          "hue": 50,
          "emoji": "📡"
        }
      }
    ]
  },
  "新闻·打工摸鱼": {
    "page": "news",
    "theme": "auto",
    "focus": 6,
    "hot": "大家都在搜：看鱼算不算休息",
    "refresh": true,
    "say": "看鱼也算／正经休息哦",
    "items": [
      {
        "title": "公司会议室装了「摸鱼检测仪」，第一天就检测到老板",
        "source": "职场观察",
        "comments": 7120,
        "time": "5分钟前",
        "tag": "沸",
        "thumb": {
          "hue": 0,
          "bg": "room",
          "items": [
            [
              "🚨",
              0.5,
              0.3,
              0.8
            ],
            [
              "🪑",
              0.5,
              0.68,
              0.9
            ]
          ],
          "mosaic": [
            0.38,
            0.44,
            0.24,
            0.3
          ],
          "cap": "是老板"
        }
      },
      {
        "title": "调查：打工人每天平均说 17 次「马上」",
        "source": "职场观察",
        "comments": 3044,
        "time": "40分钟前"
      },
      {
        "title": "员工把周报写成诗，领导要求下周改写成散文",
        "source": "职场观察",
        "comments": 2381,
        "time": "1小时前",
        "thumb": {
          "hue": 210,
          "bg": "doc"
        }
      },
      {
        "title": "年会一等奖是「带薪发呆一天」，全场沸腾",
        "source": "城市晚报",
        "comments": 4502,
        "time": "2小时前",
        "tag": "热",
        "thumb": {
          "hue": 350,
          "bg": "stage",
          "items": [
            [
              "🎉",
              0.5,
              0.48,
              1.1
            ]
          ],
          "stamp": "现场",
          "cap": "一等奖"
        }
      },
      {
        "title": "代码注释惊现「别问，能跑就行」，项目已稳定运行三年",
        "source": "码农圈",
        "comments": 2960,
        "time": "3小时前",
        "thumb": {
          "hue": 210,
          "bg": "screen",
          "ring": [
            0.42,
            0.4,
            0.2
          ],
          "arrow": [
            0.9,
            0.88
          ]
        }
      },
      {
        "title": "员工「肉体上班，精神下班」被抓包，工位上只留了一张自拍",
        "source": "职场观察",
        "comments": 3666,
        "time": "4小时前",
        "tag": "新",
        "thumb": {
          "hue": 220,
          "bg": "room",
          "items": [
            [
              "🖼️",
              0.5,
              0.5,
              1
            ]
          ],
          "ring": [
            0.5,
            0.5,
            0.2
          ]
        }
      },
      {
        "title": "工位小鱼缸成新晋摸鱼神器，员工：看鱼也算休息",
        "source": "职场观察",
        "comments": 3873,
        "time": "5小时前",
        "tag": "热",
        "thumb": {
          "hue": 200,
          "bg": "sea",
          "items": [
            [
              "🐠",
              0.42,
              0.5,
              1
            ],
            [
              "🐟",
              0.7,
              0.64,
              0.6,
              -10
            ]
          ]
        }
      },
      {
        "title": "员工请假理由写「鱼缸要换水」，居然获批",
        "source": "城市晚报",
        "comments": 2150,
        "time": "6小时前",
        "thumb": {
          "hue": 210,
          "bg": "doc",
          "stamp": "截图"
        }
      },
      {
        "title": "办公室绿植长期被同事倾诉烦恼，长得格外茂盛",
        "source": "职场观察",
        "comments": 1416,
        "time": "8小时前",
        "thumb": {
          "hue": 120,
          "emoji": "🪴"
        }
      },
      {
        "title": "下班前五分钟的工作效率，被评为一天中最高",
        "source": "职场观察",
        "comments": 1799,
        "time": "10小时前",
        "thumb": {
          "hue": 40,
          "emoji": "⏰"
        }
      }
    ]
  }
});

