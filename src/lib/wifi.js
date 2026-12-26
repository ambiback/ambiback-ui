// Change of the Wi-Fi network of a controller (/getwifi, /setwifi of the firmware).

/** The device restarts, tries the new network for a minute and goes back if it fails. */
export const WIFI_WAIT_MS = 150000

/** Networks of a scan answer: strongest entry of each name first, without hidden ones. */
export function readScan(answer) {
  const best = new Map()
  for (const n of Object.values((answer && answer.networks) || {})) {
    if (!n || !n.SSID) continue
    const rssi = Number(n.RSSI) || -100
    if (!best.has(n.SSID) || best.get(n.SSID).rssi < rssi) best.set(n.SSID, { ssid: n.SSID, rssi, open: String(n.ENC) === '0' })
  }
  return [...best.values()].sort((a, b) => b.rssi - a.rssi)
}

/** What is wrong with the input: 'ssid', 'password' or null. Empty password: open or saved network. */
export function wifiInputError(ssid, password) {
  const bytes = (s) => new TextEncoder().encode(s).length
  if (!ssid || bytes(ssid) > 32) return 'ssid'
  if (!password) return null
  const n = bytes(password)
  if (n < 8 || n > 64 || (n === 64 && !/^[0-9a-f]+$/i.test(password))) return 'password'
  return null
}

/**
 * State of a change that was sent `elapsedMs` ago: 'wait', 'ok', 'failed' or 'lost'
 * (no answer for too long: the device probably has a new address).
 * `info` is the last answer of /getwifi or null. An answer from before the restart does not count.
 */
export function wifiProgress(info, elapsedMs) {
  if (info && Number(info.uptime) * 1000 < elapsedMs && (info.state === 'ok' || info.state === 'failed')) return info.state
  return elapsedMs > WIFI_WAIT_MS ? 'lost' : 'wait'
}
