# 开发与发布脚本

## 平时改代码：只提交，不打包

权威源码就在本仓库的 `plugin/` 目录。以前那种「整份复制到 `_tmp/dsh-xxx` 再打包」的做法已经废弃，不要再用。

1. 在 `plugin/` 里改源码（本机上原来的 `plugins-src/dsh-aquarium/` 已指向这里的 `plugin/`，旧路径仍可用）。
2. 改完直接 `git diff`、`git commit` 保存版本；旧版本由历史记录和 tag 保存，不再复制目录。
3. 本地试效果时，把改到的运行文件同步到本机已安装插件：
   `%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-fishbowl\`
   （例如只改了 `client.js` 就只同步 `client.js`），然后刷新 DSH。这个阶段**不需要打 tgz**。

## 正式发布：只打一次包

`scripts/release.mjs` 直接从 `plugin/` 按 `package.json` 的 `files` 白名单调用 `pnpm pack`，不复制整个源码目录。它会：

- 默认要求 Git 工作区干净，避免把没提交的改动打进包里；
- 校验打出来的文件里没有 `_tmp/`、`node_modules/`、`internal/`、`media/`、`assets/segments/`、`assets/fonts/`、`assets/gallery/` 这些本地独有内容；
- 检查 `client.js`、`package.json`、`cordis.patch.yml`、`packs.json` 都在包里；
- 把 tgz 和对应的 `.sha256` 写到输出目录；
- 不会自动改版本、改 tag 或上传 Release，这些仍由你确认后再做。

在本机从仓库根目录运行：

```powershell
& "$env:USERPROFILE\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" scripts\release.mjs --out "..\..\发布"
```

- 不传 `--out` 时输出到仓库的 `dist/`，已在 `.gitignore` 中忽略。
- 脚本会自动找 `%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.cjs`；找不到时可用 `--pnpm <路径>` 或环境变量 `DSH_PNPM` 指定。
- `--allow-dirty` 只用于临时试打，正式发布不要用。
- 打包后检查版本和 tag；改 tag 和上传 Release 的命令仍按发布流程单独执行（如 `gh release upload`），上传后再核对 asset 大小和 SHA-256。

## `.gitignore` 里为什么有大素材

`plugin/assets/segments/`（92 段壁纸）、`assets/fonts/`、`assets/gallery/`、`media/` 是本地素材源，体积大，不适合直接塞进 Git；它们按「素材包」分发。这些目录仍保留在本机工作目录里，只是不会被 `git add` 或带进核心包。换电脑时，从 `发布/素材包-*` 或备份取回即可。

`plugin/internal/` 是本地开发文档，不随公开仓库分发。`plugin/_tmp/`、`*.bak*`、`*.log` 也都被忽略，不会再出现在 `git status` 里。
