import { useEffect, useId, useRef, useState } from 'react'
import { activeZones, blinkLight, groupLights, HUE_ZONES, parseHueLight, zoneCoverage, zoneSide } from '../lib/hue.js'
import { useDevice, usePrefs } from '../state/context.js'
import Slider from './Slider.jsx'
import Toggle from './Toggle.jsx'

const SEARCH_FROM = 8
const zoneList = (zones) => zones.map((z) => z + 1).join(', ')

/** Small drawing of the TV with the zones a light feeds; the text next to it says the same. */
function MiniTv({ zones }) {
  const on = new Set(zones)
  const cell = (z, x, y, w, h) => <rect key={z} x={x} y={y} width={w} height={h} rx="1" className={on.has(z) ? 'mini-on' : 'mini-off'} />
  return (
    <svg className="mini-tv" viewBox="0 0 40 28" aria-hidden="true">
      {HUE_ZONES.top.map((z, i) => cell(z, 1 + i * 7.8, 1, 6.6, 5))}
      {cell(5, 1, 8, 5, 12)}
      <rect x="8" y="8" width="24" height="12" rx="1" className="mini-screen" />
      {cell(6, 34, 8, 5, 12)}
      {HUE_ZONES.bottom.map((z, i) => cell(z, 1 + i * 7.8, 22, 6.6, 5))}
    </svg>
  )
}

export function BlinkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
      <path d="M2.5 9H1M23 9h-1.5M4.5 3.5l-1-1M19.5 3.5l1-1" />
    </svg>
  )
}

/** The zones around the drawn TV, as toggle buttons: the 12 of the firmware, or another `layout`. */
export function ZoneGrid({ name, zones, onToggle, layout = HUE_ZONES, className = '' }) {
  const { t } = usePrefs()
  return (
    <div className={`hue-zones ${className}`} role="group" aria-label={t('hue.zones', { name })}>
      {Object.entries(layout).map(([side, list]) => (
        <div key={side} className={`hue-zone-row hue-zone-${side}`}>
          {list.map((z) => (
            <button
              key={z}
              type="button"
              className={`hue-zone ${zones[z] ? 'is-on' : ''}`}
              aria-pressed={zones[z]}
              aria-label={t('hue.zone', { n: z + 1, side: t(`side.${side}`) })}
              onClick={() => onToggle(z)}
            >
              {z + 1}
            </button>
          ))}
        </div>
      ))}
      <div className="hue-zone-tv" aria-hidden="true" />
    </div>
  )
}

/** One TV for all lights: which zone is fed by how many lights. */
function Overview({ lights, settings }) {
  const { t } = usePrefs()
  const cover = zoneCoverage(lights, settings)
  const used = lights.filter((l) => settings[l.uniqueid] && settings[l.uniqueid].enabled).length
  const empty = cover.flatMap((list, z) => (list.length ? [] : [z]))
  const cell = (z) => {
    const list = cover[z]
    const side = t(`side.${zoneSide(z)}`)
    const label = list.length
      ? t('hue.zoneLights', { n: z + 1, side, names: list.map((l) => l.name).join(', ') })
      : t('hue.zoneNone', { n: z + 1, side })
    return (
      <li key={z} className={`hue-cover ${list.length ? 'is-on' : ''}`} title={label}>
        <span className="hue-cover-n" aria-hidden="true">{z + 1}</span>
        {list.length > 1 && <span className="hue-cover-count" aria-hidden="true">{list.length}</span>}
        <span className="visually-hidden">{label}</span>
      </li>
    )
  }
  return (
    <div className="hue-overview">
      <p className="hue-overview-sum">{t('hue.usedCount', { n: used, total: lights.length })}</p>
      {used > 0 && (
        <>
          <div className="hue-zones hue-zones-overview">
            {Object.entries(HUE_ZONES).map(([side, list]) => (
              <ul key={side} className={`hue-zone-row hue-zone-${side}`}>{list.map(cell)}</ul>
            ))}
            <div className="hue-zone-tv" aria-hidden="true" />
          </div>
          <p className="hint">{empty.length ? t('hue.uncovered', { list: zoneList(empty) }) : t('hue.allCovered')}</p>
        </>
      )}
    </div>
  )
}

