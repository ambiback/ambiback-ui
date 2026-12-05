import { useState } from 'react'
import CamDetect from '../components/CamDetect.jsx'
import CameraTuning from '../components/CameraTuning.jsx'
import CornerEditor from '../components/CornerEditor.jsx'
import ParamField from '../components/ParamField.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import { Advanced, BoolParam, ListedParams, PresetChoice } from '../components/ParamControls.jsx'
import {
  CAM_EXPOSURE_PRESETS, CAM_EXPOSURE_PRESETS_EASY, CAM_INNER_PRESETS, CAM_WB_PRESETS, paramDef,
} from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

/**
 * The camera: picture, corners, exposure and where its colours go. The LEDs
 * at the TV are a page of their own, shown only while the camera drives LEDs
 * itself; with a target the camera takes the target's LED layout.
 * A phone has its own few camera settings and none of the firmware's tuning.
 */
export default function CameraPage() {
  const { caps, params } = useDevice()
  const { t, advanced } = usePrefs()
  const [reload, setReload] = useState(0)
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)

  return (
    <div className="page page-cols">
      <h1>{t('tab.camera')}</h1>
      <div className="col col-main">
        <section className="card" aria-labelledby="cam-h">
          <h2 id="cam-h">{t('cam.title')}</h2>
          <CornerEditor reloadKey={reload} />
          <CamDetect onDone={() => setReload(Date.now())} />
          {has('camhmirror') && <BoolParam k="camhmirror" labelKey="param.camhmirror" />}
          {has('camvflip') && <BoolParam k="camvflip" labelKey="param.camvflip" />}
        </section>
      </div>

      <div className="col col-side">
        {caps.relay && (
          <section className="card" aria-labelledby="target-h">
            <h2 id="target-h">{t('target.heading')}</h2>
            <TargetPicker />
            {caps.relayTarget && <p className="hint" data-testid="layout-from-target">{t('target.layoutFromTarget')}</p>}
            {caps.tvPage && (
              <p className="hint" data-testid="layout-own">
                {t('target.layoutOwn')} <a href="#/tv">{t('target.layoutLink')}</a>
              </p>
            )}
          </section>
        )}

        <section className="card" aria-labelledby="pic-h">
          <h2 id="pic-h">{t('cam.picture')}</h2>
          {has('campreset') && <PresetChoice k="campreset" presets={CAM_WB_PRESETS} labelKey="param.campreset" />}
          {has('camexposurepreset') && (
            <PresetChoice k="camexposurepreset" presets={advanced ? CAM_EXPOSURE_PRESETS : CAM_EXPOSURE_PRESETS_EASY} labelKey="param.camexposurepreset" hintKey="param.camexposurepreset.hint" />
          )}
          {has('caminnerpreset') && <PresetChoice k="caminnerpreset" presets={CAM_INNER_PRESETS} labelKey="param.caminnerpreset" />}
          {has('camautoonoff') && <BoolParam k="camautoonoff" labelKey="param.camautoonoff" hintKey={caps.phone ? 'param.camautoonoff.hintPhone' : 'param.camautoonoff.hint'} />}
          {caps.phone && <ListedParams page="camera" section="phone" />}
          {caps.phone && advanced && has('camdetaillevel') && <ParamField def={paramDef('camdetaillevel')} />}
          {!caps.phone && (
            <Advanced titleKey="section.camera.advanced">
              {has('camautoonoffdelay') && <ParamField def={paramDef('camautoonoffdelay')} />}
            </Advanced>
          )}
        </section>
      </div>

      {advanced && !caps.phone && <CameraTuning />}
    </div>
  )
}
