import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createDeviceClient, DeviceError, normalizeBaseUrl } from '../api/device.js'
import { paramDef, PRESET_CUSTOM, PRESET_GROUPS } from '../params/schema.js'
import { deriveCaps } from './caps.js'
import { DeviceCtx } from './context.js'
import { afterPoll, setLocal, valueOf, writeFinished, writeStarted } from './overrides.js'
import { addRecent, getClaimKey, KEYS, otherDeviceUi, read as readKey, rememberName, resolveStartDevice, setClaimKey, write } from './storage.js'

const POLL_MS = 5000
const STATUS_EVERY = 2 // status on every 2nd poll
const BACKOFF_MS = [2000, 4000, 8000, 15000]
const SAVED_MS = 1500

/** Device keys are stored per device URL; the device itself (same origin) uses its origin. */
const keyId = (base) => base || (typeof location !== 'undefined' ? location.origin : '')

function startDevice() {
  if (typeof window === 'undefined') return null
  // A device's /ui opened with ?device=<another>: load that device's own /ui instead.
  const fromQuery = new URLSearchParams(window.location.search).get('device')
  const away = fromQuery ? otherDeviceUi(fromQuery) : null
  if (away) {
    window.location.replace(away)
    return null
  }
  return resolveStartDevice({
    search: window.location.search,
    stored: (() => {
      try {
        return localStorage.getItem(KEYS.base) || ''
      } catch {
        return ''
      }
    })(),
    hostname: window.location.hostname,
    protocol: window.location.protocol,
    loadedByDevice: Boolean(window.__AMBIBACK_SAME_ORIGIN__),
  })
}

/**
 * Holds the connection to one device: params, status, polling with
 * reconnect, and writes with local overrides.
 */
