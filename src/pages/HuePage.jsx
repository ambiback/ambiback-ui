import { useEffect, useId, useState } from 'react'
import Dialog from '../components/Dialog.jsx'
import HueLights from '../components/HueLights.jsx'
import LedLayoutCard from '../components/LedLayoutCard.jsx'
import ParamField from '../components/ParamField.jsx'
import ResetButton from '../components/ResetButton.jsx'
import Toggle from '../components/Toggle.jsx'
import { bridgeLights, bridgeRooms, discoverBridges, pairBridge } from '../lib/hue.js'
import { paramDef, visibleParams } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'

export default function HuePage() {
  const { params, status, value, api, caps, refresh } = useDevice()
  const { t, advanced } = usePrefs()
  const ipId = useId()
  const [ip, setIp] = useState(() => (params && params.huebridgeip) || '')
  const [msg, setMsg] = useState(null)
  const [pairing, setPairing] = useState(false)
  const [lights, setLights] = useState(null)
  const [rooms, setRooms] = useState([])
  const [askDisconnect, setAskDisconnect] = useState(false)
  const on = String(value('huesupportenabled')) === '1'
  const savedIp = value('huebridgeip') || ''
  const user = value('hueubridgeuser') || ''
  const connected = Boolean(savedIp && user)
  const httpsPage = typeof location !== 'undefined' && location.protocol === 'https:'

  const loadLights = async (ipArg = savedIp, userArg = user) => {
    try {
      const [list, roomList] = await Promise.all([
        bridgeLights(ipArg, userArg),
        bridgeRooms(ipArg, userArg).catch(() => []), // rooms only sort the list
      ])
      setRooms(roomList)
      setLights(list)
      setMsg(null)
    } catch (e) {
      setLights([])
      setMsg({ ok: false, text: t('hue.lightsFailed', { msg: e.message }) })
      return
    }
    // Lets the device read the lights again; the list above does not depend on it.
    api.client()?.refreshHue().catch(() => {})
  }

  useEffect(() => {
     
    if (connected && on && lights === null) loadLights()
  }, [connected, on]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!caps.hue) return <div className="page"><h1>{t('hue.title')}</h1><p className="hint">{t('hue.unsupported')}</p></div>

  const pair = async () => {
    const target = ip.trim()
    if (!target) return
    setPairing(true)
    setMsg({ ok: true, text: t('hue.pressLink') })
    try {
      const appId = `${(params && params.deviceid) || 'AmbiBack'}#AmbiBack`
      const { username, clientkey } = await pairBridge(target, appId)
      await api.setParam(paramDef('huebridgeip'), target)
      await api.setParam(paramDef('hueubridgeuser'), username)
      if (clientkey) await api.setParam(paramDef('hueclientkey'), clientkey)
      setMsg({ ok: true, text: t('hue.paired') })
      refresh()
    } catch (e) {
      setMsg({ ok: false, text: e.code === 'link' ? t('hue.linkNotPressed') : t('hue.pairFailed', { msg: e.message }) })
    } finally {
      setPairing(false)
    }
  }

  return (
    <div className="page">
      <h1>{t('hue.title')}</h1>

      <section className="card" aria-label={t('hue.title')} data-param="hue">
        <Toggle label={t('param.huesupportenabled')} checked={on} onChange={(v) => api.setParam(paramDef('huesupportenabled'), v ? 1 : 0)} saveKey="huesupportenabled" />
        {status && status.hueerror && <p className="note-error" role="alert">{status.hueerror}</p>}
      </section>

      {on && (
        <section className="card" aria-labelledby="bridge-h" data-param="huebridgeip">
          <h2 id="bridge-h">{t('hue.bridge')}</h2>
          {connected ? (
            <>
              <p className="note-ok">{t('hue.connectedTo', { ip: savedIp })}</p>
              <div className="row">
                <button type="button" className="btn" onClick={() => loadLights()}>{t('hue.reload')}</button>
                <button type="button" className="btn" onClick={() => setAskDisconnect(true)}>{t('hue.disconnect')}</button>
              </div>
            </>
          ) : (
            <>
              <p>{t('hue.howto')}</p>
              {httpsPage && <p className="hint">{t('hue.httpsNote')}</p>}
              <div className="field">
                <label htmlFor={ipId}>{t('hue.ip')}</label>
                <div className="connect-row">
                  <input id={ipId} type="text" inputMode="decimal" autoComplete="off" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.20" />
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      setMsg(null)
                      try {
                        const found = await discoverBridges()
                        if (found.length) setIp(found[0])
                        setMsg({ ok: found.length > 0, text: found.length ? t('hue.found', { n: found.length }) : t('hue.noneFound') })
                      } catch {
                        setMsg({ ok: false, text: t('hue.searchFailed') })
                      }
                    }}
                  >
                    {t('hue.search')}
                  </button>
                </div>
              </div>
              <button type="button" className="btn btn-primary" disabled={!ip.trim() || pairing} onClick={pair}>{pairing ? t('hue.pairing') : t('hue.pair')}</button>
            </>
          )}
          {msg && <p className={msg.ok ? 'hint' : 'note-error'} role="status">{msg.text}</p>}
        </section>
      )}

      {on && connected && (
        <section className="card" aria-labelledby="lights-h">
          <h2 id="lights-h">{t('hue.lights')}</h2>
          {lights === null && <p className="hint">{t('loading')}</p>}
          {lights && lights.length === 0 && <p className="hint">{t('hue.noLights')}</p>}
          {lights && lights.length > 0 && <HueLights lights={lights} rooms={rooms} bridge={{ ip: savedIp, user }} />}
        </section>
      )}

      {!caps.tvPage && caps.led && <LedLayoutCard />}

      {on && advanced && (
        <section className="card" aria-labelledby="hueadv-h">
          <h2 id="hueadv-h">{t('section.hue-advanced')}</h2>
          {visibleParams({ page: 'hue', section: 'hue-advanced', advanced: true, caps, params: null }).map((d) => <ParamField key={d.key} def={d} />)}
          <ResetButton id="hue:advanced" />
        </section>
      )}

      {askDisconnect && (
        <Dialog
          title={t('hue.disconnect')}
          confirmLabel={t('hue.disconnect')}
          cancelLabel={t('pulse.cancel')}
          onCancel={() => setAskDisconnect(false)}
          onConfirm={async () => {
            setAskDisconnect(false)
            await api.setParam(paramDef('hueubridgeuser'), '')
            await api.setParam(paramDef('hueclientkey'), '')
            setLights(null)
          }}
        >
          <p>{t('hue.disconnectText')}</p>
        </Dialog>
      )}
    </div>
  )
}