/** Detail sheet for one light: use it, zones, blink and (Advanced) colour correction. */
function LightSheet({ light, room, s, onPatch, onBlink, blinkState, onClose }) {
  const { t, advanced } = usePrefs()
  const id = useId()
  const boxRef = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const prev = document.activeElement
    boxRef.current?.querySelector('input, button')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (prev && prev.focus) prev.focus()
    }
  }, [])
  const trap = (e) => {
    if (e.key !== 'Tab') return
    const items = [...e.currentTarget.querySelectorAll('button, input')].filter((el) => !el.disabled)
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div ref={boxRef} className="dialog hue-sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} onClick={(e) => e.stopPropagation()} onKeyDown={trap}>
        <h2 id={`${id}-t`}>{light.name}</h2>
        <p className="hint hue-sheet-meta">{[light.productname, room].filter(Boolean).join(' · ')}</p>
        <Toggle label={t('hue.useLight')} checked={s.enabled} onChange={(on) => onPatch({ enabled: on }, 'sethuelightenable', on ? 1 : 0)} param={`hue-${light.uniqueid}`} />
        {s.enabled ? (
          <>
            <p className="hint">{t('hue.pickZones')}</p>
            <ZoneGrid
              name={light.name}
              zones={s.zones}
              onToggle={(z) => {
                const zones = s.zones.slice()
                zones[z] = !zones[z]
                onPatch({ zones }, 'sethuelightzone', zones[z] ? 1 : 0, z)
              }}
            />
          </>
        ) : (
          <p className="hint">{t('hue.enableFirst')}</p>
        )}
        {s.enabled && advanced && (
          <>
            <Slider label={t('hue.brightness')} value={s.colbrightness} min={0} max={255} showNumber def={255} onSend={(v) => onPatch({ colbrightness: v }, 'sethuelightcolbrightness', v)} />
            {[['colcorred', 'red'], ['colcorgreen', 'green'], ['colcorblue', 'blue']].map(([k, c]) => (
              <Slider key={k} label={t(`hue.cor.${c}`)} value={s[k]} min={1} max={200} showNumber def={100} onSend={(v) => onPatch({ [k]: v }, `sethuelight${k}`, v)} />
            ))}
          </>
        )}
        {blinkState && <p className={blinkState.ok ? 'hint' : 'note-error'} role="status">{blinkState.text}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onBlink}>{t('hue.blink')}</button>
          <button type="button" className="btn btn-primary" onClick={onClose}>{t('hue.done')}</button>
        </div>
      </div>
    </div>
  )
}

