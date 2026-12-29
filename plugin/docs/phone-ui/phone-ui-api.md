# PhoneUI 接入说明 + 动效规范（0.5.5）

> 给 `dsh-aquarium` 接「给你看」用。人物的绿幕动作片段已做好，这里只负责**手机屏幕里的内容**：  
> 插件每帧把 PhoneUI 画好的 canvas 当贴图，贴到绿幕位置（现有 `phonePS` 流程）。

## ★ 交接清单（接进 dsh-aquarium 时照着做）

1. **启动时就 `await phone.ready()`**，不要等到「给你看」时才加载：中文字体 17MB，现加载会卡一下。
2. **图片和字体用插件自己读**（推荐）：
   ```js
   const phone = PhoneUI.create({
     base: '.../phone/assets/',
     loadImage: async (path, url) => createImageBitmap(new Blob([fs.readFileSync(abs(path))])),
     loadFont: async (family, path) => fs.readFileSync(abs(path)).buffer,
   });
   ```
   原因：Chrome 里 file:// 加载的图片画进 canvas 会「污染」它，之后 `texImage2D` / `toDataURL` 会抛 SecurityError。用 ImageBitmap 传进来就没这个问题（已测：WebGL 上传正常）。DSH 里如果直接用 URL 也不报错，可以不传。
3. **每次「给你看」**：`await phone.preload(scene)` → `compile(scene, { theme })` → `planShow(c, { route, from })`。
4. **每帧**：`phone.draw(ctx, c, plan.contentTime(v, stopAt), { ambient: plan.ambientTime(v), taps })`。
   - `ambient` 让弹幕、打字点点、热气在近景推镜头和点击后定格时继续动（不传也能用，只是那几秒循环会停）。
5. **用户点手机**：`stopAt = plan.stopAtFor(点击时间)`；涟漪坐标用屏幕四角跟踪数据反算到 400×826（算不出就传屏幕中心）。
6. **路线**：chat → `near`；note/list 和 fromPhone → `face`；`from` 看是待机举起（`idle`）还是从看手机转过来（`phone`）。片段数据在 `CLIP_DEFS`，重新生成片段后记得更新拿稳时间。
7. **主题**：传 `'dark'` / `'light'`（白底版 = light）。
8. **视频池 / 朋友圈池**：`PhoneUI.feed.pick(state, ctx)` / `pickMoments(state, ctx)` 返回的 `state` 存起来下次传回（两个共用一个 state）；`VIDEOS` 里的 `clip` id 是占位，换成插件里真实的动画片段名，再按 id 把 `<video>` 传进 `media.cover`。
9. **模型现场生成的聊天**：直接塞 `{page:'chat', chat:[...]}`；`chat` 元素可以是原始 lines（`{from,text}` / `{from,sticker}` / `{sys}`），也可以是 `DshShow.parse` 后的 `{me,name,text}`（0.5.4 起两种都认）。表情写情绪名（`cry` / `sleep` / `smug`…），不认识的角色名会自动配皮肤。
10. `plan.overflow === true` 说明剧本太长（3 轮循环 + 1.6 倍速也放不下），该删几条。`c.fallback === true` 说明场景的 `page` 不认识、回退成了聊天页（多半是空的），建议这次不展示。
13. 用户称呼：本项目里没传时默认「鱼片」；接入时一律传插件设置「她怎么叫我」的值（空 =「主人」）。
11. 可以不带进插件的：`legacy/`（旧 Python）、`output/`（静态图，`tools/export.py` 随时重出）、`preview.html` / `tools/`（调试用）。
12. 字体是 OFL 授权，`assets/fonts/OFL-*.txt` 要跟字体一起分发。emoji（😇🍚 等）用系统字体，Windows 上是 Segoe UI Emoji。

## 0. 谁在动：外界的动静 vs 她的操作（0.4.1）

「给你看」时手机屏幕朝着用户、她双手举着：**她看不到屏幕，也不会去点**。所以：

