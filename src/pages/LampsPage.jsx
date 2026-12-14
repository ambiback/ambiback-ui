import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Dialog from '../components/Dialog.jsx'
import HueOwnArea from '../components/HueOwnArea.jsx'
import PhoneLampSettings from '../components/PhoneLampSettings.jsx'
import { ADD, isIPv4, known, LAMPS_FAST_MS, LAMPS_SLOW_MS, lampsBusy, MANUAL_KINDS, readLamps, SEARCH } from '../lib/lamps.js'
import { useDevice, usePrefs } from '../state/context.js'

const STATE_TONE = { streaming: 'is-ok', sending: 'is-ok', failed: 'is-bad' }

function LampText({ lamp }) {
  const { t } = usePrefs()
  return (
    <span className="lamp-text">
      <span className="lamp-name">{lamp.name || lamp.ip}</span>
      <span className="lamp-meta">{[known(t, `lamps.kind.${lamp.kind}`, lamp.kind), lamp.ip].filter(Boolean).join(' · ')}</span>
      {lamp.state && <span className={`lamp-state ${STATE_TONE[lamp.state] || ''}`}>{known(t, `lamps.state.${lamp.state}`, lamp.state)}</span>}
    </span>
  )
}

/**
 * The lamps a phone (app "AmbiBack Cam") sends its colours to: switch them on
 * and off, remove them, search for new ones or add one by its address. The
 * layout of a lamp stays in the app on the phone.
 */
