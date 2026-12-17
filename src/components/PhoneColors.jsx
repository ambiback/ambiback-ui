import { paramDef } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import BlackMeasure from './BlackMeasure.jsx'
import Notice from './Notice.jsx'
import ParamField from './ParamField.jsx'

// Above this black level dark film scenes turn black too (BlackLevel.HIGH of the app)
const BLACK_HIGH = 64
const NEUTRAL = { phonesaturation: 100, phonewarmth: 0, phoneblacklevel: 0, phoneautoblack: 0 }

/**
 * Colours of a phone in the logic of the app AmbiBack Cam: saturation and
 * warmth, then either the black level the phone measures by itself or the
 * slider, a notice when the slider is high, "Measure now" while the light runs
 * and "Reset colours" when anything is not neutral.
 */
export default function PhoneColors({ running }) {
  const { params, value, api } = useDevice()
  const { t } = usePrefs()
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)
  const field = (k) => {
    if (!has(k)) return null
    const hintKey = `param.${k}.hint`
    return <ParamField key={k} def={paramDef(k)} hint={t(hintKey)} />
  }
  const auto = String(value('phoneautoblack')) === '1'
  const black = Number(value('phoneblacklevel')) || 0
  const neutral = Object.entries(NEUTRAL).every(([k, v]) => !has(k) || Number(value(k)) === v)

  const reset = async () => {
    for (const [k, v] of Object.entries(NEUTRAL)) {
      if (has(k) && Number(value(k)) !== v) await api.setParam(paramDef(k), v)
    }
  }

  return (
    <section className="card" aria-labelledby="phone-colors-h" data-param="phonecolors">
      <h2 id="phone-colors-h">{t('phone.colors')}</h2>
      {field('phonesaturation')}
      {field('phonewarmth')}
      {field('phoneautoblack')}
      {!auto && field('phoneblacklevel')}
      {!auto && has('phoneblacklevel') && black > BLACK_HIGH && <Notice>{t('black.high')}</Notice>}
      {has('phoneblacklevel') && <BlackMeasure auto={auto} running={running} />}
      {!neutral && (
        <p className="card-foot">
          <button type="button" className="btn btn-text" onClick={reset}>{t('phone.colors.reset')}</button>
        </p>
      )}
    </section>
  )
}