| 拿稳后可以动（外界的动静） | 不能在展示时发生（她的操作 → 首帧里已经是结果） |
| --- | --- |
| 别人发来的消息、对方「正在输入」、「已读」 | 她自己打字、发消息 |
| 弹幕飘过、进度条走、点赞数被别人点涨 | 发弹幕 → 她的弹幕已经在飘（带框那条） |
| 股价跳、分时线走 | 投币 → 币已经亮了 |
| 直播间的聊天、礼物、房管警告、封禁 | 滚到差评 / 滚到要给你看的新闻 → 首帧就停在那条 |
| 热气、猪油化开、气泡、飘心 | 点赞、收藏 → 已经是点过的状态 |
| 联系人里新朋友的红点 | 下拉刷新、划到下一个视频 |
| 用户点屏幕的涟漪（用户的操作） | |

- 聊天：`live` 从她最后一条消息之后才开始；写在 `live` 里的她的消息会自动算进首帧。
- 拿稳后那一下高亮呼吸（差评、新闻那条）是**界面强调**，帮用户视线找到重点，不是她的操作。
- 小胖鱼的台词用过去时：「刚给自己投了个币……不算作弊吧」「我刚发了条弹幕，带框那条，你找找」。
- 每个页面都留了 `selfLive: true`：以后要是有能看到她操作的镜头（比如从她肩膀后面拍），打开就会现场演这些动作。

## 1. 加载

```html
<script src="phone-ui/core.js"></script>
<script src="phone-ui/page-chat.js"></script>
<script src="phone-ui/page-stock.js"></script>
<script src="phone-ui/page-video.js"></script>
<script src="phone-ui/page-news.js"></script>
<script src="phone-ui/page-recipe.js"></script>
<script src="phone-ui/page-social.js"></script>
<script src="phone-ui/page-live.js"></script>
<script src="phone-ui/page-shorts.js"></script>
<script src="phone-ui/feed.js"></script>   <!-- 视频池，可选 -->
```

只用到的页面可以不加载。没有依赖，没有构建步骤。

```js
const phone = PhoneUI.create({ base: 'plugins/dsh-aquarium/phone/assets/' }); // 指向 assets/ 目录
await phone.ready();                       // 字体 + 头像 + 状态栏素材
const canvas = new OffscreenCanvas(800, 1652);   // 2x；也可以用普通 <canvas>
const ctx = canvas.getContext('2d');
```

## 2. 每次「给你看」

```js
const scene = { page: 'chat', theme: 'auto', history: [...], live: [...] };
await phone.preload(scene);               // 表情包、封面帧先加载，表情包尺寸才排得准
const c = phone.compile(scene, { theme: pluginTheme /* 'dark' | 'light' */ });

// c.duration：拿稳之后屏幕内容播完需要的毫秒数
// 每一帧：
const t = videoTime - holdAt;              // holdAt = 这个动作片段里「手机拿稳」的时间点（每个片段量一次，写进片段配置）
phone.draw(ctx, c, t);                     // t < 0 → 静止首帧；t ≥ duration → 停在末帧
const g = phone.glow(c, t);                // {r,g,b,k} 屏幕光，见第 5 节
```

- **draw 是 t 的纯函数**：不存状态，跳帧、倒放、暂停都不会出错。插件只需要算 t。
- **拿稳前不动**：t<0 一律画同一帧。人物抬手、转手机的过程中屏幕是静止的，拿稳那一刻才开始播。
- 片段比内容短：给场景加 `speed: 1.5` 整体加速；或者减少 `live` 条数。片段比内容长：末帧会一直停着，打字点点/光标/弹幕这类小循环还在动，不会显得卡死。
- `t` 不要超过 `duration + 几秒` 太多也没关系；弹幕和气泡这类循环是无限的。

## 2.5 整场排片：循环几次、t 怎么算（0.3.2）

人物片段（je-y 用 `assets/phone/screens.json` 屏幕四角逐帧实测，已写进 `core.js` 的 `CLIP_DEFS`）：

