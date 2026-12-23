import { useState } from 'react'
import { cloudDevice, GOVEE_MODE, GOVEE_SIDES, goveeName, segmentCount, suggestSides } from '../lib/govee.js'
import { decodeDirection, encodeDirection } from '../params/schema.js'
import { usePrefs } from '../state/context.js'
import { useOptimistic } from '../state/useOptimistic.js'
import Choice from './Choice.jsx'
import { LedLayoutView } from './LedLayout.jsx'
import Notice from './Notice.jsx'
import Slider from './Slider.jsx'
import TextField from './TextField.jsx'

/**
 * How one Govee light lies around the TV: one colour per segment or one for
 * the whole light, segments per side, start and direction, brightness, name.
 * Each change goes to `/setgoveelight` through `write(values)`.
 */
export default function GoveeLight({ light, govee, maxSegments, write }) {
  const { t } = usePrefs()
  const [get, set] = useOptimistic(write)
  // Segments a side had before it was switched off
  const [before, setBefore] = useState({})
  const name = goveeName(light, govee)
  const single = Number(get('mode', light.mode)) === GOVEE_MODE.SINGLE
  const sides = Object.fromEntries(GOVEE_SIDES.map((s) => [s, Number(get(s, light.sides[s]))]))
  const count = segmentCount(sides)
  const { corner, cw } = decodeDirection(get('direction', light.direction))
  const account = cloudDevice(govee, light.id)
  const differs = !single && account && account.segments > 0 && account.segments !== count

  // A light needs at least one segment, so the last side stays on
  const toggleSide = (s) => {
    if (sides[s] === 0) set({ [s]: Math.min(before[s] || suggestSides(count)[s] || 1, maxSegments - count) || 1 })
    else if (sides[s] < count) {
      setBefore((b) => ({ ...b, [s]: sides[s] }))
      set({ [s]: 0 })
    }
  }

  return (
    <details className="card card-fold" data-fold={`govee-${light.slot}`} data-govee-setup={light.slot}>
      <summary>
        <span className="fold-title">{t('govee.setup', { name })}</span>
        <span className="hint">{t('govee.setup.hint')}</span>
      </summary>
      <div className="fold-body">
        <Choice
          label={t('govee.mode')}
          value={single ? GOVEE_MODE.SINGLE : GOVEE_MODE.SEGMENTS}
          options={[{ value: GOVEE_MODE.SEGMENTS, label: t('govee.mode.segments') }, { value: GOVEE_MODE.SINGLE, label: t('govee.mode.single') }]}
          onChange={(v) => set({ mode: Number(v) })}
          hint={t(single ? 'govee.mode.singleHint' : 'govee.mode.segmentsHint')}
        />
        <div className="lampsetup-layout">
          <p className="hint">{t(single ? 'govee.sides.single' : 'govee.sides.segments')}</p>
          <LedLayoutView
            corner={corner}
            cw={cw}
            on={(s) => sides[s] > 0}
            onSide={toggleSide}
            label={t('lampsetup.drawing', { name })}
            onCorner={single ? undefined : (c) => set({ direction: encodeDirection(c, cw) })}
            onDirection={single ? undefined : (v) => set({ direction: encodeDirection(corner, v) })}
          />
          {!single && GOVEE_SIDES.map((s) => (
            <Slider
              key={s}
              label={t('govee.segments', { side: t(`side.${s}`) })}
              value={sides[s]}
              min={count - sides[s] > 0 ? 0 : 1}
              max={Math.max(1, maxSegments - (count - sides[s]))}
              showNumber
              stepButtons={{ less: t('govee.less', { side: t(`side.${s}`) }), more: t('govee.more', { side: t(`side.${s}`) }) }}
              onSend={(v) => set({ [s]: v })}
            />
          ))}
          {!single && <p className="hint" data-testid="govee-count">{t('govee.count', { n: count, max: maxSegments })}</p>}
          {differs && (
            <>
              <Notice data-testid="govee-differs">{t('govee.differs', { n: account.segments, set: count })}</Notice>
              <button type="button" className="btn" onClick={() => set(suggestSides(account.segments))}>{t('govee.useSuggestion', { n: account.segments })}</button>
            </>
          )}
        </div>
        <Slider
          label={t('govee.brightness')}
          value={get('brightness', light.brightness)}
          min={1}
          max={100}
          format={(v) => `${v} %`}
          def={100}
          onSend={(v) => set({ brightness: v })}
        />
        <TextField label={t('govee.name')} value={get('name', light.name)} onSend={(v) => set({ name: v })} />
      </div>
    </details>
  )
}
