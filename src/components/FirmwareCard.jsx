import { useEffect, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import { compareVersions, firmwareOptions, fmt } from '../lib/firmware.js'
import Dialog from './Dialog.jsx'

const POLL_MS = 1000
const LIMIT_MS = 5 * 60 * 1000

/** Firmware: installed and newest version, update with confirmation and progress. */
export default function FirmwareCard() {
  const { params, api } = useDevice()
  const { t, advanced } = usePrefs()
  const [index, setIndex] = useState(null)
  const [check, setCheck] = useState('idle') // idle | checking | done | error | unsupported
  const [pick, setPick] = useState('')
  const [ask, setAsk] = useState(false)
  const [run, setRun] = useState(null) // { state: 'running' | 'done' | 'error', message }
  const installed = params && params.deviceversion
  const hasServer = params && params.firmwarebaseurl

  const doCheck = async () => {
    const c = api.client()
    if (!c) return
    setCheck('checking')
    try {
      const idx = await c.firmwareIndex()
      if (idx && idx.error) throw new Error(idx.error)
      setIndex(idx)
      setPick(fmt(idx))
      setCheck('done')
    } catch (err) {
      setCheck(err.kind === 'http' && /404/.test(err.message) ? 'unsupported' : 'error')
    }
  }

  useEffect(() => {
     
    if (hasServer) doCheck()
  }, [hasServer, installed]) // eslint-disable-line react-hooks/exhaustive-deps

  const options = firmwareOptions(index, advanced)
  const latest = index ? fmt(index) : null
  const newer = latest && compareVersions(latest, installed) > 0
  // Development builds can be newer than anything the update server offers.
  const ahead = latest && installed && compareVersions(installed, latest) > 0
  const force = index && Number(index.forceupdate) === 1
  const chosen = options.find((o) => o.version === pick)
  const direction = chosen ? compareVersions(chosen.version, installed) : 0 // 1 update, 0 same, -1 older
  const allowed = chosen && (force || compareVersions(chosen.version, installed) >= 0 || (index && Number(index.allowdowngrade) === 1))

  const start = async () => {
    setAsk(false)
    const c = api.client()
    if (!c) return
    setRun({ state: 'running', message: '' })
    try {
      const r = await c.autoUpdate(pick)
      if (!r || Number(r.status) !== 1) throw new Error((r && r.error) || t('fw.failed'))
    } catch (err) {
      setRun({ state: 'error', message: err.kind === 'claimed' ? t('fw.keyNeeded') : err.message })
      return
    }
    const began = Date.now()
    const poll = async () => {
      try {
        const s = await c.updateStatus()
        if (s && Number(s.status) === 0) {
          if (s.error) setRun({ state: 'error', message: s.error })
          else setRun({ state: 'done', message: Number(s.reboot) === 1 ? t('fw.rebooting') : t('fw.done') })
          return
        }
      } catch {
        // the device may be busy or already restarting
      }
      if (Date.now() - began > LIMIT_MS) {
        setRun({ state: 'error', message: t('fw.timeout') })
        return
      }
      setTimeout(poll, POLL_MS)
    }
    setTimeout(poll, POLL_MS)
  }

  return (
    <section className="card" aria-labelledby="fw-h" data-param="firmware">
      <h2 id="fw-h">{t('fw.title')}</h2>
      <dl className="facts">
        <div><dt>{t('fw.installed')}</dt><dd>{installed || t('unknown')}</dd></div>
        {latest && <div><dt>{t('fw.latest')}</dt><dd>{latest}</dd></div>}
      </dl>
      <div role="status" aria-live="polite">
        {!hasServer && <p className="hint">{t('fw.noServer')}</p>}
        {check === 'checking' && <p className="hint">{t('fw.checking')}</p>}
        {check === 'unsupported' && <p className="hint">{t('fw.tooOld')}</p>}
        {check === 'error' && <p className="note-error">{t('fw.checkFailed')}</p>}
        {check === 'done' && !newer && !force && <p className="note-ok">{ahead ? t('fw.ahead', { v: latest }) : t('fw.upToDate')}</p>}
        {run && run.state === 'running' && <p className="hint">{t('fw.running')}</p>}
        {run && run.state === 'done' && <p className="note-ok">{run.message}</p>}
        {run && run.state === 'error' && <p className="note-error">{run.message}</p>}
      </div>

      {advanced && options.length > 1 && (
        <div className="field">
          <label htmlFor="fw-pick">{t('fw.version')}</label>
          <select id="fw-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
            {options.map((o) => <option key={`${o.kind}${o.version}`} value={o.version}>{t(`fw.kind.${o.kind}`, { v: o.version })}</option>)}
          </select>
        </div>
      )}

      <div className="row">
        {hasServer && (
          <button type="button" className="btn" onClick={doCheck} disabled={check === 'checking'}>{t('fw.check')}</button>
        )}
        {(newer || force || advanced) && chosen && (
          <button type="button" className={direction > 0 ? 'btn btn-primary' : 'btn'} onClick={() => setAsk(true)} disabled={!allowed || (run && run.state === 'running')}>
            {t(direction > 0 ? 'fw.update' : direction < 0 ? 'fw.downgrade' : 'fw.reinstall', { v: pick })}
          </button>
        )}
        {advanced && (() => {
          const c = api.client()
          return c ? <a className="btn btn-plain" href={c.updatePageUrl()} target="_blank" rel="noreferrer">{t('fw.manual')}</a> : null
        })()}
      </div>

      {ask && (
        <Dialog title={t('fw.confirm.title')} confirmLabel={t('fw.confirm.ok')} cancelLabel={t('pulse.cancel')} onCancel={() => setAsk(false)} onConfirm={start}>
          <p>{t('fw.confirm.text', { from: installed || '?', to: pick })}</p>
        </Dialog>
      )}
    </section>
  )
}
