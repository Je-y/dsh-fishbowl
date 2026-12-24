import { isTrustedPanelRequest } from './panel-trust.js';
// 通知宿主半身（原 dsh-notify/index.js 并入）：需要授权、任务跑完、出错。
// 路由：GET /api/aquarium/notify/events?after=<id>
//
// 宿主侧只做两件事：订阅事件、攒一个很小的队列。真正的弹窗由页面那半负责
// （浏览器通知要用户的许可，只能在页面上要）。
//
// 队列是有上限的环形缓冲区，页面按 id 增量取，取过的不会再弹。

import { basename } from 'node:path'

const ROUTE = '/api/aquarium/notify/events'
const MAX_EVENTS = 50
// 太短的回合不提醒，否则每说一句话就弹一次。
const DONE_MIN_MS = 20000

function errMsg(error) {
  if (typeof error?.message === 'string' && error.message) return error.message
  if (error && typeof error === 'object') return '没有给出原因'
  return String(error ?? '没有给出原因')
}

// 会话在通知里怎么称呼：优先标题，其次目录名，最后用 id 尾巴。
function describeAgent(agent) {
  const header = agent?.session?.header ?? {}
  const title = typeof header.title === 'string' ? header.title.trim() : ''
  const cwd = typeof header.cwd === 'string' ? header.cwd : ''
  const who = title || (cwd ? basename(cwd) : '')
  const id = typeof agent?.id === 'string' ? agent.id : ''
  const tail = id.length > 8 ? id.slice(-6) : id
  return who ? `${who}` : `会话 ${tail || '未知'}`
}

// 授权请求的形状按版本会变，这里只挑确定的字段，取不到就给个稳妥的说法。
function describeApproval(req) {
  const tool = req?.tool ?? req?.toolName ?? req?.exec?.tool ?? req?.name
  const target = req?.command ?? req?.path ?? req?.operation ?? req?.reason
  const lines = []
  if (typeof tool === 'string' && tool) lines.push(tool)
  if (typeof target === 'string' && target) lines.push(target.length > 120 ? `${target.slice(0, 120)}…` : target)
  return lines.length ? lines.join(' · ') : '有一个操作在等你批准'
}

// ---- 浏览器围栏：只接受 loopback 同源请求 -----------------------------------
function denyIfUntrusted(req, res, connection) {
  let rejection
  try {
    if (connection == null) rejection = isTrustedPanelRequest(req.headers) ? undefined : 403
    else if (typeof connection.requestRejection === 'function') rejection = connection.requestRejection(req)
    else rejection = 403
  } catch { rejection = 403 }
  if (rejection !== undefined) {
    try {
      res.writeHead(rejection, { 'content-type': 'text/plain; charset=utf-8' })
      res.end(rejection === 401 ? 'unauthorized' : 'forbidden')
    } catch { /* 客户端已断开 */ }
    return true
  }
  return false
}

function sendJson(res, status, data) {
  try {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(data))
  } catch { /* 客户端已断开 */ }
}

export function applyNotify(ctx, log = () => {}) {
  const events = []
  let nextId = 1

  function push(kind, title, body, sessionId) {
    const event = { id: nextId++, kind, at: Date.now(), title, body }
    if (sessionId) event.sessionId = sessionId
    events.push(event)
    if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS)
  }

  // 1) 要授权：waterfall 事件，观察完必须把 next() 的 promise 原样交回去。
  ctx.on('approval/request', (req, next) => {
    let ref = 0
    try {
      push('approval', '需要你授权', describeApproval(req), undefined)
      ref = nextId - 1
    } catch { /* 通知失败不能影响审批本身 */ }
    const settled = () => { try { if (ref) { push('approval-done', '', ''); events[events.length - 1].ref = ref } } catch { /* 忽略 */ } }
    let out
    try { out = next() } catch (error) { settled(); throw error }
    // 旁听结果、原样交回：批完了状态灯要能收起来
    Promise.resolve(out).then(settled, settled)
    return out
  })

  // 2) 回合结束：从 running 开始计时，idle 时够长才提醒。
  const startedAt = new Map()
  ctx.on('agent/status', (payload) => {
    try {
      const agent = payload?.agent
      const id = typeof agent?.id === 'string' ? agent.id : ''
      if (!id) return
      if (payload.status === 'running') {
        if (!startedAt.has(id)) startedAt.set(id, Date.now())
        return
      }
      const began = startedAt.get(id)
      startedAt.delete(id)
      if (began === undefined) return
      const spent = Date.now() - began
      if (spent < DONE_MIN_MS) return
      const minutes = Math.floor(spent / 60000)
      const seconds = Math.round((spent % 60000) / 1000)
      const human = minutes > 0 ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`
      push('done', '跑完了', `${describeAgent(agent)} · 用时 ${human}`, id)
    } catch { /* 忽略 */ }
  })

  // 3) 出错。
  ctx.on('agent/error', (payload) => {
    try {
      const agent = payload?.agent
      push('error', '出错了', `${describeAgent(agent)} · ${errMsg(payload?.error)}`, agent?.id)
    } catch { /* 忽略 */ }
  })

  const handler = (req, res, peer) => {
    const connection = (() => { try { return ctx.get?.('connection') } catch { return undefined } })()
    if (!peer && denyIfUntrusted(req, res, connection)) return
    let url
    try { url = new URL(req.url ?? '/', 'http://localhost') } catch { sendJson(res, 400, { ok: false }); return }
    const after = Number(url.searchParams.get('after') ?? '0')
    const from = Number.isFinite(after) && after > 0 ? after : 0
    const fresh = events.filter((e) => e.id > from)
    sendJson(res, 200, { ok: true, lastId: nextId - 1, events: fresh })
  }

  // 记住「注册到哪个 webServer 实例上」，而不是「注册过没有」：
  // 配置重载会整个换掉 webServer 服务，旧实例的路由随之失效，必须在新实例上重注册。
  let currentServer = null
  function registerRoute(webServer) {
    if (!webServer || typeof webServer.register !== 'function') return
    if (webServer === currentServer) return
    currentServer = webServer
    const unregister = webServer.register({ kind: 'prefix', path: ROUTE, handler })
    ctx.effect(() => () => {
      try { unregister() } catch { /* 旧实例可能已经销毁 */ }
      if (currentServer === webServer) currentServer = null
    }, 'dsh-aquarium: notify events route')
    try { ctx.logger?.info?.('dsh-aquarium: 通知接口已注册 %s', ROUTE) } catch { /* 日志失败不影响功能 */ }
  }

  try {
    ctx.inject(['webServer'], (child) => registerRoute(child.webServer))
  } catch { /* 该运行时没有作用域注入 */ }
  registerRoute(ctx.get?.('webServer'))
}
