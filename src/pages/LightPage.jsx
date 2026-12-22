import { useState } from 'react'
import Choice from '../components/Choice.jsx'
import Dialog from '../components/Dialog.jsx'
import ModeTiles from '../components/ModeTiles.jsx'
import ParamField from '../components/ParamField.jsx'
import PhoneColors from '../components/PhoneColors.jsx'
import PhoneLicense from '../components/PhoneLicense.jsx'
import { ListedParams } from '../components/ParamControls.jsx'
import ResetButton from '../components/ResetButton.jsx'
import SaveNote from '../components/SaveNote.jsx'
import Slider from '../components/Slider.jsx'
import TvGlow from '../components/TvGlow.jsx'
import CamLiveSwitch from '../components/CamLiveSwitch.jsx'
import TvPicture from '../components/TvPicture.jsx'
import {
  analysedArea, BRIGHTNESS_PRESETS, CAM_INNER_PRESETS, COLOR_PRESETS, HEALTH_SCENES, isHealthScene, MODE, MOTION_PRESETS, paramDef, PHONE_INNER_DEPTH, PRESET_CUSTOM, readCorners, SCENES, SWATCHES, visibleParams,
} from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { useCamStill } from '../state/useCamStill.js'
import { useCamVideo } from '../state/useCamVideo.js'
import { HUE_SOLID_COLOR_VERSION } from '../state/caps.js'
import { getLastColor, getWizardState, KEYS, read, setLastColor, setWizardState, write } from '../state/storage.js'
import Notice from '../components/Notice.jsx'

const toPercent = (raw) => Math.max(1, Math.round((Number(raw) / 255) * 100))
const fromPercent = (pct) => Math.max(5, Math.min(255, Math.round((pct / 100) * 255)))

function sceneGradient(colors) {
  return colors ? `linear-gradient(90deg, ${colors.join(', ')})` : undefined
}

function Advanced({ section, titleKey, reset, children }) {
  const { advanced, t } = usePrefs()
  if (!advanced) return null
  return (
    <details className="advanced">
      <summary>{t(titleKey)}</summary>
      <div className="advanced-body">
        {children ?? null}
        {section && <SectionParams section={section} />}
        {reset && <ResetButton id={reset} />}
      </div>
    </details>
  )
}

function SectionParams({ section }) {
  const { caps, params, value } = useDevice()
  const { t } = usePrefs()
  const defs = visibleParams({ page: 'light', section, advanced: true, caps, params }).filter((d) => d.level === 'advanced')
  return defs.map((d) => {
    if (d.key === 'framedelay') {
      const min = Math.max(d.min, Number(value('framelength')) || d.min)
      return <ParamField key={d.key} def={{ ...d, min }} hint={t('param.framedelay.hint')} />
    }
    const hintKey = `param.${d.key}.hint`
    const hint = t(hintKey)
    return <ParamField key={d.key} def={d} hint={hint === hintKey ? undefined : hint} />
  })
}

/** A card that is either open, or folded away with its title and a hint. */
function FoldCard({ id, title, hint, folded, head, children }) {
  if (folded) {
    return (
      <details className="card card-fold" data-fold={id}>
        <summary>
          <span className="fold-title">{title}</span>
          {hint && <span className="hint">{hint}</span>}
        </summary>
        <div className="fold-body">{children}</div>
      </details>
    )
  }
  return (
    <section className="card" aria-labelledby={`${id}-h`}>
      <div className="card-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {head}
      </div>
      {children}
    </section>
  )
}

// A camera controller in camera mode: time between two pictures on the TV
const STILL_MS = 5000

