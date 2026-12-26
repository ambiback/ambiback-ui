import { useCallback, useEffect, useId, useState } from 'react'
import { known } from '../lib/lamps.js'
import { readScan, wifiInputError, wifiProgress } from '../lib/wifi.js'
import { useDevice, usePrefs } from '../state/context.js'
import Dialog from './Dialog.jsx'
import Notice from './Notice.jsx'

/**
 * Another Wi-Fi network for the controller. The firmware tries it after a
 * restart and goes back to the old one if it fails; the old one stays as backup.
 */
export default function WifiCard() {
  const { api } = useDevice()
  const { t } = usePrefs()
  const id = useId()
  const [info, setInfo] = useState(null)
  const [nets, setNets] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const [ask, setAsk] = useState(null) // { ssid, password } waiting for the confirmation
  const [change, setChange] = useState(null) // { ssid, state }
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setInfo(await api.client().getWifi())
    } catch {
      // shown by the connection state of the page
    }
  }, [api])

  useEffect(() => {
    const timer = setTimeout(load, 0)
    return () => clearTimeout(timer)
  }, [load])

  const waiting = change && change.state === 'wait'
  const since = change && change.since
  useEffect(() => {
    if (!waiting) return undefined
    let stop = false
    let timer = 0
    const poll = async () => {
      let got = null
      try {
        got = await api.client().getWifi()
      } catch {
        // restarting or on its way to the other network
      }
      if (stop) return
      const state = wifiProgress(got, Date.now() - since)
      if (got) setInfo(got)
      if (state !== 'wait') setChange((c) => ({ ...c, state }))
      else timer = setTimeout(poll, 3000)
    }
    timer = setTimeout(poll, 3000)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [waiting, since, api])

  const failed = (err) => setError(err.kind === 'claimed' ? null : known(t, `wifi.error.${err.message}`, err.message))

  const scan = async () => {
    setError(null)
    setScanning(true)
    try {
      setNets(readScan(await api.client().scanNetworks()))
    } catch (err) {
      failed(err)
    }
    setScanning(false)
  }

  const send = async (next) => {
    setAsk(null)
    setError(null)
    try {
      const sent = Date.now()
      await api.client().setWifi(next.ssid, next.password)
      setPassword('')
      setChange({ ssid: next.ssid, state: 'wait', since: sent })
    } catch (err) {
      failed(err)
    }
  }

  const saved = info ? [info.main, info.backup].filter(Boolean) : []
  const isSaved = saved.includes(ssid)
  const picked = nets && nets.find((n) => n.ssid === ssid)
  const other = info && saved.find((s) => s !== info.ssid)

  const submit = (e) => {
    e.preventDefault()
    const wrong = wifiInputError(ssid, password) || (!password && !isSaved && picked && !picked.open ? 'password' : null)
    if (wrong) return setError(t(`wifi.error.invalid ${wrong}`))
    setError(null)
    // No password for a saved network: the device uses the saved one
    return setAsk({ ssid, password: password || (isSaved ? null : '') })
  }

  return (
    <details className="card card-fold" data-fold="wifi" data-param="wifiswitch">
      <summary>
        <span className="fold-title">{t('wifi.title')}</span>
        <span className="hint">{info && info.ssid ? t('wifi.now', { ssid: info.ssid }) : ''}</span>
      </summary>
      <div className="fold-body">
        <p className="hint">{t('wifi.text')}</p>
        {info && info.onbackup === 1 && !change && <Notice>{t('wifi.onBackup', { main: info.main, backup: info.backup })}</Notice>}
        {other && !waiting && (
          <div className="row">
            <button type="button" className="btn" onClick={() => setAsk({ ssid: other, password: null })}>{t('wifi.useSaved', { ssid: other })}</button>
          </div>
        )}
        <div className="row">
          <button type="button" className="btn" disabled={scanning || Boolean(waiting)} onClick={scan}>{t(scanning ? 'wifi.scanning' : 'wifi.scan')}</button>
        </div>
        {nets && nets.length === 0 && <p className="hint">{t('wifi.none')}</p>}
        <form onSubmit={submit}>
          {nets && nets.length > 0 && (
            <div className="field">
              <label htmlFor={`${id}-n`}>{t('wifi.found')}</label>
              <select id={`${id}-n`} value={picked ? ssid : ''} onChange={(e) => setSsid(e.target.value)}>
                <option value="">{t('wifi.choose')}</option>
                {nets.map((n) => (
                  <option key={n.ssid} value={n.ssid}>{`${n.ssid} (${n.rssi} dBm${n.open ? `, ${t('wifi.open')}` : ''})`}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor={`${id}-s`}>{t('wifi.ssid')}</label>
            <input id={`${id}-s`} type="text" autoComplete="off" autoCapitalize="none" spellCheck="false" value={ssid} onChange={(e) => setSsid(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-p`}>{t('wifi.password')}</label>
            <input id={`${id}-p`} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            {isSaved && <p className="hint">{t('wifi.savedPassword')}</p>}
          </div>
          <button type="submit" className="btn btn-primary" disabled={!ssid || Boolean(waiting)}>{t('wifi.connect')}</button>
        </form>
        <div role="status" aria-live="polite">
          {error && <Notice error>{error}</Notice>}
          {waiting && <Notice>{t('wifi.wait', { ssid: change.ssid })}</Notice>}
          {change && change.state === 'ok' && <Notice>{t(info && info.backup ? 'wifi.ok' : 'wifi.okNoBackup', { ssid: change.ssid, backup: info ? info.backup : '' })}</Notice>}
          {change && change.state === 'failed' && (
            <Notice error>{t('wifi.failed', { ssid: change.ssid, main: info ? info.ssid : '' })} {known(t, `wifi.reason.${info && info.reason}`, '')}</Notice>
          )}
          {change && change.state === 'lost' && <Notice error>{t('wifi.lost')}</Notice>}
        </div>
      </div>
      {ask && (
        <Dialog title={t('wifi.askTitle', { ssid: ask.ssid })} confirmLabel={t('wifi.connect')} cancelLabel={t('pulse.cancel')} onCancel={() => setAsk(null)} onConfirm={() => send(ask)}>
          <p>{t('wifi.askText')}</p>
          <p>{t('wifi.askSame')}</p>
        </Dialog>
      )}
    </details>
  )
}
