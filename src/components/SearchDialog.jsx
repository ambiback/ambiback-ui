import { useEffect, useMemo, useRef, useState } from 'react'
import { makeT } from '../i18n/index.js'
import { buildIndex, revealSetting, search } from '../lib/search.js'
import { useDevice, usePrefs } from '../state/context.js'

/** Search over all settings. A hit opens the page (and Advanced if needed) and highlights the setting. */
export default function SearchDialog({ onClose }) {
  const { caps, params } = useDevice()
  const { t, lang, advanced, setAdvanced } = usePrefs()
  const [q, setQ] = useState('')
  const inputRef = useRef(null)
  const index = useMemo(() => buildIndex({ t, tOther: makeT(lang === 'de' ? 'en' : 'de'), caps, params }), [t, lang, caps, params])
  const hits = search(index, q)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const go = (it) => {
    onClose()
    if (it.level === 'advanced' && !advanced) setAdvanced(true)
    window.location.hash = `#/${it.page}`
    setTimeout(() => revealSetting(it.key), 50)
  }

  return (
    <div className="dialog-backdrop search-backdrop" onClick={onClose}>
      <div className="dialog search" role="dialog" aria-modal="true" aria-label={t('search.title')} onClick={(e) => e.stopPropagation()}>
        <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) go(hits[0]) }}>
          <label className="visually-hidden" htmlFor="search-q">{t('search.title')}</label>
          <input
            id="search-q"
            ref={inputRef}
            type="search"
            placeholder={t('search.placeholder')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
            enterKeyHint="search"
          />
        </form>
        <div role="status" aria-live="polite" className="visually-hidden">
          {q ? t('search.count', { n: hits.length }) : ''}
        </div>
        {q && hits.length === 0 && <p className="hint">{t('search.none')}</p>}
        <ul className="search-hits">
          {hits.map((it) => (
            <li key={`${it.page}:${it.key}`}>
              <button type="button" className="search-hit" onClick={() => go(it)}>
                <span className="search-hit-label">{it.label}</span>
                <span className="search-hit-where">
                  {t(`tab.${it.page}`)} · {it.section}{it.level === 'advanced' ? ` · ${t('search.advanced')}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>{t('search.close')}</button>
        </div>
      </div>
    </div>
  )
}