export default function LampsPage() {
  const { api, askKey, keyVersion, caps } = useDevice()
  const { t } = usePrefs()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [remove, setRemove] = useState(null)
  // Switches follow the finger at once; the phone's answer then decides.
  const [want, setWant] = useState({})
  const [kind, setKind] = useState(MANUAL_KINDS[0])
  const [ip, setIp] = useState('')
  const [badIp, setBadIp] = useState(false)
  const kindId = useId()
  const ipId = useId()
  const reading = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const show = useCallback((d) => {
    if (!alive.current) return
    setData(d)
    setError(null)
  }, [])
  const fail = useCallback((err) => {
    if (alive.current) setError(err)
  }, [])

  /** Reads the list, or runs a call that answers with the list. */
  const call = useCallback(async (fn) => {
    const c = api.client()
    if (!c) return
    try {
      show(await (fn ? fn(c) : c.getReceivers()))
    } catch (err) {
      fail(err)
    }
  }, [api, show, fail])

  const read = useCallback(async () => {
    if (reading.current || document.visibilityState !== 'visible') return
    reading.current = true
    await call()
    reading.current = false
  }, [call])

  // First read, and again after the device key was accepted.
  useEffect(() => {
    const c = api.client()
    if (c) c.getReceivers().then(show, fail)
  }, [api, keyVersion, show, fail])

  const busy = lampsBusy(data)
  useEffect(() => {
    const id = setInterval(read, busy ? LAMPS_FAST_MS : LAMPS_SLOW_MS)
    return () => clearInterval(id)
  }, [busy, read])

  const { receivers, search, add } = readLamps(data)
  const hasHue = receivers.some((r) => r.kind === 'hue')
  // A Hue area is "<bridge id>/<area id>"; each bridge gets the card of the phone's own area
  const bridges = [...new Set(receivers.filter((r) => r.kind === 'hue' && r.id.includes('/')).map((r) => r.id.slice(0, r.id.indexOf('/'))))]
  // Lamp settings here when the phone's app offers them: older apps only for Hue
  // areas, then for every lamp, the newest for AmbiBack devices too.
  const tunable = !caps || !caps.lampSettings ? [] : receivers.filter((r) =>
    r.kind === 'hue' || (r.kind === 'ambiback' ? caps.ambibackSettings : caps.allLampSettings))
  const otherTunable = tunable.some((r) => r.kind !== 'hue')

  const addManual = (e) => {
    e.preventDefault()
    const ok = isIPv4(ip)
    setBadIp(!ok)
    if (ok) call((c) => c.addReceiver({ kind, ip: ip.trim() }))
  }

  return (
    <div className="page" data-param="lamps">
      <h1>{t('lamps.title')}</h1>

      {error && (
        <div className="notice notice-error" role="alert">
          <p>{error.kind === 'claimed' ? t('lamps.keyNeeded') : t('lamps.error', { message: error.message })}</p>
          {error.kind === 'claimed' && <button type="button" className="btn" onClick={() => askKey()}>{t('lamps.enterKey')}</button>}
        </div>
      )}

      <section className="card" aria-labelledby="lamps-h">
        <h2 id="lamps-h">{t('lamps.list')}</h2>
        {data && receivers.length === 0 && <p className="hint">{t('lamps.none')}</p>}
        {!data && !error && <p className="hint" role="status">{t('lamps.loading')}</p>}
        <ul className="lamps">
          {receivers.map((r) => {
            const on = r.id in want ? want[r.id] : String(r.enabled) === '1'
            return (
              <li key={r.id} className="lamp" data-lamp={r.id}>
                <LampText lamp={r} />
                <input
                  type="checkbox"
                  role="switch"
                  className="switch"
                  checked={on}
                  aria-label={t('lamps.switch', { name: r.name || r.ip })}
                  onChange={async (e) => {
                    const checked = e.target.checked
                    setWant((w) => ({ ...w, [r.id]: checked }))
                    await call((c) => c.setReceiver(r.id, checked))
                    if (!alive.current) return
                    setWant((w) => {
                      const rest = { ...w }
                      delete rest[r.id]
                      return rest
                    })
                  }}
                />
                <button type="button" className="icon-btn" aria-label={t('lamps.removeNamed', { name: r.name || r.ip })} title={t('lamps.remove')} onClick={() => setRemove(r)}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16M10 4h4M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                  </svg>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="hint">{t(otherTunable ? 'lamps.hint.appLamps' : tunable.length ? 'lamps.hint.appHue' : 'lamps.hint.app')}</p>
        {hasHue && <p className="hint">{t('lamps.hint.hue')}</p>}
      </section>

      {bridges.map((b) => <HueOwnArea key={b} bridge={b} />)}

      {tunable.map((r) => <PhoneLampSettings key={r.id} receiver={r} />)}

      <section className="card" aria-labelledby="lamps-add-h">
        <h2 id="lamps-add-h">{t('lamps.addTitle')}</h2>
        <button type="button" className="btn btn-primary" disabled={busy || !data} onClick={() => call((c) => c.searchReceivers())}>
          {search.state === SEARCH.RUNNING ? t('lamps.search.running') : t('lamps.search')}
        </button>
        <div role="status" aria-live="polite">
          {search.state === SEARCH.RUNNING && <p className="hint">{t('lamps.search.hint')}</p>}
          {search.state === SEARCH.DONE && search.found.length === 0 && <p className="hint">{t('lamps.search.none')}</p>}
          {add.state === ADD.WORKING && <p className="hint">{t('lamps.add.working')}</p>}
          {add.state === ADD.BUTTON && <p className="notice-warn">{known(t, `lamps.msg.${add.message}`, t('lamps.add.working'))}</p>}
          {add.state === ADD.ADDED && <p className="note-ok">{t('lamps.add.added')}</p>}
          {add.state === ADD.FAILED && <p className="note-error">{t('lamps.add.failed')} {known(t, `lamps.msg.${add.message}`, add.message)}</p>}
        </div>
        {search.found.length > 0 && (
          <>
            <h3 className="sub-h">{t('lamps.found')}</h3>
            <ul className="lamps">
              {search.found.map((f) => (
                <li key={f.key} className="lamp" data-found={f.key}>
                  <LampText lamp={f} />
                  <button type="button" className="btn" disabled={busy} aria-label={t('lamps.addNamed', { name: f.name || f.ip })} onClick={() => call((c) => c.addReceiver({ key: f.key }))}>{t('lamps.add')}</button>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="sub-h">{t('lamps.manual')}</h3>
        <form onSubmit={addManual}>
          <div className="field">
            <label htmlFor={kindId}>{t('lamps.manual.kind')}</label>
            <select id={kindId} value={kind} onChange={(e) => setKind(e.target.value)}>
              {MANUAL_KINDS.map((k) => <option key={k} value={k}>{t(`lamps.kind.${k}`)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={ipId}>{t('lamps.manual.ip')}</label>
            <div className="connect-row">
              <input id={ipId} type="text" inputMode="decimal" autoComplete="off" spellCheck="false" placeholder="192.168.1.50" value={ip} onChange={(e) => { setIp(e.target.value); setBadIp(false) }} />
              <button type="submit" className="btn" disabled={busy || !data || !ip.trim()}>{t('lamps.add')}</button>
            </div>
            {badIp && <p className="note-error" role="alert">{t('lamps.manual.bad')}</p>}
          </div>
        </form>
        <p className="hint">{t('lamps.manual.hint')}</p>
      </section>

      {remove && (
        <Dialog
          title={t('lamps.remove.title')}
          confirmLabel={t('lamps.remove')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setRemove(null)}
          onConfirm={() => {
            const id = remove.id
            setRemove(null)
            call((c) => c.deleteReceiver(id))
          }}
        >
          <p>{t('lamps.remove.text', { name: remove.name || remove.ip })}</p>
        </Dialog>
      )}
    </div>
  )
}
