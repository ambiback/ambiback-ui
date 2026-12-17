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
  // A phone that reports its own frame rate (app 0.9) shows that instead of camfps.
  { key: 'phonefps', group: 'frames', unit: 'fps', show: (s, c) => Boolean(c.phone) && 'phonefps' in s },
  { key: 'camfps', group: 'frames', unit: 'fps', show: (s) => 'camfps' in s && !('phonefps' in s) },
  { key: 'huefps', group: 'frames', unit: 'fps', show: (s) => s.hueenabled === '1' && 'huefps' in s },
  { key: 'dreamscreenfps', group: 'frames', unit: 'fps', show: (s) => 'dreamscreenstatus' in s && s.dreamscreenstatus !== 'disconnected' },
  { key: 'wifirssi', group: 'system', unit: 'dBm', floor: -95, ceil: -30, show: (s) => 'wifirssi' in s && !isLivePhone(s) },
  { key: 'freeheap', group: 'system', unit: 'KB', scale: 1 / 1024, show: (s) => 'freeheap' in s },
  { key: 'freepsram', group: 'system', unit: 'MB', scale: 1 / 1048576, show: (s) => Number(s.freepsram) > 0 },
  { key: 'camavrin', group: 'camera', unit: '', show: (s) => 'camavrin' in s, advanced: true },
  { key: 'camaecvalue', group: 'camera', unit: '', show: (s) => 'camaecvalue' in s, advanced: true },
  { key: 'camagcgain', group: 'camera', unit: '', show: (s) => 'camagcgain' in s, advanced: true },
  // A phone (app 0.9): brightness of the TV picture, load of the app, packets per second.
  { key: 'phonetvlevel', group: 'camera', unit: '', floor: 0, ceil: 255, show: (s, c) => Boolean(c.phone) && 'phonetvlevel' in s },
  { key: 'phonecpu', group: 'phone', unit: '%', floor: 0, ceil: 100, show: (s, c) => Boolean(c.phone) && 'phonecpu' in s },
  { key: 'phonepps', group: 'phone', unit: '', show: (s, c) => Boolean(c.phone) && 'phonepackets' in s },
  // A phone (app "AmbiBack Cam") reports its battery instead of memory.
  { key: 'battery', group: 'phone', unit: '%', floor: 0, ceil: 100, show: (s, c) => Boolean(c.phone) && 'battery' in s },
  { key: 'batterytemp', group: 'phone', unit: '°C', show: (s, c) => Boolean(c.phone) && 'batterytemp' in s },
]

/** A phone whose app reports its live state (app 0.9 and later). */
export function isLivePhone(s) {
  return Boolean(s) && 'phonestate' in s
}

/**
 * The history of a phone (/getlivehistory) as samples { t, s } like the polled
 * ones: `at` is the local time of the newest sample (ms), t of each sample is
 * in seconds relative to it. Fields the phone left out stay out.
 */
export function historySamples(h, at) {
  if (!h || !Array.isArray(h.samples)) return []
  const map = { fps: 'phonefps', tv: 'phonetvlevel', cpu: 'phonecpu', pps: 'phonepps', temp: 'batterytemp' }
  return h.samples
    .filter((x) => x && Number.isFinite(Number(x.t)))
    .map((x) => {
      const s = {}
      for (const [k, key] of Object.entries(map)) if (x[k] != null && Number.isFinite(Number(x[k]))) s[key] = String(x[k])
      if (typeof x.color === 'string' && /^#?[0-9a-f]{6}$/i.test(x.color)) s.phonecolor = `#${x.color.replace('#', '').toLowerCase()}`
      return { t: at + Number(x.t) * 1000, s, history: true }
    })
}

/**
 * Packets per second of a phone from the packet counter of two polls; the
 * history brings its own (and gives the first poll after it its last rate).
 * Returns s with phonepps added when it can be worked out.
 */
export function withRate(list, t, s) {
  if (!s || s.phonepackets == null || s.phonepps != null) return s
  const prev = [...list].reverse().find((x) => x.s && !x.history && x.s.phonepackets != null)
  if (!prev) {
    // The first poll after the history goes on with its last rate
    const h = list.length ? list[list.length - 1] : null
    return h && h.history && h.s && h.s.phonepps != null ? { ...s, phonepps: h.s.phonepps } : s
  }
  const dt = (t - prev.t) / 1000
  const dp = Number(s.phonepackets) - Number(prev.s.phonepackets)
  if (!(dt > 0) || !Number.isFinite(dp) || dp < 0) return s
  return { ...s, phonepps: String(Math.round((dp / dt) * 10) / 10) }
}

/** The sector colours of a phone (/getsectorcolors) per side, or null without a picture. */
export function sectorSides(data) {
  if (!data || !Array.isArray(data.colors) || !data.colors.length || !data.layout) return null
  const colors = data.colors.map((c) => `#${String(c).replace('#', '').slice(0, 6)}`)
  const out = {}
  let i = 0
  // Firmware order: top left to right, right top to bottom, bottom left to right, left top to bottom
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const n = Math.max(0, Math.floor(Number(data.layout[side]) || 0))
    out[side] = colors.slice(i, i + n)
    i += n
  }
  return out.top.length + out.right.length + out.bottom.length + out.left.length ? out : null
}

