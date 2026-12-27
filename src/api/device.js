// API layer for one AmbiBack device.
// - Answers with "ERROR" (or "invalid value") are errors even with HTTP 200.
// - At most `maxConcurrent` requests run at once; the rest wait in a queue.
// - Every request has a timeout.
// - Writes to the same parameter that have not started yet are merged: only
//   the newest value is sent, and every caller gets the same result.
// - The device key goes on protected parameters and actions. A phone with a
//   key (`keyOnAll`) gets it on every request, the camera picture included.

export const PROTECTED_PARAMS = new Set([
  'setdeviceappass',
  'setdeviceapssid',
  'setwifiapenable',
  'setprovisioningenable',
  'setprovisioningtimeout',
  'setrelaytarget',
  'setrelaytodirect',
  'setrelaywifidirect',
  'setrelaymode',
  'setdebugsyslogserver',
  'setdebugsyslogport',
  'setdebugsyslog',
  'setdebugserial',
  'setdebugultra',
  'setwififail',
  'sethuebridgeip',
  'sethuebridgeuser',
  'sethuebridgeclientkey',
])

export class DeviceError extends Error {
  /** kind: 'device' (device said ERROR), 'claimed' (device key needed), 'http', 'timeout', 'network', 'blocked', 'aborted' */
  constructor(kind, message) {
    super(message)
    this.name = 'DeviceError'
    this.kind = kind
  }
}

const ERROR_TEXT = /\bERROR\b|invalid value/i

/** True when a device answer text reports a failure. */
export function isErrorText(text) {
  return typeof text === 'string' && ERROR_TEXT.test(text)
}

/** Cleans a device error text for display, e.g. 'console.log("ERROR, x")' -> 'ERROR, x'. */
export function cleanErrorText(text) {
  const s = String(text || '').trim()
  const m = s.match(/console\.log\("(.*)"\);?/)
  const inner = m ? m[1] : s
  const idx = inner.indexOf(': ')
  return (inner.startsWith('/') && idx > 0 ? inner.slice(idx + 2) : inner).trim()
}

export function normalizeBaseUrl(value) {
  if (!value) return ''
  const trimmed = String(value).trim()
  if (!trimmed) return ''
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  return withProto.replace(/\/+$/, '')
}

