import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Dialog from '../components/Dialog.jsx'
import HueOwnArea from '../components/HueOwnArea.jsx'
import PhoneLampSettings from '../components/PhoneLampSettings.jsx'
import ReceiverSetup from '../components/ReceiverSetup.jsx'
import { ADD, isIPv4, known, LAMPS_FAST_MS, LAMPS_SLOW_MS, lampsBusy, MANUAL_KINDS, readLamps, readSetup, SEARCH } from '../lib/lamps.js'
import { useDevice, usePrefs } from '../state/context.js'
import Notice from '../components/Notice.jsx'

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

// The three cards for adding, like the app: which kinds each finds and which it takes by address
const ADD_CARDS = [
  { id: 'ambiback', title: 'lamps.ambiback.title', text: 'lamps.ambiback.text', search: 'lamps.ambiback.search', kinds: ['ambiback'], manual: ['ambiback'] },
  { id: 'hue', title: 'lamps.hue.title', text: 'lamps.hue.text', search: 'lamps.hue.search', kinds: ['hue'], manual: [] },
  { id: 'other', title: 'lamps.other.title', text: 'lamps.other.text', search: 'lamps.search', kinds: ['wled', 'govee', 'lifx', 'nanoleaf'], manual: MANUAL_KINDS.filter((k) => k !== 'ambiback'), hint: 'lamps.other.hint' },
]

/**
 * One card for adding lamps of some kinds. The phone has one search for all
 * kinds: every card shows what it found of its kinds; the card the search or
 * the add was started from shows how it went.
 */