/** The average of the sector colours as '#rrggbb' (the colour of the picture), or null. */
export function averageColor(sides) {
  if (!sides) return null
  const all = [...sides.top, ...sides.right, ...sides.bottom, ...sides.left]
  if (!all.length) return null
  const sum = [0, 0, 0]
  for (const c of all) for (let i = 0; i < 3; i++) sum[i] += parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) || 0
  return `#${sum.map((v) => Math.round(v / all.length).toString(16).padStart(2, '0')).join('')}`
}

/**
 * The colour strip under a phone's charts: [{ x, w, color }] in % of the
 * width for the samples inside the span, each until the next sample (at most
 * `maxMs`). colorOf(sample) gives the colour or null.
 */
export function colorStrip(list, now, spanMs, colorOf, maxMs) {
  const from = now - spanMs
  const out = []
  for (let i = 0; i < list.length; i++) {
    const x = list[i]
    const c = colorOf(x)
    if (!c || x.t < from) continue
    const next = list[i + 1] ? Math.min(list[i + 1].t, x.t + maxMs) : Math.min(now, x.t + maxMs)
    const a = ((x.t - from) / spanMs) * 100
    const b = ((Math.max(next, x.t) - from) / spanMs) * 100
    out.push({ x: a, w: Math.max(b - a, 0.4), color: c })
  }
  return out
}

/**
 * The rows of a phone's live status, like the app's "Live-Status": [label key,
 * text, note key]. Only what the phone reports. `t` translates.
 */
export function phoneRows(s, t, lang) {
  if (!isLivePhone(s)) return []
  const rows = []
  const add = (k, v, note) => { if (v != null && v !== '') rows.push([k, v, note]) }
  add('live.r.state', t(`live.phone.${s.phonestate}`) === `live.phone.${s.phonestate}` ? s.phonestate : t(`live.phone.${s.phonestate}`))
  if (s.phonefps != null) add('live.r.fps', num(s, 'phonefps') == null ? s.phonefps : num(s, 'phonefps').toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
  if (s.phoneframe) add('live.r.frame', String(s.phoneframe).replace(/x/i, ' × '))
  if (s.phonetvlevel != null) add('live.r.tvlevel', t('live.r.tvlevelValue', { n: s.phonetvlevel }))
  if (s.tvon != null) add('live.r.tv', t(s.tvon === '1' ? 'live.tv.on' : 'live.tv.off'))
  if (s.batterytemp != null) add('live.r.temp', t('live.r.tempValue', { t: fmt(num(s, 'batterytemp')) }))
  if (s.phonecpu != null) {
    add('live.r.cpu', s.phonecores != null ? t('live.r.cpuValue', { p: fmt(num(s, 'phonecpu')), n: s.phonecores }) : t('live.r.cpuPercent', { p: fmt(num(s, 'phonecpu')) }), 'live.r.cpuNote')
  }
  if (s.receiverson != null) add('live.r.lamps', s.receiverson)
  if (s.phonepackets != null) add('live.r.packets', s.phonepackets)
  if (s.phonesectors != null) add('live.r.sectors', s.phonesectors)
  if (s.phonecorners != null) add('live.r.corners', t(`live.corners.${s.phonecorners}`) === `live.corners.${s.phonecorners}` ? s.phonecorners : t(`live.corners.${s.phonecorners}`))
  if (s.phoneblack != null) add('live.r.black', s.phoneblack)
  return rows
}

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
  if (caps.phone && isLivePhone(s)) {
    const st = s.phonestate
    if (st === 'cooling') return { key: 'live.head.cooling', tone: 'warn' }
    if (st === 'stalled') return { key: 'live.head.stalled', tone: 'warn' }
    if (st === 'standby') return { key: 'live.head.standby', tone: 'idle' }
    if (st === 'off') return { key: 'live.head.phoneOff', tone: 'idle' }
    if (s.tvon === '0') return { key: 'live.head.tvOff', tone: 'idle' }
    return { key: 'live.head.camera', tone: 'ok', vars: { fps: fmt(num(s, 'phonefps') ?? num(s, 'camfps') ?? 0) } }
  }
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
  for (const k of ['ledfps', 'netfps', 'camfps', 'huefps', 'phonefps']) {
    const vs = recent.map((x) => num(x.s, k)).filter((v) => v != null)
    if (vs.length) out[k] = String(vs.reduce((a, b) => a + b, 0) / vs.length)
  }
  return out
}
