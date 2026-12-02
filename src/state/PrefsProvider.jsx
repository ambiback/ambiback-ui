import { useCallback, useEffect, useMemo, useState } from 'react'
import { makeT, resolveLang } from '../i18n/index.js'
import { PrefsCtx } from './context.js'
import { KEYS, read, write } from './storage.js'

/** Easy/Advanced and language. Both are kept in localStorage. */
export default function PrefsProvider({ children }) {
  const [advanced, setAdvancedState] = useState(() => read(KEYS.advanced) === '1')
  const [langChoice, setLangChoice] = useState(() => read(KEYS.lang, 'auto'))

  const lang = resolveLang(langChoice, typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : [])
  const t = useMemo(() => makeT(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setAdvanced = useCallback((on) => {
    setAdvancedState(on)
    write(KEYS.advanced, on ? '1' : '0')
  }, [])

  const setLang = useCallback((choice) => {
    setLangChoice(choice)
    write(KEYS.lang, choice === 'auto' ? null : choice)
  }, [])

  const value = useMemo(() => ({ advanced, setAdvanced, lang, langChoice, setLang, t }), [advanced, setAdvanced, lang, langChoice, setLang, t])
  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>
}
