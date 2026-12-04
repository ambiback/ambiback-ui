import { useEffect, useState } from 'react'
import ConnectForm from './components/ConnectForm.jsx'
import Shell from './components/Shell.jsx'
import DevicePage from './pages/DevicePage.jsx'
import HuePage from './pages/HuePage.jsx'
import LightPage from './pages/LightPage.jsx'
import TvPage from './pages/TvPage.jsx'
import Wizard from './wizard/Wizard.jsx'
import { routeFromHash } from './routes.js'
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

  // A device without a TV page (the bridge) shows its layout on the Hue page.
  const noTv = route === 'tv' && !!params && !caps.tvPage
  useEffect(() => {
    if (noTv) window.location.replace(`${window.location.pathname}${window.location.search}#/hue`)
  }, [noTv])

  useEffect(() => {
    document.getElementById('main')?.scrollTo?.(0, 0)
    window.scrollTo(0, 0)
  }, [route])

  let page
  if (route === 'device') page = <DevicePage />
  else if (!params) page = <Waiting />
  else if (route === 'wizard') page = <Wizard />
  else if (route === 'hue' || noTv) page = <HuePage />
  else if (route === 'tv') page = <TvPage />
  else page = <LightPage />

  return <Shell route={noTv ? 'hue' : route} hideNav={route === 'wizard' && !!params}>{page}</Shell>
}
