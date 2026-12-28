import { readSetup } from '../lib/lamps.js'
import { decodeDirection, encodeDirection } from '../params/schema.js'
import { usePrefs } from '../state/context.js'
import { useOptimistic } from '../state/useOptimistic.js'
import Choice from './Choice.jsx'
import { LedLayoutView } from './LedLayout.jsx'
import Notice from './Notice.jsx'
import Slider from './Slider.jsx'
import Toggle from './Toggle.jsx'

/**
 * How a lamp of the phone lies around the TV, like the lamp cards of the app:
 * one colour for the whole lamp, the LEDs or sections per side, start corner
 * and direction, two light bars of a Govee lamp (with a test light) and the
 * brightness of an AmbiBack device. Each change goes to `/setreceiver` through
 * `write(values)`, which answers with the list.
 */
export default function ReceiverSetup({ receiver, write }) {
  const { t } = usePrefs()
  const [get, set] = useOptimistic(write)
  const s = readSetup(receiver)
  if (!s.any) return null

  const name = receiver.name || receiver.ip
  const single = s.single === null ? false : Boolean(get('single', s.single))
  // A Govee lamp: segments around the TV, two light bars or one colour
  const twoBars = s.twoBars !== null && !single && Boolean(get('twobars', s.twoBars))
  const mode = single ? 'single' : twoBars ? 'bars' : 'segments'
  const setMode = (m) => set(m === 'single' ? { single: 1 } : { single: 0, twobars: m === 'bars' ? 1 : 0 })
  const bars = s.bars || { segments: 6, minSegments: 1, maxSegments: 30, barsswapped: 0, leftflip: 0, rightflip: 0 }
  const bar = (k) => Number(get(k, bars[k]))
  const layout = s.layout && {
    horizontal: get('horizontal', s.layout.horizontal),
    vertical: get('vertical', s.layout.vertical),
    direction: get('direction', s.layout.direction),
  }
  const { corner, cw } = decodeDirection(layout ? layout.direction : 1)
  const ambiback = receiver.kind === 'ambiback'
  const setTotal = layout ? 2 * (Number(layout.horizontal) + Number(layout.vertical)) : 0
  const differs = layout && !single && !twoBars && s.count > 0 && setTotal !== s.count

  return (
    <details className="card card-fold" data-fold={`setup-${receiver.id}`} data-setup={receiver.id}>
      <summary>
        <span className="fold-title">{t(ambiback ? 'lampsetup.titleDevice' : 'lampsetup.title', { name })}</span>
        <span className="hint">{t(ambiback ? 'lampsetup.hintDevice' : 'lampsetup.hint')}</span>
      </summary>
      <div className="fold-body">
        {s.twoBars !== null && (
          <Choice
            label={t('govee.mode')}
            value={mode}
            options={[
              { value: 'segments', label: t('govee.mode.segments') },
              { value: 'single', label: t('govee.mode.single') },
              { value: 'bars', label: t('govee.mode.bars') },
            ]}
            onChange={setMode}
            hint={t(twoBars ? 'govee.mode.barsHint' : single ? 'govee.mode.singleHint' : 'govee.mode.segmentsHint')}
          />
        )}
        {twoBars && (
          <div data-testid="lamp-bars">
            <Slider
              label={t('govee.bars.segments')}
              value={get('barsegments', bars.segments)}
              min={bars.minSegments}
              max={bars.maxSegments}
              showNumber
              stepButtons={{ less: t('govee.bars.less'), more: t('govee.bars.more') }}
              onSend={(v) => set({ barsegments: v })}
            />
            {['barsswapped', 'leftflip', 'rightflip'].map((k) => (
              <Toggle key={k} label={t(`govee.bars.${k}`)} checked={bar(k) === 1} onChange={(on) => set({ [k]: on ? 1 : 0 })} param={`setup-${receiver.id}-${k}`} />
            ))}
            <div className="lampsetup-layout">
              <p className="hint">{t('govee.bars.testHint')}</p>
              <button type="button" className="btn" onClick={() => write({ test: 1 })}>{t('govee.bars.test')}</button>
            </div>
          </div>
        )}
        {s.single !== null && s.twoBars === null && (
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
        {layout && !single && !twoBars && (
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
