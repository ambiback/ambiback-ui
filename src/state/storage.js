// localStorage helpers. Keys shared with the current UI keep their names
// (ambiback.deviceBaseUrl, ambiback.recentDevices, ambiback.claimKeys).
import { normalizeBaseUrl } from '../api/device.js'
import { isEmbedded } from '../lib/compat.js'

export const KEYS = {
  base: 'ambiback.deviceBaseUrl',
  recent: 'ambiback.recentDevices',
  claimKeys: 'ambiback.claimKeys',
  advanced: 'ambiback.next.advanced',
  lang: 'ambiback.next.lang',
  pulseNotice: 'ambiback.next.pulseNoticeSeen',
  lastColor: 'ambiback.next.lastColor',
  wizard: 'ambiback.next.wizard',
  names: 'ambiback.next.names',
  poll: 'ambiback.next.pollSeconds',
  livePoll: 'ambiback.next.livePollSeconds',
}

const RECENT_MAX = 10

function store() {
  try {
    return globalThis.localStorage || null
  } catch {
    return null
  }
}

export function read(key, fallback = null) {
  try {
    const v = store()?.getItem(key)
    return v == null ? fallback : v
  } catch {
    return fallback
  }
}

export function write(key, value) {
  try {
    if (value == null) store()?.removeItem(key)
    else store()?.setItem(key, String(value))
  } catch {
    // storage blocked: keep working without it
  }
}

export function readJson(key, fallback) {
  try {
    const v = JSON.parse(read(key, 'null'))
    return v == null ? fallback : v
  } catch {
    return fallback
  }
}

export const writeJson = (key, value) => write(key, JSON.stringify(value))

export function getRecent() {
  const list = readJson(KEYS.recent, [])
  return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []
}

export function addRecent(baseUrl) {
  const n = normalizeBaseUrl(baseUrl)
  if (!n) return
  writeJson(KEYS.recent, [n, ...getRecent().filter((u) => u !== n)].slice(0, RECENT_MAX))
}

/** Device key for one device; only ever sent to that device. */
export function getClaimKey(baseUrl) {
  const keys = readJson(KEYS.claimKeys, {})
  return (keys && typeof keys === 'object' && keys[baseUrl]) || ''
}

/** Stores the device key for one device ('' removes it). Same storage as the current UI. */
export function setClaimKey(baseUrl, key) {
  if (!baseUrl) return
  const keys = readJson(KEYS.claimKeys, {}) || {}
  const k = String(key || '').trim()
  if (k) keys[baseUrl] = k
  else delete keys[baseUrl]
  writeJson(KEYS.claimKeys, keys)
}

/** Last known device names, so lists can show names instead of addresses. */
export function getNames() {
  const map = readJson(KEYS.names, {})
  return map && typeof map === 'object' ? map : {}
}

export function rememberName(baseUrl, name) {
  if (!baseUrl || !name) return
  const map = getNames()
  if (map[baseUrl] === name) return
  map[baseUrl] = name
  writeJson(KEYS.names, map)
}

/** Last colour chosen in this browser for a device (the firmware does not report it). */
export function getLastColor(baseUrl) {
  const map = readJson(KEYS.lastColor, {})
  return (map && map[baseUrl || 'same-origin']) || ''
}

export function setLastColor(baseUrl, hex) {
  const map = readJson(KEYS.lastColor, {}) || {}
  map[baseUrl || 'same-origin'] = hex
  writeJson(KEYS.lastColor, map)
}

/**
 * Which device to talk to at start.
 * 1. ?device=<host>  2. loaded by a device page (device.js): that device
 * 3. stored address  4. same origin, when the page is not served by GitHub
 * Pages (dev proxy, mock).
 * Returns { base, sameOrigin } or null when the user has to choose.
 */
export function resolveStartDevice({ search = '', stored = '', hostname = '', protocol = 'http:', loadedByDevice = false } = {}) {
  const fromQuery = new URLSearchParams(search).get('device')
  if (fromQuery) return { base: normalizeBaseUrl(fromQuery), sameOrigin: false, fromQuery: true }
  if (loadedByDevice) return { base: '', sameOrigin: true }
  if (stored) return { base: normalizeBaseUrl(stored), sameOrigin: false }
  const hostedPages = /\.github\.io$/i.test(hostname)
  if (!hostedPages && /^https?:$/.test(protocol)) return { base: '', sameOrigin: true }
  return null
}

/**
 * Where to go to switch to another device when a device served this page
 * (/ui on the device): that device's own /ui, same route, so its own web
 * server delivers the UI and nothing goes through the device opened first.
 * Returns null when the page should stay and only talk to the other device
 * (GitHub Pages, dev proxy, the app's embedded view, or the same device).
 */
export function deviceUiUrl(base, { loadedByDevice = false, embedded = false, href = '' } = {}) {
  if (!loadedByDevice || embedded || !base || !href) return null
  let target
  let here
  try {
    target = new URL(normalizeBaseUrl(base))
    here = new URL(href)
  } catch {
    return null
  }
  if (target.host === here.host) return null
  here.searchParams.delete('device')
  return `${target.origin}${here.pathname}${here.search}${here.hash}`
}

/** Where switching to `base` should go: the other device's own /ui, or null to stay on this page. */
export function otherDeviceUi(base) {
  if (typeof window === 'undefined') return null
  return deviceUiUrl(base, {
    loadedByDevice: Boolean(window.__AMBIBACK_SAME_ORIGIN__),
    embedded: isEmbedded(),
    href: window.location.href,
  })
}

/** Setup wizard state per device: '' (never), 'done' or 'skipped'. */
export function getWizardState(baseUrl) {
  const map = readJson(KEYS.wizard, {})
  return (map && map[baseUrl || 'same-origin']) || ''
}

export function setWizardState(baseUrl, state) {
  const map = readJson(KEYS.wizard, {}) || {}
  map[baseUrl || 'same-origin'] = state
  writeJson(KEYS.wizard, map)
}
