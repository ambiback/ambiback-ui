import { useState } from 'react'
import CamDetect from '../components/CamDetect.jsx'
import CameraTuning from '../components/CameraTuning.jsx'
import CornerEditor from '../components/CornerEditor.jsx'
import LedLayout from '../components/LedLayout.jsx'
import ParamField from '../components/ParamField.jsx'
import Slider from '../components/Slider.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import { Advanced, BoolParam, PresetChoice } from '../components/ParamControls.jsx'
import {
  CAM_EXPOSURE_PRESETS, CAM_EXPOSURE_PRESETS_EASY, CAM_INNER_PRESETS, CAM_WB_PRESETS, paramDef,
} from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

export default function TvPage() {
  const { caps, value, api, params } = useDevice()
  const { t, advanced } = usePrefs()
  const [reload, setReload] = useState(0)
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
    <div className={`page ${caps.camera ? 'page-cols' : ''}`}>
      <h1>{t('tab.tv')}</h1>
      <div className={caps.camera ? 'col col-main' : undefined}>

      {caps.led && (
        <section className="card" aria-labelledby="leds-h">
          <h2 id="leds-h">{t(caps.bridge ? 'leds.title.bridge' : 'leds.title')}</h2>
          {caps.bridge && (
            <p className="hint" data-testid="bridge-layout-hint">
              {t('leds.bridgeHint')}
              {caps.hue && <> <a href="#/hue">{t('leds.bridgeHueLink')}</a></>}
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
      )}

      {caps.relay && (
        <section className="card" aria-labelledby="target-h">
          <h2 id="target-h">{t('target.heading')}</h2>
          <TargetPicker />
        </section>
      )}
      </div>

      <div className={caps.camera ? 'col col-side' : undefined}>
      {caps.camera && (
        <section className="card" aria-labelledby="cam-h">
          <h2 id="cam-h">{t('cam.title')}</h2>
          <CornerEditor reloadKey={reload} />
          <CamDetect onDone={() => setReload(Date.now())} />
          {has('camhmirror') && <BoolParam k="camhmirror" labelKey="param.camhmirror" />}
          {has('camvflip') && <BoolParam k="camvflip" labelKey="param.camvflip" />}
        </section>
      )}

      {caps.camera && (
        <section className="card" aria-labelledby="pic-h">
          <h2 id="pic-h">{t('cam.picture')}</h2>
          {has('campreset') && <PresetChoice k="campreset" presets={CAM_WB_PRESETS} labelKey="param.campreset" />}
          {has('camexposurepreset') && (
            <PresetChoice k="camexposurepreset" presets={advanced ? CAM_EXPOSURE_PRESETS : CAM_EXPOSURE_PRESETS_EASY} labelKey="param.camexposurepreset" hintKey="param.camexposurepreset.hint" />
          )}
          {has('caminnerpreset') && <PresetChoice k="caminnerpreset" presets={CAM_INNER_PRESETS} labelKey="param.caminnerpreset" />}
          {has('camautoonoff') && <BoolParam k="camautoonoff" labelKey="param.camautoonoff" hintKey="param.camautoonoff.hint" />}
          <Advanced titleKey="section.camera.advanced">
            {has('camautoonoffdelay') && <ParamField def={paramDef('camautoonoffdelay')} />}
          </Advanced>
        </section>
      )}

      </div>

      {caps.camera && advanced && <CameraTuning />}

      {!caps.led && !caps.camera && !caps.relay && <p className="hint">{t('tvpage.nothing')}</p>}
    </div>
  )
}
