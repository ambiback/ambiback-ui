import { useCallback, useEffect, useRef, useState } from 'react'
import { brightnessPercent, brightnessValue, LAMP_LIST, PHONE_ZONES, readLampSettings, toggleZone, zonesFromMask } from '../lib/lamps.js'
import { useDevice, usePrefs } from '../state/context.js'
import { BlinkIcon, ZoneGrid } from './HueLights.jsx'
import Slider from './Slider.jsx'
import Toggle from './Toggle.jsx'
import Notice from './Notice.jsx'

/** Ask again every second while the phone reads the lamps from the bridge. */
const READING_MS = 1000
const BLINK_NOTE_MS = 4000

/**
 * One lamp: picture zones, brightness, colour correction and a blink button.
 * `own`: the only lamp of a receiver, named in the card title already.
 * `autoKey`: what the lamp shows while no zone is chosen.
 * `zonable`: zones choose its colour (a strip or panels follow their layout).
 */
function LampCard({ lamp, own, autoKey, zonable, dimmable, onSet, onBlink, blinkNote }) {
  const { t } = usePrefs()
  const name = lamp.name || t('lampset.lamp', { n: lamp.part + 1 })
  const chosen = lamp.zones !== 0
  const auto = t(autoKey)
  return (
    <div className={own ? 'lampset-lamp lampset-own' : 'lampset-lamp'} data-part={lamp.part}>
      <div className="lampset-head">
        {!own && <h3 className="sub-h">{name}</h3>}
        <button type="button" className="btn" onClick={onBlink} aria-label={t('hue.blinkName', { name })}>
          <BlinkIcon /> {t('hue.blink')}
        </button>
      </div>
      {blinkNote && <p className={blinkNote.ok ? 'hint' : 'note-error'} role="status">{blinkNote.text}</p>}
      {zonable && (
        <>
          <ZoneGrid
            name={name}
            layout={PHONE_ZONES}
            className="hue-zones-sides3"
            zones={zonesFromMask(lamp.zones)}
            onToggle={(z) => onSet({ zones: toggleZone(lamp.zones, z) })}
          />
          <p className="hint">{chosen ? t('lampset.zonesChosen') : auto}</p>
        </>
      )}
      {dimmable && (
        <Slider
          label={t('lampset.brightness')}
          value={brightnessPercent(lamp.brightness)}
          min={0}
          max={100}
          format={(v) => `${v} %`}
          onSend={(v) => onSet({ brightness: brightnessValue(v) })}
          def={100}
        />
      )}
      <details className="lampset-colours">
        <summary>{t('lampset.colours')}</summary>
        <p className="hint">{t('lampset.coloursHint')}</p>
        {['red', 'green', 'blue'].map((c) => (
          <Slider key={c} label={t(`hue.cor.${c}`)} value={lamp[c]} min={1} max={200} format={(v) => `${v} %`} def={100} onSend={(v) => onSet({ [c]: v })} />
        ))}
      </details>
    </div>
  )
}

/**
 * The lamp settings of a receiver on a phone: lowest brightness, delay and own
 * smoothing for all, picture zones, brightness and colours for each lamp. A Hue area has a
 * lamp per channel, the phone reads their names from the bridge on the first
 * open; a Nanoleaf that shows the picture has a lamp per panel, read from it;
 * another lamp (WLED, Govee, LIFX, a Nanoleaf with one colour) is one lamp.
 * Folded until opened.
 */