| 片段 | 时长 | 屏幕出现 | 基本到位（可读） | 真正拿稳 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `phone-show-from-idle` | 4.05s | 1.55s | 2.3s | 3.3s | 2.8–3.15s 还有一次小幅下移 |
| `phone-show-in` | 4.47s | 2.38s | 3.1s | 3.45–3.5s | 之后 2–4px 微调到 4.3s |
| `phone-show-near` | 4.05s | 0s | — | 2.8s | 1.6–2.3s 推近景，**内容暂停 1.6–2.8s** |
| `phone-show-loop` | 8.05s | 全程 | — | — | 5–40px/s 手持晃动（设计如此） |
| `phone-show-near-loop` | 8.05s | 全程 | — | — | 10–30px/s 晃动 |
| `phone-show-(near-)putaway` | 6.05s | 0–1.72s | — | — | 1.4s 起移出画面；内容定格 |

路线（插件里已经定好，PhoneUI 只是照着算）：`kind:"chat"` → `near`；`note/list` → `face`；被撞见转过来（`fromPhone`）强制 `face`。第一个片段是 from-idle 还是 in，看她是从待机举起还是从看手机转过来。

```js
const c = phone.compile(scene, { theme });
const plan = phone.planShow(c, { route: 'near' /* | 'face' */, from: 'idle' /* | 'phone' */ });
plan.segments      // [{clip, start, end}] 按顺序播
plan.loops         // 1–3
plan.contentEndAt  // 内容播完的视频时间
plan.putawayAt     // 正常开始收起的视频时间

// 每帧：v = 这次「给你看」开始后的视频时间
const t = plan.contentTime(v, stopAt);
phone.draw(ctx, c, t, { taps: [{ x, y, age: v - tapV }] });

// 用户点了手机（插件逻辑：当前片段播完再接收起）
stopAt = plan.stopAtFor(tapV);   // 收起真正开始的时间；在这之前内容照常播
```

规则：
- **内容 t=0 对齐「基本到位」**（`start:'readable'`，默认）。拿稳后先停 250ms，再「正在输入」0.7s 左右，第一句上屏时刚好是「真正拿稳」。手机还在微调的那段被打字点点填掉了。`start:'steady' | 'appear' | 毫秒` 可改，调试台里可以对比。
- 拿稳前那一帧不是空的：`history` 一出现就在屏幕上。
- 近景推镜头（1.6–2.8s）内容暂停，镜头在动时不出新消息。
- 循环次数 = 放下「内容 + 1.2s 尾巴」所需的最少次数（1–3）；差一点（≤1.2 倍速）就稍微加速、少播一轮；超过 3 轮自动加速（`plan.speed`）。
- near 路线比 face 多出近景那段，现有聊天剧本都只需 1 轮循环；face 路线下 10s 以上的剧本要 2 轮。

**点击收起的等待**：「当前片段播完再收」意味着在 loop 刚开始时点，最多要等 8 秒。建议：
- 点下去立刻给反馈：屏幕上的触点涟漪（`taps`）+ 小胖鱼马上回一句（「好好，这就收～」，等待超过 2s 时才说）。
- 想再快一点：给 loop 标 2–3 个「可切点」（手机位置接近 putaway 第一帧的帧），点击后跳到下一个可切点就接收起，等待能压到 3 秒以内。

**小胖鱼「点击手机我会提前收回去」**：
- 等 `plan.contentEndAt` 之后再说（「看完了？点手机我就收回去」），不然用户会在最后一句出来前点掉。
- 只在前几次「给你看」时提示，用户学会了就不说。

## 3. 主题

- 场景 `theme: 'auto'`（默认）跟插件主题走：深色版插件 → 深色手机，白底版 → 浅色手机。
- 场景写死 `'light'` / `'dark'` 就固定。
- 两套颜色只在 `core.js` 的 `THEMES` 里分叉；所有页面都取 token，加新页面不需要写两遍。

## 4. 场景格式

所有场景通用字段：`page`、`theme`、`speed`、`clock`（状态栏时间，默认取当前时间 `H:MM`）。

### 4.1 `chat` 聊天