export default function DeviceProvider({ children }) {
  const [target, setTarget] = useState(startDevice)
  const [params, setParams] = useState(null)
  const [status, setStatus] = useState(null)
  const [conn, setConn] = useState(target ? 'connecting' : 'none')
  const [error, setError] = useState(null)
  const [overrides, setOverrides] = useState({})
  const [saveState, setSaveState] = useState({})
  // Pending request for the device key: { retry } after a 403 from a claimed
  // device; `error` ('wrong' or a message) and `checking` while a phone checks it.
  const [keyPrompt, setKeyPrompt] = useState(null)
  // Counts accepted keys, so pages that were refused load again.
  const [keyVersion, setKeyVersion] = useState(0)
  // A phone with a device key wants it on every request (caps.keyOnAll).
  const keyOnAllRef = useRef(false)
  // The user closed the key dialog: do not open it again for background reads.
  const keyDismissed = useRef(false)

  const base = target ? target.base : null
  const client = useMemo(() => {
    if (base == null) return null
    return createDeviceClient({
      baseUrl: base,
      getClaimKey: () => getClaimKey(keyId(base)),
      keyOnAll: () => keyOnAllRef.current,
      // Any refused request of such a phone asks for the key; the firmware
      // only asks after a refused change (see run).
      onClaimed: () => {
        if (keyOnAllRef.current && !keyDismissed.current) setKeyPrompt((p) => p || { retry: null })
      },
    })
  }, [base])

  // Guards against answers from a previous device.
  const clientRef = useRef(client)
  useEffect(() => {
    clientRef.current = client
    if (client) client.open()
    return () => client && client.close()
  }, [client])

  // Latest values for callbacks that must not change identity.
  const overridesRef = useRef(overrides)
  const paramsRef = useRef(params)
  useEffect(() => {
    overridesRef.current = overrides
    paramsRef.current = params
  }, [overrides, params])

  const pollTimer = useRef(null)
  const failures = useRef(0)
  const pollCount = useRef(0)
  const savedTimers = useRef({})

  const poll = useCallback(async () => {
    const c = clientRef.current
    if (!c) return
    clearTimeout(pollTimer.current)
    const startedAt = Date.now()
    const withStatus = pollCount.current % STATUS_EVERY === 0
    pollCount.current += 1
    try {
      const [p, s] = await Promise.all([c.getParams(), withStatus ? c.getStatus().catch(() => null) : Promise.resolve(undefined)])
      if (clientRef.current !== c) return
      // Set here, not in an effect: pages send their first requests as soon as the parameters arrive.
      keyOnAllRef.current = deriveCaps(p).keyOnAll
      setParams(p)
      if (s !== undefined && s !== null) setStatus(s)
      setOverrides((o) => afterPoll(o, startedAt))
      setConn('online')
      setError(null)
      failures.current = 0
      if (c.baseUrl) {
        addRecent(c.baseUrl)
        rememberName(c.baseUrl, p && p.devicename)
      }
    } catch (err) {
      if (clientRef.current !== c) return
      failures.current += 1
      setError(err instanceof DeviceError ? err : new DeviceError('network', String(err)))
      setConn((prev) => (prev === 'online' || prev === 'retrying' ? 'retrying' : 'offline'))
    }
    if (clientRef.current !== c) return
    const delay = failures.current
      ? BACKOFF_MS[Math.min(failures.current - 1, BACKOFF_MS.length - 1)]
      : (Number(readKey(KEYS.poll)) * 1000 || POLL_MS)
    pollTimer.current = setTimeout(() => {
      if (document.visibilityState === 'visible') poll()
    }, delay)
  }, [])

  // (Re)start when the device changes; reset everything from the old one.
  useEffect(() => {
    setParams(null)
    setStatus(null)
    setOverrides({})
    setSaveState({})
    setError(null)
    setKeyPrompt(null)
    keyOnAllRef.current = false
    keyDismissed.current = false
    setConn(client ? 'connecting' : 'none')
    failures.current = 0
    pollCount.current = 0
    if (client) poll()
    return () => clearTimeout(pollTimer.current)
  }, [client, poll])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && clientRef.current) poll()
      else clearTimeout(pollTimer.current)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [poll])

  const refreshSoon = useRef(null)
  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshSoon.current)
    refreshSoon.current = setTimeout(() => poll(), 400)
  }, [poll])

  /** Runs one write for `key` with optimistic value and per-key save state. */
  const run = useCallback(async (key, value, send, extra = {}) => {
    const c = clientRef.current
    if (!c) return false
    const all = { ...extra, [key]: value }
    const finish = (ok) => setOverrides((o) => {
      let n = o
      for (const k of Object.keys(all)) n = writeFinished(n, k, Date.now(), ok)
      return n
    })
    setOverrides((o) => {
      let n = o
      for (const [k, v] of Object.entries(all)) n = writeStarted(setLocal(n, k, v, Date.now()), k)
      return n
    })
    clearTimeout(savedTimers.current[key])
    setSaveState((s) => ({ ...s, [key]: { state: 'saving' } }))
    try {
      await send(c)
      if (clientRef.current !== c) return false
      finish(true)
      setSaveState((s) => ({ ...s, [key]: { state: 'saved' } }))
      savedTimers.current[key] = setTimeout(() => {
        setSaveState((s) => {
          if (!s[key] || s[key].state !== 'saved') return s
          const next = { ...s }
          delete next[key]
          return next
        })
      }, SAVED_MS)
      scheduleRefresh()
      return true
    } catch (err) {
      if (clientRef.current !== c) return false
      finish(false)
      const retry = () => run(key, value, send, extra)
      if (err.kind === 'claimed') {
        keyDismissed.current = false
        setKeyPrompt({ retry })
      }
      setSaveState((s) => ({ ...s, [key]: { state: 'error', message: err.message, retry } }))
      scheduleRefresh()
      return false
    }
  }, [scheduleRefresh])

  const api = useMemo(() => ({
    setParam: (def, value) => {
      const send = (c) => (def.via === 'preset' ? c.setPreset(def.write, value) : c.setParam(def.write, value))
      // Scaled values (e.g. 15 % sent, 0.15 reported) keep the reported form locally.
      const local = def.scale ? Number(value) / def.scale : value
      const group = def.preset
      if (!group || String(valueOf(overridesRef.current, paramsRef.current, group)) === String(PRESET_CUSTOM)) {
        return run(def.key, local, send)
      }
      // Switch the preset to custom, keep the group's other current values, then write.
      const keep = PRESET_GROUPS[group]
        .filter((k) => k !== def.key)
        .map((k) => [paramDef(k), valueOf(overridesRef.current, paramsRef.current, k)])
        .filter(([d, v]) => d && v != null && v !== '')
        .map(([d, v]) => [d, d.scale ? Math.round(Number(v) * d.scale) : v])
      return run(def.key, local, async (c) => {
        await c.setPreset(paramDef(group).write, PRESET_CUSTOM)
        for (const [d, v] of keep) await c.setParam(d.write, v)
        await send(c)
      }, { [group]: String(PRESET_CUSTOM) })
    },
    setMode: (mode) => run('ledmode', String(mode), (c) => c.setMode(mode)),
    /** Solid colour: scene 0, then the colour (setcolor also switches to Ambient). */
    setColor: (hex) => run('ambientpreset', '0', async (c) => {
      await c.setParam('setambientpreset', 0)
      await c.setColor(hex)
    }, { ledmode: '2' }),
    /** Applies a RESETS list: [['preset' | 'param', key, value], ...]. */
    reset: (id, list) => run(`reset:${id}`, '1', async (c) => {
      for (const [kind, key, v] of list) {
        const d = paramDef(key)
        if (kind === 'preset') await c.setPreset(d.write, v)
        else await c.setParam(d.write, v)
      }
    }),
    /** Camera corner i (0-3 = TL, TR, BL, BR) in % of the picture. */
    setCorner: (i, x, y) => run(`corner${i}`, `${x},${y}`, (c) => c.setCameraPoint(i + 1, x, y)),
    /** The current device client, for reads that are not parameters (picture, detection, discovery). */
    client: () => clientRef.current,
    setScene: (value, switchMode) => run('ambientpreset', String(value), async (c) => {
      if (switchMode) await c.setMode(2)
      await c.setParam('setambientpreset', value)
    }, switchMode ? { ledmode: '2' } : {}),
  }), [run])

  const connect = useCallback((address) => {
    const n = normalizeBaseUrl(address)
    if (!n) return
    write(KEYS.base, n)
    const away = otherDeviceUi(n)
    if (away) {
      window.location.assign(away)
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.set('device', n.replace(/^https?:\/\//, ''))
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    setTarget({ base: n, sameOrigin: false })
  }, [])

  // The relay target decides whether a camera has a TV page: follow the
  // user's choice before the next poll confirms it.
  const relayTo = valueOf(overrides, params, 'ambibackrelayto')
  const caps = useMemo(() => deriveCaps(params, relayTo), [params, relayTo])
  const value = useCallback((key) => {
    const v = valueOf(overrides, params, key)
    return v === undefined && status ? status[key] : v
  }, [overrides, params, status])

  /**
   * Saves the device key for this device only and repeats the refused change.
   * A phone checks the key first (/checkkey): a wrong one is not stored and
   * the dialog stays open with a message. An empty key closes the dialog.
   */
  const submitKey = useCallback(async (keyIn) => {
    const key = String(keyIn || '').trim()
    const p = keyPrompt
    const c = clientRef.current
    if (!key) {
      // The firmware flow removes a stored key here, as before.
      if (!keyOnAllRef.current && base != null) setClaimKey(keyId(base), '')
      keyDismissed.current = true
      setKeyPrompt(null)
      return
    }
    if (keyOnAllRef.current && c) {
      setKeyPrompt({ ...p, checking: true, error: null })
      let ok = false
      let message = 'wrong'
      try {
        ok = await c.checkKey(key)
      } catch (err) {
        message = err.message
      }
      if (clientRef.current !== c) return
      if (!ok) {
        setKeyPrompt({ ...p, checking: false, error: message })
        return
      }
    }
    if (base != null) setClaimKey(keyId(base), key)
    keyDismissed.current = false
    setKeyPrompt(null)
    setKeyVersion((n) => n + 1)
    if (p && p.retry) p.retry()
    else if (keyOnAllRef.current) poll()
  }, [base, keyPrompt, poll])

  /** Opens the key dialog on request, e.g. from a page whose reads were refused. */
  const askKey = useCallback((retry = null) => {
    keyDismissed.current = false
    setKeyPrompt({ retry })
  }, [])

  /** The phone's device key was changed from here: remember the new one ('' forgets it) and read again. */
  const deviceKeyChanged = useCallback((key) => {
    setClaimKey(keyId(base), key)
    // At once, not only after the next read of the parameters: requests already
    // on their way would be refused and open the key dialog
    keyOnAllRef.current = Boolean(key)
    keyDismissed.current = false
    setKeyVersion((n) => n + 1)
    poll()
  }, [base, poll])

  const ctx = useMemo(() => ({
    target, base, conn, error, params, status, caps, value, saveState, api, connect, refresh: poll, keyPrompt, submitKey, askKey, keyVersion, deviceKeyChanged,
    /** Runs any device call with save feedback under key, e.g. reboot. */
    action: (key, send) => run(key, '1', send),
  }), [target, base, conn, error, params, status, caps, value, saveState, api, connect, poll, keyPrompt, submitKey, askKey, keyVersion, deviceKeyChanged, run])

  return <DeviceCtx.Provider value={ctx}>{children}</DeviceCtx.Provider>
}