export default function PhoneLampSettings({ receiver }) {
  const { api, params } = useDevice()
  const { t } = usePrefs()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [blink, setBlink] = useState({})
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  // Only the answer to the last call counts: an earlier one would undo a change made since.
  const last = useRef(0)
  const call = useCallback(async (fn) => {
    const c = api.client()
    if (!c) return
    const n = ++last.current
    try {
      const answer = await fn(c)
      if (!alive.current || n !== last.current) return
      setData(readLampSettings(answer))
      setError(null)
    } catch (err) {
      if (alive.current && n === last.current) setError(err)
    }
  }, [api])

  const reading = data && data.state === LAMP_LIST.READING
  useEffect(() => {
    if (!open || !reading) return undefined
    const id = setInterval(() => call((c) => c.getLamps(receiver.id)), READING_MS)
    return () => clearInterval(id)
  }, [open, reading, receiver.id, call])

  /** The change shows at once; the phone's answer then decides. */
  const setLamp = (part, values) => {
    setData((d) => d && { ...d, lamps: d.lamps.map((l) => (l.part === part ? { ...l, ...values } : l)) })
    call((c) => c.setLamp(receiver.id, part, values))
  }

  const doBlink = async (part) => {
    const note = (n) => alive.current && setBlink((cur) => ({ ...cur, [part]: n }))
    note({ ok: true, text: t('hue.blinking') })
    try {
      await api.client().blinkLamp(receiver.id, part)
      note({ ok: true, text: t('hue.blinked') })
    } catch (err) {
      note({ ok: false, text: t('hue.blinkFailed', { msg: err.message }) })
    }
    setTimeout(() => note(null), BLINK_NOTE_MS)
  }

  const name = receiver.name || receiver.ip
  const hue = receiver.kind === 'hue'
  const ambiback = receiver.kind === 'ambiback'
  return (
    <details className="card card-fold" data-fold={`lamps-${receiver.id}`} onToggle={(e) => {
      const now = e.currentTarget.open
      setOpen(now)
      // Read on every open: the app on the phone may have changed something.
      if (now) call((c) => c.getLamps(receiver.id))
    }}>
      <summary>
        <span className="fold-title">{t(hue ? 'lampset.title' : ambiback ? 'lampset.titleDevice' : 'lampset.titleLamp', { name })}</span>
        <span className="hint">{t(hue ? 'lampset.hint' : ambiback ? 'lampset.hintDevice' : 'lampset.hintLamp')}</span>
      </summary>
      <div className="fold-body">
        {error && <Notice error role="alert">{t('lamps.error', { message: error.message })}</Notice>}
        {!data && !error && <p className="hint" role="status">{t('lamps.loading')}</p>}
        {data && (
          <>
            <Slider
              label={t('lampset.minBrightness')}
              hint={t('lampset.minBrightnessHint')}
              value={data.minBrightness}
              min={0}
              max={data.minBrightnessMax}
              format={(v) => `${v} %`}
              onSend={(v) => call((c) => c.setLampTiming(receiver.id, { minbrightness: v }))}
              def={0}
            />
            <Slider
              label={t('lampset.delay')}
              hint={t('lampset.delayHint')}
              value={data.delay}
              min={0}
              max={data.delayMax}
              step={10}
              format={(v) => `${v} ms`}
              onSend={(v) => call((c) => c.setLampTiming(receiver.id, { delay: v }))}
              def={0}
            />
            {data.smoothing !== null && (
              <>
                <Toggle
                  label={t('lampset.ownSmoothing')}
                  hint={t(data.smoothing >= 0 ? 'lampset.ownSmoothingHint' : 'lampset.followSmoothingHint')}
                  checked={data.smoothing >= 0}
                  onChange={(on) => {
                    // Switched on, it starts at the smoothing of all lamps
                    const v = on ? Math.min(data.smoothingMax, Math.max(0, Number(params?.phonesmoothing) || 0)) : -1
                    setData((d) => d && { ...d, smoothing: v })
                    call((c) => c.setLampTiming(receiver.id, { smoothing: v }))
                  }}
                  param={`lamps-${receiver.id}-smoothing`}
                />
                {data.smoothing >= 0 && (
                  <Slider
                    label={t('lampset.smoothing')}
                    value={data.smoothing}
                    min={0}
                    max={data.smoothingMax}
                    onSend={(v) => call((c) => c.setLampTiming(receiver.id, { smoothing: v }))}
                  />
                )}
              </>
            )}
            {reading && <p className="hint" role="status">{t(data.panels ? 'lampset.readingPanels' : 'lampset.reading')}</p>}
            {data.state === LAMP_LIST.FAILED && (
              <div className="notice notice-error" role="alert">
                <p>{t(data.panels ? 'lampset.failedPanels' : 'lampset.failed')}</p>
                <button type="button" className="btn" onClick={() => call((c) => c.getLamps(receiver.id, true))}>{t('lampset.retry')}</button>
              </div>
            )}
            {data.state === LAMP_LIST.READ && data.lamps.length === 0 && <p className="hint">{t('lampset.none')}</p>}
            {data.panels && data.lamps.length > 0 && <p className="hint">{t('lampset.panelsHint')}</p>}
            {data.lamps.map((l) => (
              <LampCard
                key={l.part}
                lamp={l}
                own={!hue && !data.panels}
                autoKey={hue ? 'lampset.zonesAuto' : data.panels ? 'lampset.zonesAutoPanel' : 'lampset.zonesAutoLamp'}
                zonable={data.zones > 0} dimmable={data.lampBrightness !== 0} onSet={(v) => setLamp(l.part, v)} onBlink={() => doBlink(l.part)} blinkNote={blink[l.part]} />
            ))}
          </>
        )}
      </div>
    </details>
  )
}
