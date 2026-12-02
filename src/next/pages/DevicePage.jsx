import { useId } from 'react'
import ConnectForm from '../components/ConnectForm.jsx'
import OldUiLink from '../components/OldUiLink.jsx'
import { hostOf } from '../api/device.js'
import { useDevice, usePrefs } from '../state/context.js'

function signalWord(rssi, t) {
  const n = Number(rssi)
  if (!Number.isFinite(n) || n === 0) return null
  if (n >= -60) return t('signal.good')
  if (n >= -72) return t('signal.ok')
  return t('signal.weak')
}

export default function DevicePage() {
  const { params, status, base, target } = useDevice()
  const { t, advanced, setAdvanced, langChoice, setLang } = usePrefs()
  const advId = useId()
  const langId = useId()

  const rows = []
  if (params) {
    rows.push([t('device.name'), (status && status.devicename) || params.devicename])
    rows.push([t('device.firmware'), params.deviceversion])
    rows.push([t('device.address'), params.deviceip || (base ? hostOf(base) : '')])
    if (status && status.wifinetwork) {
      const word = signalWord(status.wifirssi, t)
      rows.push([t('device.wifi'), `${status.wifinetwork}${word ? ` (${t('device.signal')}: ${word}, ${status.wifirssi} dBm)` : ''}`])
    }
    if (advanced) rows.push([t('device.type'), params.devicetype])
  }

  return (
    <div className="page">
      <h1>{t('device.title')}</h1>

      {rows.length > 0 && (
        <section className="card">
          <dl className="facts">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || t('unknown')}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {!(target && target.sameOrigin && params) && (
        <section className="card" aria-labelledby="conn-h">
          <h2 id="conn-h">{params ? t('device.change') : t('connect.title')}</h2>
          {!params && <p className="hint">{t('connect.intro')}</p>}
          <ConnectForm />
        </section>
      )}

      {params && (
        <section className="card" aria-labelledby="wiz-h" data-param="wizard">
          <h2 id="wiz-h">{t('wiz.invite.title')}</h2>
          <p className="hint">{t('wiz.again.text')}</p>
          <a className="btn" href="#/wizard">{t('wiz.again')}</a>
        </section>
      )}

      <section className="card" aria-labelledby="view-h">
        <h2 id="view-h">{t('settings.title')}</h2>
        <div className="field switch-row" data-param="advanced">
          <label htmlFor={advId}>
            {t('settings.advanced')}
            <span className="hint">{t('settings.advanced.hint')}</span>
          </label>
          <input id={advId} type="checkbox" role="switch" className="switch" checked={advanced} onChange={(e) => setAdvanced(e.target.checked)} />
        </div>
        <div className="field" data-param="lang">
          <label htmlFor={langId}>{t('settings.language')}</label>
          <select id={langId} value={langChoice} onChange={(e) => setLang(e.target.value)}>
            <option value="auto">{t('lang.auto')}</option>
            <option value="de">{t('lang.de')}</option>
            <option value="en">{t('lang.en')}</option>
          </select>
        </div>
      </section>

      <OldUiLink hash="system" />
    </div>
  )
}
