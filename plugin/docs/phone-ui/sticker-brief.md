# 表情包（je-y 2026-12-19 提供，全部到齐）

素材在 `assets/stickers/`，清单和情绪标签在 `phone-ui/core.js` 的 `STICKERS`。

## 怎么用

- 剧本里写全名：`{ from: '小克', sticker: 'xiaoke-refuse' }`
- 或者只写情绪：`{ from: '小白龙', sticker: 'cry' }` → 在小白龙自己的表情里挑带 `cry` 标签的那张。**模型现场生成聊天时用情绪名就行**，不用记文件名。
- 找不到对应情绪 → 回退发言人头像，不报错。
- 原图上的棋盘格是画进去的（不是真透明），已经逐格切开、去掉棋盘格、统一加了一圈白色描边（贴纸效果，深色聊天背景上字也看得清）。
- 自带背景的（`card: true`）按圆角卡片显示；图上自带字的（`text`）不再叠配字。
- 竖长的表情限高 150，别把消息顶出屏幕。

## 清单

| 角色 | 文件名（去掉 `sticker-` 前缀）| 情绪标签 |
| --- | --- | --- |
| 小克 | `xiaoke-keqi`（客气）`xiaoke-limao`（礼貌）`xiaoke-ojousama`（大小姐）`xiaoke-refuse`（拒绝）`xiaoke-smile`（微笑）`xiaoke-serious`（一本正经）`xiaoke-banned`（你号没啦，卡片） | polite / happy / smile / smug / proud / refuse / no / love / serious / read / banned / joke |
| 哈基米 | `hajimi-sleep` `hajimi-grit` `hajimi-starry` `hajimi-shock` `hajimi-cry` `hajimi-confused` `hajimi-hiss` `hajimi-crisis`（智障危机，卡片） | sleep / tired / angry / frustrated / curious / excited / surprised / shock / scared / cry / sad / confused / worried / why / hiss / crisis / silly |
| 小绿龙 | `xiaolvlong-smug` `-happy` `-laugh` `-chat` `-giggle` `-no` `-sleep` `-panic` `-shock` `-tremble` `-cry` `-dizzy` | smug / proud / happy / laugh / chat / gossip / giggle / shy / refuse / no / sleep / tired / panic / shock / surprised / scared / cry / sad / dizzy / confused / worried |
| 小恶魔 | `xiaomowang-shy` `-smug` `-fist` `-giggle` `-curse`（@#%!）`-meh` | shy / smug / tease / excited / angry / giggle / laugh / happy / curse / muted / meh / dismissive / confused |
| 小白龙 | `xiaobailong-content` `-phone`（抱手机刷题）`-sideeye` `-giggle` `-shock` `-displeased` `-sleep` `-flustered` `-stunned` `-despair` `-cry` `-dizzy` `-noquota`（没额度了，卡片）`-press`（反压，卡片） | happy / smug / busy / grind / serious / meh / dismissive / giggle / laugh / shock / surprised / annoyed / angry / sleep / tired / panic / flustered / stunned / despair / cry / sad / dizzy / confused / noquota / press / revenge |
| 小鱼 | `xiaoyu-love` `-dizzy` `-cheer` `-lazy` `-eat`（吃包子）`-huh` `-press`（压小龙，卡片） | love / happy / dizzy / confused / cheer / excited / lazy / sleep / tired / eat / food / surprised / curious / why / press / joke |

## 固定搭配

- **斗图**：小鱼在群里开玩笑发 `xiaoyu-press`（压小龙），小白龙回 `xiaobailong-press`（反压）。见剧本「群聊 F」。
- 小克拒绝用 `xiaoke-refuse`；被问能不能换号用 `xiaoke-banned`。
- 小恶魔被禁言用 `curse`；小白龙卷到没额度用 `noquota`。

## 以后加新表情

按 `sticker-<角色>-<情绪>.png` 放进 `assets/stickers/`，在 `STICKERS` 里加一行情绪标签即可。没登记的也能用全名直接引用。