/** All colour lights of the bridge: overview, rooms with compact rows, and a sheet per light. */
export default function HueLights({ lights, rooms, bridge }) {
  const { api } = useDevice()
  const { t } = usePrefs()
  const searchId = useId()
  const [settings, setSettings] = useState({})
  const [errors, setErrors] = useState({})
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [blink, setBlink] = useState({})
  const [shut, setShut] = useState({})
  const ids = lights.map((l) => l.uniqueid).join('|')

  useEffect(() => {
    let alive = true
    for (const l of lights) {
      api.client()?.hueLightSettings(l.uniqueid)
        .then((text) => { if (alive) setSettings((cur) => ({ ...cur, [l.uniqueid]: parseHueLight(text, l.uniqueid) })) })
        .catch((e) => { if (alive) setErrors((cur) => ({ ...cur, [l.uniqueid]: e.message })) })
    }
    return () => { alive = false }
  }, [api, ids]) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = async (lightId, p, param, value, zone) => {
    setSettings((cur) => ({ ...cur, [lightId]: { ...cur[lightId], ...p } }))
    setErrors((cur) => ({ ...cur, [lightId]: '' }))
    try {
      await api.client().setHueLight(param, lightId, value, zone)
    } catch (e) {
      setErrors((cur) => ({ ...cur, [lightId]: e.message }))
    }
  }

  const doBlink = async (light) => {
    setBlink((cur) => ({ ...cur, [light.uniqueid]: { ok: true, text: t('hue.blinking') } }))
    try {
      await blinkLight(bridge.ip, bridge.user, light.key)
      setBlink((cur) => ({ ...cur, [light.uniqueid]: { ok: true, text: t('hue.blinked') } }))
    } catch (e) {
      setBlink((cur) => ({ ...cur, [light.uniqueid]: { ok: false, text: t('hue.blinkFailed', { msg: e.message }) } }))
    }
    setTimeout(() => setBlink((cur) => ({ ...cur, [light.uniqueid]: null })), 4000)
  }

  const loaded = lights.every((l) => settings[l.uniqueid] || errors[l.uniqueid])
  const groups = groupLights(lights, rooms, settings, query)
  const roomOf = (l) => (rooms || []).find((r) => r.lights.includes(String(l.key)))?.name || ''
  const named = groups.length > 1 || (groups[0] && groups[0].name)
  // Rooms with used lights start open; before anything is set up, all of them are.
  const anyUsed = groups.some((g) => g.used.length > 0)
  const isOpen = (g) => Boolean(query) || !named || (shut[g.name] === undefined ? g.used.length > 0 || !anyUsed : !shut[g.name])

  const row = (l) => {
    const s = settings[l.uniqueid]
    const zones = activeZones(s)
    const meta = errors[l.uniqueid]
      ? errors[l.uniqueid]
      : !s
        ? t('loading')
        : s.enabled
          ? (zones.length ? t('hue.zonesOf', { list: zoneList(zones) }) : t('hue.noZones'))
          : l.productname
    return (
      <li key={l.uniqueid} className={`hue-row ${s && s.enabled ? 'is-used' : ''}`}>
        <button type="button" className="hue-row-main" disabled={!s} onClick={() => setOpenId(l.uniqueid)} aria-label={t('hue.edit', { name: l.name })}>
          <MiniTv zones={s && s.enabled ? zones : []} />
          <span className="hue-row-text">
            <span className="hue-row-name">{l.name}</span>
            <span className={`hue-row-meta ${errors[l.uniqueid] || (s && s.enabled && !zones.length) ? 'is-warn' : ''}`}>{meta}</span>
          </span>
          <span className="hue-row-chev" aria-hidden="true">›</span>
        </button>
        <button type="button" className="icon-btn" onClick={() => doBlink(l)} aria-label={t('hue.blinkName', { name: l.name })} title={t('hue.blink')}>
          <BlinkIcon />
        </button>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          aria-label={t('hue.use', { name: l.name })}
          checked={Boolean(s && s.enabled)}
          disabled={!s}
          onChange={(e) => patch(l.uniqueid, { enabled: e.target.checked }, 'sethuelightenable', e.target.checked ? 1 : 0)}
        />
        {blink[l.uniqueid] && <span className={`hue-row-blink ${blink[l.uniqueid].ok ? 'hint' : 'note-error'}`} role="status">{blink[l.uniqueid].text}</span>}
      </li>
    )
  }

  const open = lights.find((l) => l.uniqueid === openId)

  return (
    <>
      {loaded && <Overview lights={lights} settings={settings} />}
      {lights.length >= SEARCH_FROM && (
        <div className="field hue-search">
          <label className="visually-hidden" htmlFor={searchId}>{t('hue.filter')}</label>
          <input id={searchId} type="search" placeholder={t('hue.filter')} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </div>
      )}
      {query && groups.length === 0 && <p className="hint">{t('hue.noMatch', { q: query })}</p>}
      {groups.map((g) => {
        const expanded = isOpen(g)
        const listId = `${searchId}-${g.name || 'none'}`
        return (
          <section key={g.name || '-'} className="hue-room">
            {named && (
              <h3 className="hue-room-h">
                <button type="button" className="hue-room-btn" aria-expanded={expanded} aria-controls={listId} onClick={() => setShut((cur) => ({ ...cur, [g.name]: expanded }))}>
                  <span className="hue-room-name">{g.name || t('hue.noRoom')}</span>
                  <span className="hue-room-count">{t('hue.roomCount', { used: g.used.length, n: g.used.length + g.unused.length })}</span>
                  <span className="hue-room-chev" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                </button>
              </h3>
            )}
            {expanded && (
              <ul className="hue-rows" id={listId}>
                {g.used.map(row)}
                {g.used.length > 0 && g.unused.length > 0 && <li className="hue-rows-sep" aria-hidden="true">{t('hue.unused')}</li>}
                {g.unused.map(row)}
              </ul>
            )}
          </section>
        )
      })}
      {open && settings[open.uniqueid] && (
        <LightSheet
          light={open}
          room={roomOf(open)}
          s={settings[open.uniqueid]}
          onPatch={(p, param, value, zone) => patch(open.uniqueid, p, param, value, zone)}
          onBlink={() => doBlink(open)}
          blinkState={blink[open.uniqueid]}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}
