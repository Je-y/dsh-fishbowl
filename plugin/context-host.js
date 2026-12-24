import { isTrustedPanelRequest } from './panel-trust.js'
/**
 * 上下文占用率接口：`GET /api/aquarium/context`
 *
 * 只返回**原料**，不算比例——比例的算法只有一份，在客户端
 * `createFatFishBubble.ratio()` 里（已用 ÷ 自动压缩阈值）。
 *
 * 返回：
 * {
 *   session,          // 会话 id（客户端用它判断"换会话了"，据此只换身材不出声）
 *   used,             // contextPressure(session).pressureTokens；拿不到时是 null（不是 0）
 *   contextWindow,    // 上下文窗口大小
 *   reserved,         // 给回复预留的 token（请求头的 maxTokens）
 *   thresholdRatio,   // 自动压缩比例，默认 0.8
 *   headroomTokens,   // 压缩阈值前扣的余量，默认 65536
 *   at                // 采样时间
 * }
 *
 * ⚠️ 为什么需要宿主跟踪会话：
 *    客户端 `sessions` 服务的 7 个方法（retain / using / retainInfo / refreshProjections /
 *    search / fork / scope / binding）**全部要求你先把会话 id 传进去**，没有"当前会话是谁"的接口。
 *    所以这里在宿主侧从 session 事件里记住最近活跃的那个，客户端不带参数请求即可；
 *    想指定会话仍然可以传 `?session=<id>`。
 */

const ROUTE = '/api/aquarium/context'
const DEFAULT_THRESHOLD_RATIO = 0.8
const DEFAULT_HEADROOM_TOKENS = 65536