export default function LightPage() {
  const { value, caps, params, api, base, status, askKey } = useDevice()
  const { t, advanced, lang, camLive } = usePrefs()
  const [lastColor, setLastColorState] = useState(() => getLastColor(base))
  const [askPulse, setAskPulse] = useState(null)
  const [wizardState, setWizardStateLocal] = useState(() => getWizardState(base))

  const mode = Number(value('ledmode'))
  const picture = mode === MODE.CAMERA || mode === MODE.VIDEO || mode === MODE.RELAY
  const preset = Number(value('ambientpreset'))
  const sides = {
    top: value('sidetop') !== '0',
    right: value('sideright') !== '0',
    bottom: value('sidebottom') !== '0',
    left: value('sideleft') !== '0',
  }
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)

  const camClient = api.client()
  // In camera mode the TV shows what the camera sees between the corners.
  // A phone sends its video; a camera controller too while the user has it on, else single pictures
  const showCam = mode === MODE.CAMERA && Boolean(camClient)
  const showVideo = showCam && (caps.camVideo || (caps.camVideoChoice && camLive))
  const video = useCamVideo(showVideo ? camClient.camVideoUrl() : '', caps.keyOnAll ? askKey : null)
  const still = useCamStill(showCam && caps.camVideoChoice && (!showVideo || video.failed) ? camClient : null, STILL_MS)
  const tvPicture = (showVideo && video.picture) || still

  // TV preview content
  const allScenes = [...SCENES, ...HEALTH_SCENES]
  const sceneObj = allScenes.find((s) => s.value === preset)
  let caption
  let note = null
  if (mode === MODE.AMBIENT) {
    if (preset > 0 && sceneObj) caption = t('tv.caption.scene', { scene: t(`scene.${preset}`) })
    else {
      const named = SWATCHES.find((s) => s.hex === lastColor)
      caption = named ? t('tv.caption.colorNamed', { name: t(`swatch.${named.id}`) }) : t(lastColor ? 'tv.caption.color' : 'tv.caption.colorUnknown')
    }
    note = t('tv.caption.note')
  } else {
    caption = t({ 0: 'tv.caption.off', 1: 'tv.caption.video', 3: 'tv.caption.camera', 4: 'tv.caption.relay', 5: 'tv.caption.demo' }[mode] || 'tv.caption.off')
  }

  const pickColor = (hex) => {
    const clean = hex.replace('#', '').toUpperCase()
    setLastColorState(clean)
    setLastColor(base, clean)
    api.setColor(clean)
  }

  const startScene = (s) => {
    if (s.pulses && read(KEYS.pulseNotice) !== '1') {
      setAskPulse(s)
      return
    }
    api.setScene(s.value, mode !== MODE.AMBIENT)
  }

  const health = isHealthScene(preset)
  const intensityDef = paramDef(health ? 'ambienthealthintensity' : 'ambientintensity')
  const speedDef = paramDef('ambientspeed')
  const brightnessDef = paramDef('brightness')
  const gainDef = paramDef('colorvaluegain')
  const formatGain = (v) => t('brightness.gainValue', { value: (Number(v) / 100).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 }) })
  const colorDef = paramDef('colorpreset')
  const motionDef = paramDef('motionpreset')
  const deviceName = (status && status.devicename) || (params && params.devicename) || ''
  // A phone's light runs in camera mode, "off" pauses it
  const running = mode === MODE.CAMERA

  const brightnessSlider = (
    <Slider
      label={t('brightness.title')}
      value={toPercent(value('brightness'))}
      min={1}
      max={100}
      step={1}
      format={(v) => t('brightness.value', { value: v })}
      onSend={(pct) => api.setParam(brightnessDef, fromPercent(pct))}
      def={toPercent(brightnessDef.def)}
      saveKey="brightness"
    />
  )

  // The analysed picture edge of a phone: shared level and, when the app has them, one per side
  const areaShared = String(value('caminnerpreset'))
  const areaOptions = CAM_INNER_PRESETS.map((o) => ({ value: o, label: t(`caminnerpreset.${o}`), sub: t('phone.area.depth', { n: Math.round(PHONE_INNER_DEPTH[o] * 100) }) }))
  const areaValues = caps.phone
    ? { caminnerpreset: value('caminnerpreset'), phoneareahori: value('phoneareahori'), phoneareavert: value('phoneareavert') }
    : params

  // A phone: brightness and smoothing together, like "Brightness and transitions" of its app
  const adjustCard = caps.phone && (
    <section className="card" aria-labelledby="phone-adjust-h" data-card="adjust">
      <h2 id="phone-adjust-h">{t('phone.adjust')}</h2>
      {/* A phone that boosts above 100 % lists phonebrightness instead */}
      {has('brightness') && !has('phonebrightness') && brightnessSlider}
      <ListedParams page="light" section="phone" />
      {/* The analysed band at the screen edge, like the firmware's "used picture edge" (app 0.9 and later) */}
      {has('caminnerpreset') && (
        <>
          {/* Shared level; 999 (custom) when the sides differ: then no chip is on */}
          <Choice
            label={t('param.caminnerpreset')}
            value={areaShared === String(PRESET_CUSTOM) ? undefined : areaShared}
            options={areaOptions}
            onChange={(o) => api.setParam(paramDef('caminnerpreset'), o)}
            saveKey="caminnerpreset"
            hint={t('phone.area.hint')}
          />
          {areaShared === String(PRESET_CUSTOM) && <p className="hint" data-testid="area-custom">{t('phone.area.custom')}</p>}
          {has('phoneareahori') && has('phoneareavert') && (
            <details className="advanced" data-fold="area-sides">
              <summary>{t('phone.area.separate')}</summary>
              <div className="advanced-body">
                <p className="hint">{t('phone.area.separateHint')}</p>
                {['phoneareahori', 'phoneareavert'].map((k) => (
                  <Choice
                    key={k}
                    label={t(`param.${k}`)}
                    value={value(k)}
                    options={areaOptions}
                    onChange={(o) => api.setParam(paramDef(k), o)}
                    saveKey={k}
                  />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  )

  const ambientCard = caps.ambient && (
        <FoldCard key="amb" id="amb" title={t('ambient.title')} head={<SaveNote k="ambientpreset" />} folded={picture} hint={t('fold.ambient.hint')}>

          {caps.solidColor ? (<>
          <h3 className="sub-h">{t('ambient.colors')}</h3>
          <div className="swatches" role="group" aria-label={t('ambient.colors')} data-param="ambientcolor">
            {SWATCHES.map((s) => {
              const on = mode === MODE.AMBIENT && preset === 0 && lastColor === s.hex
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`swatch ${on ? 'is-on' : ''}`}
                  style={{ '--swatch': `#${s.hex}` }}
                  aria-pressed={on}
                  aria-label={t(`swatch.${s.id}`)}
                  title={t(`swatch.${s.id}`)}
                  onClick={() => pickColor(s.hex)}
                />
              )
            })}
            <label className="swatch swatch-custom" title={t('ambient.custom')}>
              <span className="visually-hidden">{t('ambient.custom')}</span>
              <input
                type="color"
                value={`#${lastColor || 'FFB46B'}`}
                onChange={(e) => pickColor(e.target.value)}
              />
            </label>
          </div>
          </>) : (
            <p className="hint" data-param="ambientcolor">{t('ambient.noSolid', { min: HUE_SOLID_COLOR_VERSION, v: (params && params.deviceversion) || '?' })}</p>
          )}

          {caps.scenes && (
            <>
              <h3 className="sub-h">{t('ambient.scenes')}</h3>
              <div className="scenes" role="group" aria-label={t('ambient.scenes')} data-param="ambientscenes">
                {SCENES.filter((s) => s.value > 0).map((s) => {
                  const on = mode === MODE.AMBIENT && preset === s.value
                  return (
                    <button key={s.value} type="button" className={`scene ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => startScene(s)}>
                      <span className="scene-preview" style={{ background: sceneGradient(s.preview) }} aria-hidden="true" />
                      <span>{t(`scene.${s.value}`)}</span>
                    </button>
                  )
                })}
              </div>

              <h3 className="sub-h">{t('ambient.health')}</h3>
              <div className="scenes" role="group" aria-label={t('ambient.health')}>
                {HEALTH_SCENES.map((s) => {
                  const on = mode === MODE.AMBIENT && preset === s.value
                  return (
                    <button key={s.value} type="button" className={`scene ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => startScene(s)}>
                      <span className="scene-preview" style={{ background: sceneGradient(s.preview) }} aria-hidden="true" />
                      <span>{t(`scene.${s.value}`)}</span>
                    </button>
                  )
                })}
              </div>
              {health && (
                <p className="hint scene-info">
                  {t(`scene.${preset}.info`)}
                  {HEALTH_SCENES.find((s) => s.value === preset)?.pulses && <> {t('scene.pulseNote')}</>}
                </p>
              )}

              {has('ambientspeed') && (
                <Slider
                  label={t('param.ambientspeed')}
                  value={value('ambientspeed')}
                  min={speedDef.min}
                  max={speedDef.max}
                  step={1}
                  showNumber={advanced}
                  onSend={(v) => api.setParam(speedDef, v)}
                  def={speedDef.def}
                  saveKey="ambientspeed"
                />
              )}
              {has(intensityDef.key) && (
                <Slider
                  label={t(`param.${intensityDef.key}`)}
                  value={value(intensityDef.key)}
                  min={intensityDef.min}
                  max={intensityDef.max}
                  step={1}
                  showNumber={advanced}
                  onSend={(v) => api.setParam(intensityDef, v)}
                  def={intensityDef.def}
                  saveKey={intensityDef.key}
                />
              )}
              <Advanced titleKey="section.ambient.advanced" reset="light:ambient">
                {has(health ? 'ambientintensity' : 'ambienthealthintensity') && (
                  <ParamField def={paramDef(health ? 'ambientintensity' : 'ambienthealthintensity')} />
                )}
              </Advanced>
            </>
          )}
        </FoldCard>
  )

  const colorsCard = (has('colorpreset') || has('motionpreset')) && (
        <FoldCard key="col" id="col" title={t('colors.title')} folded={!picture} hint={t('fold.colors.hint')}>
          {has('colorpreset') && (
            <Choice
              label={t('colors.preset')}
              value={value('colorpreset')}
              options={[...COLOR_PRESETS, ...(String(value('colorpreset')) === String(PRESET_CUSTOM) ? [PRESET_CUSTOM] : [])]
                .map((o) => ({ value: o, label: o === PRESET_CUSTOM ? t('preset.custom') : t(`colorpreset.${o}`) }))}
              onChange={(o) => api.setParam(colorDef, o)}
              saveKey="colorpreset"
            />
          )}
          <Advanced section="colors" titleKey="section.colors.advanced" reset="light:colors">
            <p className="hint">{t('customHint')}</p>
          </Advanced>
          {has('motionpreset') && (
            <Choice
              label={t('motion.preset')}
              value={value('motionpreset')}
              options={[...MOTION_PRESETS, ...(String(value('motionpreset')) === String(PRESET_CUSTOM) ? [PRESET_CUSTOM] : [])]
                .map((o) => ({ value: o, label: o === PRESET_CUSTOM ? t('preset.custom') : t(`motionpreset.${o}`) }))}
              onChange={(o) => api.setParam(motionDef, o)}
              saveKey="motionpreset"
            />
          )}
          <Advanced section="motion" titleKey="section.motion.advanced" reset="light:motion">
            <p className="hint">{t('customHint')}</p>
          </Advanced>
        </FoldCard>
  )

  return (
    <div className="page page-light page-cols">
      <h1 className="visually-hidden">{t('tab.light')}{deviceName ? `: ${deviceName}` : ''}</h1>
      <div className="col col-main">
      <TvGlow
        mode={mode}
        sides={sides}
        color={lastColor ? `#${lastColor}` : null}
        scene={mode === MODE.AMBIENT && preset > 0 && sceneObj ? sceneObj.preview : null}
        caption={caption}
        note={note}
        area={mode === MODE.CAMERA ? analysedArea(areaValues, caps.phone) : null}
      >
        {tvPicture && <TvPicture src={tvPicture} corners={readCorners(params)} alt={t('cam.tvAlt')} />}
      </TvGlow>

      <ModeTiles />
      {showCam && caps.camVideoChoice && <section className="card" aria-label={t('cam.liveSwitch')}><CamLiveSwitch /></section>}
      {/* Where the light goes: next to the mode, not inside the brightness settings */}
      {caps.phone && caps.lamps && <p className="lamps-link"><a className="btn" href="#/lamps" data-testid="lamps-link">{t('lamps.link')}</a></p>}

      {has('brightness') && !caps.phone && (
        <section className="card" aria-label={t('brightness.title')}>
          {brightnessSlider}
          {!caps.phone && has('brightnesspreset') && (
            <Choice
              label={t('brightness.level')}
              value={value('brightnesspreset')}
              options={[...BRIGHTNESS_PRESETS, ...(String(value('brightnesspreset')) === String(PRESET_CUSTOM) ? [PRESET_CUSTOM] : [])]
                .map((o) => ({ value: o, label: o === PRESET_CUSTOM ? t('preset.custom') : t(`brightnesspreset.${o}`) }))}
              onChange={(o) => api.setParam(paramDef('brightnesspreset'), o)}
              saveKey="brightnesspreset"
            />
          )}
          {has('colorvaluegain') && (
            <Slider
              label={t('param.colorvaluegain')}
              value={Number(value('colorvaluegain'))}
              min={gainDef.min}
              max={gainDef.max}
              step={gainDef.step}
              format={formatGain}
              hint={t('brightness.gainHint')}
              onSend={(v) => api.setParam(gainDef, v)}
              def={gainDef.def}
              boost={gainDef.boost}
              saveKey="colorvaluegain"
            />
          )}
          {!caps.phone && <Advanced section="brightness" titleKey="section.brightness.advanced" reset="light:brightness" />}
        </section>
      )}

      {caps.phone && status && status.cooling === '1' && <Notice error role="status">{t('live.head.cooling')}</Notice>}
      {caps.phone && status && status.license === 'limited' && status.sessionleft != null && (
        <p className="hint" data-testid="session-left">
          {t('phone.sessionLeft', { m: Math.ceil(Number(status.sessionleft) / 60) })}
          {status.sessionpaused === '1' && <> {t('phone.sessionPaused')}</>}
        </p>
      )}
      {/* Free mode: the licence beside the TV, like the app's Light page */}
      {caps.phone && caps.phoneLicense && status && status.license === 'limited' && <PhoneLicense />}

      </div>

      <div className="col col-side">
        {picture ? <>{colorsCard}{ambientCard}</> : <>{ambientCard}{colorsCard}</>}
        {adjustCard}
        {caps.phone && has('phonesaturation') && <PhoneColors running={running} />}
      </div>

      {!wizardState && !caps.phone && (
        <section className="card card-invite" aria-labelledby="wiz-invite-h">
          <h2 id="wiz-invite-h">{t('wiz.invite.title')}</h2>
          <p>{t(caps.camera ? 'wiz.invite.text' : 'wiz.invite.textNoCam')}</p>
          <div className="row">
            <a className="btn btn-primary" href="#/wizard">{t('wiz.invite.start')}</a>
            <button type="button" className="btn btn-plain" onClick={() => { setWizardState(base, 'skipped'); setWizardStateLocal('skipped') }}>{t('wiz.invite.later')}</button>
          </div>
        </section>
      )}

      {askPulse && (
        <Dialog
          title={t('pulse.title')}
          confirmLabel={t('pulse.start')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setAskPulse(null)}
          onConfirm={() => {
            write(KEYS.pulseNotice, '1')
            const s = askPulse
            setAskPulse(null)
            api.setScene(s.value, mode !== MODE.AMBIENT)
          }}
        >
          <p>{t('pulse.text')}</p>
        </Dialog>
      )}
    </div>
  )
}