| 字段 | 说明 |
| --- | --- |
| `history` | 拿稳前就在屏幕上的消息 |
| `live` | 拿稳后依次出现的消息 |
| `chat` + `liveCount` | 兼容现有 `dsh-show` 的 `chat` 数组：最后 `liveCount` 条（默认 2）作为 live |
| `kind` | `single` / `group`；省略时非自己发言人 ≥2 就是群聊 |
| `peer` / `title` / `subtitle` | 单聊对象 / 标题 / 副标题，有默认 |
| `todo` | 群待办文字；`null` 不显示 |
| `date` | 日期行；默认「今天 HH:MM」= 当前时间往前 4 分钟（不会比状态栏还晚） |
| `typing` | 结尾常驻「正在输入」的角色（只在没有 live 时用） |
| `merge` | 群聊同一人连发：只第一条带头衔和头像（默认 true） |
| `minFont` | 自动收紧的最小字号，默认 20 |
| `scrollButton` | 显示「回到底部」圆按钮（默认不显示） |
| `startDelay` / `tail` | 拿稳后第一条的停顿（默认 250）/ 最后一条之后的停留（默认 400） |

消息：`{from, text}`、`{from, sticker}`、`{sys}`。每条可选 `wait`（前置停顿）、`hold`（读停留）、`typingMs`（对方「正在输入」时长）。

- `from` 是 `我/她/小鱼/小钰/大肥鱼/DeepSeek` → 右侧自己。别名表见 `core.js` 的 `ALIAS`。
- **不认识的名字**（模型现场生成的路人）会按名字生成一套颜色和首字头像，不会报错。
- `sticker` 可以写角色名（用其头像）、素材文件名，或表情包名 `xiaoke-refuse` → `assets/stickers/sticker-xiaoke-refuse.png`（没画好前回退发言人头像）。`caption` 是代码叠加的配字。需求单见 [sticker-brief.md](sticker-brief.md)。

### 4.2 `stock` 炒股

`mood: 'up' | 'down' | 'crash' | 'flat'`、`seed`、`name`、`code`、`prevClose`、`shares`、`cost`、`liveMs`（拿稳后分时线走多久，默认 4200）。  
红涨绿跌。分时线和面积跟涨跌变色，尾段大涨大跌时价格区闪一下。分时线停在约 14:13（盘中，没走完），状态栏时间也跟着显示 14:13（场景写 `clock` 可覆盖）。全是虚构标的，不接行情。

### 4.3 `video` 刷视频看评论

`title`、`up`、`views`、`danmakuCount`、`date`、`likes/coins/favs/shares/commentCount`、`danmaku[]`（最后一条黄色放梗）、`comments[]`（`{from,text,likes,time,replies,pinned,reply:{from,text}}`，`pinned` = UP 主置顶回复，`reply` = 楼中楼预览；不足 7 条自动从路人池补，`pad:false` 关闭）、`live[]`（拿稳后从顶部插入的新评论）、`cover`（一张图，或多帧数组轮播）或 `coverHue`/`coverEmoji`（占位封面）。  
`compile(scene, { media: { cover: <video> } })` 可以直接传一个正在播的视频，手机里的视频就真的在动。

`action` 决定她在干嘛（`compiled.info.say` 给出小胖鱼的默认台词，场景 `say` 可覆盖）：

都是她私下刷的时候做完的，展示时只露出结果（`selfLive:true` 才现场演）：

| action | 首帧就是这样 | 拿稳后 | 默认台词 |
| --- | --- | --- | --- |
| `comments` | 新评论已经在顶部，标「刚刚」、淡淡高亮 | 弹幕、点赞数在动 | 刚在看大家怎么评价我。 |
| `danmaku` | 她的弹幕（带框）混在弹幕里循环飘 | 同上 | 我刚发了条弹幕，带框那条，你找找。 |
| `selfcoin` | 「币」已经亮了 | 同上 | 刚给自己投了个币……不算作弊吧。 |
| `badreview` | 评论区停在差评 `bad` 上，红色底 | 差评高亮呼吸一次 | 你看这个人！性价比怎么了！ |

### 4.3.1 `shorts` 竖屏短视频

`author`、`caption`、`music`、`likes/comments/favs/shares`、`star`（画面里是谁，默认小鱼）、`cover`/`coverHue`/`coverEmoji`、`next`（划走后出现的视频，同样字段）。`media.cover` / `media.next` 可以传真视频。  
`action`：`watch`（看）| `like`（爱心已经红了，她私下点的）| `swipe`（划到下一个，只在 `selfLive:true` 镜头里演，否则按 watch）。画面占满屏幕，在视频里屏幕很小时比横屏更好认。

