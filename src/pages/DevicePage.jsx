import { useId, useState } from 'react'
import ConnectForm from '../components/ConnectForm.jsx'
import { ConfirmAction, DeviceKey, ParamSetter, PhoneDeviceKey, RawView } from '../components/DeviceTools.jsx'
import FirmwareCard from '../components/FirmwareCard.jsx'
import PhoneLicense from '../components/PhoneLicense.jsx'
import ParamField from '../components/ParamField.jsx'
import { ListedParams } from '../components/ParamControls.jsx'
import TargetPicker from '../components/TargetPicker.jsx'
import WifiCard from '../components/WifiCard.jsx'
import TextField from '../components/TextField.jsx'
import { hostOf } from '../api/device.js'
import { paramDef, visibleParams } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import { getClaimKey, KEYS, read, write } from '../state/storage.js'
import Notice from '../components/Notice.jsx'

function signalWord(rssi, t) {
  const n = Number(rssi)
  if (!Number.isFinite(n) || n === 0) return null
  if (n >= -60) return t('signal.good')
  if (n >= -72) return t('signal.ok')
  return t('signal.weak')
}

function Group({ id, titleKey, children }) {
  const { t } = usePrefs()
  return (
    <details className="advanced group" data-group={id}>
      <summary>{t(titleKey)}</summary>
      <div className="advanced-body">{children}</div>
    </details>
  )
}

function SectionParams({ section }) {
  const { caps, params } = useDevice()
  const { t } = usePrefs()
  const defs = visibleParams({ page: 'device', section, advanced: true, caps, params })
  return defs.map((d) => {
    const hintKey = `param.${d.key}.hint`
    const hint = t(hintKey)
    return <ParamField key={d.key} def={d} hint={hint === hintKey ? undefined : hint} />
  })
}

function DreamscreenTools() {
  const { api } = useDevice()
  const { t } = usePrefs()
  const [nets, setNets] = useState([])
  const [ssid, setSsid] = useState('')
  const [msg, setMsg] = useState(null)
  const call = async (fn) => {
    setMsg(null)
    try {
      const r = await fn(api.client())
      setMsg({ ok: true, text: typeof r === 'string' ? r : t('save.saved') })
      return r
    } catch (err) {
      setMsg({ ok: false, text: err.message })
      return null
    }
  }
  return (
    <>
      <div className="row">
        <button type="button" className="btn" onClick={() => call((c) => c.refreshDreamscreen())}>{t('ds.refresh')}</button>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            const r = await call((c) => c.scanNetworks())
            if (r && r.networks) setNets(Object.values(r.networks).map((n) => n && n.SSID).filter(Boolean))
          }}
        >
          {t('ds.scan')}
        </button>
      </div>
      <div className="field">
        <label htmlFor="ds-ssid">{t('ds.ssid')}</label>
        <div className="connect-row">
          <input id="ds-ssid" type="text" list="ds-nets" value={ssid} onChange={(e) => setSsid(e.target.value)} autoComplete="off" />
          <datalist id="ds-nets">{nets.map((n) => <option key={n} value={n} />)}</datalist>
          <button type="button" className="btn" disabled={!ssid.trim()} onClick={() => call((c) => c.addDreamscreenToNetwork(ssid.trim()))}>{t('ds.add')}</button>
        </div>
      </div>
      {msg && <Notice error={!msg.ok} role="status">{msg.text}</Notice>}
    </>
  )
}

