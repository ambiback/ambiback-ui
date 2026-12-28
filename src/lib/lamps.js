// The lamps of a phone (app "AmbiBack Cam"): /getreceivers and its states.
// No React here, so it is testable.

/** Lamp kinds the phone knows. */
export const LAMP_KINDS = ['ambiback', 'hue', 'wled', 'govee', 'lifx', 'nanoleaf']
/** Kinds that can be added by address; Hue and LIFX are only found by the search. */
export const MANUAL_KINDS = ['ambiback', 'wled', 'govee', 'nanoleaf']

export const SEARCH = { IDLE: 0, RUNNING: 1, DONE: 2 }
export const ADD = { IDLE: 0, WORKING: 1, ADDED: 2, FAILED: 3, BUTTON: 4 }

/** Ask every second while a search or an add runs, otherwise every 5 s. */
export const LAMPS_FAST_MS = 1000
export const LAMPS_SLOW_MS = 5000

const state = (o) => Number(o && o.state) || 0

/** True while the phone searches, adds a lamp or waits for a button on it. */
export function lampsBusy(data) {
  if (!data) return false
  const add = state(data.add)
  return state(data.search) === SEARCH.RUNNING || add === ADD.WORKING || add === ADD.BUTTON
}

/** The answer in a fixed shape, whatever is missing in it. */
export function readLamps(data) {
  const d = data && typeof data === 'object' ? data : {}
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
  return {
    receivers: list(d.receivers),
    search: { state: state(d.search), found: list(d.search && d.search.found) },
    add: { state: state(d.add), message: String((d.add && d.add.message) || '') },
  }
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/

export function isIPv4(text) {
  return IPV4.test(String(text || '').trim())
}

/** A text of the language file, or `fallback` when the key has none (unknown kind, state or message). */
export function known(t, key, fallback) {
  const s = t(key)
  return s === key ? fallback : s
}

// Settings of the lamps of one Hue area on a phone: /getlamps and the calls after it.

/** Reading the lamps from the bridge: 1 still reading, 2 read, 3 failed. */
export const LAMP_LIST = { READING: 1, READ: 2, FAILED: 3 }

/**
 * The 16 zones of the phone around the drawn TV. Numbered like its colour
 * sectors: top 0-4 left to right, right 5-7 and left 13-15 top to bottom,
 * bottom 8-12 left to right.
 */
export const PHONE_ZONES = { top: [0, 1, 2, 3, 4], left: [13, 14, 15], right: [5, 6, 7], bottom: [8, 9, 10, 11, 12] }

const int = (v, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : fallback
}

/** The answer of /getlamps in a fixed shape, whatever is missing in it. */
export function readLampSettings(data) {
  const d = data && typeof data === 'object' ? data : {}
  const lamps = Array.isArray(d.lamps) ? d.lamps.filter((x) => x && typeof x === 'object') : []
  return {
    state: int(d.state, 0),
    zones: int(d.zones, 16),
    // The lamps are the panels of a Nanoleaf, read from it
    panels: int(d.panels, 0) === 1,
    // 0: the lamp has no brightness of its own here (an AmbiBack device sets it itself)
    lampBrightness: int(d.lampbrightness, 1),
    minBrightness: int(d.minbrightness, 0),
    minBrightnessMax: int(d.minbrightnessmax, 50),
    delay: int(d.delay, 0),
    delayMax: int(d.delaymax, 1000),
    // Own smoothing 0..max, -1 = the one of all lamps; null: the phone cannot do it
    smoothing: d.smoothing === undefined || d.smoothing === null ? null : int(d.smoothing, -1),
    smoothingMax: int(d.smoothingmax, 100),
    lamps: lamps.map((l) => ({
      part: int(l.part, 0),
      name: String(l.name || ''),
      zones: int(l.zones, 0),
      brightness: int(l.brightness, 255),
      red: int(l.red, 100),
      green: int(l.green, 100),
      blue: int(l.blue, 100),
    })),
  }
}

/** Bit mask -> one boolean per zone. */
export function zonesFromMask(mask, count = 16) {
  return Array.from({ length: count }, (_, z) => ((mask >>> z) & 1) === 1)
}

/** `mask` with zone `z` switched. */
export function toggleZone(mask, z) {
  return (mask ^ (1 << z)) >>> 0
}

/** 0-255 of the phone as percent, and back. */
export const brightnessPercent = (v) => Math.round((v * 100) / 255)
export const brightnessValue = (percent) => Math.round((percent * 255) / 100)

/**
 * What the phone lets you set up for one lamp (newer app versions): its
 * layout around the TV, one colour for the whole lamp, the brightness of an
 * AmbiBack device. Keys the phone does not send stay null; `any` is false for
 * an older app, which then shows nothing new.
 */
export function readSetup(r) {
  const has = (k) => r && Object.prototype.hasOwnProperty.call(r, k)
  const l = has('layout') && r.layout && typeof r.layout === 'object' ? r.layout : null
  const layout = l && {
    horizontal: int(l.horizontal, 1),
    vertical: int(l.vertical, 1),
    direction: int(l.direction, 1),
    minHorizontal: Math.max(1, int(l.minhorizontal, 1)),
    maxHorizontal: Math.max(1, int(l.maxhorizontal, 120)),
    minVertical: Math.max(1, int(l.minvertical, 1)),
    maxVertical: Math.max(1, int(l.maxvertical, 60)),
  }
  const single = has('single') ? String(r.single) === '1' : null
  // Govee: two light bars on the left and right edge (H6056), with their settings while on
  const twoBars = has('twobars') ? String(r.twobars) === '1' : null
  const b = has('bars') && r.bars && typeof r.bars === 'object' ? r.bars : null
  const bars = b && {
    segments: int(b.segments, 6),
    minSegments: Math.max(1, int(b.minsegments, 1)),
    maxSegments: Math.max(1, int(b.maxsegments, 30)),
    barsswapped: int(b.barsswapped, 0),
    leftflip: int(b.leftflip, 0),
    rightflip: int(b.rightflip, 0),
  }
  const brightness = has('brightness') ? int(r.brightness, null) : null
  const count = has('count') ? Math.max(0, int(r.count, 0)) : 0
  const tunes = has('tunes') ? String(r.tunes) === '1' : null
  // The LEDs (WLED, AmbiBack) or sections (Govee, LIFX) the layout gives the lamp
  const set = layout ? 2 * (layout.horizontal + layout.vertical) : 0
  return {
    layout,
    single,
    twoBars,
    bars,
    brightness,
    count,
    tunes,
    leds: r && (r.kind === 'wled' || r.kind === 'ambiback'),
    // Hint like the app: what is set differs from what the lamp reported
    differs: layout && single !== true && count > 0 && set !== count ? { set, count } : null,
    any: Boolean(layout) || single !== null || twoBars !== null || brightness !== null,
  }
}
