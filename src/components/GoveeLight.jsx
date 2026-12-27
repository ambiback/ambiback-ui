import { useState } from 'react'
import { cloudDevice, GOVEE_MAX_BAR_SEGMENTS, GOVEE_MODE, GOVEE_SIDES, goveeName, segmentCount, suggestSides } from '../lib/govee.js'
import { decodeDirection, encodeDirection } from '../params/schema.js'
import { usePrefs } from '../state/context.js'
import { useOptimistic } from '../state/useOptimistic.js'
import Choice from './Choice.jsx'
import { LedLayoutView } from './LedLayout.jsx'
import Notice from './Notice.jsx'
import Slider from './Slider.jsx'
import TextField from './TextField.jsx'
import Toggle from './Toggle.jsx'

/**
 * How one Govee light lies around the TV: one colour per segment, one for the
 * whole light or two bars left and right, segments per side, start and
 * direction, brightness, name. Each change goes to `/setgoveelight` through
 * `write(values)`, `onTest` shows which bar is where.
 */
export default function GoveeLight({ light, govee, maxSegments, write, onTest }) {
  const { t } = usePrefs()
  const [get, set] = useOptimistic(write)
  // Segments a side had before it was switched off
  const [before, setBefore] = useState({})
  const name = goveeName(light, govee)
  const mode = Number(get('mode', light.mode))
  const single = mode === GOVEE_MODE.SINGLE
  const bars = light.bars && mode === GOVEE_MODE.BARS
  const bar = (k) => Number(get(k, light.bars[k]))
  const sides = Object.fromEntries(GOVEE_SIDES.map((s) => [s, Number(get(s, light.sides[s]))]))
  const count = segmentCount(sides)
  const { corner, cw } = decodeDirection(get('direction', light.direction))
  const account = cloudDevice(govee, light.id)
  const differs = !single && !bars && account && account.segments > 0 && account.segments !== count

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
          value={mode}
          options={[
            { value: GOVEE_MODE.SEGMENTS, label: t('govee.mode.segments') },
            { value: GOVEE_MODE.SINGLE, label: t('govee.mode.single') },
            ...(light.bars ? [{ value: GOVEE_MODE.BARS, label: t('govee.mode.bars') }] : []),
          ]}
          onChange={(v) => set({ mode: Number(v) })}
          hint={t(bars ? 'govee.mode.barsHint' : single ? 'govee.mode.singleHint' : 'govee.mode.segmentsHint')}
        />
        {bars && (
          <>
            <Slider
              label={t('govee.bars.segments')}
              value={bar('barsegments')}
              min={1}
              max={GOVEE_MAX_BAR_SEGMENTS}
              showNumber
              stepButtons={{ less: t('govee.bars.less'), more: t('govee.bars.more') }}
              onSend={(v) => set({ barsegments: v })}
            />
            {['barsswapped', 'leftflip', 'rightflip'].map((k) => (
              <Toggle key={k} label={t(`govee.bars.${k}`)} checked={bar(k) === 1} onChange={(on) => set({ [k]: on ? 1 : 0 })} param={`govee-${light.slot}-${k}`} />
            ))}
            <div className="lampsetup-layout">
              <p className="hint">{t('govee.bars.testHint')}</p>
              <button type="button" className="btn" onClick={onTest}>{t('govee.bars.test')}</button>
            </div>
          </>
        )}
        {!bars && <div className="lampsetup-layout">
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
        </div>}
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
