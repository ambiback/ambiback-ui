import { useState } from 'react'
import CamDetect from '../components/CamDetect.jsx'
import CameraTuning from '../components/CameraTuning.jsx'
import Choice from '../components/Choice.jsx'
import CornerEditor from '../components/CornerEditor.jsx'
import ParamField from '../components/ParamField.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import Toggle from '../components/Toggle.jsx'
import { Advanced, BoolParam, PresetChoice } from '../components/ParamControls.jsx'
import {
  CAM_EXPOSURE_PRESETS, CAM_EXPOSURE_PRESETS_EASY, CAM_INNER_PRESETS, CAM_WB_PRESETS, CORNERS, paramDef, resolveParam,
} from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

// Where "Reset corners" puts them, as the app does (Corners.DEFAULT): a quarter in from each edge
const DEFAULT_CORNERS = { tl: [25, 25], tr: [75, 25], bl: [25, 75], br: [75, 75] }

/** A parameter with a range from the device that really is a range there (min below max). */
function hasRange(value, key) {
  const d = resolveParam(paramDef(key), value)
  return d.max > d.min
}

/**
 * The settings of a phone's camera in the cards of the app AmbiBack Cam:
 * which camera, exposure, frame rate and TV off. Side by side on a wide screen.
 */
function PhoneCameraCards() {
  const { params, value, api } = useDevice()
  const { t, advanced } = usePrefs()
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)
  const front = String(value('phonefrontcamera')) === '1'
  // The phone sends phonewidelens only when its back has a wide-angle camera of its own
  const lens = has('phonewidelens') && !front
  const zoom = has('phonezoom') && hasRange(value, 'phonezoom')
  const set = (k) => (v) => api.setParam(paramDef(k), v)
  const autoOff = String(value('camautoonoff')) === '1'
  const fpsTop = Number(value('phonemaxfpsmax')) || paramDef('phonemaxfps').max

  const which = (
    <section className="card" aria-labelledby="cam-which-h" data-card="which">
      <h2 id="cam-which-h">{t('phone.cam.which')}</h2>
      {has('phonefrontcamera') && (
        <Choice
          label={t('phone.cam.which')}
          hideLabel
          value={front ? 1 : 0}
          options={[{ value: 0, label: t('phone.cam.back') }, { value: 1, label: t('phone.cam.front') }]}
          onChange={set('phonefrontcamera')}
          saveKey="phonefrontcamera"
        />
      )}
      {lens && (
        <Choice
          label={t('phone.cam.lens')}
          hideLabel
          value={String(value('phonewidelens')) === '1' ? 1 : 0}
          options={[{ value: 0, label: t('phone.cam.lensNormal') }, { value: 1, label: t('phone.cam.lensWide') }]}
          onChange={set('phonewidelens')}
          saveKey="phonewidelens"
        />
      )}
      {zoom && <ParamField def={paramDef('phonezoom')} stepButtons={{ less: t('phone.cam.zoomOut'), more: t('phone.cam.zoomIn') }} />}
      {(lens || zoom) && <p className="hint">{t(lens ? 'phone.cam.lensHint' : 'phone.cam.zoomHint')}</p>}
      {advanced && has('camdetaillevel') && <ParamField def={paramDef('camdetaillevel')} />}
    </section>
  )

  // The app sets the exposure from the TV picture: no correction or lock by hand then
  const tvExposure = has('phonetvexposure') && String(value('phonetvexposure')) === '1'
  const exposure = (has('phoneexposure') || has('phonelockexposure') || has('phonetvexposure')) && (
    <section className="card" aria-labelledby="cam-exp-h" data-card="exposure">
      <h2 id="cam-exp-h">{t('phone.exposure.title')}</h2>
      {has('phonetvexposure') && <ParamField def={paramDef('phonetvexposure')} />}
      {!tvExposure && has('phoneexposure') && hasRange(value, 'phoneexposure') && <ParamField def={paramDef('phoneexposure')} />}
      {!tvExposure && has('phonelockexposure') && <ParamField def={paramDef('phonelockexposure')} />}
      <p className="hint">{t(tvExposure ? 'param.phonetvexposure.hint' : 'phone.exposure.hint')}</p>
    </section>
  )

  const fps = has('phonemaxfps') && hasRange(value, 'phonemaxfps') && (
    <section className="card" aria-labelledby="cam-fps-h" data-card="fps">
      <h2 id="cam-fps-h">{t('phone.fps.title')}</h2>
      <ParamField def={paramDef('phonemaxfps')} />
      <p className="hint">{t('phone.fps.hint', { n: fpsTop })}</p>
    </section>
  )

  const tvOff = has('camautoonoff') && (
    <section className="card" aria-labelledby="cam-off-h" data-card="tvoff">
      <h2 id="cam-off-h">{t('phone.tvoff.title')}</h2>
      <Toggle label={t('phone.tvoff.switch')} checked={autoOff} onChange={(on) => set('camautoonoff')(on ? 1 : 0)} saveKey="camautoonoff" />
      {autoOff && has('phoneoffthreshold') && (
        <>
          <ParamField def={paramDef('phoneoffthreshold')} />
          <p className="hint">{t('phone.tvoff.hint')}</p>
        </>
      )}
    </section>
  )

  return (
    <>
      <div className="col col-main">{which}{exposure}</div>
      <div className="col col-side">{fps}{tvOff}</div>
    </>
  )
}

/**
 * The camera: picture, corners, exposure and where its colours go. The LEDs
 * at the TV are a page of their own, shown only while the camera drives LEDs
 * itself; with a target the camera takes the target's LED layout.
 * A phone has its own few camera settings and none of the firmware's tuning,
 * in the cards of its app.
 */
export default function CameraPage() {
  const { caps, params, api } = useDevice()
  const { t, advanced } = usePrefs()
  const [reload, setReload] = useState(0)
  const [resetting, setResetting] = useState(false)
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)

  if (caps.phone) {
    const resetCorners = async () => {
      setResetting(true)
      for (const [i, k] of CORNERS.entries()) await api.setCorner(i, ...DEFAULT_CORNERS[k])
      setResetting(false)
      setReload(Date.now())
    }
    return (
      <div className="page page-cols">
        <h1>{t('tab.camera')}</h1>
        <section className="card" aria-labelledby="cam-h">
          <h2 id="cam-h">{t('cam.title')}</h2>
          <div className="cam-split">
            <CornerEditor reloadKey={reload} />
            <div>
              <CamDetect onDone={() => setReload(Date.now())} />
              {has('phoneautocorners') && <ParamField def={paramDef('phoneautocorners')} />}
              {params && params.camerapoint && (
                <button type="button" className="btn btn-text" disabled={resetting} onClick={resetCorners}>{t('phone.corners.reset')}</button>
              )}
            </div>
          </div>
        </section>
        <PhoneCameraCards />
      </div>
    )
  }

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
          {has('camautoonoff') && <BoolParam k="camautoonoff" labelKey="param.camautoonoff" hintKey="param.camautoonoff.hint" />}
          <Advanced titleKey="section.camera.advanced">
            {has('camautoonoffdelay') && <ParamField def={paramDef('camautoonoffdelay')} />}
          </Advanced>
        </section>
      </div>

      {advanced && <CameraTuning />}
    </div>
  )
}
