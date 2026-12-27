import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Dialog from '../components/Dialog.jsx'
import GoveeAccount from '../components/GoveeAccount.jsx'
import GoveeLight from '../components/GoveeLight.jsx'
import LightsSwitch from '../components/LightsSwitch.jsx'
import Notice from '../components/Notice.jsx'
import ParamField from '../components/ParamField.jsx'
import ResetButton from '../components/ResetButton.jsx'
import Toggle from '../components/Toggle.jsx'
import { cloudMissing, GOVEE_FLICKER_SCENES, GOVEE_SEARCH, goveeBusy, goveeName, goveeState, readGovee } from '../lib/govee.js'
import { isIPv4, known, LAMPS_FAST_MS, LAMPS_SLOW_MS } from '../lib/lamps.js'
import { MODE, paramDef, visibleParams } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

const STATE_TONE = { running: 'is-ok', silent: 'is-bad' }

function meta(light) {
  return [light.sku, light.ip].filter(Boolean).join(' · ')
}

/**
 * Govee lights the controller drives itself over the network, without a PC or
 * phone: switch them on, set them up, search and add them, and optionally read
 * names and segments from the Govee account.
 */
export default function GoveePage() {
  const { params, value, api, caps, askKey } = useDevice()
  const { t, advanced } = usePrefs()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [remove, setRemove] = useState(null)
  const [want, setWant] = useState({})
  const [ip, setIp] = useState('')
  const [badIp, setBadIp] = useState(false)
  const ipId = useId()
  const alive = useRef(true)
  const reading = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const on = String(value('goveesupportenabled')) === '1'
  const maxLights = Number(params && params.goveemaxlights) || 4
  const maxSegments = Number(params && params.goveemaxsegments) || 128

  /** Runs a call that answers with the list. A claimed controller asks for its key once, then the call runs again. */
  const call = useCallback(async (fn) => {
    const c = api.client()
    if (!c) return
    try {
      const d = await fn(c)
      if (!alive.current) return
      setData(d)
      setError(null)
    } catch (err) {
      if (!alive.current) return
      setError(err)
      if (err.kind === 'claimed') askKey(() => call(fn))
    }
  }, [api, askKey])

  /** Background read: it takes away only its own error, so a refused change stays readable. */
  const read = useCallback(async () => {
    const c = api.client()
    if (!c || reading.current || document.visibilityState !== 'visible') return
    reading.current = true
    try {
      const d = await c.getGovee()
      if (alive.current) {
        setData(d)
        setError((e) => (e && e.reading ? null : e))
      }
    } catch (err) {
      if (alive.current) setError((e) => e || { message: err.message, reading: true })
    } finally {
      reading.current = false
    }
  }, [api])

  const g = useMemo(() => readGovee(data), [data])
  const busy = goveeBusy(g)
  useEffect(() => {
    if (!on || !caps.govee) return undefined
    read()
    const id = setInterval(read, busy ? LAMPS_FAST_MS : LAMPS_SLOW_MS)
    return () => clearInterval(id)
  }, [on, caps.govee, busy, read])

  if (!caps.govee) return <div className="page"><h1>{t('govee.title')}</h1><p className="hint">{t('govee.unsupported')}</p></div>

  const full = g.lights.length >= maxLights
  const searching = g.search === GOVEE_SEARCH.RUNNING
  const missing = cloudMissing(g)
  const mode = Number(value('ledmode'))
  const blocked = mode === MODE.RELAY ? 'govee.blocked.relay'
    : mode === MODE.AMBIENT && GOVEE_FLICKER_SCENES.includes(Number(value('ambientpreset'))) ? 'govee.blocked.scene' : null
  const layoutPage = caps.tvPage ? 'tv' : caps.bridge && caps.hue ? 'hue' : null

  const addManual = (e) => {
    e.preventDefault()
    const ok = isIPv4(ip)
    setBadIp(!ok)
    if (!ok) return
    call((c) => c.addGovee(ip.trim()))
    setIp('')
  }

  return (
    <div className="page">
      <h1>{t('govee.title')}</h1>
      <LightsSwitch current="govee" />

      <section className="card" aria-label={t('govee.title')}>
        <Toggle label={t('param.goveesupportenabled')} hint={t('govee.intro')} checked={on} onChange={(v) => api.setParam(paramDef('goveesupportenabled'), v ? 1 : 0)} saveKey="goveesupportenabled" />
        {on && blocked && <Notice data-testid="govee-blocked">{t(blocked)}</Notice>}
      </section>

      {on && error && (
        <div className="notice notice-error" role="alert">
          <p>{error.kind === 'claimed' ? t('govee.keyNeeded') : t('lamps.error', { message: known(t, `govee.error.${String(error.message).replace(/^ERROR, /, '')}`, error.message) })}</p>
        </div>
      )}

      {on && (
        <section className="card" aria-labelledby="govee-h" data-param="govee">
          <h2 id="govee-h">{t('govee.lights')}</h2>
          {!data && !error && <p className="hint" role="status">{t('lamps.loading')}</p>}
          {data && g.lights.length === 0 && <p className="hint">{t('govee.none')}</p>}
          <ul className="lamps">
            {g.lights.map((l) => {
              const name = goveeName(l, g)
              const state = goveeState(l)
              return (
                <li key={l.slot} className="lamp" data-govee={l.slot}>
                  <span className="lamp-text">
                    <span className="lamp-name">{name}</span>
                    <span className="lamp-meta">{meta(l)}</span>
                    <span className={`lamp-state ${STATE_TONE[state] || ''}`}>{t(`govee.state.${state}`, { fps: l.fps })}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="switch"
                    checked={l.slot in want ? want[l.slot] : l.enabled}
                    aria-label={t('lamps.switch', { name })}
                    onChange={async (e) => {
                      const checked = e.target.checked
                      setWant((w) => ({ ...w, [l.slot]: checked }))
                      await call((c) => c.setGovee(l.slot, { enabled: checked ? 1 : 0 }))
                      if (alive.current) setWant((w) => Object.fromEntries(Object.entries(w).filter(([k]) => k !== String(l.slot))))
                    }}
                  />
                  <button type="button" className="icon-btn" aria-label={t('lamps.removeNamed', { name })} title={t('lamps.remove')} onClick={() => setRemove(l)}>
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 7h16M10 4h4M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </li>
              )
            })}
          </ul>
          {g.lights.some((l) => goveeState(l) === 'silent') && <Notice>{t('govee.silentHelp')}</Notice>}
          {g.lights.length > 0 && layoutPage && <p className="hint">{t('govee.ledHint')} <a href={`#/${layoutPage}`}>{t('govee.ledLink')}</a></p>}
        </section>
      )}

      {on && g.lights.map((l) => (
        <GoveeLight key={`${l.slot}-${l.ip}`} light={l} govee={g} maxSegments={maxSegments} write={(values) => call((c) => c.setGovee(l.slot, values))} onTest={() => call((c) => c.testGovee(l.slot))} />
      ))}

      {on && (
        <section className="card" aria-labelledby="govee-add-h">
          <h2 id="govee-add-h">{t('govee.add')}</h2>
          <p className="hint">{t('govee.lanControl')}</p>
          {full && <Notice>{t('govee.full', { n: maxLights })}</Notice>}
          <button type="button" className="btn btn-primary govee-search" disabled={!data || searching} onClick={() => call((c) => c.searchGovee())}>
            {t(searching ? 'lamps.search.running' : 'govee.search')}
          </button>
          <div role="status" aria-live="polite">
            {searching && <p className="hint">{t('lamps.search.hint')}</p>}
            {g.search === GOVEE_SEARCH.DONE && g.found.length === 0 && <p className="hint">{t('govee.noneFound')}</p>}
          </div>
          {g.found.length > 0 && (
            <>
              <h3 className="sub-h">{t('lamps.found')}</h3>
              <ul className="lamps">
                {g.found.map((f) => {
                  const name = goveeName(f, g)
                  return (
                    <li key={f.ip} className="lamp" data-found={f.ip}>
                      <span className="lamp-text">
                        <span className="lamp-name">{name}</span>
                        <span className="lamp-meta">{meta(f)}</span>
                      </span>
                      {f.slot >= 0
                        ? <span className="hint">{t('govee.inUse')}</span>
                        : <button type="button" className="btn" disabled={full} aria-label={t('lamps.addNamed', { name })} onClick={() => call((c) => c.addGovee(f.ip))}>{t('lamps.add')}</button>}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {missing.length > 0 && (
            <Notice data-testid="govee-missing">{t('govee.missing', { names: missing.map((c) => c.name || c.sku).join(', ') })}</Notice>
          )}
          <form onSubmit={addManual}>
            <h3 className="sub-h">{t('lamps.manual')}</h3>
            <div className="field">
              <label htmlFor={ipId}>{t('lamps.manual.ip')}</label>
              <div className="connect-row">
                <input id={ipId} type="text" inputMode="decimal" autoComplete="off" spellCheck="false" placeholder="192.168.1.50" value={ip} onChange={(e) => { setIp(e.target.value); setBadIp(false) }} />
                <button type="submit" className="btn" disabled={!data || full || !ip.trim()}>{t('lamps.add')}</button>
              </div>
              {badIp && <Notice error role="alert">{t('lamps.manual.bad')}</Notice>}
            </div>
          </form>
        </section>
      )}

      {on && g.cloud && <GoveeAccount cloud={g.cloud} onKey={(key) => call((c) => c.setGoveeKey(key))} onAsk={() => call((c) => c.askGoveeCloud())} />}

      {on && advanced && (
        <section className="card" aria-labelledby="goveeadv-h">
          <h2 id="goveeadv-h">{t('section.govee-advanced')}</h2>
          {visibleParams({ page: 'govee', section: 'govee-advanced', advanced: true, caps, params: null }).map((d) => <ParamField key={d.key} def={d} hint={t('param.goveefps.hint')} />)}
          <ResetButton id="govee:advanced" />
        </section>
      )}

      {remove && (
        <Dialog
          title={t('lamps.remove.title')}
          confirmLabel={t('lamps.remove')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setRemove(null)}
          onConfirm={() => {
            const { slot } = remove
            setRemove(null)
            call((c) => c.deleteGovee(slot))
          }}
        >
          <p>{t('govee.remove.text', { name: goveeName(remove, g) })}</p>
        </Dialog>
      )}
    </div>
  )
}
