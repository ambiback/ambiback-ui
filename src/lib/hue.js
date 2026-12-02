// Philips Hue: bridge pairing and light settings, as in the current UI (jshue flows).

/** Parses /controllersettings_hue.js?id=<id> (JavaScript text) into light settings. */
export function parseHueLight(text, id) {
  const out = { enabled: false, zones: Array(12).fill(false), colbrightness: 255, colcorred: 100, colcorgreen: 100, colcorblue: 100 }
  const esc = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const en = String(text).match(new RegExp(`hueVars\\['${esc}'\\]\\.enabled\\s*=\\s*(true|false)`))
  if (en) out.enabled = en[1] === 'true'
  for (const m of String(text).matchAll(new RegExp(`hueVars\\['${esc}'\\]\\.zones\\[(\\d+)\\]\\s*=\\s*(true|false)`, 'g'))) {
    const i = Number(m[1])
    if (i >= 0 && i < 12) out.zones[i] = m[2] === 'true'
  }
  for (const k of ['colbrightness', 'colcorred', 'colcorgreen', 'colcorblue']) {
    const m = String(text).match(new RegExp(`hueVars\\['${esc}'\\]\\.${k}\\s*=\\s*'?(\\d+)'?`))
    if (m) out[k] = Number(m[1])
  }
  return out
}

/** Colour lights from GET /api/<user>/lights of the bridge. */
export function colorLights(lights) {
  return Object.values(lights || {}).filter((l) => {
    if (!l || !l.uniqueid) return false
    const type = String(l.type || '').toLowerCase()
    const product = String(l.productname || '').toLowerCase()
    return type.includes('color light') || product.includes('color lamp') || product.includes('color light')
  })
}

/** Bridges from discovery.meethue.com (often blocked by CORS; manual IP always works). */
export async function discoverBridges(fetchImpl = fetch) {
  const r = await fetchImpl('https://discovery.meethue.com/')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const list = await r.json()
  return Array.isArray(list) ? list.map((b) => b.internalipaddress).filter(Boolean) : []
}

/**
 * Creates a user on the bridge after the link button was pressed.
 * Asks for a clientkey too (needed for the Hue Entertainment stream).
 */
export async function pairBridge(ip, appId, fetchImpl = fetch) {
  const r = await fetchImpl(`http://${ip}/api`, {
    method: 'POST',
    body: JSON.stringify({ devicetype: appId, generateclientkey: true }),
  })
  const data = await r.json()
  const first = Array.isArray(data) ? data[0] : null
  if (first && first.success && first.success.username) {
    return { username: first.success.username, clientkey: first.success.clientkey || '' }
  }
  const err = first && first.error
  if (err && Number(err.type) === 101) throw Object.assign(new Error('link button not pressed'), { code: 'link' })
  throw new Error((err && err.description) || 'no username')
}

export async function bridgeLights(ip, user, fetchImpl = fetch) {
  const r = await fetchImpl(`http://${ip}/api/${encodeURIComponent(user)}/lights`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return colorLights(await r.json())
}

// Zone layout on the drawn TV: top 0-4, left 5, right 6, bottom 7-11.
export const HUE_ZONES = { top: [0, 1, 2, 3, 4], left: [5], right: [6], bottom: [7, 8, 9, 10, 11] }
