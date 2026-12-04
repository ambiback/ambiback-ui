import LedLayout from './LedLayout.jsx'
import ParamField from './ParamField.jsx'
import Slider from './Slider.jsx'
import { Advanced } from './ParamControls.jsx'
import { paramDef } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

/**
 * LED count, start corner and direction. On LED and camera devices it sits on
 * the TV page; on the bridge, which has no LEDs, it is the picture layout and
 * sits on the Hue page next to the lamps it feeds.
 */
export default function LedLayoutCard({ hueLink = false }) {
  const { caps, value, api, params } = useDevice()
  const { t } = usePrefs()
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)
  const count = (k) => {
    const d = paramDef(k)
    return (
      <Slider
        label={t(`param.${k}`)}
        value={value(k)}
        min={d.min}
        max={d.max}
        step={1}
        showNumber
        onSend={(v) => api.setParam(d, v)}
        saveKey={k}
      />
    )
  }

  return (
    <section className="card" aria-labelledby="leds-h">
      <h2 id="leds-h">{t(caps.bridge ? 'leds.title.bridge' : 'leds.title')}</h2>
      {caps.bridge && (
        <p className="hint" data-testid="bridge-layout-hint">
          {t('leds.bridgeHint')}
          {hueLink && caps.hue && <> <a href="#/hue">{t('leds.bridgeHueLink')}</a></>}
        </p>
      )}
      <LedLayout />
      {count('horizontal')}
      {count('vertical')}
      <Advanced titleKey="section.leds.advanced">
        {['sidetopbrightness', 'siderightbrightness', 'sidebottombrightness', 'sideleftbrightness', 'colorred', 'colorgreen', 'colorblue']
          .filter(has)
          .map((k) => <ParamField key={k} def={paramDef(k)} />)}
      </Advanced>
    </section>
  )
}
