import { useRef, useState } from 'react'
import { readSetup } from '../lib/lamps.js'
import { decodeDirection, encodeDirection } from '../params/schema.js'
import { usePrefs } from '../state/context.js'
import { LedLayoutView } from './LedLayout.jsx'
import Notice from './Notice.jsx'
import Slider from './Slider.jsx'
import Toggle from './Toggle.jsx'

/**
 * How a lamp of the phone lies around the TV, like the lamp cards of the app:
 * one colour for the whole lamp, the LEDs or sections per side, start corner
 * and direction, and the brightness of an AmbiBack device. Each change goes to
 * `/setreceiver` through `write(values)`, which answers with the list.
 */
export default function ReceiverSetup({ receiver, write }) {
  const { t } = usePrefs()
  // A change shows at once and stays until the phone's answer is in
  const [over, setOver] = useState({})
  const turn = useRef({})
  const s = readSetup(receiver)
  if (!s.any) return null

  const set = (values) => {
    const keys = Object.keys(values)
    const mine = {}
    for (const k of keys) {
      turn.current[k] = (turn.current[k] || 0) + 1
      mine[k] = turn.current[k]
    }
    setOver((o) => ({ ...o, ...values }))
    Promise.resolve(write(values)).finally(() => {
      setOver((o) => {
        const next = { ...o }
        for (const k of keys) if (turn.current[k] === mine[k]) delete next[k]
        return next
      })
    })
  }
  const get = (k, v) => (k in over ? over[k] : v)

  const name = receiver.name || receiver.ip
  const single = s.single === null ? false : Boolean(get('single', s.single))
  const layout = s.layout && {
    horizontal: get('horizontal', s.layout.horizontal),
    vertical: get('vertical', s.layout.vertical),
    direction: get('direction', s.layout.direction),
  }
  const { corner, cw } = decodeDirection(layout ? layout.direction : 1)
  const ambiback = receiver.kind === 'ambiback'
  const setTotal = layout ? 2 * (Number(layout.horizontal) + Number(layout.vertical)) : 0
  const differs = layout && !single && s.count > 0 && setTotal !== s.count

  return (
    <details className="card card-fold" data-fold={`setup-${receiver.id}`} data-setup={receiver.id}>
      <summary>
        <span className="fold-title">{t(ambiback ? 'lampsetup.titleDevice' : 'lampsetup.title', { name })}</span>
        <span className="hint">{t(ambiback ? 'lampsetup.hintDevice' : 'lampsetup.hint')}</span>
      </summary>
      <div className="fold-body">
        {s.single !== null && (
          <Toggle
            label={t('lampsetup.single')}
            hint={t(single ? 'lampsetup.singleOn' : 'lampsetup.singleOff')}
            checked={single}
            onChange={(on) => set({ single: on ? 1 : 0 })}
            param={`setup-${receiver.id}-single`}
          />
        )}
        {differs && (
          <Notice data-testid="lamp-count-differs">{t('lampsetup.countDiffers', { set: setTotal, count: s.count })}</Notice>
        )}
        {layout && !single && (
          <div className="lampsetup-layout" data-testid="lamp-layout">
            <Slider
              label={t(s.leds ? 'lampsetup.ledsHorizontal' : 'lampsetup.partsHorizontal')}
              value={layout.horizontal}
              min={Math.min(s.layout.minHorizontal, s.layout.maxHorizontal)}
              max={s.layout.maxHorizontal}
              showNumber
              onSend={(v) => set({ horizontal: v })}
            />
            <Slider
              label={t(s.leds ? 'lampsetup.ledsVertical' : 'lampsetup.partsVertical')}
              value={layout.vertical}
              min={Math.min(s.layout.minVertical, s.layout.maxVertical)}
              max={s.layout.maxVertical}
              showNumber
              onSend={(v) => set({ vertical: v })}
            />
            <LedLayoutView
              corner={corner}
              cw={cw}
              label={t('lampsetup.drawing', { name })}
              onCorner={(c) => set({ direction: encodeDirection(c, cw) })}
              onDirection={(v) => set({ direction: encodeDirection(corner, v) })}
            />
          </div>
        )}
        {s.brightness !== null && (
          <Slider
            label={t('lampsetup.brightness')}
            hint={t('lampsetup.brightnessHint')}
            value={get('brightness', s.brightness)}
            min={5}
            max={255}
            showNumber
            onSend={(v) => set({ brightness: v })}
          />
        )}
      </div>
    </details>
  )
}