export default function DevicePage() {
  const { params, status, base, target, caps, value, api } = useDevice()
  const { t, advanced, setAdvanced, langChoice, setLang } = usePrefs()
  const advId = useId()
  const langId = useId()
  const pollId = useId()
  const [poll, setPoll] = useState(() => read(KEYS.poll, '5'))
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)
  // Easy shows the device key only when one is stored; a claimed device asks for it when needed.
  const hasKey = Boolean(getClaimKey(base || window.location.origin))

  const rows = []
  if (params) {
    rows.push([t('device.address'), params.deviceip || (base ? hostOf(base) : '')])
    if (status && status.wifinetwork) {
      const word = signalWord(status.wifirssi, t)
      rows.push([t('device.wifi'), `${status.wifinetwork}${word ? ` (${t('device.signal')}: ${word}, ${status.wifirssi} dBm)` : ''}`])
    }
    if (caps.phone) rows.push([t('phone.appVersion'), params.deviceversion])
    if (advanced) {
      rows.push([t('device.type'), params.devicetype])
      rows.push([t('device.id'), params.deviceid])
      rows.push([t('device.mac'), params.devicemac])
    }
  }

  const infoCard = (
    <>
      {params && (
        <section className="card" aria-label={t('device.title')}>
          <TextField label={t('device.name')} value={value('devicename')} onSend={(v) => v && api.setParam(paramDef('devicename'), v)} saveKey="devicename" />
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
    </>
  )
  const connectCard = (
    <>
      {!(target && target.sameOrigin && params) && (
        <section className="card" aria-labelledby="conn-h">
          <h2 id="conn-h">{params ? t('device.change') : t('connect.title')}</h2>
          {!params && <p className="hint">{t('connect.intro')}</p>}
          <ConnectForm />
        </section>
      )}
    </>
  )
  const viewCard = (
    <>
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
        {advanced && (
          <div className="field" data-param="poll">
            <label htmlFor={pollId}>{t('settings.poll')}</label>
            <select id={pollId} value={poll} onChange={(e) => { setPoll(e.target.value); write(KEYS.poll, e.target.value) }}>
              {['2', '5', '10', '30'].map((s) => <option key={s} value={s}>{t('settings.pollEvery', { s })}</option>)}
            </select>
          </div>
        )}
      </section>
    </>
  )
  const advancedCard = (
    <>
      {params && advanced && (
        <section className="card" aria-labelledby="adv-h">
          <h2 id="adv-h">{t('device.advanced')}</h2>
          {!caps.phone && <Group id="general" titleKey="section.general"><SectionParams section="general" /></Group>}
          {has('wifino11b') && <Group id="wifi" titleKey="section.wifi"><SectionParams section="wifi" /></Group>}
          {has('deviceapenabled') && (
            <Group id="ap" titleKey="section.ap">
              <SectionParams section="ap" />
              <dl className="facts">
                <div><dt>{t('ap.ssid')}</dt><dd>{params.deviceapssid || t('unknown')}</dd></div>
                <div><dt>{t('ap.pass')}</dt><dd>{params.deviceappass ? '••••••' : t('unknown')}</dd></div>
              </dl>
            </Group>
          )}
          {caps.relay && <Group id="relay" titleKey="section.relay"><SectionParams section="relay" /></Group>}
          {caps.dreamscreen && (
            <Group id="dreamscreen" titleKey="section.dreamscreen">
              <SectionParams section="dreamscreen" />
              <DreamscreenTools />
            </Group>
          )}
          {!caps.phone && (
            <Group id="debug" titleKey="section.debug">
              <SectionParams section="debug" />
              <ConfirmAction k="wps" label={t('wps.button')} title={t('wps.title')} text={t('wps.text')} confirm={t('wps.button')} run={(c) => c.startWps()} />
            </Group>
          )}
          <Group id="paramsetter" titleKey="section.paramsetter"><ParamSetter /></Group>
          <Group id="raw" titleKey="section.raw"><RawView /></Group>
        </section>
      )}
    </>
  )

  if (params && caps.phone) {
    // A phone: the cards of its app's Device page. Wide: licence and remote control on the
    // left (the long cards), running for weeks and the device on the right.
    return (
      <div className="page page-cols">
        <h1>{t('device.title')}</h1>
        <div className="col col-main">
          {caps.phoneLicense && <PhoneLicense />}
          <section className="card" aria-labelledby="phone-remote-h">
            <h2 id="phone-remote-h">{t('phone.remote.title')}</h2>
            {caps.phoneSetKey && <PhoneDeviceKey />}
            {!caps.phoneSetKey && (advanced || hasKey || caps.keyOnAll) && <DeviceKey />}
            <p className="hint">{t('phone.appHint')}</p>
          </section>
        </div>
        <div className="col col-side">
          {visibleParams({ page: 'device', section: 'phone', advanced, caps, params }).length > 0 && (
            <section className="card" aria-labelledby="phone-always-h">
              <h2 id="phone-always-h">{t('phone.always.title')}</h2>
              <ListedParams page="device" section="phone" />
            </section>
          )}
          {infoCard}
          {viewCard}
          {connectCard}
          {advancedCard}
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <h1>{t('device.title')}</h1>

      {infoCard}

      {params && caps.relay && !caps.tvPage && !caps.cameraPage && (
        <section className="card" aria-labelledby="target-h">
          <h2 id="target-h">{t('target.heading')}</h2>
          <TargetPicker />
        </section>
      )}

      {params && !caps.phone && <FirmwareCard />}

      {caps.wifiSwitch && <WifiCard />}

      {params && !caps.phone && (
        <section className="card" aria-labelledby="act-h">
          <h2 id="act-h">{t('device.actions')}</h2>
          <div className="field" data-param="wizard">
            <a className="btn" href="#/wizard">{t('wiz.again')}</a>
            <p className="hint">{t(caps.camera ? 'wiz.again.text' : 'wiz.again.textNoCam')}</p>
          </div>
          <ConfirmAction
            k="reboot"
            label={t('reboot.button')}
            title={t('reboot.title')}
            text={t('reboot.text')}
            confirm={t('reboot.button')}
            run={(c) => c.reboot()}
          />
          {(advanced || hasKey) && <DeviceKey />}
        </section>
      )}

      {connectCard}

      {viewCard}

      {advancedCard}
    </div>
  )
}
