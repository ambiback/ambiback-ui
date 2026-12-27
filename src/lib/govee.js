// Govee lights a controller drives itself: /getgoveelights and its states.
// No React here, so it is testable.

/** Search: 0 none yet, 1 running, 2 done. Query of the Govee account: 3 failed. */
export const GOVEE_SEARCH = { IDLE: 0, RUNNING: 1, DONE: 2 }
export const GOVEE_CLOUD = { IDLE: 0, RUNNING: 1, DONE: 2, FAILED: 3 }

/** One colour per segment, one colour for the whole light, or two light bars that are one device (H6056). */
export const GOVEE_MODE = { SEGMENTS: 0, SINGLE: 1, BARS: 2 }
export const GOVEE_MAX_BAR_SEGMENTS = 30

export const GOVEE_SIDES = ['top', 'right', 'bottom', 'left']

/** Ambient scenes that flicker (40, 10 and 34 Hz): the firmware does not send them to Govee. */
export const GOVEE_FLICKER_SCENES = [12, 13, 14]

const int = (v, fallback) => {
  const n = Number(v)
  return v !== '' && v != null && Number.isFinite(n) ? Math.round(n) : fallback
}
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
const text = (v) => String(v ?? '')

/** The answer in a fixed shape, whatever is missing in it. */
export function readGovee(data) {
  const d = data && typeof data === 'object' ? data : {}
  const cloud = d.cloud && typeof d.cloud === 'object' ? d.cloud : null
  return {
    lights: list(d.lights).map((l) => ({
      slot: int(l.slot, 0),
      ip: text(l.ip),
      id: text(l.id),
      sku: text(l.sku),
      name: text(l.name),
      enabled: int(l.enabled, 0) === 1,
      mode: int(l.mode, GOVEE_MODE.SEGMENTS),
      brightness: int(l.brightness, 100),
      sides: Object.fromEntries(GOVEE_SIDES.map((s) => [s, Math.max(0, int(l[s], 0))])),
      direction: int(l.direction, 7),
      // null: firmware without two bars
      bars: l.barsegments == null ? null : {
        barsegments: int(l.barsegments, 6),
        barsswapped: int(l.barsswapped, 0),
        leftflip: int(l.leftflip, 0),
        rightflip: int(l.rightflip, 0),
      },
      state: text(l.state) || 'off',
      answered: int(l.answered, 0) === 1,
      fps: int(l.fps, 0),
    })),
    search: int(d.search, 0),
    found: list(d.found).map((f) => ({ ip: text(f.ip), id: text(f.id), sku: text(f.sku), slot: int(f.slot, -1) })),
    // null: firmware without the query of the Govee account
    cloud: cloud && {
      key: int(cloud.key, 0) === 1,
      state: int(cloud.state, 0),
      error: text(cloud.error),
      devices: list(cloud.devices).map((c) => ({ id: text(c.id), sku: text(c.sku), name: text(c.name), segments: int(c.segments, 0) })),
    },
  }
}

/** True while the controller searches or asks the Govee account. */
export function goveeBusy(g) {
  return g.search === GOVEE_SEARCH.RUNNING || Boolean(g.cloud && g.cloud.state === GOVEE_CLOUD.RUNNING)
}

const plainId = (id) => text(id).toLowerCase().replace(/[:-]/g, '')

/** The same light: ids are compared without separators and case. An empty id is never the same. */
export function sameGoveeId(a, b) {
  const x = plainId(a)
  return x !== '' && x === plainId(b)
}

export function segmentCount(sides) {
  return GOVEE_SIDES.reduce((n, s) => n + (Number(sides[s]) || 0), 0)
}

/** What the Govee account knows about a light, or null. */
export function cloudDevice(g, id) {
  return (g.cloud && g.cloud.devices.find((c) => sameGoveeId(c.id, id))) || null
}

/** Name to show: the user's, else the one of the Govee account, else model and address. */
export function goveeName(light, g) {
  if (light.name) return light.name
  const c = cloudDevice(g, light.id)
  return (c && c.name) || [light.sku ? `Govee ${light.sku}` : 'Govee', light.sku ? '' : light.ip].filter(Boolean).join(' ')
}

/** Lights of the Govee account that neither answered the search nor are in use: LAN Control is probably off. */
export function cloudMissing(g) {
  if (!g.cloud || g.search !== GOVEE_SEARCH.DONE) return []
  return g.cloud.devices.filter((c) => ![...g.lights, ...g.found].some((l) => sameGoveeId(l.id, c.id)))
}

/** Segments spread over the four sides of a 16:9 TV, like goveeSuggestLayout of the firmware. */
export function suggestSides(segments) {
  const side = Math.floor((segments * 3) / 16)
  const rest = segments - 2 * side
  return { top: rest - Math.floor(rest / 2), right: side, bottom: Math.floor(rest / 2), left: side }
}

/**
 * What to say about a light: 'off' (switched off), 'waiting' (switched on, but
 * the controller sends no colours now), 'starting', 'running', 'silent'
 * (colours are sent, but the light never answered) or 'stopping'.
 */
export function goveeState(light) {
  if (light.state === 'running') return light.answered ? 'running' : 'silent'
  if (light.state === 'starting' || light.state === 'stopping') return light.state
  return light.enabled ? 'waiting' : 'off'
}