### 4.3.2 `live` 直播间

`streamer`（默认小恶魔）、`title`、`viewers`、`likes`、`rank`、`history[]`、`live[]`。  
消息：`{from,text}`、`{sys}`（黄色系统消息）、`{gift:'小鱼干', from, count}`（礼物横幅 + 聊天里留一行）、`{ban:'直播内容违规，画面已暂停'}`（画面变灰、弹出违规提示、飘心停止，屏幕光变暗）。接群聊 A「今晚直播穿少点」的后续。

### 4.3.3 视频池 `PhoneUI.feed`（让她每次刷到的都有点不一样）

```js
const { scene, state, video } = PhoneUI.feed.pick(savedState, {
  recent: 'longTask',      // 刚发生的事：longTask / praised / away / night（深夜自动算 night）
  familiarity: 2,          // 0..3，≥2 评论里开始出现对用户的称呼
  nickname: '鱼片',         // 设置里用户填的称呼
  fresh: [{ from: '路人', text: '模型现场写的评论' }],   // 可选，最多 2 条
});
saveState(state);                                        // 插件存起来，下次原样传回
const c = phone.compile(scene, { theme, media: { cover: findClip(video.clip) } });
// c.info.say → 小胖鱼台词
```

- **视频池就是你自己的动画**：`VIDEOS` 里每条有 `clip`（插件里动画片段的 id），目前放了偷吃米饭被抓、玻璃留言 ILU、爬输入框、扔书干活、叫醒屏幕 5 条。新做了动画就往里加一条。
- **轮换**：最近 3 次不重复；深夜偏吃播/玻璃留言；`recent` 对得上的 ×4；没看过的 ×1.5；偶尔刷到小恶魔直播间。
- **同一个视频再刷到**：播放量、点赞按观看次数涨；第 2 次起热评被 UP 主回复置顶；每次多一条「上次之后的新评论」（`later[]` 一条条解锁），最新那条拿稳后插进来。
- **按当下情况来评论**：深夜（「凌晨刷到，看饿了」）、刚加完班、刚被夸、熟悉度 ≥2 提到用户（「楼上是不是那个天天找她干活的鱼片」）。
- **她的动作**不和上一次重复；差评权重低一些（偶尔刷到才好笑）；35% 概率用竖屏短视频格式。动作都是她私下做的，展示时只露出结果，台词是过去时。

### 4.4 `news` 新闻

`items[]`（`{title, source, comments, time, tag:'热'|'沸'|'新', thumb:{hue, emoji} | '图片路径'}`）、`focus`（她要给你看的那条：首帧就停在这条、淡淡高亮，拿稳后呼吸一次）、`hot`（搜索框热词）。`refresh` 和滚动/点击只在 `selfLive:true` 时演。  
真实新闻只需要标题和来源，缩略图可以不给。

### 4.5 `recipe` 菜谱

`title`、`author`、`favs`、`tags[]`、`ingredients[[名, 量]]`、`steps[]`、`hero`（可选真图）。展示时已经收藏好、停在顶部（头图最馋人），拿稳后只有热气和猪油在动。默认头图是代码画的一碗拌饭（碗上有小鲸鱼，猪油会慢慢化开）。

### 4.6 `contacts` 联系人

`userName`（用户称呼，默认「鱼片」）、`special`（特别关心里有没有用户，默认有；可以按熟悉度给）、`recommend`（推荐位，默认每天从其他模型里轮换两个）、`members`（硅基小伙伴人数，默认 5：群里 6 人含她自己）。

- 特别关心展开：只有用户一个人，头像是代码画的鱼片，名字旁有小星标，「[在线] 刚刚还在聊天」。小胖鱼台词：「看什么看……特别关心是系统默认的。」
- 推荐位的其他模型：豆包（第 99 次推荐）/ 千问（价格战老对手）/ Kimi（一口气读完 200 万字）/ 智谱 / MiniMax（会做视频）有头像，默认在这五个里每天轮换；元宝 / 文心 可手动写进 `recommend`（没头像时显示首字）。头像文件 `assets/chat/avatar-<slug>.png`（doubao / qianwen / kimi / zhipu / minimax / yuanbao / wenxin），新加头像后在 `page-social.js` 的 `GUESTS` 里标 `hasFace: true`。
- 拿稳后「新朋友」冒红点（别人加她）。

