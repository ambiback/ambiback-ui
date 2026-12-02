import { availableModes } from '../params/schema.js'
import { useDevice, usePrefs } from '../state/context.js'
import SaveNote from './SaveNote.jsx'

const ICONS = {
  0: <path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0" />,
  1: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  2: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  3: <><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="13" r="3.5" /></>,
  4: <><path d="M4 12h12M12 6l6 6-6 6" /></>,
  5: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16v4M17 18h4" /></>,
}

export default function ModeTiles() {
  const { value, caps, api } = useDevice()
  const { t, advanced } = usePrefs()
  const modes = availableModes(caps, advanced)
  const current = Number(value('ledmode'))

  return (
    <section className="card" aria-labelledby="mode-h" data-param="ledmode">
      <div className="card-head">
        <h2 id="mode-h">{t('mode.title')}</h2>
        <SaveNote k="ledmode" />
      </div>
      <div className={`mode-grid mode-grid-${modes.length}`} role="group" aria-labelledby="mode-h">
        {modes.map((m) => {
          const on = current === m
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              className={`mode ${on ? 'is-on' : ''}`}
              onClick={() => {
                if (!on) api.setMode(m)
              }}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[m]}</svg>
              <span className="mode-label">{t(`mode.${m}`)}</span>
              <span className="mode-sub">{t(`mode.${m}.sub`)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