/** Host part of a base URL, e.g. 'http://192.168.1.5' -> '192.168.1.5'. */
export function hostOf(baseUrl) {
  return String(baseUrl || '').replace(/^https?:\/\//i, '').split('/')[0]
}

/**
 * @param {object} opts
 * @param {string} opts.baseUrl  '' means same origin
 * @param {Function} [opts.fetch]
 * @param {number} [opts.timeoutMs]
 * @param {number} [opts.maxConcurrent]
 * @param {() => string} [opts.getClaimKey]
 * @param {() => boolean} [opts.keyOnAll]  true: the device wants its key on every request (a phone with a key)
 * @param {() => void} [opts.onClaimed]  called when the device refuses a request for want of the right key
 * @param {string} [opts.pageProtocol]  location.protocol of the page, for mixed content detection
 */
export function createDeviceClient({
  baseUrl = '',
  fetch: fetchImpl = (...args) => globalThis.fetch(...args),
  timeoutMs = 6000,
  maxConcurrent = 2,
  getClaimKey = () => '',
  keyOnAll = () => false,
  onClaimed = null,
  pageProtocol = typeof location !== 'undefined' ? location.protocol : 'http:',
} = {}) {
  let running = 0
  const queue = []
  const pendingWrites = new Map()
  let closed = false

  const blockedByPage = pageProtocol === 'https:' && /^http:/i.test(baseUrl)

  function url(path) {
    return baseUrl ? `${baseUrl}${path}` : path
  }

  function pump() {
    while (running < maxConcurrent && queue.length) {
      const job = queue.shift()
      running += 1
      job.start().finally(() => {
        running -= 1
        pump()
      })
    }
  }

  function schedule(start) {
    return new Promise((resolve, reject) => {
      queue.push({
        start: () => start().then(resolve, reject),
      })
      pump()
    })
  }

  function withClaimKey(path) {
    const key = getClaimKey()
    if (!key || /[?&]claimkey=/.test(path)) return path
    return `${path}${path.includes('?') ? '&' : '?'}claimkey=${encodeURIComponent(key)}`
  }

  /** The path as this device wants it: with the key when it wants it everywhere. */
  const keyed = (path) => (keyOnAll() ? withClaimKey(path) : path)

  /** `quiet`: a refusal is the answer the caller asked for (checkKey), not news for onClaimed. */
  async function rawRequest(pathIn, as, quiet = false, { form = null, timeout = timeoutMs } = {}) {
    if (closed) throw new DeviceError('aborted', 'Connection closed')
    const path = keyed(pathIn)
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      if (ctrl) ctrl.abort()
    }, timeout)
    let res
    try {
      res = await fetchImpl(url(path), {
        mode: 'cors',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined,
        ...(form ? { method: 'POST', body: new URLSearchParams(form) } : {}),
      })
    } catch (err) {
      if (timedOut) throw new DeviceError('timeout', 'The device did not answer in time')
      if (blockedByPage) throw new DeviceError('blocked', 'The browser blocked the connection to the device')
      throw new DeviceError('network', (err && err.message) || 'Network error')
    } finally {
      clearTimeout(timer)
    }
    if (!res.ok) {
      if (res.status === 403) {
        let body = ''
        try {
          body = await res.text()
        } catch {
          // no body
        }
        if (/device_claimed|key/i.test(body)) {
          if (onClaimed && !quiet) onClaimed()
          throw new DeviceError('claimed', 'Device key required')
        }
      }
      throw new DeviceError('http', `HTTP ${res.status}`)
    }
    if (as === 'json') {
      try {
        return await res.json()
      } catch {
        throw new DeviceError('device', 'The device sent an invalid answer')
      }
    }
    const text = await res.text()
    if (as === 'jsonOrError') {
      // JSON on success, a text with ERROR for invalid values (the phone's lamp calls).
      try {
        return JSON.parse(text)
      } catch {
        throw new DeviceError('device', isErrorText(text) ? cleanErrorText(text) : 'The device sent an invalid answer')
      }
    }
    if (isErrorText(text)) throw new DeviceError('device', cleanErrorText(text))
    return text
  }

  const request = (path, as = 'text') => schedule(() => rawRequest(path, as))

  /** Merged write: newest value wins while the request has not started. */
  function mergedWrite(key, buildPath, value, as = 'text') {
    const pending = pendingWrites.get(key)
    if (pending && !pending.started) {
      pending.value = value
      return pending.promise
    }
    const entry = { value, started: false, promise: null }
    entry.promise = schedule(() => {
      entry.started = true
      if (pendingWrites.get(key) === entry) pendingWrites.delete(key)
      return rawRequest(buildPath(entry.value), as)
    })
    pendingWrites.set(key, entry)
    return entry.promise
  }

  const enc = encodeURIComponent
  /** JSON of a path that older devices do not have: null on 404. */
  const optionalJson = (path) =>
    schedule(async () => {
      try {
        return await rawRequest(path, 'json')
      } catch (err) {
        if (err.kind === 'http' && /404/.test(err.message)) return null
        throw err
      }
    })

  return {
    baseUrl,
    getParams: () => request('/getparamatersasjson', 'json'),
    getStatus: () => request('/getstatusasjson', 'json'),
    setParam: (param, value) =>
      mergedWrite(`p:${param}`, (v) => {
        const path = `/setparam?param=${enc(param)}&value=${enc(v)}`
        return PROTECTED_PARAMS.has(param) ? withClaimKey(path) : path
      }, value),
    setPreset: (param, value) =>
      mergedWrite(`r:${param}`, (v) => `/setpreset?param=${enc(param)}&value=${enc(v)}`, value),
    setMode: (mode) => mergedWrite('mode', (v) => `/setcolormode?mode=${enc(v)}`, mode),
    /** hex: 'RRGGBB'. The firmware expects WWRRGGBB; the old UI sends FF for W. */
    setColor: (hex) => mergedWrite('color', (v) => `/setcolor?color=FF${enc(v.replace('#', '').toUpperCase())}`, hex),
    /** URL of a fresh camera picture. */
    camUrl: (stamp = Date.now()) => url(keyed(`/cam.jpg?ts=${stamp}`)),
    /** URL of the live camera video (caps.camVideo, caps.camVideoChoice). */
    camVideoUrl: () => url(keyed('/cam.mjpeg')),
    /** point 1-4 (TL, TR, BL, BR), left/top in % */
    setCameraPoint: (point, left, top) =>
      mergedWrite(`cp:${point}`, (v) => `/setcamerapoint?point=${point}&left=${enc(v[0])}&top=${enc(v[1])}`, [left, top]),
    /**
     * TV corner detection. Resolves { state, message }, or null when the firmware has no /camdetect.
     * `content` 'moving' asks a phone to find the TV by the film it shows.
     */
    camDetect: (start = false, content = '') =>
      schedule(async () => {
        try {
          return await rawRequest(start ? `/camdetect?start=1${content ? `&content=${enc(content)}` : ''}` : '/camdetect', 'json')
        } catch (err) {
          if (err.kind === 'http' && /404/.test(err.message)) return null
          throw err
        }
      }),
    /** Other AmbiBack devices this device knows (UDP discovery). */
    discover: () => request('/discover', 'json').then((list) => (Array.isArray(list) ? list : [])),
    // Device actions (claimkey added when stored)
    reboot: () => request(withClaimKey('/reboot?forreal=1')),
    startWps: () => request(withClaimKey('/startwps?forreal=1')),
    firmwareIndex: () => request('/getfirmwareindex', 'json'),
    autoUpdate: (version) => request(withClaimKey(`/autoupdate?version=${enc(version)}`), 'json'),
    updateStatus: () => request('/updatestatus', 'json'),
    updatePageUrl: () => url('/update'),
    /** The firmware answers when the scan is through, after up to 15 s. */
    scanNetworks: () => schedule(() => rawRequest('/getscannetworksasjson', 'json', false, { timeout: Math.max(timeoutMs, 17000) })),
    /** { ssid, main, backup, onbackup, state: ''|trying|ok|failed, new, reason, uptime } */
    getWifi: () => request('/getwifi', 'json'),
    /** Try another network. In the body, so the password is in no address. password null: the device takes its saved one. */
    setWifi: (ssid, password) =>
      schedule(async () => {
        const answer = await rawRequest(withClaimKey('/setwifi'), 'json', false, { form: password == null ? { ssid } : { ssid, password } })
        if (!answer.success) throw new DeviceError('device', answer.error)
        return answer
      }),
    // Hue
    refreshHue: () => request('/refresh_hue_devices'),
    hueLightSettings: (id) => request(`/controllersettings_hue.js?id=${enc(id)}`),
    setHueLight: (param, id, value, zone) =>
      mergedWrite(`hue:${param}:${id}:${zone ?? ''}`, (v) => `/setparam?param=${enc(param)}&id=${enc(id)}&value=${enc(v)}${zone !== undefined ? `&zone=${enc(zone)}` : ''}`, value),
    // Govee lights the controller drives itself. All answer like getGovee.
    // Search, adding, removing and the Govee account need the device key once the device is claimed.
    /** { lights, search: 0..2, found, cloud: { key, state: 0..3, error, devices } } */
    getGovee: () => request('/getgoveelights', 'jsonOrError'),
    searchGovee: () => request(withClaimKey('/goveesearch'), 'jsonOrError'),
    addGovee: (ip) => request(withClaimKey(`/addgoveelight?ip=${enc(ip)}`), 'jsonOrError'),
    /** Some of enabled, mode, brightness, top, right, bottom, left, direction, barsegments, barsswapped, leftflip, rightflip, name. Writes of the same fields merge while waiting. */
    setGovee: (slot, values) => {
      const keys = Object.keys(values).sort()
      return mergedWrite(`gv:${slot}:${keys.join(',')}`, (v) => `/setgoveelight?slot=${enc(slot)}${keys.map((k) => `&${k}=${enc(v[k])}`).join('')}`, values, 'jsonOrError')
    },
    /** Two bars: shows for 15 s which one is where. */
    testGovee: (slot) => request(`/testgoveelight?slot=${enc(slot)}`, 'jsonOrError'),
    deleteGovee: (slot) => request(withClaimKey(`/deletegoveelight?slot=${enc(slot)}`), 'jsonOrError'),
    /** API key of the Govee account, '' removes it. The device never gives it out again. */
    setGoveeKey: (key) => request(withClaimKey(`/setgoveekey?key=${enc(key)}`), 'jsonOrError'),
    /** Asks the Govee account again for names and segments. */
    askGoveeCloud: () => request(withClaimKey('/goveecloud'), 'jsonOrError'),
    // Phone (app "AmbiBack Cam"): device key and lamps. Ids and keys contain ':', '|' and '/'.
    /** True when `key` is the device key (or the device has none), false when it is refused. */
    checkKey: (key) =>
      schedule(async () => {
        try {
          await rawRequest(`/checkkey?claimkey=${enc(key)}`, 'text', true)
          return true
        } catch (err) {
          if (err.kind === 'claimed' || (err.kind === 'http' && /403/.test(err.message))) return false
          throw err
        }
      }),
    /** Phone: { license: purchased|trial|limited, trialdays, keynumber, devicecode, shop }. */
    getLicense: () => request('/getlicense', 'json'),
    /** Phone: checks a licence key; the answer of getLicense plus result (valid|otherdevice|notakey) and keydevice. */
    setLicenseKey: (key) => request(`/setlicensekey?key=${enc(key)}`, 'jsonOrError'),
    /** Phone: sets its device key ('' removes it); needs the current one, which a phone with a key gets anyway. */
    setDeviceKey: (key) => request(`/setdevicekey?newkey=${enc(key)}`, 'jsonOrError'),
    /** { receivers: [...], search: { state, found }, add: { state, message } }; the calls below answer the same. */
    getReceivers: () => request('/getreceivers', 'jsonOrError'),
    /** The last minutes of a phone's live values (app 0.9), or null when the phone has none. */
    getLiveHistory: () => optionalJson('/getlivehistory'),
    /** The colour of every sector of a phone's picture (app 0.9), or null when the phone has none. */
    getSectorColors: () => optionalJson('/getsectorcolors'),
    setReceiver: (id, enabled) => request(`/setreceiver?id=${enc(id)}&enabled=${enabled ? 1 : 0}`, 'jsonOrError'),
    /**
     * Layout, one colour and brightness of a phone's lamp (app 0.9):
     * values { horizontal, vertical, direction, single, brightness }, each
     * optional. Writes of the same fields merge while waiting; answers with the list.
     */
    setReceiverValues: (id, values) => {
      const keys = Object.keys(values).sort()
      return mergedWrite(`rcv:${id}:${keys.join(',')}`, (v) => `/setreceiver?id=${enc(id)}${keys.map((k) => `&${k}=${enc(v[k])}`).join('')}`, values, 'jsonOrError')
    },
    deleteReceiver: (id) => request(`/deletereceiver?id=${enc(id)}`, 'jsonOrError'),
    searchReceivers: () => request('/searchreceivers', 'jsonOrError'),
    /** A found entry by its `key`, or a lamp by `kind` and IPv4 address `ip`. */
    addReceiver: ({ key, kind, ip }) =>
      request(key != null ? `/addreceiver?key=${enc(key)}` : `/addreceiver?kind=${enc(kind)}&ip=${enc(ip)}`, 'jsonOrError'),
    /** Lamps of a Hue area of the phone with their settings; `reload` reads them from the bridge again. */
    getLamps: (id, reload = false) => request(`/getlamps?id=${enc(id)}${reload ? '&reload=1' : ''}`, 'jsonOrError'),
    /** Sets some of zones (bit mask), brightness (0-255), red, green, blue (1-200) of lamp `part`. */
    setLamp: (id, part, values) =>
      request(`/setlamp?id=${enc(id)}&part=${enc(part)}${Object.entries(values).map(([k, v]) => `&${k}=${enc(v)}`).join('')}`, 'jsonOrError'),
    /** Lowest brightness (minbrightness, percent), delay (ms) and own smoothing (-1 = the one of all lamps) of all lamps of the area. */
    setLampTiming: (id, values) => request(`/setlamps?id=${enc(id)}${Object.entries(values).map(([k, v]) => `&${k}=${enc(v)}`).join('')}`, 'jsonOrError'),
    blinkLamp: (id, part) => request(`/blinklamp?id=${enc(id)}&part=${enc(part)}`, 'jsonOrError'),
    /** Phone: black level from a black picture. Resolves { state 0..4, level }, or null when the app has no such call. */
    blackMeasure: (start = false) =>
      schedule(async () => {
        try {
          return await rawRequest(start ? '/blackmeasure?start=1' : '/blackmeasure', 'json')
        } catch (err) {
          if (err.kind === 'http' && /404/.test(err.message)) return null
          throw err
        }
      }),
    /** Phone: the lamps of its own Hue area on a bridge, { bridge, area, lights: [{ id, name, on }] }. */
    getHueLights: (bridge) => request(`/gethuelights?bridge=${enc(bridge)}`, 'jsonOrError'),
    setHueLights: (bridge, lights) => request(`/sethuelights?bridge=${enc(bridge)}&lights=${lights.map(enc).join(',')}`, 'jsonOrError'),
    // DreamScreen
    refreshDreamscreen: () => request('/refresh_dreamscreen_devices'),
    addDreamscreenToNetwork: (ssid) => request(`/dreamscreenaddtonetwork?value=${enc(ssid)}`),
    close() {
      closed = true
      queue.length = 0
    },
    /** Undoes close(); React StrictMode runs effect cleanups once before the real mount. */
    open() {
      closed = false
    },
  }
}
