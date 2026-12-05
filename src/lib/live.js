// Live status: samples of /getstatusasjson over the last minutes, and the
// numbers the live page shows from them. No React here, so it is testable.

/** How often the live page asks the device, in seconds: 5 by default, 2 at the fastest. */
export const LIVE_INTERVALS = [2, 5, 10]
export const LIVE_DEFAULT_S = 5

/** A stored interval if it is one of the choices, else the default. */
export function liveInterval(stored) {
  const n = Number(stored)
  return LIVE_INTERVALS.includes(n) ? n : LIVE_DEFAULT_S
}
export const WINDOW_S = 300 // five minutes of history

/**
 * The metrics of the live page in display order. `show(s, caps)` decides from
 * one status answer and the device caps whether the device has it. `scale`
 * turns the raw value into the unit shown. `floor`/`ceil` fix the y range
 * (RSSI), otherwise it runs from 0 to a round number above the maximum.
 */
export const METRICS = [
  { key: 'ledfps', group: 'frames', unit: 'fps', show: (s, c) => (c.ownLeds || c.bridge) && 'ledfps' in s },
  { key: 'netfps', group: 'frames', unit: 'fps', show: (s, c) => !c.camera && 'netfps' in s },
  { key: 'netdrpfps', group: 'frames', unit: 'fps', show: (s, c) => !c.camera && 'netdrpfps' in s },
  { key: 'camfps', group: 'frames', unit: 'fps', show: (s) => 'camfps' in s },
  { key: 'huefps', group: 'frames', unit: 'fps', show: (s) => s.hueenabled === '1' && 'huefps' in s },
  { key: 'dreamscreenfps', group: 'frames', unit: 'fps', show: (s) => 'dreamscreenstatus' in s && s.dreamscreenstatus !== 'disconnected' },
  { key: 'wifirssi', group: 'system', unit: 'dBm', floor: -95, ceil: -30, show: (s) => 'wifirssi' in s },
  { key: 'freeheap', group: 'system', unit: 'KB', scale: 1 / 1024, show: (s) => 'freeheap' in s },
  { key: 'freepsram', group: 'system', unit: 'MB', scale: 1 / 1048576, show: (s) => Number(s.freepsram) > 0 },
  { key: 'camavrin', group: 'camera', unit: '', show: (s) => 'camavrin' in s, advanced: true },
  { key: 'camaecvalue', group: 'camera', unit: '', show: (s) => 'camaecvalue' in s, advanced: true },
  { key: 'camagcgain', group: 'camera', unit: '', show: (s) => 'camagcgain' in s, advanced: true },
  // A phone (app "AmbiBack Cam") reports its battery instead of memory.
  { key: 'battery', group: 'phone', unit: '%', floor: 0, ceil: 100, show: (s, c) => Boolean(c.phone) && 'battery' in s },
  { key: 'batterytemp', group: 'phone', unit: '°C', show: (s, c) => Boolean(c.phone) && 'batterytemp' in s },
]

/** A number from a status field, or null when it is missing or not a number. */
export function num(s, key, scale = 1) {
  if (!s || s[key] == null || s[key] === '') return null
  const n = Number(s[key])
  return Number.isFinite(n) ? n * scale : null
}

/** Adds one sample { t, s } (s null for a failed poll) and drops what is older than the window. */
export function addSample(list, t, s, windowS = WINDOW_S) {
  const from = t - windowS * 1000
  const next = list.filter((x) => x.t > from)
  next.push({ t, s })
  return next
}

/** [{ t, v }] for one metric; v is null where the poll failed or the field was missing. */
export function series(list, metric) {
  return list.map(({ t, s }) => ({ t, v: num(s, metric.key, metric.scale) }))
}

/** Min, average and maximum of the values that exist, or null. */
export function stats(points) {
  const vs = points.map((p) => p.v).filter((v) => v != null)
  if (!vs.length) return null
  let min = Infinity
  let max = -Infinity
  let sum = 0
  for (const v of vs) {
    if (v < min) min = v
    if (v > max) max = v
    sum += v
  }
  return { min, max, avg: sum / vs.length, n: vs.length }
}

/** A round number at or above n for the top of a chart: 1, 2, 2.5, 5 times a power of ten. */
export function niceMax(n) {
  if (!(n > 0)) return 10
  const p = 10 ** Math.floor(Math.log10(n))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= n) return m * p
  return 10 * p
}

