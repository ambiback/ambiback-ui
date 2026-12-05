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
