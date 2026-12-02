import de from './de.js'
import en from './en.js'

export const LANGS = { de, en }

/** 'de' | 'en' from a stored choice ('auto' | 'de' | 'en') and the browser languages. */
export function resolveLang(choice, browserLangs = []) {
  if (choice === 'de' || choice === 'en') return choice
  for (const l of browserLangs) {
    const short = String(l || '').slice(0, 2).toLowerCase()
    if (short === 'de' || short === 'en') return short
  }
  return 'en'
}

/** Translator for one language; falls back to English, then to the key. */
export function makeT(lang) {
  const dict = LANGS[lang] || en
  return (key, vars) => {
    let s = dict[key] ?? en[key] ?? key
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
    return s
  }
}
