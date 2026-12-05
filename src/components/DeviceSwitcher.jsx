import { useEffect, useRef, useState } from 'react'
import { createDeviceClient, hostOf, normalizeBaseUrl } from '../api/device.js'
import { useDevice, usePrefs } from '../state/context.js'
import { getNames, getRecent, otherDeviceUi } from '../state/storage.js'
import ConnectForm from './ConnectForm.jsx'

const PROBE_MS = 2500
const SCAN_BATCH = 16
const SCAN_MS = 1500

/** Status of one address, or null. */
async function probe(base, timeoutMs = PROBE_MS) {
  try {
    const c = createDeviceClient({ baseUrl: base, timeoutMs, maxConcurrent: 1 })
    return await c.getStatus()
  } catch {
    return null
  }
}

/** Finds AmbiBacks in a /24 network by asking every address for its status. */
async function scanSubnet(prefix, isCancelled, onFound) {
  for (let from = 1; from <= 254; from += SCAN_BATCH) {
    if (isCancelled()) return
    const batch = []
    for (let i = from; i < Math.min(from + SCAN_BATCH, 255); i++) {
      const base = `http://${prefix}.${i}`
      batch.push(probe(base, SCAN_MS).then((s) => { if (s && !isCancelled()) onFound(base, s) }))
    }
    await Promise.all(batch)
  }
}

/**
 * This page for another device, same route: that device's own /ui when a device
 * served this page, else ?device=<host>. Opens in a new window via the browser's link menu.
 */
function linkFor(b) {
  const away = otherDeviceUi(b)
  if (away) return away
  const url = new URL(window.location.href)
  url.searchParams.set('device', b.replace(/^https?:\/\//, ''))
  return url.pathname + url.search + url.hash
}

/** Sheet to switch devices: found devices, recent ones, an address, and (Advanced) a network scan. */
export default function DeviceSwitcher({ onClose }) {
  const { base, params, api, connect } = useDevice()
  const { t, advanced } = usePrefs()
  const [rows, setRows] = useState(() => {
    const names = getNames()
    return getRecent().map((b) => ({ base: b, name: names[b] || '', state: 'checking', source: 'recent' }))
  })
  const [scanning, setScanning] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const cancelled = useRef(false)
  const panelRef = useRef(null)

  const upsert = (b, patch) => setRows((list) => {
    const n = normalizeBaseUrl(b)
    const i = list.findIndex((r) => r.base === n)
    if (i < 0) return [...list, { base: n, name: '', state: 'checking', source: 'found', ...patch }]
    const next = list.slice()
    next[i] = { ...next[i], ...patch }
    return next
  })

  useEffect(() => {
    cancelled.current = false
    panelRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    // Devices the current one knows about.
    const c = api.client()
    if (c) {
      c.discover().then((list) => {
        for (const d of list) if (d && d.DeviceIP) upsert(`http://${d.DeviceIP}`, { name: d.DeviceName || '', state: 'online' })
      }).catch(() => {})
    }
    // Check the recent ones.
    for (const r of getRecent()) {
      probe(r).then((s) => { if (!cancelled.current) upsert(r, s ? { state: 'online', ...(s.devicename ? { name: s.devicename } : {}) } : { state: 'offline' }) })
    }
    return () => {
      cancelled.current = true
      document.removeEventListener('keydown', onKey)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const ownIp = params && params.deviceip
  const prefix = ownIp && /^\d+\.\d+\.\d+\.\d+$/.test(ownIp) ? ownIp.split('.').slice(0, 3).join('.') : ''

  const pick = (b) => {
    onClose()
    if (b !== base) connect(b)
  }

  const sorted = rows.slice().sort((a, b) => (a.base === base ? -1 : b.base === base ? 1 : 0))

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog sheet" role="dialog" aria-modal="true" aria-labelledby="switch-h" tabIndex={-1} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <h2 id="switch-h">{t('switch.title')}</h2>
        <ul className="device-list">
          {sorted.map((r) => {
            const current = r.base === base
            return (
              <li key={r.base}>
                <a
                  href={linkFor(r.base)}
                  className={`device-row ${current ? 'is-on' : ''}`}
                  aria-current={current ? 'true' : undefined}
                  onClick={(e) => {
                    // Ctrl/Shift/Cmd/middle click: let the browser open a new tab or window.
                    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
                    e.preventDefault()
                    pick(r.base)
                  }}
                >
                  <span className="device-row-name">{r.name || hostOf(r.base)}</span>
                  <span className="device-row-meta">
                    {hostOf(r.base)} · {current ? t('switch.current') : t(`switch.${r.state}`)}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
        {rows.length === 0 && <p className="hint">{t('switch.empty')}</p>}

        {showForm ? <ConnectForm /> : (
          <button type="button" className="btn" onClick={() => setShowForm(true)}>{t('switch.address')}</button>
        )}

        {advanced && prefix && (
          <div className="scan">
            <button
              type="button"
              className="btn"
              disabled={scanning}
              onClick={async () => {
                setScanning(true)
                await scanSubnet(prefix, () => cancelled.current, (b, s) => upsert(b, { state: 'online', name: s.devicename || '' }))
                if (!cancelled.current) setScanning(false)
              }}
            >
              {scanning ? t('switch.scanning') : t('switch.scan', { net: `${prefix}.0/24` })}
            </button>
            <p className="hint">{t('switch.scanHint')}</p>
          </div>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>{t('search.close')}</button>
        </div>
      </div>
    </div>
  )
}