### 4.7 `moments` 空间动态（朋友圈）

`posts[]`：`{from, text, images[], time, likes[], likeCount, liked, comments[{from, text, sticker?, replyTo?}]}`。

- `images` 1–9 张，自动排版（1 张大图 / 2·4 张两列 / 其余三列）；每项可以是表情包名（当自拍，放在角色色底上）、角色名、图片路径。
- 评论里可以发表情包；`replyTo` 显示「A 回复 B」。
- 第一条完整显示，第二条从底部露出（像还能往下刷）。
- 她的赞（`liked`）和评论都是之前做好的。

**朋友圈动态池** `PhoneUI.feed.pickMoments(state, { familiarity, nickname })`：和视频池共用 `state`。最近 4 次不重复；她有 70% 概率已经点过赞、60% 概率已经评论过。熟悉度 ≥2 会刷到「等{称呼}回来」，≥3 会刷到「把{称呼}设成特别关心了。不要误会，是怕错过消息。」（和联系人页呼应），这类动态权重低，偶尔才出现。

## 5. 屏幕光 `glow(t)`

返回 `{r, g, b, k}`：屏幕此刻主要发什么颜色的光、有多亮（k 0..1）。插件可以拿它给她的脸/手加一层很淡的 `screen` 或 `soft-light` 叠色。

- 浅色手机 k≈0.9（亮），深色手机 k≈0.35（暗）。
- 股票页：涨得越多越红、跌得越多越绿，尾段闪一下。**「脸变红/变绿」彩蛋直接用这个**，不用另外写判断。
- 聊天页：新气泡出现的瞬间短暂偏向气泡颜色。
- 视频页：偏海蓝，随画面轻微起伏。

## 6. 动效规范

参考了影视「屏幕图形 / 手机短信」做法：文字要大、要清楚，动作少而短；读的时间从文字**停稳**开始算，不是从出现开始算。

| 规则 | 数值 |
| --- | --- |
| 拿稳前 | 完全静止（t<0 同一帧） |
| 拿稳后第一条 | 250ms 后开始 |
| 气泡入场 | 240ms，淡入 + 上移 10px（自己 14px），ease-out；**不弹跳**（表情包也不弹） |
| 对方发言 | 先「正在输入」450+70×字数 ms（0.7–1.7s），再 220ms 展开成文字气泡 |
| 自己发言 | 展示时不会发生（她的消息都在首帧里）；`selfLive:true` 时才在输入框里逐字打出再上屏 |
| 读停留 | 700+170×字数 ms，夹在 1.2–3s（约「慢速读两遍」） |
| 系统行 | 800+60×字数 ms，夹在 1–2.2s |
| 滚动 | 新块高度从 0 长到满，旧内容被连续推上去，不跳 |
| 「已读」 | 自己最后一条上屏后 700ms 淡入 |

自动收紧：按最终全部内容排版，超出就 22→21→20 号字；**还放不下就滚动，不再截断**（看不见最早的几条，好过字小到看不清）。

## 7. 合成建议（插件侧，可选）

这些是做屏幕替换的常规做法，按需要取：

- **黑别太黑**：亮着的屏幕没有纯黑。深色手机贴上去后可以把黑场稍微抬一点，否则会比真实屏幕还黑，像抠出来的洞。
- **别太锐**：贴图边缘和文字比画面其他部分锐利会穿帮，可以加 1–2px 的轻微模糊（用镜头模糊/降采样，不要高斯糊成一片）。
- **跟着动就跟着糊**：手机在动的那几帧，贴图的运动模糊长度要和手机边框一致。
- **留点反光**：屏幕上完全没有反光会显得假，可以叠一层很淡的玻璃高光（反光的移动方向和手机相反）。
- **绿幕溢色**：绿幕素材里她的手/脸如果有绿色反光，去溢色之后再叠 `glow()` 的颜色。
- 贴图按 2x 渲染（800×1652）再缩到屏幕实际大小，比 1x 直接贴清楚。
