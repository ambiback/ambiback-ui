import { useState } from 'react'
import { hostOf } from '../api/device.js'
import { isEmbedded } from '../lib/compat.js'
import DeviceSwitcher from './DeviceSwitcher.jsx'
import KeyDialog from './KeyDialog.jsx'
import SearchDialog from './SearchDialog.jsx'
import { useDevice, usePrefs } from '../state/context.js'

const TABS = [
  { id: 'light', icon: <><circle cx="12" cy="10" r="5" /><path d="M9.5 18h5M10 21h4" /></> },
  { id: 'tv', icon: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8" /></>, need: 'tvPage' },
  { id: 'camera', icon: <><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>, need: 'cameraPage' },
  // A lamp with a shade: the bulb is the Light tab
  { id: 'lamps', icon: <><path d="M8.5 4h7l3.5 8H5z" /><path d="M12 12v8M8 20.5h8" /></>, need: 'lamps' },
  { id: 'hue', icon: <><path d="M12 3v4M5.5 14a6.5 6.5 0 0 1 13 0z" /><path d="M10 17.5a2 2 0 0 0 4 0" /></>, need: 'hue' },
  // Hue and Govee on one controller: one tab, the page switches between them
  { id: 'lights', icon: <><path d="M8.5 4h7l3.5 8H5z" /><path d="M12 12v8M8 20.5h8" /></>, need: 'lights', label: 'tab.lamps', routes: ['hue', 'govee'] },
  { id: 'govee', icon: <><path d="M4 15c0-6 3-9 8-9s8 3 8 9" /><path d="M4 19v.01M8 19v.01M12 19v.01M16 19v.01M20 19v.01" /></>, need: 'govee' },
  { id: 'live', icon: <path d="M3 12h4l2.5-6 5 12 2.5-6h4" /> },
  { id: 'device', icon: <><rect x="6" y="3" width="12" height="18" rx="2" /><path d="M10 7h4M12 17h.01" /></> },
]

function connText(conn, t) {
  return t({ online: 'conn.online', connecting: 'conn.connecting', offline: 'conn.offline', retrying: 'conn.retrying', none: 'conn.none' }[conn])
}

export default function Shell({ route, hideNav = false, children }) {
  const { conn, status, params, base, target, caps } = useDevice()
  const { t } = usePrefs()
  const [searching, setSearching] = useState(false)
  const [switching, setSwitching] = useState(false)
  // Inside the AmbiBack Manager the app shows the name and switches devices itself.
  const embedded = isEmbedded()
  const tabs = TABS.filter((tab) => (!tab.need || caps[tab.need]) && !(caps.lights && (tab.id === 'hue' || tab.id === 'govee')))
  const isOn = (tab) => (tab.routes ? tab.routes.includes(route) : route === tab.id)
  const name = (status && status.devicename) || (params && params.devicename) || (target && !target.sameOrigin ? hostOf(base) : '') || t('app.title')

  return (
    <div className={`shell ${hideNav ? 'shell-focus' : ''} ${embedded ? 'shell-embed' : ''}`}>
      <a className="skip" href="#/" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>{t('skip')}</a>
      {embedded && conn !== 'online' && (
        <p className={`embed-status conn conn-${conn}`} role="status">
          <span className="conn-dot" aria-hidden="true" />
          {connText(conn, t)}
        </p>
      )}
      {!embedded && (
      <header className="topbar">
        <div className="topbar-name">
          <span className="device-name">{name}</span>
          <span className={`conn conn-${conn}`}>
            <span className="conn-dot" aria-hidden="true" />
            {connText(conn, t)}
          </span>
        </div>
        {params && (
          <button type="button" className="topbar-switch" aria-label={t('search.title')} onClick={() => setSearching(true)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" />
            </svg>
          </button>
        )}
        <button type="button" className="topbar-switch" aria-label={t('switch.title')} onClick={() => setSwitching(true)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 7h11l-3-3M17 17H6l3 3" />
          </svg>
        </button>
      </header>
      )}
      {!hideNav && (
      <nav className={`tabbar ${tabs.length > 5 ? 'is-dense' : ''}`} aria-label={t('nav.label')}>
        {tabs.map((tab) => (
          <a
            key={tab.id}
            href={`#/${tab.routes ? tab.routes[0] : tab.id}`}
            className={`tab ${isOn(tab) ? 'is-on' : ''}`}
            aria-current={isOn(tab) ? 'page' : undefined}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{tab.icon}</svg>
            <span>{t(tab.label || `tab.${tab.id}`)}</span>
          </a>
        ))}
      </nav>
      )}
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
      {switching && <DeviceSwitcher onClose={() => setSwitching(false)} />}
      <KeyDialog />
      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  )
}
