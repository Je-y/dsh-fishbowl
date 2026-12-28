# 鱼缸 Fishbowl

**一款会跟着对话动的 DeepSeek Harness（DSH）壁纸插件。**

你打字，小钰凑过来偷看。你一按发送，她就转身去忙了。

至于你不在的时候……我在输入框旁边发现过一根鱼竿。

[先去网页里逗逗她](https://je-y.github.io/dsh-fishbowl/)　·　[下载插件 v0.65.0 · 28.4 MB](https://github.com/Je-y/dsh-fishbowl/releases/download/v0.65.0/dsh-fishbowl-0.65.0.tgz)　·　[安装方法](#安装)

![你打字时小钰凑近看，消息发出后转身去忙，回复写完再回来](docs/gallery/09-chat.gif)

**Windows 10 / 11 · DSH 桌面版**　测试过 0.4.0-rc.1 和 0.3.0-rc.5。网页版可以试玩部分互动，完整体验需要安装插件和素材。

## 安装

第一次装，只下载上面那个 `.tgz` 就行。剩下的包是她的行李，进了 DSH 再拿。

1. 在 DSH 的**插件**页点**添加插件**，填入 `dsh-fishbowl-0.65.0.tgz` 在本机的完整路径。
2. **完全退出 DSH，再重新打开。** 这时壁纸还没出现也正常，核心包里没有壁纸视频。
3. 打开 **设置 → 鱼缸 → 素材包**，点 **一键装好**。按钮会显示你当前的深色或浅色主题。想省流量，可以先打开「轻量素材」。
4. 下载完成后刷新页面，或重启 DSH。回到聊天里，试着打几个字，再发一条消息。

第一次全新安装，算上核心包和当前主题的素材，深色完整版约下载 **463 MB**，浅色约 **494 MB**，轻量版约 **228 MB**。已有的对应素材会跳过。

<details>
<summary>想让你家的大肥鱼帮忙装？复制这段给她</summary>

> 帮我安装鱼缸插件。项目地址是 https://github.com/Je-y/dsh-fishbowl 。先读 README，检查我这边的 DSH 版本和安装方式，告诉我要下载哪些文件，等我确认后再操作。请保留现有设置，完成后告诉我怎么重启和装素材。

能否直接安装取决于她能否访问 GitHub、下载文件和操作本机。需要自己动手时，照上面四步走就好。

</details>

<details>
<summary>已经装了 dsh 命令行？也可以从终端安装</summary>

把路径换成你实际下载的位置，在 PowerShell 中运行下面的命令，然后从第 2 步继续。

```powershell
dsh plugin --profile desktop add "E:\Downloads\dsh-fishbowl-0.65.0.tgz"
```

</details>

## 你们俩怎么相处

第一次见面，先告诉小钰怎么称呼你，再选她有多热闹。以后随时可以到 **设置 → 鱼缸 → 她** 里改。

| 模式 | 她会做什么 |
| --- | --- |
| 安静 | 待在壁纸里，不主动找你。戳鱼彩蛋和声音默认关闭。 |
| 陪伴 | 你打字时凑近看，闲下来玩手机，偶尔在玻璃上写句话。 |
| 热闹 | 留言更勤，互动也更多。 |

![你走开以后，小钰玩起手机，等着等着睡着了，直到你回来](docs/gallery/10-away-wait.gif)

想看她在忙什么，去 **设置 → 鱼缸 → 小剧场**。那里有 18 段可以点播。她举给你看的那部手机里，还藏着 64 个场景。

至于角落里那团小胖鱼，试试把鼠标绕着她转一圈。

**先戳一下。**

剩下的你自己试，我就不剧透了。

## 真要干活的时候

- **怕漏掉任务进度**　需要你批准、任务出错或跑完时，输入框上方会贴一张小票。切去别的窗口工作，还可以打开系统通知。
- **临时想到一件事**　把要做的事和突然冒出来的点子，分别记在「待办与灵感」里。
- **壁纸太抢眼**　去「外观」调整遮罩，或打开「助手消息气泡底」，给回复垫一层半透明底色。

![鱼缸在 DSH 桌面版中的实际界面，保留侧栏、对话和输入框](docs/gallery/08-desktop.png)

<details>
<summary>再看两张图 · 任务小票和浅色开屏</summary>

![小票提示任务等待批准、出错或完成，右侧是待办清单](docs/gallery/06-receipts.jpg)

![浅色主题的开屏画面](docs/gallery/07-splash-light.jpg)

</details>

## 常见问题

**她怎么只循环一段动画，不理我？**

打开 **设置 → 鱼缸 → 外观 → 更多调整 → 跟随对话状态**。如果开启后还是少了互动，看看是不是选了「安静」，或者在「互动」里关掉了对应动作。

**想留着小胖鱼，但不想让她出声。**

到 **设置 → 鱼缸 → 互动** 关掉「小胖鱼的声音」。也可以单独关闭「戳小胖鱼」。

**装完还是没有壁纸？**

先确认完整重启过 DSH。然后到「素材包」检查当前主题对应的包是否装好。尤其是手动复制素材后，记得再点一次「一键装好」，让插件选中壁纸并打开「跟随对话状态」。

<details>
<summary>下载慢或需要离线安装？展开看素材包清单和手动步骤</summary>

在 [v0.65.0 发布页](https://github.com/Je-y/dsh-fishbowl/releases/tag/v0.65.0) 找到需要的文件。只有 `.tgz` 核心包交给 DSH 的「添加插件」。其余 `.tar.gz` 都是素材。

下面列的是文件名中段。例如深色完整版是 `dsh-fishbowl-segments-dark-0.65.0.tar.gz`。

| 用途 | 完整版 | 轻量版 |
| --- | --- | --- |
| 深色壁纸片段 | `segments-dark` | `segments-dark-lite` |
| 浅色壁纸片段 | `segments-light` | `segments-light-lite` |
| 开屏动画 | `splash` | `splash-lite` |
| 内置图库 | `gallery` | `gallery-lite` |
| 字体 | `fonts` | 共用 `fonts` |

1. 选当前主题的壁纸片段，加上开屏、图库和字体，共四包。完整和轻量选一套，同名文件会互相覆盖。深浅主题的片段可以共存。
2. 解压后，把 `segments`、`splash`、`media`、`fonts` 四个文件夹合并到壁纸数据目录。默认位置为 `C:\Users\<你的用户名>\.dsh\wallpaper\`。设置过 `DSH_WALLPAPER_DIR` 就用该目录。替换同名文件前先备份自己改过的素材。
3. 切到对应主题，在「设置 → 鱼缸 → 素材包」里确认「轻量素材」开关与下载版本一致，再点一次「一键装好」。
4. 刷新或重开设置页，检查对应的包是否显示「已安装」。

</details>

## 项目与致谢

我是 [Je-y](https://github.com/Je-y)（[B 站](https://space.bilibili.com/128788698)）。起初我只想给 DSH 换张动态壁纸。后来她有了自己的手机，学会了钓鱼，甚至还会笑嘻嘻地把模拟炒股的行情举到我面前。

现在我自己用着用着，偶尔也会被她逗笑。要是她也逗笑了你，欢迎给鱼缸点颗 Star。

[原始仓库](https://github.com/Je-y/dsh-fishbowl) · [插件源码](https://github.com/Je-y/dsh-fishbowl/tree/main/plugin) · [更新记录](https://github.com/Je-y/dsh-fishbowl/blob/main/CHANGELOG.md)

- **Je-y**　作者。
- **小钰**（DSH AI 助手）　一起写代码、改文案、做测试和发版。
- **小克**（Claude AI 助手）　参与灵感讨论和最终代码评审。

### 二创与来源

- 小胖鱼的形象参考「溟月」（上善无形）与女仆鲸鱼娘（ZipZipPipe）。
- 最初的插件灵感来自 [BV1z2JQ6hE38](https://www.bilibili.com/video/BV1z2JQ6hE38)。
- 深夜启动壁纸来自 [@我是个智脏](https://www.bilibili.com/opus/1283958878107598851)。
- 草☘️の捣乱来自 [@Lilliamio](https://www.bilibili.com/video/BV1fcM36SEZH)。
- 感谢小赖字体（Xiaolai）、Noto Sans SC 和 Inter 的作者。字体遵循 SIL Open Font License 1.1。

鱼缸是非商用同人二创作品，部分画面由 AI 辅助生成，仅供交流分享。第三方素材版权归原作者。权利人如需调整或移除相关内容，请联系作者。

### 许可

插件代码采用 MIT 许可。小胖鱼形象、壁纸、开屏、插画和贴纸等视觉素材采用 CC BY-NC-SA 4.0，需署名、非商用、衍生作品以相同协议分享。另有标注的第三方素材除外。

转载、改包或再分发时，请保留 [NOTICE.md](https://github.com/Je-y/dsh-fishbowl/blob/main/NOTICE.md)、[LICENSE](https://github.com/Je-y/dsh-fishbowl/blob/main/LICENSE)、本页的作者、原始仓库与第三方署名。未经许可，请勿去掉作者或来源后以自己名义推广，也不要暗示 Je-y、DeepSeek 或相关方为其背书。
