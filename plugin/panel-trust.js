/**
 * 设置/数据面板接口的统一浏览器围栏：
 * 只接受 loopback Host，且 Sec-Fetch-Site 不能是 cross-site；带了 Origin / Referer 时必须同源。
 * 与 wallpaper / phone / splash / toss 路由的检查保持一致（原先 todo/idea/settings/dex/notify/context 各有一份，强度不一）。
 */
export function parseHostHeader(host) {
  if (typeof host !== 'string' || !host) return undefined;
  try { return new URL(`http://${host}`); } catch { return undefined; }
}
export function isLoopbackHostname(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true;
  const parts = hostname.split('.');
  return parts.length === 4 && parts[0] === '127' && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}
export function isTrustedPanelRequest(headers) {
  const host = typeof headers?.get === 'function' ? headers.get('host') : headers?.host;
  const hostUrl = parseHostHeader(host);
  if (!hostUrl || !isLoopbackHostname(hostUrl.hostname)) return false;
  const secFetch = typeof headers?.get === 'function' ? headers.get('sec-fetch-site') : headers?.['sec-fetch-site'];
  if (String(secFetch || '').toLowerCase() === 'cross-site') return false;
  for (const key of ['origin', 'referer']) {
    const raw = typeof headers?.get === 'function' ? headers.get(key) : headers?.[key];
    if (raw === undefined || raw === null || raw === '') continue;
    try { if (new URL(raw).host !== hostUrl.host) return false; } catch { return false; }
  }
  return true;
}