function AddCard({ card, data, busy, search, add, from, onSearch, onAdd }) {
  const { t } = usePrefs()
  const [kind, setKind] = useState(card.manual[0])
  const [ip, setIp] = useState('')
  const [badIp, setBadIp] = useState(false)
  const kindId = useId()
  const ipId = useId()
  const found = search.found.filter((f) => card.kinds.includes(f.kind))
  const mine = from === card.id

  const addManual = (e) => {
    e.preventDefault()
    const ok = isIPv4(ip)
    setBadIp(!ok)
    if (ok) onAdd(card.id, { kind, ip: ip.trim() })
  }

  return (
    <section className="card" aria-labelledby={`lamps-add-${card.id}-h`} data-add={card.id}>
      <h2 id={`lamps-add-${card.id}-h`}>{t(card.title)}</h2>
      <p className="hint">{t(card.text)}</p>
      <button type="button" className="btn btn-primary" disabled={busy || !data} onClick={() => onSearch(card.id)}>
        {search.state === SEARCH.RUNNING && mine ? t('lamps.search.running') : t(card.search)}
      </button>
      <div role="status" aria-live="polite">
        {search.state === SEARCH.RUNNING && mine && <p className="hint">{t('lamps.search.hint')}</p>}
        {search.state === SEARCH.DONE && mine && found.length === 0 && <p className="hint">{t('lamps.search.none')}</p>}
        {mine && add.state === ADD.WORKING && <p className="hint">{t('lamps.add.working')}</p>}
        {mine && add.state === ADD.BUTTON && <Notice>{known(t, `lamps.msg.${add.message}`, t('lamps.add.working'))}</Notice>}
        {mine && add.state === ADD.ADDED && <Notice>{t('lamps.add.added')}</Notice>}
        {mine && add.state === ADD.FAILED && <Notice error>{t('lamps.add.failed')} {known(t, `lamps.msg.${add.message}`, add.message)}</Notice>}
      </div>
      {found.length > 0 && (
        <>
          <h3 className="sub-h">{t('lamps.found')}</h3>
          <ul className="lamps">
            {found.map((f) => (
              <li key={f.key} className="lamp" data-found={f.key}>
                <LampText lamp={f} />
                <button type="button" className="btn" disabled={busy} aria-label={t('lamps.addNamed', { name: f.name || f.ip })} onClick={() => onAdd(card.id, { key: f.key })}>{t('lamps.add')}</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {card.manual.length > 0 && (
        <form onSubmit={addManual}>
          <h3 className="sub-h">{t('lamps.manual')}</h3>
          {card.manual.length > 1 && (
            <div className="field">
              <label htmlFor={kindId}>{t('lamps.manual.kind')}</label>
              <select id={kindId} value={kind} onChange={(e) => setKind(e.target.value)}>
                {card.manual.map((k) => <option key={k} value={k}>{t(`lamps.kind.${k}`)}</option>)}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor={ipId}>{t('lamps.manual.ip')}</label>
            <div className="connect-row">
              <input id={ipId} type="text" inputMode="decimal" autoComplete="off" spellCheck="false" placeholder="192.168.1.50" value={ip} onChange={(e) => { setIp(e.target.value); setBadIp(false) }} />
              <button type="submit" className="btn" disabled={busy || !data || !ip.trim()}>{t('lamps.add')}</button>
            </div>
            {badIp && <Notice error role="alert">{t('lamps.manual.bad')}</Notice>}
          </div>
        </form>
      )}
      {card.hint && <p className="hint">{t(card.hint)}</p>}
    </section>
  )
}

/**
 * The lamps a phone (app "AmbiBack Cam") sends its colours to: switch them on
 * and off, remove them, search for new ones or add one by its address.
 * Newer apps also let each lamp be set up here (layout, one colour,
 * brightness); with an older app that stays in the app on the phone.
 */
export default function LampsPage() {
  const { api, askKey, keyVersion, caps } = useDevice()
  const { t } = usePrefs()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [remove, setRemove] = useState(null)
  // Switches follow the finger at once; the phone's answer then decides.
  const [want, setWant] = useState({})
  // The add card a search or an add was started from: it shows how it went
  const [from, setFrom] = useState('other')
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
  // A phone that says per lamp (`tunes`) decides itself.
  const tunable = !caps || !caps.lampSettings ? [] : receivers.filter((r) => ('tunes' in r ? String(r.tunes) === '1'
    : r.kind === 'hue' || (r.kind === 'ambiback' ? caps.ambibackSettings : caps.allLampSettings)))
  const setups = receivers.filter((r) => readSetup(r).any)
  const otherTunable = tunable.some((r) => r.kind !== 'hue')

  const startSearch = (card) => {
    setFrom(card)
    call((c) => c.searchReceivers())
  }
  const startAdd = (card, what) => {
    setFrom(card)
    call((c) => c.addReceiver(what))
  }
  const cards = Object.fromEntries(ADD_CARDS.map((card) => [card.id, (
    <AddCard key={card.id} card={card} data={data} busy={busy} search={search} add={add} from={from} onSearch={startSearch} onAdd={startAdd} />
  )]))

  return (
    <div className="page page-wide" data-param="lamps">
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
                <span className="lamp-main">
                  <LampText lamp={r} />
                  {r.kind === 'ambiback' && isIPv4(r.ip) && (
                    <a className="lamp-web" href={`http://${r.ip}/`} target="_blank" rel="noopener noreferrer" aria-label={t('lamps.openWebNamed', { name: r.name || r.ip })}>{t('lamps.openWeb')}</a>
                  )}
                </span>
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
        <p className="hint">{t(setups.length ? 'lamps.hint.setup' : otherTunable ? 'lamps.hint.appLamps' : tunable.length ? 'lamps.hint.appHue' : 'lamps.hint.app')}</p>
        {hasHue && <p className="hint">{t('lamps.hint.hue')}</p>}
      </section>

      {bridges.map((b) => <HueOwnArea key={b} bridge={b} />)}

      {setups.map((r) => <ReceiverSetup key={r.id} receiver={r} write={(values) => call((c) => c.setReceiverValues(r.id, values))} />)}

      {tunable.map((r) => <PhoneLampSettings key={r.id} receiver={r} />)}

      {receivers.length > 0 && <h2 className="section-label">{t('lamps.addSection')}</h2>}
      {/* Wide: AmbiBack and the other lamps on the left, Hue on the right, like the app */}
      <div className="lamps-add">
        {cards.ambiback}
        {cards.hue}
        {cards.other}
      </div>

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
