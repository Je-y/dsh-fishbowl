# 鱼缸（dsh-fishbowl）

> 她在屏幕里。

**在线预览**：[je-y.github.io/dsh-fishbowl](https://je-y.github.io/dsh-fishbowl/)
插件实际内容比预览丰富很多~

鱼缸是一个 DeepSeek Harness 插件：壁纸、开屏（V1–V5 + 群主插播）、手机专场、扔纸、图鉴、待办与灵感、设置页和时间光线，都在一个插件里。她在你的 DSH 壁纸里待着，你忙的时候自己玩，闲下来会凑过来看看你。

**0.65.0 已经发布啦**，当前是「核心包 + 按需素材包」的装法：核心包约 24 MB，壁纸片段、开屏、字体和图库在「设置 → 鱼缸 → 素材包」里按需下载，还有 4 Mbps 轻量版可以省空间。

插件源码在 [plugin/](plugin/) 里；想自己看代码或从源码装都可以。

小彩蛋：**戳一戳小胖鱼**会「吱」；连续点偶尔放个屁；疯狂连戳会从鱼身上（底部中间）炸开、火烟波及几乎整个屏幕，烟散后还有一句吐槽和隐藏成就《你手欠是吧？》。想安静的话，在「设置 → 鱼缸 → 互动」里可以分别关掉彩蛋或声音；安静档默认静音。

## 一些图~

![鱼缸封面：她住在你的 DSH 壁纸里](docs/gallery/01-cover.jpg)
![你发出消息，她转身去忙](docs/gallery/02-sent.jpg)
![偷吃](docs/gallery/05-eat.jpg)
![实装预览](docs/gallery/08-desktop.png)
在线互动预览：[je-y.github.io/dsh-fishbowl](https://je-y.github.io/dsh-fishbowl/)


## 安装（觉得麻烦可以让你的大肥鱼帮你装）

1. 到 [Releases](https://github.com/Je-y/dsh-fishbowl/releases/tag/v0.65.0) 下载 `dsh-fishbowl-0.65.0.tgz`
2. DSH 插件页 → **添加插件**，填本地 tgz 的绝对路径（也可以在有 `dsh` 命令行的终端里安装）
3. 装完完整重启一次 DSH
4. 打开 **设置 → 鱼缸 → 素材包**，点「一键装好（当前主题）」

命令行大概是这个样子：

```bash
dsh plugin --profile desktop add "E:\你的路径\dsh-fishbowl-0.65.0.tgz"
```

运行环境：Windows 10/11 + DSH 桌面版 0.2.x / 0.3.x。素材装在本机 `~/.dsh/wallpaper/`（这台电脑上指向的壁纸数据目录），不会上传。

## 下载区怎么用？下载慢可以手动装素材

下载区里只有 **1 个是插件本体**，其余 9 个都是素材包，别装错啦：

- **`dsh-fishbowl-0.65.0.tgz`** —— 核心插件包，约 24 MB。**只有这个要装进 DSH**：插件页 →「添加插件」→ 填它的本地绝对路径；装完完整重启一次 DSH。
- **`dsh-fishbowl-*.tar.gz`** —— 素材包，**不是插件**，不要用「添加插件」装。它们就是「设置 → 鱼缸 → 素材包」里那些包；解压到壁纸数据目录就能用。

| 文件 | 是什么 | 大小（完整 / 轻量） |
|---|---|---|
| `dsh-fishbowl-segments-dark-0.65.0.tar.gz` / `…dark-lite…` | 深色主题的壁纸片段 | 323 MB / 132 MB |
| `dsh-fishbowl-segments-light-0.65.0.tar.gz` / `…light-lite…` | 浅色主题的壁纸片段 | 353 MB / 132 MB |
| `dsh-fishbowl-splash-0.65.0.tar.gz` / `…splash-lite…` | 开屏动画（V1–V5 + 群主插播） | 30 MB / 19 MB |
| `dsh-fishbowl-fonts-0.65.0.tar.gz` | 小赖字体 | 26 MB |
| `dsh-fishbowl-gallery-0.65.0.tar.gz` / `…gallery-lite…` | 内置图库（含深色+浅色两张内置壁纸） | 35 MB / 14 MB |

### 手动装素材：下载 → 解压 → 合并进壁纸数据目录

1. 下载需要的 `.tar.gz`。省心组合：深色主题 = `segments-dark` + `gallery` + `splash` + `fonts`；浅色主题把 `segments-dark` 换成 `segments-light`。嫌大就选文件名带 `-lite` 的（4 Mbps 轻量版，省空间、画质略低；`fonts` 没有轻量版）。
2. 解压，会看到 `segments/`、`splash/`、`fonts/`、`media/` 这些文件夹。
3. 把文件夹**合并进壁纸数据目录**：
   - 默认：`C:\Users\<你的用户名>\.dsh\wallpaper\`
   - 如果设过环境变量 `DSH_WALLPAPER_DIR`（比如在 E 盘），就用那个目录。
   - 提示同名文件时合并/覆盖即可。
4. **手动装完必做**：先切到和素材对应的主题（深色或浅色）；装的是 `-lite` 就打开「轻量素材（4 Mbps，省空间）」开关，装的是完整版就关掉。再到「设置 → 鱼缸 → 素材包」点一次「一键装好」。已经装好的包会跳过下载，只负责按当前主题选中壁纸并打开「跟随对话状态」。
5. 之后刷新或重开设置页，已经解压的包会显示为「已安装」。
6. **完整版和轻量版二选一，不要混装**（文件名相同会互相覆盖）；深色和浅色片段可以都装。

> 核心包本身不带壁纸视频。装完核心包后如果壁纸空着，先按上面装一个图库/壁纸片段包，或者在图库里导入自己的 MP4。

## 0.65.0 更新

- 待机小剧本新增「看书」「玩掌机」，深浅主题各一套
- 浅色主题可读性修了一轮：遮罩强度全范围可调（0 原片 / 35% 推荐 / 100% 全遮）；侧栏、弹窗和助手消息气泡都有了可读底色，新增「助手消息气泡底」开关
- 核心包瘦身到约 24 MB；素材包支持一键装好、自动选当前主题的壁纸、自动打开跟随对话状态，支持轻量版
- 适配 DSH 0.3：设置页「请求不被信任」、插件页关掉插件后整个界面空白的问题都修了
- 小猫（Gemini / 哈基米）口头禅换成「极其」和「喵~」；「关于」里作者和二创署名分开，作者卡片加上 GitHub 链接和小绿龙比心

更细的更新记录在 [CHANGELOG](CHANGELOG.md)。

## 作者

作者：Je-y · [GitHub](https://github.com/Je-y) · [B 站主页](https://space.bilibili.com/128788698)
- 插件从最早的一张DSH动态壁纸，到这版互动系统，前后花了小一个月慢慢打磨出来的，做了N版调整，很多细节和灵感都是过程中不断完善的，喜欢的友友门点个小星星（*＾-＾*）~

## Contributors

- **Je-y** — 作者
- **小钰**（DSH AI 助手）— 一起写代码、改文案、做测试和发版
- **小克**（claude AI 助手）— 灵感讨论及最终代码评审

## 二创与致谢

- 小胖鱼形象基于「溟月」（上善无形）与女仆鲸鱼娘（ZipZipPipe），CC BY-NC-SA 4.0：署名、非商用、衍生作品同协议
- 最早插件的灵感来自 [BV1z2JQ6hE38](https://www.bilibili.com/video/BV1z2JQ6hE38)
- 小赖字体（Xiaolai）：感谢作者大大，SIL Open Font License 1.1
- 深夜启动壁纸：[@我是个智脏](https://www.bilibili.com/opus/1283958878107598851?spm_id_from=333.1387.0.0)
- 草☘️の捣乱：[@Lilliamio](https://www.bilibili.com/video/BV1fcM36SEZH)
- 本插件为非商用同人二创作品，部分画面由 AI 模型辅助生成，仅作交流与分享；第三方素材版权归原作者，如原作者有异议可联系移除

## 许可

- 代码：MIT。
- 小胖鱼形象、壁纸与开屏等视觉素材：CC BY-NC-SA 4.0（另有署名的第三方素材除外）。
- 转载、改包或再分发请保留 [NOTICE.md](NOTICE.md)、[LICENSE](LICENSE) 以及本页的作者、来源和第三方署名；未经许可，请勿去掉作者与来源后以自己名义推广，也不要暗示 Je-y、DeepSeek 或相关方的官方背书。
