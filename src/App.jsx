import { useEffect, useState } from 'react'
import ConnectForm from './components/ConnectForm.jsx'
import Shell from './components/Shell.jsx'
import DevicePage from './pages/DevicePage.jsx'
import GoveePage from './pages/GoveePage.jsx'
import HuePage from './pages/HuePage.jsx'
import LampsPage from './pages/LampsPage.jsx'
import LightPage from './pages/LightPage.jsx'
import LivePage from './pages/LivePage.jsx'
import CameraPage from './pages/CameraPage.jsx'
import TvPage from './pages/TvPage.jsx'
import Wizard from './wizard/Wizard.jsx'
import { routeFor, routeFromHash } from './routes.js'
import { useDevice, usePrefs } from './state/context.js'

function useRoute() {
  const [route, setRoute] = useState(() => routeFromHash(window.location.hash))
  useEffect(() => {
    // Rewrite old routes (#/ambient …) to the new names once, keeping the query.
    const fix = () => {
      const r = routeFromHash(window.location.hash)
      if (window.location.hash !== `#/${r}`) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/${r}`)
      }
      setRoute(r)
    }
    fix()
    window.addEventListener('hashchange', fix)
    return () => window.removeEventListener('hashchange', fix)
  }, [])
  return route
}

function Waiting() {
  const { conn, target } = useDevice()
  const { t } = usePrefs()
  if (target && conn === 'connecting') {
    return <p className="waiting" role="status">{t('conn.connecting')}</p>
  }
  return (
    <div className="page">
      <h1>{t('connect.title')}</h1>
      <section className="card">
        <p className="hint">{t('connect.intro')}</p>
        <ConnectForm />
      </section>
    </div>
  )
}

export default function App() {
  const route = useRoute()
  const { params, caps } = useDevice()

  // A page this device does not have leads to the one that holds its
  // settings: #/tv on the bridge to Hue, on a relaying camera to Camera.
  const shown = params ? routeFor(route, caps) : route
  useEffect(() => {
    if (shown !== route) window.location.replace(`${window.location.pathname}${window.location.search}#/${shown}`)
  }, [shown, route])

  useEffect(() => {
    document.getElementById('main')?.scrollTo?.(0, 0)
    window.scrollTo(0, 0)
  }, [route])

  let page
  if (route === 'device') page = <DevicePage />
  else if (!params) page = <Waiting />
  else if (shown === 'wizard') page = <Wizard />
  else if (route === 'live') page = <LivePage />
  else if (shown === 'lamps') page = <LampsPage />
  else if (shown === 'hue') page = <HuePage />
  else if (shown === 'govee') page = <GoveePage />
  else if (shown === 'tv') page = <TvPage />
  else if (shown === 'camera') page = <CameraPage />
  else page = <LightPage />

  return <Shell route={shown} hideNav={shown === 'wizard' && !!params}>{page}</Shell>
}