export function applyContextHost(ctx, log = () => {}) {
  // 会话对象缓存：id → Session。事件里直接给的就是 Session 实例，比自己按 id 去查安全。
  const seen = new Map()
  let lastId = ''

  const remember = (session) => {
    try {
      if (!session || typeof session !== 'object') return
      const id = session.id
      if (!id) return
      seen.set(id, session)
      lastId = id
      if (seen.size > 32) {
        // 只留最近的 32 个，避免长时间运行把整张表撑大
        const drop = [...seen.keys()].slice(0, seen.size - 32)
        for (const k of drop) seen.delete(k)
      }
    } catch {
      /* ignore */
    }
  }

  // 最近一条真人说的话：id → { text, at }
  // 只认 source.kind === 'user'：宿主每轮注入的 runtime-context / time-context 之类不是人说的
  // （这一点是 dsh-feiyu-mood 踩过坑写进注释的：不滤会被当成"对方这轮说的话"）。
  const lastUser = new Map()
  const textOf = (msg) => {
    try {
      const c = msg?.content
      if (Array.isArray(c)) {
        const out = []
        for (const b of c) {
          if (typeof b === 'string') out.push(b)
          else if (b && b.type === 'text' && typeof b.text === 'string') out.push(b.text)
        }
        if (out.length) return out.join(' ').trim()
      }
      if (typeof msg?.text === 'string') return msg.text.trim()
    } catch {
      /* ignore */
    }
    return ''
  }
  try {
    ctx.on('agent/inbox/inserted', (payload) => {
      const msg = payload?.message ?? payload
      const sid = payload?.agent?.session?.id
      if (!msg || !sid) return
      if (msg?.source?.kind !== 'user') return
      const text = textOf(msg)
      if (!text) return
      lastUser.set(sid, { text: text.slice(0, 500), at: Date.now() })
      if (lastUser.size > 32) {
        const drop = [...lastUser.keys()].slice(0, lastUser.size - 32)
        for (const k of drop) lastUser.delete(k)
      }
    })
  } catch {
    /* ignore */
  }

  // 正在跑的子代理：runId → 直接父会话 id；给客户端报「当前开了几个」
  const subRuns = new Map()
  const subagentsOf = (sid) => {
    let n = 0
    for (const r of subRuns.values()) if (r.parentSessionId === sid) n += 1
    return n
  }
  try {
    ctx.on('subagent/start', (info) => {
      try {
        if (info?.runId) subRuns.set(String(info.runId), { parentSessionId: info.parentSessionId, childId: info.id })
        if (subRuns.size > 128) {
          const drop = [...subRuns.keys()].slice(0, subRuns.size - 128)
          for (const k of drop) subRuns.delete(k)
        }
      } catch { /* ignore */ }
    })
    ctx.on('subagent/end', (info) => {
      try {
        if (info?.runId) subRuns.delete(String(info.runId))
      } catch { /* ignore */ }
    })
  } catch {
    /* ignore */
  }

  for (const name of ['session/event', 'session/created']) {
    try {
      ctx.on(name, (...args) => {
        // session/event(session, event) / session/created(session)
        remember(args[0])
      })
    } catch {
      /* ignore */
    }
  }

  /** 从压缩插件配置里读实际值；读不到就用默认值。 */
  const readCompactionTuning = (scoped) => {
    let thresholdRatio = DEFAULT_THRESHOLD_RATIO
    let headroomTokens = DEFAULT_HEADROOM_TOKENS
    try {
      const editor = scoped.get('configEditor')
      const entries = editor?.entries?.() || []
      for (const entry of entries) {
        const name = String(entry?.name || entry?.package || entry?.id || '')
        if (!name.includes('compaction')) continue
        const cfg = entry?.config || entry?.options || {}
        if (Number.isFinite(cfg.thresholdRatio) && cfg.thresholdRatio > 0 && cfg.thresholdRatio < 1) {
          thresholdRatio = cfg.thresholdRatio
        }
        if (Number.isFinite(cfg.headroomTokens) && cfg.headroomTokens >= 0) {
          headroomTokens = cfg.headroomTokens
        }
      }
    } catch {
      /* 读不到就默认值 */
    }
    return { thresholdRatio, headroomTokens }
  }

  const install = () => {
    if (typeof ctx?.inject !== 'function') {
      log('宿主没有 ctx.inject，跳过上下文接口')
      return
    }
    ctx.inject(['webServer'], (scoped) => {
      const send = (res, code, body) => {
        try {
          const text = JSON.stringify(body)
          res.statusCode = code
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.setHeader('cache-control', 'no-store')
          res.end(text)
        } catch {
          /* ignore */
        }
      }

      const handle = async (req, res, peer) => {
        if (!peer && !isTrustedPanelRequest(req.headers)) {
          send(res, 403, { ok: false, rejected: ['请求不被信任'] })
          return
        }
        const at = Date.now()
        const empty = { session: null, used: null, contextWindow: null, reserved: 0, subagents: 0, at }
        try {
          const url = new URL(req.url || ROUTE, 'http://localhost')
          const wantId = url.searchParams.get('session') || ''
          const session = (wantId && seen.get(wantId)) || (lastId && seen.get(lastId)) || null
          if (!session) {
            send(res, 200, empty)
            return
          }

          let meter
          try {
            meter = scoped.get('tokenMeter')
          } catch {
            meter = undefined
          }
          if (!meter || typeof meter.contextPressure !== 'function') {
            send(res, 200, { ...empty, session: session.id, subagents: subagentsOf(session.id) })
            return
          }

          const pressure = meter.contextPressure(session) || {}
          // used 只认 pressureTokens（最近一次请求的输入大小）。拿不到就是 null，不要退回 0，
          // 否则客户端会把"未知"画成"空肚子"。
          const used = Number.isFinite(pressure.pressureTokens) ? pressure.pressureTokens : null
          let contextWindow = Number.isFinite(pressure.contextWindow) ? pressure.contextWindow : null
          if (!contextWindow) {
            try {
              contextWindow = session.requestContext?.()?.contextWindow ?? null
            } catch {
              contextWindow = null
            }
          }

          let reserved = 0
          try {
            reserved = session.requestHeader?.()?.config?.maxTokens || 0
          } catch {
            reserved = 0
          }

          const { thresholdRatio, headroomTokens } = readCompactionTuning(scoped)
          const u = lastUser.get(session.id)
          send(res, 200, {
            session: session.id,
            used,
            contextWindow,
            reserved,
            subagents: subagentsOf(session.id),
            thresholdRatio,
            headroomTokens,
            // 最近一条用户原话：客户端用 createFatFishBubble.classify() 判断 praised / fat
            text: u?.text ?? null,
            textAt: u?.at ?? 0,
            at,
          })
        } catch (e) {
          log(`context 接口出错：${e?.message || e}`)
          send(res, 200, empty)
        }
      }

      scoped.effect(
        () =>
          scoped.webServer.register({
            kind: 'prefix',
            path: ROUTE,
            handler: (req, res, peer) => void handle(req, res, peer),
          }),
        'dsh-aquarium: context route',
      )
    })
  }

  install()
}