/** The y range of a chart: fixed bounds widened by the data, or 0 to a round maximum. */
export function yRange(metric, st) {
  if (metric.floor != null) {
    return [Math.min(metric.floor, st ? Math.floor(st.min / 5) * 5 : metric.floor), Math.max(metric.ceil, st ? Math.ceil(st.max / 5) * 5 : metric.ceil)]
  }
  return [0, niceMax(st ? st.max : 0)]
}

/** Rounds for display: whole numbers from 10 up, one decimal below. */
export function fmt(v) {
  if (v == null) return '–'
  const a = Math.abs(v)
  return a >= 10 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1)
}

/**
 * What the device is doing right now, as a key for the headline and its
 * tone ('ok', 'idle', 'warn'): video running, camera running, no signal.
 */
export function headline(s, caps) {
  if (!s) return { key: 'live.head.offline', tone: 'warn' }
  const led = num(s, 'ledfps') || 0
  const net = num(s, 'netfps') || 0
  const cam = num(s, 'camfps') || 0
  if (caps.phone) {
    if (s.cooling === '1') return { key: 'live.head.cooling', tone: 'warn' }
    if (String(s.modestatus).toLowerCase() === 'off') return { key: 'live.head.phoneOff', tone: 'idle' }
    if (s.tvon === '0') return { key: 'live.head.tvOff', tone: 'idle' }
  }
  if (caps.camera && cam > 0) return { key: 'live.head.camera', tone: 'ok', vars: { fps: fmt(cam) } }
  if (caps.bridge && net > 0) return { key: 'live.head.bridge', tone: 'ok', vars: { fps: fmt(net), led: fmt(led), hue: fmt(num(s, 'huefps') || 0) } }
  if (net > 0) return { key: 'live.head.video', tone: 'ok', vars: { fps: fmt(net), led: fmt(led) } }
  if (caps.ownLeds && led > 0) return { key: 'live.head.leds', tone: 'ok', vars: { led: fmt(led) } }
  return { key: 'live.head.idle', tone: 'idle' }
}

/**
 * What a phone says about itself, as [label key, text key, vars]: battery
 * and charging, the licence with the time left (free mode: minutes until the
 * light stops; trial: days), and whether it sees the TV as on.
 */
export function phoneFacts(s) {
  if (!s) return []
  const out = []
  if (s.battery != null) out.push(['live.f.battery', s.charging === '1' ? 'live.battery.charging' : 'live.battery.value', { p: s.battery }])
  if (s.license === 'purchased') out.push(['live.f.license', 'live.lic.purchased'])
  else if (s.license === 'trial') out.push(['live.f.license', s.trialdays != null ? 'live.lic.trialDays' : 'live.lic.trial', { d: s.trialdays }])
  else if (s.license === 'limited') {
    out.push(['live.f.license', s.sessionleft != null ? 'live.lic.limitedLeft' : 'live.lic.limited', { m: Math.ceil(Number(s.sessionleft) / 60) }])
  }
  if (s.tvon != null) out.push(['live.f.tv', s.tvon === '1' ? 'live.tv.on' : 'live.tv.off'])
  return out
}

/** Share of received frames that were dropped over the samples, in percent, or null. */
export function dropShare(list) {
  let got = 0
  let lost = 0
  for (const { s } of list) {
    got += num(s, 'netfps') || 0
    lost += num(s, 'netdrpfps') || 0
  }
  return got + lost > 0 ? (lost / (got + lost)) * 100 : null
}

/** Seconds as { s } below a minute, { m } below an hour, else { h, m }, for the duration texts. */
export function duration(sec) {
  const n = Math.max(0, Math.round(Number(sec) || 0))
  if (n < 60) return { key: 'live.dur.s', vars: { s: n } }
  if (n < 3600) return { key: 'live.dur.m', vars: { m: Math.floor(n / 60) } }
  return { key: 'live.dur.h', vars: { h: Math.floor(n / 3600), m: Math.floor((n % 3600) / 60) } }
}

/**
 * The last answer with the frame rates averaged over the last n samples, so
 * the headline does not flip when one second reads 0. Null when the last
 * poll failed.
 */
export function smoothed(list, n = 1) {
  const last = list[list.length - 1]
  if (!last || !last.s) return null
  const recent = list.slice(-n).filter((x) => x.s)
  const out = { ...last.s }
  for (const k of ['ledfps', 'netfps', 'camfps', 'huefps']) {
    const vs = recent.map((x) => num(x.s, k)).filter((v) => v != null)
    if (vs.length) out[k] = String(vs.reduce((a, b) => a + b, 0) / vs.length)
  }
  return out
}
