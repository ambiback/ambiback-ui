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

/** Colour lights from GET /api/<user>/lights of the bridge; `key` is the bridge's own light number. */
export function colorLights(lights) {
  return Object.entries(lights || {})
    .map(([key, l]) => (l && typeof l === 'object' ? { ...l, key } : null))
    .filter((l) => {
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

/** Rooms of the bridge (GET /api/<user>/groups, type Room): [{ name, lights: [key] }]. */
export async function bridgeRooms(ip, user, fetchImpl = fetch) {
  const r = await fetchImpl(`http://${ip}/api/${encodeURIComponent(user)}/groups`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return roomsFromGroups(await r.json())
}

export function roomsFromGroups(groups) {
  return Object.values(groups || {})
    .filter((g) => g && g.type === 'Room' && Array.isArray(g.lights))
    .map((g) => ({ name: String(g.name || ''), lights: g.lights.map(String) }))
}

/** Lets a light flash once (Hue alert "select"), so people can tell which one it is. */
export async function blinkLight(ip, user, key, fetchImpl = fetch) {
  const r = await fetchImpl(`http://${ip}/api/${encodeURIComponent(user)}/lights/${encodeURIComponent(key)}/state`, {
    method: 'PUT',
    body: JSON.stringify({ alert: 'select' }),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const data = await r.json().catch(() => null)
  const err = Array.isArray(data) && data.find((d) => d && d.error)
  if (err) throw new Error(err.error.description || 'error')
}

// Zone layout on the drawn TV: top 0-4, left 5, right 6, bottom 7-11.
export const HUE_ZONES = { top: [0, 1, 2, 3, 4], left: [5], right: [6], bottom: [7, 8, 9, 10, 11] }

/** Side of a zone number, for labels. */
export function zoneSide(z) {
  return Object.keys(HUE_ZONES).find((side) => HUE_ZONES[side].includes(z))
}

/** Zone numbers (0-11) a light feeds. */
export function activeZones(settings) {
  return settings && settings.zones ? settings.zones.flatMap((on, i) => (on ? [i] : [])) : []
}

/**
 * Sorts lights into the bridge's rooms for the list, each room by name.
 * Lights in no room end up in a last group named ''. A query keeps matching lights only.
 * Returns [{ name, used: [light], unused: [light] }] without empty groups.
 */
export function groupLights(lights, rooms, settings, query = '') {
  const q = query.trim().toLowerCase()
  const match = (l) => !q || String(l.name || '').toLowerCase().includes(q) || String(l.productname || '').toLowerCase().includes(q)
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true })
  const isUsed = (l) => Boolean(settings[l.uniqueid] && settings[l.uniqueid].enabled)
  const seen = new Set()
  const groups = []
  const add = (name, list) => {
    const hits = list.filter(match).sort(byName)
    if (hits.length) groups.push({ name, used: hits.filter(isUsed), unused: hits.filter((l) => !isUsed(l)) })
  }
  for (const room of rooms || []) {
    const list = lights.filter((l) => room.lights.includes(String(l.key)) && !seen.has(l.uniqueid))
    list.forEach((l) => seen.add(l.uniqueid))
    add(room.name, list)
  }
  add('', lights.filter((l) => !seen.has(l.uniqueid)))
  return groups
}

/** Used lights per zone, for the overview: 12 arrays of lights. */
export function zoneCoverage(lights, settings) {
  const out = Array.from({ length: 12 }, () => [])
  for (const l of lights) {
    const s = settings[l.uniqueid]
    if (s && s.enabled) activeZones(s).forEach((z) => out[z].push(l))
  }
  return out
}
