/**
 * dsh-fishbowl（原 dsh-aquarium）宿主半身：把原来两个插件的鱼缸合到一处。
 *
 *   splash-host.js    → `/api/splash/video?v=…`，开屏那几段视频（含 v3 的 knock.mp4、v4 的 knock-v4.mp4）
 *   wallpaper-host.js → `/api/wallpaper/*`，壁纸状态、上传、片段
 *   context-host.js   → `/api/aquarium/context`，上下文占用率的原料（给小胖鱼算饱腹度）
 *   toss-host.js      → `/api/toss/*`，翻资料场景的贴图 + 实时块事件
 *   notify-host.js    → `/api/aquarium/notify/events`，系统通知（授权 / 跑完 / 出错）
 *   phone-host.js     → `/api/phone/*`，`dsh-show` 标记事件 + 手机屏幕四角
 *
 * 两半各自算自己的 HERE（都在包根目录），所以 media/ 和外部片段目录的路径都不用改；
 * 客户端那边也是原样两份 `__ModuleLoader__.load`，只是拼进了同一个 client.js。
 */
import { apply as applySplash } from './splash-host.js';
import { apply as applyWallpaper } from './wallpaper-host.js';
import { applyContextHost } from './context-host.js';
import { apply as applyToss } from './toss-host.js';
import { applyNotify } from './notify-host.js';
import { applyDexHost } from './dex-host.js';
import { apply as applyPhone } from './phone-host.js';
import { applyTodo } from './todo-host.js';
import { applyIdea } from './idea-host.js';
import { applyAquariumSettings } from './aquarium-settings.js';
import { apply as applyPacks } from './packs-host.js';

export function apply(ctx) {
  const log = (m) => { try { console.warn('[dsh-aquarium]', m); } catch { /* ignore */ } };
  // 壁纸先起（开屏 v3 要往它的那一层里塞视频，必须它已经在了）
  applyWallpaper(ctx);
  applySplash(ctx);
  // 上下文占用率：读宿主 tokenMeter，把原料交给客户端自己去算比例
  applyContextHost(ctx, log);
  // 翻资料场景：贴图 + 实时块事件（客户端轮询 /api/toss/stream）
  applyToss(ctx, log);
  // 系统通知：授权请求 / 长回合跑完 / 出错（客户端轮询 /api/aquarium/notify/events）
  applyNotify(ctx, log);
  applyDexHost(ctx, log);
  // 手机：助手正文里的 dsh-show 事件 + 屏幕数据
  applyPhone(ctx, log);
  // 持久待办：todo 工具 + 设置页接口 + 文件存储
  applyTodo(ctx, log);
  // 灵感：写在壁纸玻璃上的荧光手写字（idea 工具 + 设置接口 + 文件存储）
  applyIdea(ctx, log);
  // 宿主行为开关（自动整理待办 / 自动记录灵感 / 跨天带待办）+ 系统提示词
  applyAquariumSettings(ctx, log);
  // 按需下载的素材包管理（/api/aquarium/packs）
  applyPacks(ctx, log);
}
