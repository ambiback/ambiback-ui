import { useEffect, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import Notice from './Notice.jsx'

/**
 * Phone: the lamps of its own Hue area ("AmbiBack <id>") on one bridge, each
 * with a switch. Hidden when the phone's app has no /gethuelights.
 */
export default function HueOwnArea({ bridge }) {
  const { api, keyVersion } = useDevice()
  const { t } = usePrefs()
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading') // loading, ready, hidden, failed
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  // Read again after the device key was accepted (keyVersion)
  useEffect(() => {
    let alive = true
    const client = api.client()
    if (!client) return undefined
    client.getHueLights(bridge).then(
      (d) => {
        if (!alive) return
        setData(d)
        setState('ready')
      },
      // An older app answers 404: no own area to set from here
      (err) => { if (alive) setState(err.kind === 'http' ? 'hidden' : 'failed') },
    )
    return () => { alive = false }
  }, [api, bridge, keyVersion])

  if (state === 'hidden') return null
  const lights = data && Array.isArray(data.lights) ? data.lights : []
  const chosen = lights.filter((l) => String(l.on) === '1').map((l) => l.id)

  const change = async (id, on) => {
    const next = on ? [...chosen, id] : chosen.filter((x) => x !== id)
    if (next.length === 0) {
      setProblem(t('hueOwn.last'))
      return
    }
    setBusy(true)
    setProblem('')
    try {
      setData(await api.client().setHueLights(bridge, next))
    } catch (err) {
      setProblem(/full/i.test(err.message) ? t('hueOwn.full') : t('hueOwn.failed'))
    }
    setBusy(false)
  }

  return (
    <section className="card" data-hue-own={bridge} aria-labelledby={`hue-own-${bridge}`}>
      <h2 id={`hue-own-${bridge}`}>{t('hueOwn.title', { name: data && data.area ? data.area : 'AmbiBack' })}</h2>
      <p className="hint">{t('hueOwn.hint')}</p>
      {state === 'loading' && <p className="hint" role="status">{t('lamps.loading')}</p>}
      {state === 'failed' && <Notice error role="alert">{t('hueOwn.unreachable')}</Notice>}
      {state === 'ready' && lights.length === 0 && <p className="hint">{t('hueOwn.none')}</p>}
      <ul className="lamps">
        {lights.map((l, i) => (
          <li key={l.id} className="lamp">
            <span className="lamp-text"><span className="lamp-name">{l.name || t('hueOwn.lamp', { n: i + 1 })}</span></span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={String(l.on) === '1'}
              disabled={busy}
              aria-label={t('lamps.switch', { name: l.name || t('hueOwn.lamp', { n: i + 1 }) })}
              onChange={(e) => change(l.id, e.target.checked)}
            />
          </li>
        ))}
      </ul>
      <div role="status" aria-live="polite">
        {busy && <p className="hint">{t('hueOwn.working')}</p>}
        {problem && <Notice error>{problem}</Notice>}
      </div>
    </section>
  )
}
