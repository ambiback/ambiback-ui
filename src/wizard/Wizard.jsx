import { useEffect, useId, useRef, useState } from 'react'
import CamDetect from '../components/CamDetect.jsx'
import CornerEditor from '../components/CornerEditor.jsx'
import LedLayout from '../components/LedLayout.jsx'
import { BoolParam } from '../components/ParamControls.jsx'
import Slider from '../components/Slider.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import { paramDef } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { getLastColor, setWizardState } from '../state/storage.js'
import { restoreCalls, runCalls, sideTestPlan, snapshotLight, wizardSteps } from './steps.js'

const TEST_COLORS = [
  { id: 'red', hex: 'FF0000' },
  { id: 'green', hex: '00FF00' },
  { id: 'blue', hex: '0000FF' },
  { id: 'white', hex: 'FFFFFF' },
]
const SIDE_MS = 1500
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

function NameStep({ name, setName }) {
  const { t } = usePrefs()
  const id = useId()
  return (
    <>
      <p>{t('wiz.name.text')}</p>
      <div className="field">
        <label htmlFor={id}>{t('device.name')}</label>
        <input id={id} type="text" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </div>
    </>
  )
}

function SideTest({ snapRef }) {
  const { api, value, refresh } = useDevice()
  const { t } = usePrefs()
  const [side, setSide] = useState(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    const c = api.client()
    if (!c) return
    setBusy(true)
    const snap = snapshotLight(value, snapRef.current ? snapRef.current.lastColor : '')
    const plan = sideTestPlan(snap)
    try {
      await c.setParam('setambientpreset', 0)
      await c.setColor('FFFFFF')
      for (const f of plan.frames) {
        setSide(f.side)
        await runCalls(c, f.calls)
        await wait(SIDE_MS)
      }
    } catch {
      // restore below in any case
    }
    setSide(null)
    try {
      await runCalls(c, plan.restore)
      await runCalls(c, restoreCalls(snap))
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return (
    <div className="sidetest">
      <button type="button" className="btn" onClick={run} disabled={busy}>{t('wiz.leds.test')}</button>
      <p className="hint" role="status" aria-live="polite">
        {side ? t('wiz.leds.testing', { side: t(`side.${side}`) }) : t('wiz.leds.testHint')}
      </p>
    </div>
  )
}

function LedsStep({ snapRef }) {
  const { value, api } = useDevice()
  const { t } = usePrefs()
  return (
    <>
      <p>{t('wiz.leds.text')}</p>
      <LedLayout />
      {['horizontal', 'vertical'].map((k) => {
        const d = paramDef(k)
        return <Slider key={k} label={t(`param.${k}`)} value={value(k)} min={d.min} max={d.max} showNumber onSend={(v) => api.setParam(d, v)} saveKey={k} />
      })}
      <SideTest snapRef={snapRef} />
    </>
  )
}

function CameraStep() {
  const { t } = usePrefs()
  const [reload, setReload] = useState(0)
  return (
    <>
      <p>{t('wiz.cam.text')}</p>
      <CornerEditor reloadKey={reload} />
      <BoolParam k="camhmirror" labelKey="param.camhmirror" />
      <BoolParam k="camvflip" labelKey="param.camvflip" />
      <p>{t('wiz.cam.detect')}</p>
      <CamDetect onDone={() => setReload(Date.now())} />
    </>
  )
}

function ColorsStep() {
  const { api } = useDevice()
  const { t } = usePrefs()
  const [shown, setShown] = useState(null)
  return (
    <>
      <p>{t('wiz.colors.text')}</p>
      <div className="testcolors" role="group" aria-label={t('wiz.colors.title')}>
        {TEST_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`btn testcolor ${shown === c.id ? 'is-on' : ''}`}
            style={{ '--swatch': `#${c.hex}` }}
            aria-pressed={shown === c.id}
            onClick={() => {
              setShown(c.id)
              api.client()?.setParam('setambientpreset', 0).then(() => api.client()?.setColor(c.hex)).catch(() => {})
            }}
          >
            <span className="testcolor-dot" aria-hidden="true" />
            {t(`swatch.${c.id}`)}
          </button>
        ))}
      </div>
      <p className="hint">{t('wiz.colors.hint')}</p>
    </>
  )
}

export default function Wizard() {
  const { caps, value, api, base, params, refresh } = useDevice()
  const { t } = usePrefs()
  const steps = wizardSteps(caps)
  const [i, setI] = useState(0)
  const [name, setName] = useState(() => (params && params.devicename) || '')
  const snapRef = useRef(null)
  const headRef = useRef(null)
  const step = steps[Math.min(i, steps.length - 1)]

  // Remember how the light looked before any test.
  useEffect(() => {
    if (!snapRef.current && params) snapRef.current = snapshotLight(value, getLastColor(base))
  }, [params, value, base])

  useEffect(() => {
    headRef.current?.focus()
  }, [i])

  const restore = async () => {
    const c = api.client()
    if (c && snapRef.current) {
      try {
        await runCalls(c, restoreCalls(snapRef.current))
      } catch {
        // the user sees the mode on the Light page
      }
      refresh()
    }
  }

  const leave = async (state) => {
    setWizardState(base, state)
    await restore()
    window.location.hash = '#/light'
  }

  const saveStep = async () => {
    if (step === 'name' && name.trim() && name.trim() !== (params && params.devicename)) {
      await api.setParam(paramDef('devicename'), name.trim())
    }
    if (step === 'colors') await restore()
  }

  const next = async () => {
    await saveStep()
    if (step === 'done') return leave('done')
    setI((n) => Math.min(n + 1, steps.length - 1))
  }

  const skip = async () => {
    if (step === 'colors') await restore()
    setI((n) => Math.min(n + 1, steps.length - 1))
  }

  const total = steps.length - 1 // "done" is not counted
  const num = Math.min(i + 1, total)

  return (
    <div className="wizard">
      <header className="wizard-head">
        <div>
          <p className="wizard-progress-text">{step === 'done' ? t('wiz.finished') : t('wiz.progress', { n: num, total })}</p>
          <div className="wizard-progress" aria-hidden="true"><span style={{ width: `${(step === 'done' ? 1 : num / total) * 100}%` }} /></div>
        </div>
        <button type="button" className="btn btn-plain" onClick={() => leave('skipped')}>{t('wiz.later')}</button>
      </header>
      <section className="card wizard-body" aria-labelledby="wiz-h">
        <h1 id="wiz-h" tabIndex={-1} ref={headRef}>{t(`wiz.${step}.title`)}</h1>
        {step === 'name' && <NameStep name={name} setName={setName} />}
        {step === 'leds' && <LedsStep snapRef={snapRef} />}
        {step === 'camera' && <CameraStep />}
        {step === 'target' && (<><p>{t('wiz.target.text')}</p><TargetPicker /></>)}
        {step === 'colors' && <ColorsStep />}
        {step === 'done' && <p>{t('wiz.done.text')}</p>}
      </section>
      <footer className="wizard-foot">
        {i > 0 && step !== 'done' ? (
          <button type="button" className="btn" onClick={() => setI((n) => Math.max(0, n - 1))}>{t('wiz.back')}</button>
        ) : <span />}
        <div className="wizard-foot-right">
          {step !== 'done' && <button type="button" className="btn btn-plain" onClick={skip}>{t('wiz.skip')}</button>}
          <button type="button" className="btn btn-primary" onClick={next}>{step === 'done' ? t('wiz.finish') : t('wiz.next')}</button>
        </div>
      </footer>
    </div>
  )
}
