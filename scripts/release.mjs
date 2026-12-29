#!/usr/bin/env node
/**
 * 鱼缸 · 发布打包脚本
 *
 * 从当前 Git 仓库的 plugin/ 目录按 package.json 的 files 白名单直接打包，
 * 不复制整个源码目录，也不会把 _tmp、本地大素材或开发文档带进包里。
 *
 * 用法：
 *   node scripts/release.mjs
 *   node scripts/release.mjs --out "E:/AI working area/大肥鱼-开屏与壁纸/发布"
 *
 * 选项：
 *   --out <dir>       输出目录；默认是仓库下的 dist/（已在 .gitignore 中忽略）
 *   --allow-dirty     允许在 Git 工作区不干净时打包（默认拒绝）
 *   --pnpm <path>     指定 pnpm.cjs 路径；默认自动查找 DSH 自带的 pnpm
 *   -h, --help        显示帮助
 *
 * 本脚本只负责「本地打包 + 内容校验 + 计算 SHA-256」，不会自动改版本、
 * 打 tag 或上传 GitHub Release；发布时请确认版本与 tag 后再手动上传。
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginDir = path.join(repoRoot, 'plugin');

const USAGE = `鱼缸 · 发布打包脚本

用法：
  node scripts/release.mjs [--out <目录>] [--allow-dirty] [--pnpm <pnpm.cjs>]

选项：
  --out <目录>     输出目录；默认 ${path.join(repoRoot, 'dist')}
  --allow-dirty    允许工作区有未提交改动时继续
  --pnpm <路径>    指定 pnpm.cjs；默认找 DSH 运行时自带的 pnpm
  -h, --help       显示本帮助

只会按 plugin/package.json 的 files 白名单打核心包，不会上传，也不会改版本或 tag。`;

function parseArgs(argv) {
  let out = path.join(repoRoot, 'dist');
  let allowDirty = false;
  let pnpmOverride = '';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--out') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--out 后面需要目录路径');
      out = value;
      i += 1;
    } else if (arg === '--allow-dirty') {
      allowDirty = true;
    } else if (arg === '--pnpm') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--pnpm 后面需要 pnpm.cjs 的路径');
      pnpmOverride = value;
      i += 1;
    } else {
      throw new Error(`未知选项：${arg}\n\n${USAGE}`);
    }
  }
  return { outDir: path.resolve(process.cwd(), out), allowDirty, pnpmOverride };
}

function git(args) {
  return execFileSync('git', ['-C', repoRoot, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function findPnpm(override) {
  const home = homedir();
  const candidates = [
    override,
    process.env.DSH_PNPM,
    path.join(home, '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.cjs'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return path.resolve(candidate);
  }
  throw new Error(
    '找不到 pnpm。请用 --pnpm 指定 pnpm.cjs，或设置 DSH_PNPM 环境变量，例如：\n' +
      '  --pnpm "C:/Users/<你>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.cjs"',
  );
}

function main() {
  const { outDir, allowDirty, pnpmOverride } = parseArgs(process.argv.slice(2));

  let commit = 'unknown';
  let tag = null;
  let dirty = '';
  let gitAvailable = true;
  try {
    commit = git(['rev-parse', '--short', 'HEAD']);
    dirty = git(['status', '--porcelain']);
    try {
      tag = git(['describe', '--tags', '--exact-match', 'HEAD']);
    } catch {
      tag = null;
    }
  } catch {
    gitAvailable = false;
    console.warn('提示：读不到 Git 状态（git 不可用？），跳过工作区干净检查。');
  }

  if (gitAvailable && dirty && !allowDirty) {
    console.error('Git 工作区不干净，拒绝打包。请先提交或处理下面的文件，或加 --allow-dirty：');
    console.error(dirty.split(/\r?\n/).slice(0, 12).join('\n'));
    process.exit(1);
  }

  const pkgPath = path.join(pluginDir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  if (!pkg.name || !pkg.version) throw new Error('plugin/package.json 缺少 name 或 version');
  if (!/^[0-9A-Za-z._-]+$/.test(pkg.version)) throw new Error(`版本号含非法字符：${pkg.version}`);
  const expectedName = `${pkg.name}-${pkg.version}.tgz`;

  if (gitAvailable) {
    if (tag && tag.startsWith('v') && tag.slice(1) !== pkg.version) {
      console.warn(`注意：当前 tag 是 ${tag}，但 package.json 版本是 ${pkg.version}。`);
    }
    if (!tag) console.warn('提示：当前提交没有精确 tag；正式发布前请确认 tag 与版本。');
  }

  const pnpmPath = findPnpm(pnpmOverride);
  const tempDir = mkdtempSync(path.join(tmpdir(), 'dsh-fishbowl-release-'));
  try {
    const isJs = /\.(?:c|m)?js$/i.test(pnpmPath);
    const command = isJs ? process.execPath : pnpmPath;
    const args = isJs ? [pnpmPath] : [];
    args.push('pack', '--json', '--pack-destination', tempDir);

    const result = spawnSync(command, args, {
      cwd: pluginDir,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`pnpm pack 失败（退出码 ${result.status}）\n${result.stderr || ''}\n${result.stdout || ''}`);
    }

    let info;
    try {
      info = JSON.parse(result.stdout.trim());
    } catch {
      const text = result.stdout || '';
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start < 0 || end <= start) throw new Error(`读不懂 pnpm pack 的输出：\n${text.slice(0, 1000)}`);
      info = JSON.parse(text.slice(start, end + 1));
    }
    if (info.error) throw new Error(`pnpm pack 返回错误：${info.error.message || JSON.stringify(info.error)}`);
    if (info.name !== pkg.name || info.version !== pkg.version) {
      throw new Error(`打包结果与 package.json 不一致：${info.name}@${info.version}`);
    }

    const files = (info.files || []).map((item) => (typeof item === 'string' ? item : item.path)).filter(Boolean);
    const required = ['client.js', 'package.json', 'cordis.patch.yml', 'packs.json'];
    const missing = required.filter((name) => !files.includes(name));
    if (missing.length) throw new Error(`打包结果缺少关键文件：${missing.join(', ')}`);

    // 防止把本地忽略的大素材 / 临时文件误带进核心包
    const forbidden = /^(?:_tmp|internal|media|node_modules)\/|^assets\/(?:segments|fonts|gallery)\//;
    const bad = files.filter((name) => forbidden.test(name));
    if (bad.length) throw new Error(`打包结果意外包含本地大素材或临时文件：${bad.slice(0, 12).join(', ')}`);

    const tmpTar = info.filename && existsSync(info.filename) ? info.filename : path.join(tempDir, expectedName);
    if (!existsSync(tmpTar)) throw new Error(`pnpm 打包完成，但找不到 tgz：${tmpTar}`);
    const baseName = path.basename(tmpTar);
    if (baseName !== expectedName) throw new Error(`包名不符：期望 ${expectedName}，实际 ${baseName}`);

    mkdirSync(outDir, { recursive: true });
    const finalTar = path.join(outDir, baseName);
    if (existsSync(finalTar)) console.log(`覆盖已有包：${finalTar}`);
    copyFileSync(tmpTar, finalTar);

    const bytes = readFileSync(finalTar);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const shaFile = `${finalTar}.sha256`;
    writeFileSync(shaFile, `${sha256} *${baseName}\n`, 'utf8');
    const size = statSync(finalTar).size;

    console.log('鱼缸核心包已打好 ✓');
    console.log(`  包名：${pkg.name}@${pkg.version}`);
    console.log(`  提交：${commit}${tag ? `（tag ${tag}）` : '（未打 tag）'}`);
    console.log(`  文件：${files.length} 个（按 package.json files 白名单）`);
    console.log(`  大小：${size.toLocaleString('en-US')} 字节（约 ${(size / 1024 / 1024).toFixed(2)} MB）`);
    console.log(`  SHA-256：${sha256}`);
    console.log(`  输出：${finalTar}`);
    console.log(`  校验：${shaFile}`);
    console.log('  本脚本没有上传任何内容；请确认 tag/版本后手动上传 Release。');
  } finally {
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* 临时目录清理失败不影响已经生成的包 */
    }
  }
}

try {
  main();
} catch (error) {
  console.error(`发布打包失败：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
